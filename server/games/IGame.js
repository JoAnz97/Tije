/**
 * Contrat d'un module de jeu. Le module ne parle jamais aux sockets :
 * il appelle uniquement emitCallbacks.
 */
export class IGame {
  /**
   * @param {string} roomCode
   * @param {Array<object>} players
   * @param {object} settings
   * @param {{
   *   emitTvState: () => void,
   *   emitControllerState: (playerId: string) => void,
   *   emitAllControllers: () => void,
   *   onGameOver: (winner: string|null) => void,
   *   now?: () => number,
   *   rng?: () => number,
   *   clock?: { now?: () => number, setTimeout: Function, clearTimeout: Function }
   * }} emitCallbacks
   */
  constructor(roomCode, players, settings, emitCallbacks) {
    this.roomCode = roomCode;
    this.settings = settings;
    this.cbs = emitCallbacks;
    this.timers = new Set();
    this.dead = false;
  }

  get clock() {
    return this.cbs.clock || globalThis;
  }

  now() {
    if (typeof this.cbs.now === "function") return this.cbs.now();
    return Date.now();
  }

  rng() {
    return typeof this.cbs.rng === "function" ? this.cbs.rng() : Math.random();
  }

  schedule(ms, fn, kind = "bot") {
    const entry = { kind, handle: null };
    const wrapped = () => {
      this.timers.delete(entry);
      if (this.dead) return;
      fn();
    };
    entry.handle = this.clock.setTimeout(wrapped, ms);
    this.timers.add(entry);
    return entry;
  }

  clearKind(kind) {
    for (const entry of [...this.timers]) {
      if (entry.kind !== kind) continue;
      this.clock.clearTimeout(entry.handle);
      this.timers.delete(entry);
    }
  }

  clearTimers() {
    for (const entry of this.timers) this.clock.clearTimeout(entry.handle);
    this.timers.clear();
  }

  destroy() {
    this.dead = true;
    this.clearTimers();
  }

  start() {}

  handleAction() {}

  scheduleBotActions() {}

  getPublicState() {
    return {};
  }

  getPrivateState() {
    return {};
  }
}
