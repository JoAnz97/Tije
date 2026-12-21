import { PlatformError } from "../../errors.js";
import { IGame } from "../IGame.js";
import { buildBotView, emptyMemory, pickAction, reconstructMemory } from "./bots.js";
import { narrationText } from "./narration.js";
import { nightSequence, PHASE_SEC } from "./phases.js";
import { ROLE_KEYS, ROLE_LABEL, ROLE_TEXT } from "./roles.js";
import { checkWinCondition } from "./win.js";

const MANIFEST = {
  gameId: "PLEINE_LUNE",
  title: "Pleine Lune",
  tagline: "Jeu de déduction sociale et d'identités secrètes.",
  supportedDisplayModes: ["DUAL_SCREEN"],
  players: { min: 5, max: 16, allowBots: true, minHumanPlayers: 1 },
  botDifficulties: ["NOVICE", "TACTICAL"],
  defaultSettings: {
    roles: {
      PREDATEUR: 2,
      ORACLE: 1,
      ALCHIMISTE: 1,
      VENGEUR: 1,
      NOUEUR: 0,
      SENTINELLE: 0
    },
    dayDurationSec: 180,
    secretVote: true,
    voiceNarration: true
  }
};

function shuffle(items, rng) {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function publicPlayer(player, revealedRole, votesReceived) {
  return {
    id: player.id,
    name: player.name,
    avatar: player.avatar,
    alive: player.alive,
    revealedRole,
    votesReceived
  };
}

export class PleineLune extends IGame {
  static getManifest() {
    return structuredClone(MANIFEST);
  }

  static sanitizeSettings(current, patch) {
    const next = structuredClone(current);
    if (!patch || typeof patch !== "object") return next;
    if (patch.roles && typeof patch.roles === "object") {
      for (const key of ROLE_KEYS) {
        if (!(key in patch.roles)) continue;
        const value = Number(patch.roles[key]);
        if (Number.isInteger(value) && value >= 0 && value <= 16) next.roles[key] = value;
      }
    }
    if ("dayDurationSec" in patch) {
      const value = Number(patch.dayDurationSec);
      if (Number.isFinite(value)) next.dayDurationSec = Math.min(600, Math.max(60, Math.round(value)));
    }
    if ("secretVote" in patch) next.secretVote = Boolean(patch.secretVote);
    if ("voiceNarration" in patch) next.voiceNarration = Boolean(patch.voiceNarration);
    return next;
  }

  static validateSettings(settings, playerCount) {
    const roles = settings.roles || {};
    let sum = 0;
    for (const key of ROLE_KEYS) {
      const value = roles[key] ?? 0;
      if (!Number.isInteger(value) || value < 0) {
        throw new PlatformError("INVALID_COMP", "Un compteur de rôle est invalide.");
      }
      sum += value;
    }
    if ((roles.PREDATEUR || 0) < 1) {
      throw new PlatformError("INVALID_COMP", "Il faut au moins un Prédateur.");
    }
    if (sum > playerCount) {
      throw new PlatformError("INVALID_COMP");
    }
  }

  constructor(roomCode, players, settings, emitCallbacks) {
    super(roomCode, players, settings, emitCallbacks);
    this.dayNumber = 1;
    this.phase = "ROLE_REVEAL";
    this.phaseEndsAt = 0;
    this.phaseTotalSec = 10;
    this.winner = null;
    this.nightVictimId = null;
    this.poisonVictimIds = [];
    this.healed = false;
    this.protectedIds = new Set();
    this.lastNightDeaths = [];
    this.publicDeathLog = [];
    this.voteLog = [];
    this.readyIds = new Set();
    this.debateShortened = false;
    this.linkSubmitted = false;
    this.sentinelDone = new Set();
    this.oracleDone = new Set();
    this.alchemistDone = new Set();
    this.vengeanceQueue = [];
    this.revengeId = null;
    this.hunterOrigin = null;
    this.revengeShot = false;
    this.players = new Map();
    for (const source of players) {
      this.players.set(source.id, {
        id: source.id,
        name: source.name,
        avatar: source.avatar,
        isBot: Boolean(source.isBot),
        botDifficulty: source.botDifficulty || null,
        connected: source.connected !== false,
        role: null,
        alive: true,
        linkedId: null,
        potions: { heal: true, poison: true },
        inspections: [],
        packHoverId: null,
        packVoteId: null,
        dayVoteId: undefined,
        lastProtectedId: null,
        vengeanceDone: false,
        botMemory: emptyMemory()
      });
    }
  }

  start() {
    this.assignRoles();
    this.enterPhase("ROLE_REVEAL");
  }

  assignRoles() {
    const deck = [];
    for (const key of ROLE_KEYS) {
      const count = this.settings.roles[key] || 0;
      for (let index = 0; index < count; index += 1) deck.push(key);
    }
    while (deck.length < this.players.size) deck.push("HABITANT");
    const roles = shuffle(deck, () => this.rng());
    let index = 0;
    for (const player of this.players.values()) {
      player.role = roles[index];
      index += 1;
    }
  }

  setConnected(playerId, connected) {
    const player = this.players.get(playerId);
    if (player) player.connected = connected;
  }

  syncProfile(playerId, name, avatar) {
    const player = this.players.get(playerId);
    if (!player) return;
    player.name = name;
    player.avatar = avatar;
  }

  convertSeatToBot(playerId) {
    reconstructMemory(this, playerId);
    if (this.phase === "ROLE_REVEAL") this.readyIds.add(playerId);
    this.rescheduleBots();
    this.maybeAdvanceFromRoles();
  }

  restoreHuman(playerId) {
    const player = this.players.get(playerId);
    if (!player) return;
    player.isBot = false;
    player.botDifficulty = null;
    player.botMemory = emptyMemory();
    this.rescheduleBots();
  }

  rescheduleBots() {
    this.clearKind("bot");
    this.scheduleBotActions();
  }

  living() {
    return [...this.players.values()].filter((player) => player.alive);
  }

  enterPhase(name) {
    this.clearTimers();
    this.phase = name;
    if (name === "ROLE_REVEAL") {
      this.readyIds = new Set();
      for (const player of this.players.values()) {
        if (player.isBot) this.readyIds.add(player.id);
      }
    }
    if (name === "DAY_DEBATE") {
      this.readyIds = new Set();
      this.debateShortened = false;
    }
    if (name === "DAY_VOTE") {
      for (const player of this.players.values()) player.dayVoteId = undefined;
    }
    if (name === "NIGHT_PREDATEURS") {
      for (const player of this.players.values()) {
        player.packHoverId = null;
        player.packVoteId = null;
      }
    }
    if (name === "NIGHT_SENTINELLE") this.sentinelDone = new Set();
    if (name === "NIGHT_ORACLE") this.oracleDone = new Set();
    if (name === "NIGHT_ALCHIMISTE") this.alchemistDone = new Set();
    if (name === "VENGEUR_REVENGE") this.revengeShot = false;
    if (name === "DAWN_REVEAL") this.resolveDawn();
    if (name === "VOTE_RESULT") this.resolveVote();
    if (name === "ROLE_REVEAL") {
      this.phaseTotalSec = 0;
      this.phaseEndsAt = 0;
      this.scheduleBotActions();
      this.push();
      return;
    }
    const seconds = name === "DAY_DEBATE" ? this.settings.dayDurationSec : PHASE_SEC[name];
    this.phaseTotalSec = seconds;
    this.phaseEndsAt = this.now() + seconds * 1000;
    this.schedule(seconds * 1000, () => this.onPhaseTimeout(), "phase");
    this.scheduleBotActions();
    this.push();
  }

  onPhaseTimeout() {
    switch (this.phase) {
      case "ROLE_REVEAL":
        return;
      case "NIGHT_NOUEUR":
        if (!this.linkSubmitted) this.linkRandom();
        this.enterPhase("NIGHT_LIES");
        return;
      case "NIGHT_LIES":
      case "NIGHT_SENTINELLE":
      case "NIGHT_ORACLE":
      case "NIGHT_ALCHIMISTE":
        this.enterPhase(this.phaseAfter(this.phase));
        return;
      case "NIGHT_PREDATEURS":
        this.resolvePack();
        this.enterPhase(this.phaseAfter("NIGHT_PREDATEURS"));
        return;
      case "DAWN_REVEAL":
        this.afterDawn();
        return;
      case "VENGEUR_REVENGE":
        this.shootRandom();
        return;
      case "DAY_DEBATE":
        this.enterPhase("DAY_VOTE");
        return;
      case "DAY_VOTE":
        this.enterPhase("VOTE_RESULT");
        return;
      case "VOTE_RESULT":
        this.afterVote();
        return;
      default:
        return;
    }
  }

  phaseAfter(name) {
    const sequence = nightSequence(this.settings, this.dayNumber);
    return sequence[sequence.indexOf(name) + 1];
  }

  afterDawn() {
    if (this.vengeanceQueue.length) this.beginRevenge("DAWN");
    else this.afterResolution("DAWN");
  }

  afterVote() {
    if (this.vengeanceQueue.length) this.beginRevenge("DAY");
    else this.afterResolution("DAY");
  }

  beginRevenge(origin) {
    this.hunterOrigin = origin;
    this.revengeId = this.vengeanceQueue.shift();
    this.enterPhase("VENGEUR_REVENGE");
  }

  afterResolution(origin) {
    const winner = checkWinCondition(this.players);
    if (winner) {
      this.finish(winner);
      return;
    }
    if (origin === "DAY") {
      this.dayNumber += 1;
      this.resetNight();
      this.enterPhase(nightSequence(this.settings, this.dayNumber)[0]);
      return;
    }
    this.enterPhase("DAY_DEBATE");
  }

  resetNight() {
    this.nightVictimId = null;
    this.poisonVictimIds = [];
    this.healed = false;
    this.protectedIds = new Set();
    this.linkSubmitted = false;
  }

  finish(winner) {
    this.clearTimers();
    this.phase = "GAME_OVER";
    this.winner = winner;
    this.phaseEndsAt = this.now();
    this.phaseTotalSec = 0;
    this.push();
    this.cbs.onGameOver(winner);
  }

  push() {
    this.cbs.emitTvState();
    this.cbs.emitAllControllers();
  }

  handleAction(playerId, actionType, payload = {}) {
    const player = this.players.get(playerId);
    if (!player) throw new PlatformError("PHASE_MISMATCH");
    if (actionType === "LINK_PAIR") this.actLink(player, payload);
    else if (actionType === "SENTINEL_PROTECT") this.actSentinel(player, payload);
    else if (actionType === "ORACLE_INSPECT") this.actOracle(player, payload);
    else if (actionType === "PACK_HOVER") this.actHover(player, payload);
    else if (actionType === "PACK_VOTE") this.actPack(player, payload);
    else if (actionType === "ALCHEMIST_ACTION") this.actAlchemist(player, payload);
    else if (actionType === "ACK_ROLE") this.actAckRole(player);
    else if (actionType === "READY_TO_VOTE") this.actReady(player, payload);
    else if (actionType === "DAY_VOTE") this.actDayVote(player, payload);
    else if (actionType === "VENGEUR_SHOOT") this.actShoot(player, payload);
    else throw new PlatformError("PHASE_MISMATCH");
  }

  requirePhase(player, phase, role) {
    if (this.phase !== phase) throw new PlatformError("PHASE_MISMATCH");
    if (role && player.role !== role) throw new PlatformError("PHASE_MISMATCH");
    if (!player.alive && phase !== "VENGEUR_REVENGE") throw new PlatformError("PHASE_MISMATCH");
  }

  livingTarget(targetId, { allowSelf = false, selfId = null } = {}) {
    const target = this.players.get(targetId);
    if (!target || !target.alive) throw new PlatformError("INVALID_TARGET");
    if (!allowSelf && target.id === selfId) throw new PlatformError("INVALID_TARGET");
    return target;
  }

  actLink(player, payload) {
    this.requirePhase(player, "NIGHT_NOUEUR", "NOUEUR");
    if (this.linkSubmitted) throw new PlatformError("ALREADY_SUBMITTED");
    const ids = Array.isArray(payload.targetIds) ? payload.targetIds : [];
    if (ids.length !== 2 || ids[0] === ids[1]) throw new PlatformError("INVALID_TARGET");
    this.livingTarget(ids[0], { allowSelf: true });
    this.livingTarget(ids[1], { allowSelf: true });
    this.applyLink(ids[0], ids[1]);
    this.linkSubmitted = true;
    this.enterPhase("NIGHT_LIES");
  }

  linkRandom() {
    const living = shuffle(this.living(), () => this.rng());
    if (living.length < 2) return;
    this.applyLink(living[0].id, living[1].id);
    this.linkSubmitted = true;
  }

  applyLink(firstId, secondId) {
    const first = this.players.get(firstId);
    const second = this.players.get(secondId);
    first.linkedId = second.id;
    second.linkedId = first.id;
  }

  actSentinel(player, payload) {
    this.requirePhase(player, "NIGHT_SENTINELLE", "SENTINELLE");
    if (this.sentinelDone.has(player.id)) throw new PlatformError("ALREADY_SUBMITTED");
    const target = this.livingTarget(payload.targetId, { allowSelf: true, selfId: player.id });
    if (target.id === player.lastProtectedId) throw new PlatformError("INVALID_TARGET");
    this.protectedIds.add(target.id);
    player.lastProtectedId = target.id;
    this.sentinelDone.add(player.id);
    this.push();
    this.maybeCloseSentinel();
  }

  maybeCloseSentinel() {
    const actors = this.living().filter((player) => player.role === "SENTINELLE");
    if (actors.length > 0 && actors.every((player) => this.sentinelDone.has(player.id))) {
      this.enterPhase(this.phaseAfter("NIGHT_SENTINELLE"));
    }
  }

  actOracle(player, payload) {
    this.requirePhase(player, "NIGHT_ORACLE", "ORACLE");
    if (this.oracleDone.has(player.id)) throw new PlatformError("ALREADY_SUBMITTED");
    const target = this.livingTarget(payload.targetId, { selfId: player.id });
    const result = {
      targetId: target.id,
      targetName: target.name,
      role: target.role,
      day: this.dayNumber
    };
    player.inspections.push(result);
    player.botMemory.myInspections.push(result);
    this.oracleDone.add(player.id);
    this.push();
    const actors = this.living().filter((candidate) => candidate.role === "ORACLE");
    if (actors.length > 0 && actors.every((candidate) => this.oracleDone.has(candidate.id))) {
      this.enterPhase(this.phaseAfter("NIGHT_ORACLE"));
    }
  }

  actHover(player, payload) {
    this.requirePhase(player, "NIGHT_PREDATEURS", "PREDATEUR");
    const target = this.packTarget(payload.targetId);
    player.packHoverId = target.id;
    this.cbs.emitAllControllers();
    this.scheduleBotActions();
  }

  actPack(player, payload) {
    this.requirePhase(player, "NIGHT_PREDATEURS", "PREDATEUR");
    const target = this.packTarget(payload.targetId);
    player.packVoteId = target.id;
    player.packHoverId = target.id;
    const actors = this.living().filter((candidate) => candidate.role === "PREDATEUR");
    const votes = actors.map((candidate) => candidate.packVoteId);
    if (actors.length > 0 && votes.every((vote) => vote && vote === votes[0])) {
      this.resolvePack();
      this.enterPhase(this.phaseAfter("NIGHT_PREDATEURS"));
      return;
    }
    this.push();
  }

  packTarget(targetId) {
    const target = this.livingTarget(targetId, { allowSelf: true });
    if (target.role === "PREDATEUR") throw new PlatformError("INVALID_TARGET");
    return target;
  }

  resolvePack() {
    const votes = [];
    for (const player of this.living()) {
      if (player.role === "PREDATEUR") {
        const pick = player.packVoteId || player.packHoverId;
        if (pick) votes.push(pick);
      }
    }
    let victim = null;
    if (votes.length) victim = votes[Math.floor(this.rng() * votes.length)];
    if (victim && this.protectedIds.has(victim)) victim = null;
    this.nightVictimId = victim;
  }

  actAlchemist(player, payload) {
    this.requirePhase(player, "NIGHT_ALCHIMISTE", "ALCHIMISTE");
    if (this.alchemistDone.has(player.id)) throw new PlatformError("ALREADY_SUBMITTED");
    let poisonTarget = null;
    if (payload.poisonTargetId) {
      if (!player.potions.poison) throw new PlatformError("INVALID_TARGET");
      poisonTarget = this.livingTarget(payload.poisonTargetId, { selfId: player.id });
    }
    if (payload.heal && this.nightVictimId && player.potions.heal && !this.healed) {
      player.potions.heal = false;
      this.healed = true;
    }
    if (poisonTarget) {
      player.potions.poison = false;
      this.poisonVictimIds.push(poisonTarget.id);
    }
    this.alchemistDone.add(player.id);
    this.push();
    const actors = this.living().filter((candidate) => candidate.role === "ALCHIMISTE");
    if (actors.length > 0 && actors.every((candidate) => this.alchemistDone.has(candidate.id))) {
      this.enterPhase("DAWN_REVEAL");
    }
  }

  maybeAdvanceFromRoles() {
    if (this.phase !== "ROLE_REVEAL") return;
    const humans = [...this.players.values()].filter((player) => !player.isBot);
    if (humans.length === 0 || humans.every((player) => this.readyIds.has(player.id))) {
      this.enterPhase(nightSequence(this.settings, this.dayNumber)[0]);
    }
  }

  actAckRole(player) {
    if (this.phase !== "ROLE_REVEAL") throw new PlatformError("PHASE_MISMATCH");
    this.readyIds.add(player.id);
    this.push();
    this.maybeAdvanceFromRoles();
  }

  actReady(player, payload) {
    if (this.phase !== "DAY_DEBATE" || !player.alive) {
      throw new PlatformError("PHASE_MISMATCH");
    }
    if (payload.ready === false) this.readyIds.delete(player.id);
    else this.readyIds.add(player.id);
    const humans = this.living().filter((candidate) => !candidate.isBot);
    const voters = humans.length ? humans : this.living();
    const readyCount = voters.filter((candidate) => this.readyIds.has(candidate.id)).length;
    if (voters.length > 0 && readyCount > voters.length * 0.5 && !this.debateShortened) {
      this.debateShortened = true;
      this.phaseTotalSec = 3;
      this.phaseEndsAt = this.now() + 3000;
      this.clearKind("phase");
      this.schedule(3000, () => this.onPhaseTimeout(), "phase");
    }
    this.push();
  }

  actDayVote(player, payload) {
    this.requirePhase(player, "DAY_VOTE");
    if (player.dayVoteId !== undefined) throw new PlatformError("ALREADY_SUBMITTED");
    if (payload.targetId == null) player.dayVoteId = null;
    else {
      this.livingTarget(payload.targetId, { selfId: player.id });
      player.dayVoteId = payload.targetId;
    }
    const pending = this.living().some((candidate) => candidate.dayVoteId === undefined);
    if (!pending) {
      this.enterPhase("VOTE_RESULT");
      return;
    }
    this.push();
  }

  actShoot(player, payload) {
    if (this.phase !== "VENGEUR_REVENGE" || this.revengeId !== player.id) {
      throw new PlatformError("PHASE_MISMATCH");
    }
    if (this.revengeShot) throw new PlatformError("ALREADY_SUBMITTED");
    const target = this.livingTarget(payload.targetId, { allowSelf: false, selfId: player.id });
    this.resolveShot(target.id);
  }

  shootRandom() {
    const target = this.living()[Math.floor(this.rng() * Math.max(this.living().length, 1))];
    if (!target) {
      const vengeur = this.players.get(this.revengeId);
      if (vengeur) vengeur.vengeanceDone = true;
      this.afterResolution(this.hunterOrigin);
      return;
    }
    this.resolveShot(target.id);
  }

  resolveShot(targetId) {
    this.revengeShot = true;
    const vengeur = this.players.get(this.revengeId);
    if (vengeur) vengeur.vengeanceDone = true;
    const death = this.markDead(targetId, "VENGEUR");
    const grief = death ? this.griefOf([death.id]) : [];
    this.lastNightDeaths = [death, ...grief].filter(Boolean);
    if (this.vengeanceQueue.length) this.beginRevenge(this.hunterOrigin);
    else this.afterResolution(this.hunterOrigin);
  }

  resolveDawn() {
    const primary = [];
    if (this.nightVictimId && !this.healed) {
      const death = this.markDead(this.nightVictimId, "PACK");
      if (death) primary.push(death);
    }
    for (const id of this.poisonVictimIds) {
      const death = this.markDead(id, "POISON");
      if (death) primary.push(death);
    }
    const grief = this.griefOf(primary.map((death) => death.id));
    this.lastNightDeaths = [...primary, ...grief];
  }

  resolveVote() {
    const tally = new Map();
    for (const player of this.players.values()) {
      if (!player.alive && player.dayVoteId === undefined) continue;
      if (player.alive && player.dayVoteId === undefined) player.dayVoteId = null;
      if (player.dayVoteId === undefined) continue;
      this.voteLog.push({
        day: this.dayNumber,
        voterId: player.id,
        targetId: player.dayVoteId
      });
      if (player.dayVoteId) tally.set(player.dayVoteId, (tally.get(player.dayVoteId) || 0) + 1);
    }
    let top = 0;
    let leaders = [];
    for (const [id, count] of tally) {
      if (count > top) {
        top = count;
        leaders = [id];
      } else if (count === top) leaders.push(id);
    }
    if (top > 0 && leaders.length === 1) {
      const death = this.markDead(leaders[0], "VOTE");
      const grief = death ? this.griefOf([death.id]) : [];
      this.lastNightDeaths = [death, ...grief].filter(Boolean);
      return;
    }
    this.lastNightDeaths = [];
  }

  markDead(id, cause) {
    const player = this.players.get(id);
    if (!player || !player.alive) return null;
    player.alive = false;
    const death = {
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      role: player.role,
      cause
    };
    this.publicDeathLog.push(death);
    if (player.role === "VENGEUR" && !player.vengeanceDone && !this.vengeanceQueue.includes(player.id)) {
      this.vengeanceQueue.push(player.id);
    }
    return death;
  }

  griefOf(ids) {
    const deaths = [];
    for (const id of ids) {
      const player = this.players.get(id);
      if (!player?.linkedId) continue;
      const death = this.markDead(player.linkedId, "GRIEF");
      if (death) deaths.push(death);
    }
    return deaths;
  }

  scheduleBotActions() {
    const actors = [];
    if (this.phase === "VENGEUR_REVENGE") {
      const vengeur = this.players.get(this.revengeId);
      if (vengeur?.isBot && !this.revengeShot) actors.push(vengeur);
    } else {
      for (const player of this.players.values()) {
        if (!player.isBot || !player.alive || !this.roleActs(player) || this.alreadyDone(player)) continue;
        actors.push(player);
      }
    }
    for (const player of actors) {
      const view = buildBotView(this, player.id);
      const picked = pickAction(view, player.botDifficulty || "NOVICE", () => this.rng());
      if (!picked) continue;
      this.schedule(picked.delayMs, () => {
        if (this.phase !== view.phase) return;
        try {
          this.handleAction(player.id, picked.actionType, picked.payload);
        } catch (error) {
          if (!(error instanceof PlatformError)) throw error;
        }
      });
    }
  }

  roleActs(player) {
    if (this.phase === "NIGHT_NOUEUR") return player.role === "NOUEUR";
    if (this.phase === "NIGHT_SENTINELLE") return player.role === "SENTINELLE";
    if (this.phase === "NIGHT_ORACLE") return player.role === "ORACLE";
    if (this.phase === "NIGHT_PREDATEURS") return player.role === "PREDATEUR";
    if (this.phase === "NIGHT_ALCHIMISTE") return player.role === "ALCHIMISTE";
    if (this.phase === "DAY_VOTE" || this.phase === "DAY_DEBATE") return true;
    return false;
  }

  alreadyDone(player) {
    if (this.phase === "NIGHT_NOUEUR") return this.linkSubmitted;
    if (this.phase === "NIGHT_SENTINELLE") return this.sentinelDone.has(player.id);
    if (this.phase === "NIGHT_ORACLE") return this.oracleDone.has(player.id);
    if (this.phase === "NIGHT_PREDATEURS") return Boolean(player.packVoteId);
    if (this.phase === "NIGHT_ALCHIMISTE") return this.alchemistDone.has(player.id);
    if (this.phase === "DAY_VOTE") return player.dayVoteId !== undefined;
    if (this.phase === "DAY_DEBATE") return this.readyIds.has(player.id);
    return true;
  }

  votesReceived(playerId) {
    const show = this.phase === "VOTE_RESULT" || (this.phase === "DAY_VOTE" && !this.settings.secretVote);
    if (!show) return 0;
    let count = 0;
    for (const player of this.players.values()) {
      if (player.dayVoteId === playerId) count += 1;
    }
    return count;
  }

  revealedRole(player) {
    if (!player.alive || this.phase === "GAME_OVER") return player.role;
    return null;
  }

  loverName(player) {
    if (!player.linkedId) return null;
    return this.players.get(player.linkedId)?.name || null;
  }

  timerDto() {
    return { phaseEndsAt: this.phaseEndsAt, totalSec: this.phaseTotalSec };
  }

  progress() {
    if (this.phase === "ROLE_REVEAL") {
      const humans = [...this.players.values()].filter((player) => !player.isBot);
      const readyCount = humans.filter((player) => this.readyIds.has(player.id)).length;
      return { kind: "AMBIENT", label: `${readyCount} / ${humans.length} ont lu leur rôle` };
    }
    if (this.phase === "DAY_DEBATE") {
      const humans = this.living().filter((player) => !player.isBot);
      const readyCount = humans.filter((player) => this.readyIds.has(player.id)).length;
      return { kind: "AMBIENT", label: `${readyCount} / ${humans.length} veulent passer au vote` };
    }
    if (String(this.phase).startsWith("NIGHT_") || this.phase === "DAWN_REVEAL") {
      return { kind: "AMBIENT", label: "La nuit enveloppe le village." };
    }
    return { kind: "AMBIENT", label: "Le village est réuni." };
  }

  board() {
    return [...this.players.values()].map((player) => publicPlayer(
      player,
      this.revealedRole(player),
      this.votesReceived(player.id)
    ));
  }

  getPublicState() {
    return {
      gameId: "PLEINE_LUNE",
      phase: this.phase,
      dayNumber: this.dayNumber,
      timer: this.timerDto(),
      narrationText: narrationText(this),
      progress: this.progress(),
      lastNightDeaths: this.lastNightDeaths.map((death) => ({ ...death })),
      winner: this.phase === "GAME_OVER" ? this.winner : null,
      players: this.board()
    };
  }

  uiMode(player) {
    if (this.phase === "GAME_OVER") return "GAME_OVER";
    if (!player.alive) {
      if (this.phase === "VENGEUR_REVENGE" && this.revengeId === player.id) return "TARGET_SELECT";
      return "DEAD_SPECTATOR";
    }
    if (this.phase === "ROLE_REVEAL") return "ROLE_CARD";
    if (this.phase === "NIGHT_NOUEUR" && player.role === "NOUEUR") return "ACTION_NOUEUR";
    if (this.phase === "NIGHT_SENTINELLE" && player.role === "SENTINELLE") return "TARGET_SELECT";
    if (this.phase === "NIGHT_ORACLE" && player.role === "ORACLE") return "TARGET_SELECT";
    if (this.phase === "NIGHT_PREDATEURS" && player.role === "PREDATEUR") return "ACTION_PACK";
    if (this.phase === "NIGHT_ALCHIMISTE" && player.role === "ALCHIMISTE") return "ACTION_ALCHEMIST";
    if (this.phase === "DAY_DEBATE") return "DEBATE_WAIT";
    if (this.phase === "DAY_VOTE") return "TARGET_SELECT";
    if (this.phase === "VENGEUR_REVENGE" && this.revengeId === player.id) return "TARGET_SELECT";
    return "SLEEP";
  }

  hasSubmitted(player, mode) {
    if (mode === "ACTION_NOUEUR") return this.linkSubmitted;
    if (this.phase === "NIGHT_SENTINELLE") return this.sentinelDone.has(player.id);
    if (this.phase === "NIGHT_ORACLE") return this.oracleDone.has(player.id);
    if (mode === "ACTION_PACK") return Boolean(player.packVoteId);
    if (mode === "ACTION_ALCHEMIST") return this.alchemistDone.has(player.id);
    if (mode === "ROLE_CARD") return this.readyIds.has(player.id);
    if (mode === "DEBATE_WAIT") return this.readyIds.has(player.id);
    if (this.phase === "DAY_VOTE") return player.dayVoteId !== undefined;
    if (this.phase === "VENGEUR_REVENGE") return this.revengeShot;
    return false;
  }

  getPrivateState(playerId) {
    const player = this.players.get(playerId);
    if (!player) return null;
    const mode = this.uiMode(player);
    const latestInspect = player.inspections.filter((item) => item.day === this.dayNumber).at(-1) || null;
    const actionData = {
      targets: this.privateTargets(player, mode),
      packMates: null,
      alchemistContext: null,
      inspectionResult: null,
      hasSubmitted: this.hasSubmitted(player, mode),
      submitAction: this.submitAction(mode),
      selectedId: player.packHoverId || player.packVoteId || null
    };
    if (player.alive && player.role === "PREDATEUR" && mode === "ACTION_PACK") {
      actionData.packMates = this.living()
        .filter((mate) => mate.role === "PREDATEUR" && mate.id !== player.id)
        .map((mate) => ({
          id: mate.id,
          name: mate.name,
          hoverTargetId: mate.packHoverId,
          lockedTargetId: mate.packVoteId
        }));
    }
    if (player.alive && player.role === "ALCHIMISTE" && mode === "ACTION_ALCHEMIST") {
      const victim = this.nightVictimId ? this.players.get(this.nightVictimId) : null;
      actionData.alchemistContext = {
        nightVictimId: victim?.id || null,
        nightVictimName: victim?.name || null,
        canHeal: Boolean(player.potions.heal && victim && !this.healed),
        canPoison: Boolean(player.potions.poison),
        targets: this.living().filter((target) => target.id !== player.id).map((target) => ({
          id: target.id,
          name: target.name,
          avatar: target.avatar
        }))
      };
    }
    if (player.alive && player.role === "ORACLE" && latestInspect) {
      actionData.inspectionResult = {
        targetId: latestInspect.targetId,
        targetName: latestInspect.targetName,
        role: latestInspect.role
      };
    }
    return {
      gameId: "PLEINE_LUNE",
      phase: this.phase,
      dayNumber: this.dayNumber,
      timer: this.timerDto(),
      narrationText: narrationText(this),
      lastNightDeaths: this.lastNightDeaths.map((death) => ({ ...death })),
      winner: this.phase === "GAME_OVER" ? this.winner : null,
      board: this.board(),
      me: {
        id: player.id,
        alive: player.alive,
        role: player.role,
        roleLabel: ROLE_LABEL[player.role] || player.role,
        roleDescription: ROLE_TEXT[player.role] || "",
        loverName: this.loverName(player)
      },
      uiMode: mode,
      actionData
    };
  }

  submitAction(mode) {
    if (this.phase === "NIGHT_SENTINELLE") return "SENTINEL_PROTECT";
    if (this.phase === "NIGHT_ORACLE") return "ORACLE_INSPECT";
    if (this.phase === "DAY_VOTE") return "DAY_VOTE";
    if (this.phase === "VENGEUR_REVENGE") return "VENGEUR_SHOOT";
    if (mode === "ACTION_PACK") return "PACK_VOTE";
    return null;
  }

  privateTargets(player, mode) {
    if (mode === "ACTION_NOUEUR") {
      return this.living().map((target) => ({ id: target.id, name: target.name, avatar: target.avatar }));
    }
    if (mode === "ACTION_PACK") {
      return this.living()
        .filter((target) => target.role !== "PREDATEUR")
        .map((target) => ({ id: target.id, name: target.name, avatar: target.avatar }));
    }
    if (mode !== "TARGET_SELECT") return [];
    if (this.phase === "NIGHT_SENTINELLE") {
      return this.living()
        .filter((target) => target.id !== player.lastProtectedId)
        .map((target) => ({ id: target.id, name: target.name, avatar: target.avatar }));
    }
    if (this.phase === "NIGHT_ORACLE") {
      return this.living()
        .filter((target) => target.id !== player.id)
        .map((target) => ({ id: target.id, name: target.name, avatar: target.avatar }));
    }
    if (this.phase === "DAY_VOTE") {
      return this.living()
        .filter((target) => target.id !== player.id)
        .map((target) => ({ id: target.id, name: target.name, avatar: target.avatar }));
    }
    if (this.phase === "VENGEUR_REVENGE") {
      return this.living().map((target) => ({ id: target.id, name: target.name, avatar: target.avatar }));
    }
    return [];
  }
}
