import { PlatformError } from "../../errors.js";
import { IGame } from "../IGame.js";
import { pickAction } from "./bots.js";
import { buildDeck, shuffle } from "./deck.js";
import { hasSeptaine, rowScore } from "./score.js";

const MANIFEST = {
  gameId: "TI_SET",
  title: "Ti-Sèt",
  tagline: "Tirer ou rester. Sept nombres uniques, et la manche s'arrête.",
  supportedDisplayModes: ["DUAL_SCREEN", "SINGLE_SCREEN"],
  players: { min: 3, max: 8, allowBots: true, minHumanPlayers: 1 },
  botDifficulties: ["NOVICE", "TACTICAL"],
  defaultSettings: { targetScore: 200, decisionSec: 15 }
};

export class TiSet extends IGame {
  static getManifest() {
    return structuredClone(MANIFEST);
  }

  static sanitizeSettings(current, patch) {
    const next = structuredClone(current);
    if (!patch || typeof patch !== "object") return next;
    if ("targetScore" in patch) {
      const value = Number(patch.targetScore);
      if (Number.isFinite(value)) next.targetScore = Math.min(300, Math.max(100, Math.round(value / 50) * 50));
    }
    if ("decisionSec" in patch) {
      const value = Number(patch.decisionSec);
      if (Number.isFinite(value)) next.decisionSec = Math.min(30, Math.max(8, Math.round(value)));
    }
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
      status: "ACTIVE",
      score: 0,
      numbers: [],
      mods: [],
      actions: [],
      sursis: false
    }));
    this.dealerIndex = 0;
    this.round = 0;
    this.phase = "DEAL";
    this.waiting = null;
    this.currentId = null;
    this.pendingAction = null;
    this.flow = "DEAL";
    this.dealQueue = [];
    this.triple = null;
    this.nested = [];
    this.winnerId = null;
    this.phaseEndsAt = 0;
    this.flash = null;
    this.deck = Array.isArray(this.cbs.deck) ? this.cbs.deck.slice() : [];
    this.discard = [];
  }

  start() {
    if (!this.deck.length) this.deck = shuffle(buildDeck(), () => this.rng());
    this.dealerIndex = Math.floor(this.rng() * this.seats.length);
    this.beginRound();
  }

  setConnected(playerId, connected) {
    const seat = this.seat(playerId);
    if (seat) seat.connected = connected;
  }

  syncProfile(playerId, name, avatar) {
    const seat = this.seat(playerId);
    if (!seat) return;
    seat.name = name;
    seat.avatar = avatar;
  }

  convertSeatToBot(playerId) {
    const seat = this.seat(playerId);
    if (seat) seat.isBot = true;
    this.rescheduleBots();
  }

  restoreHuman(playerId) {
    const seat = this.seat(playerId);
    if (!seat) return;
    seat.isBot = false;
    seat.botDifficulty = null;
    this.rescheduleBots();
  }

  rescheduleBots() {
    this.clearKind("bot");
    this.scheduleBotActions();
  }

  seat(id) {
    return this.seats.find((item) => item.id === id) || null;
  }

  actives() {
    return this.seats.filter((seat) => seat.status === "ACTIVE");
  }

  beginRound() {
    this.round += 1;
    this.waiting = null;
    this.pendingAction = null;
    this.triple = null;
    this.nested = [];
    this.flash = null;
    this.winnerId = null;
    for (const seat of this.seats) {
      this.discard.push(...seat.numbers, ...seat.mods, ...seat.actions);
      seat.numbers = [];
      seat.mods = [];
      seat.actions = [];
      seat.sursis = false;
      seat.status = "ACTIVE";
    }
    const order = [];
    for (let index = 1; index <= this.seats.length; index += 1) {
      order.push(this.seats[(this.dealerIndex + index) % this.seats.length].id);
    }
    this.dealQueue = order;
    this.flow = "DEAL";
    this.phase = "DEAL";
    this.advance();
  }

  draw() {
    if (!this.deck.length) {
      this.deck = shuffle(this.discard, () => this.rng());
      this.discard = [];
    }
    const card = this.deck.pop();
    if (!card) return null;
    return { id: card.id, kind: card.kind, value: card.value };
  }

  advance() {
    if (this.winnerId || this.waiting) return;
    if (this.checkCut()) return;
    if (this.triple) {
      this.continueTriple();
      return;
    }
    if (this.nested.length) {
      const next = this.nested.shift();
      this.askTarget(next.chooserId, next.actionType, next.card);
      return;
    }
    if (this.flow === "DEAL") {
      if (this.dealQueue.length) {
        this.giveCard(this.dealQueue.shift(), "DEAL");
        return;
      }
      this.flow = "PLAY";
      this.turnIndex = 1;
      this.nextDecision();
      return;
    }
    this.nextDecision();
  }

  checkCut() {
    const seven = this.seats.find((seat) => hasSeptaine(seat));
    if (seven || this.actives().length === 0) {
      this.endRound(seven?.id || null);
      return true;
    }
    return false;
  }

  giveCard(playerId, source) {
    const seat = this.seat(playerId);
    const card = this.draw();
    if (!seat || !card) {
      this.advance();
      return;
    }
    this.source = source;
    const saved = this.applyCard(seat, card);
    if (saved === "SURSIS_SAVE") {
      this.flash = { type: "SURSIS", playerId: seat.id, name: seat.name };
      this.waiting = "DECISION";
      this.phase = "DECISION";
      this.currentId = seat.id;
      this.armTimer();
      this.emitAll();
      this.scheduleBotActions();
      return;
    }
    if (!this.waiting && !this.winnerId) this.advance();
  }

  applyCard(seat, card) {
    if (card.kind === "NUMBER") {
      if (seat.numbers.some((item) => item.value === card.value)) {
        if (seat.sursis) {
          seat.sursis = false;
          const kept = seat.actions.find((item) => item.value === "SURSIS");
          seat.actions = seat.actions.filter((item) => item.value !== "SURSIS");
          this.discard.push(card);
          if (kept) this.discard.push(kept);
          return "SURSIS_SAVE";
        }
        seat.numbers.push({ ...card, out: true });
        seat.status = "BUST";
        return;
      }
      seat.numbers.push(card);
      return;
    }
    if (card.kind === "MOD") {
      seat.mods.push(card);
      return;
    }
    if (card.value === "SURSIS") {
      if (!seat.sursis) {
        seat.sursis = true;
        seat.actions.push(card);
        return;
      }
      this.askTarget(seat.id, "SURSIS", card);
      return;
    }
    this.askTarget(seat.id, card.value, card);
  }

  actionTargets(chooserId, actionType) {
    const live = this.actives();
    if (actionType === "SURSIS") {
      return live.filter((seat) => seat.id !== chooserId && !seat.sursis);
    }
    return live;
  }

  takeActionCard(chooserId, card) {
    const chooser = this.seat(chooserId);
    if (!chooser || !card) return;
    chooser.actions = chooser.actions.filter((item) => item.id !== card.id);
  }

  askTarget(chooserId, actionType, card) {
    const chooser = this.seat(chooserId);
    if (chooser && card && !chooser.actions.some((item) => item.id === card.id)) {
      chooser.actions.push(card);
    }
    const live = this.actionTargets(chooserId, actionType);
    if (!live.length) {
      this.takeActionCard(chooserId, card);
      if (card) this.discard.push(card);
      return;
    }
    this.emitAll();
    if (live.length === 1) {
      this.resolveTarget(chooserId, actionType, live[0].id, card);
      return;
    }
    this.waiting = "TARGET";
    this.phase = "ACTION_TARGET";
    this.currentId = chooserId;
    this.pendingAction = { chooserId, actionType, card };
    this.armTimer();
    this.emitAll();
    this.scheduleBotActions();
  }

  resolveTarget(chooserId, actionType, targetId, card) {
    this.waiting = null;
    const pendingCard = card || this.pendingAction?.card;
    this.pendingAction = null;
    this.clearKind("timer");
    this.clearKind("bot");
    const target = this.seat(targetId);
    if (!target || target.status !== "ACTIVE") throw new PlatformError("INVALID_TARGET");
    this.takeActionCard(chooserId, pendingCard);
    if (actionType === "GEL") {
      target.status = "FROZEN";
      if (pendingCard && !target.actions.some((item) => item.id === pendingCard.id)) {
        target.actions.push(pendingCard);
      }
    } else if (actionType === "TRIPLE") {
      if (pendingCard) this.discard.push(pendingCard);
      this.triple = { targetId, left: 3, nested: [] };
    } else if (actionType === "SURSIS") {
      if (target.sursis) throw new PlatformError("INVALID_TARGET");
      target.sursis = true;
      if (pendingCard && !target.actions.some((item) => item.id === pendingCard.id)) {
        target.actions.push(pendingCard);
      }
    }
    if (!this.waiting) this.advance();
  }

  continueTriple() {
    const job = this.triple;
    const target = this.seat(job.targetId);
    const stopped = !target || target.status === "BUST" || hasSeptaine(target);
    if (stopped || job.left <= 0) {
      if (stopped) {
        for (const item of job.nested) {
          if (item.card) this.discard.push(item.card);
        }
      } else {
        this.nested = [...job.nested, ...this.nested];
      }
      this.triple = null;
      this.advance();
      return;
    }
    job.left -= 1;
    const card = this.draw();
    if (!card) {
      this.triple = null;
      this.advance();
      return;
    }
    if (card.kind === "ACTION" && (card.value === "GEL" || card.value === "TRIPLE")) {
      job.nested.push({ chooserId: target.id, actionType: card.value, card });
      this.advance();
      return;
    }
    this.applyCard(target, card);
    if (this.waiting) return;
    this.advance();
  }

  nextDecision() {
    const live = this.actives();
    if (!live.length) {
      this.endRound(null);
      return;
    }
    if (this.turnIndex === undefined) this.turnIndex = 0;
    for (let step = 0; step < this.seats.length; step += 1) {
      const seat = this.seats[(this.dealerIndex + this.turnIndex) % this.seats.length];
      this.turnIndex += 1;
      if (seat.status !== "ACTIVE") continue;
      this.waiting = "DECISION";
      this.phase = "DECISION";
      this.currentId = seat.id;
      this.armTimer();
      this.emitAll();
      this.scheduleBotActions();
      return;
    }
    this.endRound(null);
  }

  armTimer() {
    this.clearKind("timer");
    const totalSec = this.settings.decisionSec || 15;
    this.phaseEndsAt = this.now() + totalSec * 1000;
    this.schedule(totalSec * 1000, () => this.onTimeout(), "timer");
  }

  onTimeout() {
    if (this.waiting === "DECISION") {
      const seat = this.seat(this.currentId);
      this.handleAction(this.currentId, seat && this.hasCards(seat) ? "STAY" : "HIT", {});
      return;
    }
    if (this.waiting === "TARGET" && this.pendingAction) {
      const options = this.actionTargets(this.pendingAction.chooserId, this.pendingAction.actionType);
      const self = this.seat(this.pendingAction.chooserId);
      const pick = options.find((seat) => seat.id === self?.id) || options[0];
      if (pick) this.handleAction(this.pendingAction.chooserId, "PICK_TARGET", { targetId: pick.id });
    }
  }

  handleAction(playerId, actionType, payload) {
    if (this.winnerId) throw new PlatformError("PHASE_MISMATCH");
    if (actionType === "HIT" || actionType === "STAY") {
      if (this.waiting !== "DECISION" || this.currentId !== playerId) throw new PlatformError("PHASE_MISMATCH");
      const seat = this.seat(playerId);
      if (!seat || seat.status !== "ACTIVE") throw new PlatformError("PHASE_MISMATCH");
      if (actionType === "STAY" && !this.hasCards(seat)) throw new PlatformError("PHASE_MISMATCH");
      this.waiting = null;
      this.clearKind("timer");
      this.clearKind("bot");
      if (actionType === "STAY") {
        seat.status = "STAYED";
        this.advance();
        return;
      }
      this.giveCard(playerId, "PLAY");
      return;
    }
    if (actionType === "PICK_TARGET") {
      if (this.waiting !== "TARGET" || this.pendingAction?.chooserId !== playerId) {
        throw new PlatformError("PHASE_MISMATCH");
      }
      const targetId = payload?.targetId;
      const target = this.seat(targetId);
      if (!target || target.status !== "ACTIVE") throw new PlatformError("INVALID_TARGET");
      if (this.pendingAction.actionType === "SURSIS" && (target.sursis || target.id === playerId)) {
        throw new PlatformError("INVALID_TARGET");
      }
      this.resolveTarget(playerId, this.pendingAction.actionType, targetId, this.pendingAction.card);
      return;
    }
    throw new PlatformError("PHASE_MISMATCH");
  }

  endRound(septaineId) {
    this.clearTimers();
    this.waiting = null;
    this.triple = null;
    this.nested = [];
    for (const seat of this.seats) {
      if (seat.status !== "BUST") seat.score += rowScore(seat);
    }
    const goal = this.settings.targetScore || 200;
    const reached = this.seats.filter((seat) => seat.score >= goal);
    if (reached.length) {
      const top = Math.max(...this.seats.map((seat) => seat.score));
      const leaders = this.seats.filter((seat) => seat.score === top);
      if (leaders.length === 1) {
        this.winnerId = leaders[0].id;
        this.phase = "GAME_OVER";
        this.currentId = null;
        this.emitAll();
        this.cbs.onGameOver(this.winnerId);
        return;
      }
    }
    this.dealerIndex = (this.dealerIndex + 1) % this.seats.length;
    this.phase = "ROUND_SCORE";
    this.phaseEndsAt = this.now() + 4000;
    this.emitAll();
    this.schedule(4000, () => this.beginRound(), "timer");
    void septaineId;
  }

  scheduleBotActions() {
    this.clearKind("bot");
    if (!this.waiting || !this.currentId) return;
    const seat = this.seat(this.currentId);
    if (!seat?.isBot) return;
    const view = this.botView(seat.id);
    const pick = pickAction(view, seat.botDifficulty || "NOVICE", () => this.rng());
    if (!pick) return;
    this.schedule(pick.delayMs, () => {
      try {
        this.handleAction(seat.id, pick.actionType, pick.payload);
      } catch {
        return;
      }
    }, "bot");
  }

  botView(playerId) {
    const seat = this.seat(playerId);
    const remaining = this.deck;
    const copies = seat.numbers.reduce((total, card) => (
      total + remaining.filter((item) => item.kind === "NUMBER" && item.value === card.value).length
    ), 0);
    return {
      me: playerId,
      uiMode: this.uiMode(playerId),
      pendingAction: this.pendingAction?.actionType || null,
      myNumbers: seat.numbers.length,
      bustRisk: remaining.length ? copies / remaining.length : 0,
      targets: this.actionTargets(playerId, this.pendingAction?.actionType).map((item) => ({
        id: item.id,
        roundScore: rowScore(item)
      }))
    };
  }

  uiMode(playerId) {
    if (this.waiting === "DECISION" && this.currentId === playerId) return "HIT_STAY";
    if (this.waiting === "TARGET" && this.pendingAction?.chooserId === playerId) return "PICK_TARGET";
    if (this.phase === "GAME_OVER") return "GAME_OVER";
    return "WAIT";
  }

  emitAll() {
    this.cbs.emitTvState();
    this.cbs.emitAllControllers();
  }

  snapshot() {
    return {
      gameId: "TI_SET",
      phase: this.phase,
      round: this.round,
      dealerId: this.seats[this.dealerIndex]?.id || null,
      currentId: this.currentId,
      deckLeft: this.deck.length,
      waiting: this.waiting,
      pendingAction: this.pendingAction,
      flash: this.flash,
      winnerId: this.winnerId,
      winnerName: this.seat(this.winnerId)?.name || null,
      targetScore: this.settings.targetScore || 200,
      timer: this.waiting ? { phaseEndsAt: this.phaseEndsAt, totalSec: this.settings.decisionSec || 15 } : null,
      players: this.seats.map((seat) => ({
        id: seat.id,
        name: seat.name,
        avatar: seat.avatar,
        isBot: seat.isBot,
        status: seat.status,
        score: seat.score,
        roundScore: rowScore(seat),
        numbers: seat.numbers.map((card) => ({
          id: card.id,
          value: card.value,
          out: seat.status === "BUST" && Boolean(card.out)
        })),
        mods: seat.mods.map((card) => ({ id: card.id, value: card.value })),
        actions: seat.actions.map((card) => ({ id: card.id, value: card.value })),
        sursis: seat.sursis
      }))
    };
  }

  getPublicState() {
    return this.snapshot();
  }

  getPrivateState(playerId) {
    const state = this.snapshot();
    state.me = playerId;
    state.uiMode = this.uiMode(playerId);
    state.canStay = this.hasCards(this.seat(playerId) || { numbers: [], mods: [], actions: [] });
    if (state.uiMode === "PICK_TARGET") {
      state.targets = this.actionTargets(playerId, this.pendingAction?.actionType).map((seat) => ({
        id: seat.id,
        name: seat.name,
        avatar: seat.avatar
      }));
    }
    return state;
  }

  hasCards(seat) {
    return Boolean(seat.numbers.length || seat.mods.length || seat.actions.length);
  }
}
