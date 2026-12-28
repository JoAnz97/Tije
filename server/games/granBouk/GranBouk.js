import { PlatformError } from "../../errors.js";
import { IGame } from "../IGame.js";
import { pickAction } from "./bots.js";
import { MONUMENTS, buildDeck, shuffle } from "./cards.js";
import { ROLES, roleById } from "./roles.js";
import { buildCost, canDestroy, draftSetup, hasMonument, rankSeats, roleIncome, scoreSeat, stolenCoins } from "./rules.js";

const MANIFEST = {
  gameId: "GRAN_BOUK",
  title: "Gran Bouk",
  tagline: "Un rôle secret par manche, un quartier à rebâtir avant les autres.",
  supportedDisplayModes: ["DUAL_SCREEN"],
  players: { min: 3, max: 7, allowBots: true, minHumanPlayers: 1 },
  botDifficulties: ["NOVICE", "TACTICAL"],
  defaultSettings: { targetBuildings: 7, draftSec: 30, turnSec: 60 }
};

const MAX_ROUNDS = 15;
const CALL_MS = 1500;
const ROUND_END_SEC = 5;

export class GranBouk extends IGame {
  static getManifest() {
    return structuredClone(MANIFEST);
  }

  static sanitizeSettings(current, patch) {
    const next = structuredClone(current);
    const value = Number(patch?.targetBuildings);
    if (Number.isFinite(value)) next.targetBuildings = Math.min(8, Math.max(5, Math.round(value)));
    return next;
  }

  static validateSettings() {}

  constructor(roomCode, players, settings, emitCallbacks) {
    super(roomCode, players, settings, emitCallbacks);
    this.seats = players.map((player) => ({
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      isBot: player.isBot,
      botDifficulty: player.botDifficulty,
      connected: player.connected,
      coins: 2,
      hand: [],
      city: [],
      roleId: null,
      revealed: false
    }));
    this.phase = "DRAFT";
    this.round = 0;
    this.deck = [];
    this.discard = [];
    this.currentId = null;
    this.turn = null;
    this.firstPlayerId = null;
    this.firstToFinishId = null;
    this.winnerId = null;
    this.timer = null;
    this.events = [];
    this.resetRound();
  }

  resetRound() {
    this.fogRoleId = null;
    this.theftRoleId = null;
    this.calledRoleId = null;
    this.faceUpRoles = [];
    this.hiddenRoles = [];
    this.draftPool = [];
    this.draftQueue = [];
  }

  start() {
    this.deck = shuffle(buildDeck(), () => this.rng());
    for (const seat of this.seats) seat.hand = this.draw(3);
    this.firstPlayerId = this.seats[Math.floor(this.rng() * this.seats.length)].id;
    this.beginRound();
  }

  // --- Sièges -------------------------------------------------------------

  seat(id) {
    return this.seats.find((item) => item.id === id) || null;
  }

  setConnected(playerId, connected) {
    const seat = this.seat(playerId);
    if (seat) seat.connected = connected;
  }

  syncProfile(playerId, name, avatar) {
    const seat = this.seat(playerId);
    if (seat) Object.assign(seat, { name, avatar });
  }

  convertSeatToBot(playerId) {
    const seat = this.seat(playerId);
    if (seat) Object.assign(seat, { isBot: true, botDifficulty: "TACTICAL" });
    this.scheduleBotActions();
  }

  restoreHuman(playerId) {
    const seat = this.seat(playerId);
    if (seat) Object.assign(seat, { isBot: false, botDifficulty: null });
    this.scheduleBotActions();
  }

  // --- Déroulement --------------------------------------------------------

  beginRound() {
    this.round += 1;
    this.resetRound();
    this.events = [];
    for (const seat of this.seats) Object.assign(seat, { roleId: null, revealed: false });
    const setup = draftSetup(this.seats.length, shuffle(ROLES.map((role) => role.id), () => this.rng()));
    this.faceUpRoles = setup.faceUp;
    this.hiddenRoles = setup.hidden;
    this.draftPool = setup.pool;
    const first = this.seats.findIndex((seat) => seat.id === this.firstPlayerId);
    this.draftQueue = this.seats.map((_, index) => this.seats[(first + index) % this.seats.length].id);
    this.phase = "DRAFT";
    this.nextDrafter();
  }

  nextDrafter() {
    this.currentId = this.draftQueue.shift() || null;
    if (!this.currentId) {
      this.hiddenRoles.push(...this.draftPool);
      this.draftPool = [];
      this.callRole(1);
      return;
    }
    this.armTimer(this.settings.draftSec || 30, () => this.onTimeout());
    this.emitAll();
    this.scheduleBotActions();
  }

  callRole(number) {
    this.clearTimers();
    this.currentId = null;
    this.turn = null;
    this.timer = null;
    const role = ROLES.find((item) => item.number === number);
    if (!role) {
      this.endRound();
      return;
    }
    this.phase = "CALL";
    this.calledRoleId = role.id;
    if (role.id === "CYCLONE") this.payMonument("OBSERVATOIRE", 1, () => true);
    this.emitAll();
    // Même délai et même annonce, que le rôle soit absent ou dans la brume.
    this.schedule(CALL_MS, () => this.answerCall(role), "timer");
  }

  answerCall(role) {
    const seat = this.seats.find((item) => item.roleId === role.id);
    if (!seat || this.fogRoleId === role.id) {
      this.callRole(role.number + 1);
      return;
    }
    seat.revealed = true;
    if (this.theftRoleId === role.id) {
      const thief = this.seats.find((item) => item.roleId === "FLIBUSTIER");
      const amount = stolenCoins(seat.coins);
      seat.coins -= amount;
      thief.coins += amount;
      this.note(`${thief.name} dérobe ${amount} pièce(s) à ${seat.name}.`);
    }
    if (role.id === "DOYENNE") this.firstPlayerId = seat.id;
    this.phase = "TURN";
    this.currentId = seat.id;
    this.turn = { resourceDone: false, drawChoice: null, powerUsed: false, buildsLeft: 1 };
    this.armTimer(this.settings.turnSec || 60, () => this.onTimeout());
    this.emitAll();
    this.scheduleBotActions();
  }

  endRound() {
    this.phase = "ROUND_END";
    this.payMonument("HORLOGE", 3, (seat) => seat.roleId === this.fogRoleId);
    for (const seat of this.seats) seat.revealed = true;
    this.armTimer(ROUND_END_SEC, () => {
      if (this.firstToFinishId || this.round >= MAX_ROUNDS) this.endGame();
      else this.beginRound();
    });
    this.emitAll();
  }

  endGame() {
    this.clearTimers();
    this.timer = null;
    this.phase = "GAME_OVER";
    this.winnerId = rankSeats(this.seats, this.firstToFinishId)[0].id;
    this.emitAll();
    this.cbs.onGameOver(this.winnerId);
  }

  payMonument(power, amount, test) {
    const seat = this.seats.find((item) => hasMonument(item, power));
    if (!seat || !test(seat)) return;
    seat.coins += amount;
    const { name } = MONUMENTS.find((item) => item.power === power);
    this.note(`${name} : ${amount} pièce(s) pour ${seat.name}.`);
  }

  armTimer(totalSec, fn) {
    this.clearKind("timer");
    this.timer = { phaseEndsAt: this.now() + totalSec * 1000, totalSec };
    this.schedule(totalSec * 1000, fn, "timer");
  }

  onTimeout() {
    const id = this.currentId;
    if (this.phase === "DRAFT") {
      const roleId = this.draftPool[Math.floor(this.rng() * this.draftPool.length)];
      this.handleAction(id, "DRAFT_PICK", { roleId });
      return;
    }
    if (this.turn.drawChoice) this.handleAction(id, "KEEP_CARD", { cardId: this.turn.drawChoice[0].id });
    else if (!this.turn.resourceDone) this.handleAction(id, "TAKE_COINS", {});
    this.handleAction(id, "END_TURN", {});
  }

  // --- Actions ------------------------------------------------------------

  handleAction(playerId, actionType, payload) {
    const seat = this.seat(playerId);
    const data = payload || {};
    if (!seat || this.currentId !== playerId) throw new PlatformError("PHASE_MISMATCH");
    if (this.phase === "DRAFT" && actionType === "DRAFT_PICK") {
      this.pickRole(seat, data.roleId);
      return;
    }
    if (this.phase !== "TURN") throw new PlatformError("PHASE_MISMATCH");
    const turn = this.turn;
    if (Boolean(turn.drawChoice) !== (actionType === "KEEP_CARD")) throw new PlatformError("PHASE_MISMATCH");

    if (actionType === "TAKE_COINS") {
      if (turn.resourceDone) throw new PlatformError("PHASE_MISMATCH");
      turn.resourceDone = true;
      seat.coins += 2;
      this.note(`${seat.name} prend 2 pièces.`);
    } else if (actionType === "DRAW_CARDS") {
      if (turn.resourceDone || !this.cardsAvailable()) throw new PlatformError("PHASE_MISMATCH");
      const cards = this.draw(2);
      if (cards.length > 1) {
        turn.drawChoice = cards;
      } else {
        seat.hand.push(...cards);
        turn.resourceDone = true;
      }
      this.note(`${seat.name} pioche.`);
    } else if (actionType === "KEEP_CARD") {
      const kept = turn.drawChoice.find((card) => card.id === data.cardId);
      if (!kept) throw new PlatformError("INVALID_TARGET");
      seat.hand.push(kept);
      this.discard.push(...turn.drawChoice.filter((card) => card !== kept));
      turn.drawChoice = null;
      turn.resourceDone = true;
    } else if (actionType === "USE_POWER") {
      if (turn.powerUsed) throw new PlatformError("PHASE_MISMATCH");
      this.usePower(seat, data);
      turn.powerUsed = true;
    } else if (actionType === "BUILD") {
      this.build(seat, data.cardId);
    } else if (actionType === "END_TURN") {
      if (!turn.resourceDone) throw new PlatformError("PHASE_MISMATCH");
      this.callRole(roleById(seat.roleId).number + 1);
      return;
    } else {
      throw new PlatformError("PHASE_MISMATCH");
    }
    this.emitAll();
    this.scheduleBotActions();
  }

  pickRole(seat, roleId) {
    if (!this.draftPool.includes(roleId)) throw new PlatformError("INVALID_TARGET");
    this.draftPool = this.draftPool.filter((id) => id !== roleId);
    seat.roleId = roleId;
    this.nextDrafter();
  }

  build(seat, cardId) {
    if (!this.turn.resourceDone || this.turn.buildsLeft < 1) throw new PlatformError("PHASE_MISMATCH");
    const card = seat.hand.find((item) => item.id === cardId);
    if (!card) throw new PlatformError("INVALID_TARGET");
    if (seat.city.some((item) => item.name === card.name)) throw new PlatformError("ALREADY_BUILT");
    const cost = buildCost(card, seat);
    if (seat.coins < cost) throw new PlatformError("NOT_ENOUGH_COINS");
    seat.coins -= cost;
    seat.hand = seat.hand.filter((item) => item !== card);
    seat.city.push(card);
    this.turn.buildsLeft -= 1;
    this.note(`${seat.name} bâtit : ${card.name}.`);
    if (card.help) this.note(`${card.name} : ${card.help}`);
    if (!this.firstToFinishId && seat.city.length >= this.settings.targetBuildings) {
      this.firstToFinishId = seat.id;
      this.note(`${seat.name} a complété son quartier : dernière manche !`);
    }
  }

  /** Valide entièrement la cible avant toute modification. */
  usePower(seat, data) {
    const role = roleById(seat.roleId);
    if (role.power === "ROLE") {
      if (!this.roleTargets(role.id).includes(data.roleId)) throw new PlatformError("INVALID_TARGET");
      const label = roleById(data.roleId).label;
      if (role.id === "VEILLEUSE") {
        this.fogRoleId = data.roleId;
        this.note(`La brume recouvre : ${label}.`);
      } else {
        this.theftRoleId = data.roleId;
        this.note(`Le Flibustier guette : ${label}.`);
      }
    } else if (role.power === "CARDS") {
      const ids = Array.isArray(data.cardIds) ? [...new Set(data.cardIds)] : [];
      const cards = seat.hand.filter((card) => ids.includes(card.id));
      if (!cards.length || cards.length > 3 || cards.length !== ids.length) throw new PlatformError("INVALID_TARGET");
      seat.hand = seat.hand.filter((card) => !cards.includes(card));
      this.discard.push(...cards);
      seat.hand.push(...this.draw(cards.length + 1));
      this.note(`${seat.name} troque ${cards.length} carte(s).`);
    } else if (role.power === "INCOME") {
      const amount = roleIncome(role.id, seat.city);
      seat.coins += amount;
      this.note(`${seat.name} touche ${amount} pièce(s) de son quartier.`);
    } else if (role.power === "BUILDER") {
      seat.hand.push(...this.draw(1));
      this.turn.buildsLeft += 1;
      this.note(`${seat.name} ouvre un second chantier.`);
    } else {
      const victim = this.seat(data.playerId);
      const card = victim?.city.find((item) => item.id === data.cardId);
      if (!card || !canDestroy(seat, victim, card, this.settings.targetBuildings)) {
        throw new PlatformError("INVALID_TARGET");
      }
      seat.coins -= card.cost;
      victim.coins += hasMonument(victim, "FONTAINE") ? 3 : 1;
      victim.city = victim.city.filter((item) => item !== card);
      this.discard.push(card);
      this.note(`${seat.name} rase ${card.name} chez ${victim.name}.`);
    }
  }

  roleTargets(roleId) {
    const from = roleId === "VEILLEUSE" ? 2 : 3;
    return ROLES
      .filter((role) => role.number >= from && !this.faceUpRoles.includes(role.id) && role.id !== this.fogRoleId)
      .map((role) => role.id);
  }

  // --- Pioche et journal --------------------------------------------------

  cardsAvailable() {
    return this.deck.length + this.discard.length;
  }

  draw(count) {
    const cards = [];
    while (cards.length < count && this.cardsAvailable()) {
      if (!this.deck.length) {
        this.deck = shuffle(this.discard, () => this.rng());
        this.discard = [];
      }
      cards.push(this.deck.pop());
    }
    return cards;
  }

  note(text) {
    this.events = [...this.events, text].slice(-3);
  }

  // --- Bots ---------------------------------------------------------------

  scheduleBotActions() {
    this.clearKind("bot");
    const seat = this.seat(this.currentId);
    if (!seat?.isBot) return;
    const pick = pickAction(this.getPrivateState(seat.id), seat.botDifficulty || "NOVICE", () => this.rng());
    if (!pick) return;
    this.schedule(pick.delayMs, () => this.handleAction(seat.id, pick.actionType, pick.payload), "bot");
  }

  // --- Projections --------------------------------------------------------

  emitAll() {
    this.cbs.emitTvState();
    this.cbs.emitAllControllers();
  }

  getPublicState() {
    return {
      gameId: MANIFEST.gameId,
      phase: this.phase,
      round: this.round,
      maxRounds: MAX_ROUNDS,
      targetBuildings: this.settings.targetBuildings,
      roleGuide: ROLES.map(({ id, number, label, help }) => ({ id, number, label, help })),
      monumentGuide: MONUMENTS.map(({ name, help }) => ({ name, help })),
      faceUpRoles: this.faceUpRoles.slice(),
      calledRoleId: this.calledRoleId,
      fogRoleId: this.fogRoleId,
      theftRoleId: this.theftRoleId,
      currentId: this.currentId,
      firstPlayerId: this.firstPlayerId,
      firstToFinishId: this.firstToFinishId,
      winnerId: this.winnerId,
      deckLeft: this.deck.length,
      events: this.events.slice(),
      timer: this.timer,
      ranking: this.phase === "GAME_OVER" ? rankSeats(this.seats, this.firstToFinishId).map((seat) => seat.id) : null,
      players: this.seats.map((seat) => ({
        id: seat.id,
        name: seat.name,
        avatar: seat.avatar,
        isBot: seat.isBot,
        coins: seat.coins,
        handCount: seat.hand.length,
        city: seat.city.map((card) => ({ ...card })),
        roleId: seat.revealed ? seat.roleId : null,
        score: scoreSeat(seat, this.firstToFinishId)
      }))
    };
  }

  getPrivateState(playerId) {
    const state = this.getPublicState();
    const seat = this.seat(playerId);
    if (!seat) return state;
    const mine = this.currentId === playerId;
    state.me = playerId;
    state.myRoleId = seat.roleId;
    state.hand = seat.hand.map((card) => ({ ...card, price: buildCost(card, seat) }));
    state.draftChoices = mine && this.phase === "DRAFT"
      ? ROLES.filter((role) => this.draftPool.includes(role.id)).map((role) => role.id)
      : [];
    state.drawChoice = mine && this.turn?.drawChoice ? this.turn.drawChoice.map((card) => ({ ...card })) : null;
    state.actions = mine && this.phase === "TURN" ? this.actionsFor(seat) : null;
    return state;
  }

  actionsFor(seat) {
    const { resourceDone, drawChoice, powerUsed, buildsLeft } = this.turn;
    if (drawChoice) return { coins: false, draw: false, power: null, build: [], end: false, buildsLeft };
    return {
      coins: !resourceDone,
      draw: !resourceDone && this.cardsAvailable() > 0,
      power: powerUsed ? null : this.powerFor(seat),
      build: resourceDone && buildsLeft > 0
        ? seat.hand
          .filter((card) => buildCost(card, seat) <= seat.coins && !seat.city.some((item) => item.name === card.name))
          .map((card) => card.id)
        : [],
      end: resourceDone,
      buildsLeft
    };
  }

  /** Description du pouvoir utilisable, ou null s'il n'aurait aucun effet. */
  powerFor(seat) {
    const role = roleById(seat.roleId);
    if (role.power === "ROLE") {
      const roles = this.roleTargets(role.id);
      return roles.length ? { kind: "ROLE", roles } : null;
    }
    if (role.power === "CARDS") return seat.hand.length ? { kind: "CARDS", max: 3 } : null;
    if (role.power === "INCOME") {
      const amount = roleIncome(role.id, seat.city);
      return amount ? { kind: "INCOME", amount } : null;
    }
    if (role.power === "BUILDER") return { kind: "BUILDER" };
    const targets = this.seats.flatMap((victim) => victim.city
      .filter((card) => canDestroy(seat, victim, card, this.settings.targetBuildings))
      .map((card) => ({ playerId: victim.id, cardId: card.id })));
    return targets.length ? { kind: "DESTROY", targets } : null;
  }
}
