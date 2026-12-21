import { AVATARS, normalizeAvatar, normalizeName } from "./avatars.js";
import { catalogFor, getGameClass, getManifest } from "./catalog.js";
import {
  IN_GAME_EMPTY_MS,
  JANITOR_MS,
  clientIp,
  hostJoinBase,
  LOBBY_EMPTY_MS,
  MAX_PLAYERS,
  MAX_ROOMS,
  ROOM_MAX_AGE_MS,
  VIP_FAILOVER_MS,
  log
} from "./config.js";
import { PlatformError } from "./errors.js";
import { emitGame, emitPlatform, socketName } from "./broadcast.js";
import { pruneRateLimits, assertJoinAllowed, assertCreateAllowed } from "./rateLimit.js";
import { generateRoomCode, normalizeCode } from "./roomCode.js";

const BOT_NAMES = [
  "Léa", "Noah", "Inès", "Sacha", "Lina", "Milo", "Emma", "Hugo",
  "Jade", "Louis", "Chloé", "Adam", "Manon", "Raphaël", "Zoé", "Tom"
];

export class RoomManager {
  constructor(io, now = () => Date.now()) {
    this.io = io;
    this.now = now;
    this.rooms = new Map();
    this.playerIndex = new Map();
    this.displayIndex = new Map();
    this.janitor = null;
  }

  startJanitor() {
    this.janitor = setInterval(() => this.tick(), JANITOR_MS);
  }

  stopJanitor() {
    clearInterval(this.janitor);
  }

  socketRoom(room) {
    return socketName(room.roomCode);
  }

  roomFor(actor) {
    const code = actor.role === "DISPLAY"
      ? this.displayIndex.get(actor.id)
      : this.playerIndex.get(actor.id);
    return code ? this.rooms.get(code) || null : null;
  }

  playerByToken(room, token) {
    return room.players.find((player) => player.token === token) || null;
  }

  broadcast(room) {
    emitPlatform(this.io, room, this.serializePlatform(room));
    if ((room.status === "IN_GAME" || room.status === "POST_GAME") && room.game) {
      emitGame(this.io, room);
    }
  }

  serializePlatform(room) {
    return {
      roomCode: room.roomCode,
      joinBase: hostJoinBase(),
      displayMode: room.displayMode,
      status: room.status,
      activeGameId: room.activeGameId,
      vipPlayerId: room.vipPlayerId,
      displayConnected: Boolean(room.displaySocketId),
      catalog: catalogFor(room.displayMode),
      players: room.players.map((player) => ({
        id: player.id,
        name: player.name,
        avatar: player.avatar,
        isBot: player.isBot,
        botDifficulty: player.botDifficulty,
        connected: player.isBot ? true : player.connected,
        isVip: player.id === room.vipPlayerId,
        joinedAt: player.joinedAt
      })),
      gameSettings: room.gameSettings
    };
  }

  createRoom(displayId, socket, displayMode) {
    if (displayMode !== "DUAL_SCREEN" && displayMode !== "SINGLE_SCREEN") {
      throw new PlatformError("BAD_STATUS", "Mode d'écran inconnu.");
    }
    const existingCode = this.displayIndex.get(displayId);
    if (existingCode && this.rooms.has(existingCode)) {
      const room = this.rooms.get(existingCode);
      room.displaySocketId = socket.id;
      const solo = room.displayMode === "SINGLE_SCREEN"
        ? room.players.find((player) => !player.isBot)
        : null;
      if (solo) {
        solo.socketId = socket.id;
        solo.connected = true;
        solo.disconnectedAt = null;
      }
      socket.join(this.socketRoom(room));
      this.broadcast(room);
      return room;
    }
    assertCreateAllowed(clientIp(socket), this.now());
    if (this.rooms.size >= MAX_ROOMS) throw new PlatformError("ROOM_CAP");
    const roomCode = generateRoomCode(this.rooms);
    const now = this.now();
    const room = {
      roomCode,
      displayMode,
      status: "LOBBY",
      createdAt: now,
      displayId,
      displaySocketId: socket.id,
      vipPlayerId: null,
      activeGameId: null,
      gameSettings: {},
      players: [],
      game: null,
      lastHumanAt: now,
      botSeq: 1
    };
    this.rooms.set(roomCode, room);
    this.displayIndex.set(displayId, roomCode);
    if (displayMode === "SINGLE_SCREEN") {
      const soloId = crypto.randomUUID();
      room.players.push({
        id: soloId,
        token: null,
        name: "Vous",
        avatar: "fox",
        isBot: false,
        botDifficulty: null,
        connected: true,
        joinedAt: now,
        createdAt: now,
        socketId: socket.id,
        disconnectedAt: null
      });
      room.vipPlayerId = soloId;
    }
    socket.join(this.socketRoom(room));
    log("info", "room created", { roomCode });
    this.broadcast(room);
    return room;
  }

  reclaimDisplay(displayId, socket, roomCode) {
    const code = normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) throw new PlatformError("ROOM_NOT_FOUND");
    if (room.displayId !== displayId) throw new PlatformError("DISPLAY_MISMATCH");
    room.displaySocketId = socket.id;
    socket.join(this.socketRoom(room));
    this.displayIndex.set(displayId, room.roomCode);
    this.broadcast(room);
  }

  attach(socket) {
    const actor = socket.data.actor;
    if (actor.role === "DISPLAY") {
      const code = this.displayIndex.get(actor.id);
      const room = code ? this.rooms.get(code) : null;
      if (!room || room.displayId !== actor.id) return;
      room.displaySocketId = socket.id;
      const solo = room.displayMode === "SINGLE_SCREEN"
        ? room.players.find((player) => !player.isBot)
        : null;
      if (solo) {
        solo.socketId = socket.id;
        solo.connected = true;
        solo.disconnectedAt = null;
      }
      socket.join(this.socketRoom(room));
      this.broadcast(room);
      return;
    }
    const code = this.playerIndex.get(actor.id);
    const room = code ? this.rooms.get(code) : null;
    const player = room ? this.playerByToken(room, actor.id) : null;
    if (!room || !player) return;
    if (player.isBot) this.restoreHuman(room, player);
    player.socketId = socket.id;
    player.connected = true;
    player.disconnectedAt = null;
    socket.join(this.socketRoom(room));
    if (room.game) room.game.setConnected(player.id, true);
    if (!room.vipPlayerId) room.vipPlayerId = player.id;
    this.touchHumans(room);
    this.broadcast(room);
  }

  joinPlayer(token, socket, { roomCode, name, avatar }) {
    assertJoinAllowed(clientIp(socket), this.now());
    const cleanName = normalizeName(name);
    const cleanAvatar = normalizeAvatar(avatar);
    const code = normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) throw new PlatformError("ROOM_NOT_FOUND");
    if (room.displayMode === "SINGLE_SCREEN") {
      throw new PlatformError("BAD_STATUS", "Cette salle est en solo.");
    }

    const currentCode = this.playerIndex.get(token);
    if (currentCode && currentCode !== room.roomCode) {
      const other = this.rooms.get(currentCode);
      if (other?.status === "IN_GAME") throw new PlatformError("ALREADY_IN_GAME");
      if (other) {
        const leaving = this.playerByToken(other, token);
        if (leaving) this.removePlayer(other, leaving.id);
        this.broadcast(other);
      }
    }

    const existing = this.playerByToken(room, token);
    if (existing) {
      if (existing.isBot) this.restoreHuman(room, existing);
      if (room.status !== "IN_GAME") {
        existing.name = cleanName;
        existing.avatar = cleanAvatar;
        room.game?.syncProfile(existing.id, cleanName, cleanAvatar);
      }
      existing.socketId = socket.id;
      existing.connected = true;
      existing.disconnectedAt = null;
      socket.join(this.socketRoom(room));
      if (room.game) room.game.setConnected(existing.id, true);
      if (!room.vipPlayerId) room.vipPlayerId = existing.id;
      this.playerIndex.set(token, room.roomCode);
      this.touchHumans(room);
      this.broadcast(room);
      return;
    }

    if (room.status === "IN_GAME") {
      throw new PlatformError("BAD_STATUS", "La partie a déjà commencé.");
    }
    if (room.players.length >= this.capacity(room)) {
      const bot = this.newestBot(room);
      if (!bot || room.status === "POST_GAME") throw new PlatformError("ROOM_FULL");
      this.removePlayer(room, bot.id);
    }
    const now = this.now();
    const player = {
      id: crypto.randomUUID(),
      token,
      name: cleanName,
      avatar: cleanAvatar,
      isBot: false,
      botDifficulty: null,
      connected: true,
      joinedAt: now,
      createdAt: now,
      socketId: socket.id,
      disconnectedAt: null
    };
    room.players.push(player);
    this.playerIndex.set(token, room.roomCode);
    socket.join(this.socketRoom(room));
    if (!room.vipPlayerId) room.vipPlayerId = player.id;
    this.touchHumans(room);
    this.broadcast(room);
  }

  onDisconnect(socket) {
    const actor = socket.data.actor;
    if (!actor) return;
    if (actor.role === "DISPLAY") {
      const room = this.roomFor(actor);
      if (!room || room.displaySocketId !== socket.id) return;
      room.displaySocketId = null;
      if (room.displayMode === "SINGLE_SCREEN") {
        const human = room.players.find((player) => !player.isBot);
        if (human && human.socketId === socket.id) {
          human.connected = false;
          human.disconnectedAt = this.now();
        }
      }
      this.broadcast(room);
      return;
    }
    const room = this.roomFor(actor);
    const player = room ? this.playerByToken(room, actor.id) : null;
    if (!room || !player || player.socketId !== socket.id || player.isBot) return;
    player.connected = false;
    player.disconnectedAt = this.now();
    room.game?.setConnected(player.id, false);
    this.touchHumans(room);
    this.broadcast(room);
  }

  selectGame(actor, roomCode, gameId) {
    const room = this.requireActionRoom(actor, roomCode);
    this.assertVip(actor, room);
    if (room.status !== "LOBBY" && room.status !== "POST_GAME") {
      throw new PlatformError("BAD_STATUS");
    }
    const manifest = getManifest(gameId);
    if (!manifest) throw new PlatformError("UNKNOWN_GAME");
    if (!manifest.supportedDisplayModes.includes(room.displayMode)) {
      throw new PlatformError("GAME_INCOMPATIBLE");
    }
    room.game?.destroy();
    room.game = null;
    room.activeGameId = gameId;
    room.gameSettings = manifest.defaultSettings;
    room.status = "CONFIGURING";
    this.broadcast(room);
  }

  configure(actor, roomCode, settings) {
    const room = this.requireActionRoom(actor, roomCode);
    this.assertVip(actor, room);
    if (room.status !== "CONFIGURING" || !room.activeGameId) throw new PlatformError("BAD_STATUS");
    const Game = getGameClass(room.activeGameId);
    room.gameSettings = Game.sanitizeSettings(room.gameSettings, settings);
    this.broadcast(room);
  }

  startGame(actor, roomCode) {
    const room = this.requireActionRoom(actor, roomCode);
    this.assertVip(actor, room);
    if (room.status !== "CONFIGURING" || !room.activeGameId) throw new PlatformError("BAD_STATUS");
    const manifest = getManifest(room.activeGameId);
    const count = room.players.length;
    const humans = room.players.filter((player) => !player.isBot).length;
    if (count < manifest.players.min || count > manifest.players.max) {
      throw new PlatformError(
        "NOT_ENOUGH_PLAYERS",
        `Il faut entre ${manifest.players.min} et ${manifest.players.max} joueurs.`
      );
    }
    if (humans < manifest.players.minHumanPlayers) {
      throw new PlatformError(
        "NOT_ENOUGH_HUMANS",
        `Il faut au moins ${manifest.players.minHumanPlayers} humains.`
      );
    }
    if (!manifest.supportedDisplayModes.includes(room.displayMode)) {
      throw new PlatformError("GAME_INCOMPATIBLE");
    }
    const Game = getGameClass(room.activeGameId);
    Game.validateSettings(room.gameSettings, count);
    const callbacks = this.gameCallbacks(room);
    room.game = new Game(
      room.roomCode,
      room.players.map((player) => ({
        id: player.id,
        name: player.name,
        avatar: player.avatar,
        isBot: player.isBot,
        botDifficulty: player.botDifficulty,
        connected: player.connected
      })),
      structuredClone(room.gameSettings),
      callbacks
    );
    room.status = "IN_GAME";
    room.game.start();
    emitPlatform(this.io, room, this.serializePlatform(room));
  }

  gameCallbacks(room) {
    return {
      now: () => this.now(),
      clock: globalThis,
      emitTvState: () => {
        if (!room.displaySocketId || !room.game) return;
        this.io.sockets.sockets.get(room.displaySocketId)?.emit("game:tv_state", room.game.getPublicState());
      },
      emitControllerState: (publicId) => {
        const player = room.players.find((item) => item.id === publicId);
        if (!player?.socketId || player.isBot || !room.game) return;
        this.io.sockets.sockets.get(player.socketId)?.emit(
          "game:controller_state",
          room.game.getPrivateState(publicId)
        );
      },
      emitAllControllers: () => emitGame(this.io, room, { controllersOnly: true }),
      onGameOver: () => {
        room.status = "POST_GAME";
        emitPlatform(this.io, room, this.serializePlatform(room));
      }
    };
  }

  addBot(actor, roomCode, difficulty) {
    const room = this.requireActionRoom(actor, roomCode);
    this.assertVip(actor, room);
    if (room.status !== "LOBBY" && room.status !== "CONFIGURING") throw new PlatformError("BAD_STATUS");
    const allowed = room.activeGameId
      ? getManifest(room.activeGameId).botDifficulties
      : ["NOVICE", "TACTICAL"];
    if (room.activeGameId && !getManifest(room.activeGameId).players.allowBots) {
      throw new PlatformError("BAD_STATUS", "Ce jeu n'accepte pas les bots.");
    }
    if (!allowed.includes(difficulty)) throw new PlatformError("INVALID_DIFFICULTY");
    if (room.players.length >= this.capacity(room)) throw new PlatformError("ROOM_FULL");
    const used = new Set(room.players.map((player) => player.name));
    const label = BOT_NAMES.find((botName) => !used.has(`Bot ${botName}`)) || `Bot ${room.botSeq}`;
    const now = this.now();
    room.players.push({
      id: `bot-${room.botSeq}`,
      token: null,
      name: `Bot ${label}`,
      avatar: AVATARS[(room.botSeq - 1) % AVATARS.length],
      isBot: true,
      botDifficulty: difficulty,
      connected: true,
      joinedAt: now,
      createdAt: now,
      socketId: null,
      disconnectedAt: null
    });
    room.botSeq += 1;
    this.broadcast(room);
  }

  updateBot(actor, roomCode, botId, difficulty) {
    const room = this.requireActionRoom(actor, roomCode);
    this.assertVip(actor, room);
    if (room.status !== "LOBBY" && room.status !== "CONFIGURING") throw new PlatformError("BAD_STATUS");
    const bot = room.players.find((player) => player.id === botId && player.isBot);
    if (!bot) throw new PlatformError("INVALID_TARGET");
    const allowed = room.activeGameId
      ? getManifest(room.activeGameId).botDifficulties
      : ["NOVICE", "TACTICAL"];
    if (!allowed.includes(difficulty)) throw new PlatformError("INVALID_DIFFICULTY");
    bot.botDifficulty = difficulty;
    this.broadcast(room);
  }

  removeBot(actor, roomCode, botId) {
    const room = this.requireActionRoom(actor, roomCode);
    this.assertVip(actor, room);
    if (room.status !== "LOBBY" && room.status !== "CONFIGURING") throw new PlatformError("BAD_STATUS");
    const bot = room.players.find((player) => player.id === botId && player.isBot);
    if (!bot) throw new PlatformError("INVALID_TARGET");
    this.removePlayer(room, bot.id);
    this.broadcast(room);
  }

  convertToBot(actor, roomCode, targetId) {
    const room = this.requireActionRoom(actor, roomCode);
    this.assertVip(actor, room);
    if (room.status !== "IN_GAME" || !room.game) throw new PlatformError("BAD_STATUS");
    const target = room.players.find((player) => player.id === targetId);
    if (!target || target.isBot) throw new PlatformError("INVALID_TARGET");
    const humans = room.players.filter((player) => !player.isBot);
    if (humans.length <= 1) throw new PlatformError("LAST_HUMAN");
    if (target.connected || !target.disconnectedAt || this.now() - target.disconnectedAt < VIP_FAILOVER_MS) {
      throw new PlatformError("TARGET_NOT_DISCONNECTABLE");
    }
    target.isBot = true;
    target.botDifficulty = "TACTICAL";
    target.connected = true;
    target.disconnectedAt = null;
    if (room.vipPlayerId === target.id) {
      const next = humans
        .filter((player) => player.id !== target.id && player.connected)
        .sort((a, b) => a.joinedAt - b.joinedAt)[0];
      room.vipPlayerId = next?.id || null;
    }
    room.game.convertSeatToBot(target.id);
    this.touchHumans(room);
    this.broadcast(room);
  }

  closeRoom(actor) {
    if (actor.role !== "DISPLAY") throw new PlatformError("FORBIDDEN_ROLE");
    const room = this.roomFor(actor);
    if (!room) throw new PlatformError("ROOM_NOT_FOUND");
    this.destroyRoom(room.roomCode, "closed");
  }

  returnLobby(actor, roomCode) {
    const room = this.requireActionRoom(actor, roomCode);
    this.assertVip(actor, room);
    room.game?.destroy();
    room.game = null;
    room.activeGameId = null;
    room.gameSettings = {};
    room.status = "LOBBY";
    this.broadcast(room);
  }

  handleGameAction(actor, roomCode, actionType, payload) {
    const room = this.requireActionRoom(actor, roomCode);
    if (room.status !== "IN_GAME" || !room.game) throw new PlatformError("BAD_STATUS");
    let publicId = null;
    if (actor.role === "DISPLAY") {
      if (room.displayMode !== "SINGLE_SCREEN") throw new PlatformError("FORBIDDEN_ROLE");
      const human = room.players.find((player) => !player.isBot);
      if (!human) throw new PlatformError("FORBIDDEN_ROLE");
      publicId = human.id;
    } else if (actor.role === "PLAYER") {
      publicId = this.playerByToken(room, actor.id)?.id || null;
    }
    if (!publicId) throw new PlatformError("FORBIDDEN_ROLE");
    room.game.handleAction(publicId, actionType, payload || {});
  }

  restoreHuman(room, player) {
    player.isBot = false;
    player.botDifficulty = null;
    player.connected = true;
    player.disconnectedAt = null;
    room.game?.restoreHuman(player.id);
  }

  removePlayer(room, playerId) {
    const index = room.players.findIndex((player) => player.id === playerId);
    if (index < 0) return;
    const [removed] = room.players.splice(index, 1);
    if (removed.token) this.playerIndex.delete(removed.token);
    if (removed.socketId) {
      this.io.sockets.sockets.get(removed.socketId)?.leave(this.socketRoom(room));
    }
    if (room.vipPlayerId === playerId) {
      const next = room.players
        .filter((player) => !player.isBot && player.connected)
        .sort((a, b) => a.joinedAt - b.joinedAt)[0];
      room.vipPlayerId = next?.id || null;
    }
  }

  requireActionRoom(actor, roomCode) {
    const room = this.roomFor(actor);
    if (!room) throw new PlatformError("ROOM_NOT_FOUND");
    if (normalizeCode(roomCode) !== room.roomCode) throw new PlatformError("ROOM_MISMATCH");
    return room;
  }

  assertVip(actor, room) {
    if (actor.role === "DISPLAY" && room.displayMode === "SINGLE_SCREEN" && room.displayId === actor.id) return;
    if (actor.role === "PLAYER") {
      const me = this.playerByToken(room, actor.id);
      if (me && me.id === room.vipPlayerId) return;
    }
    throw new PlatformError("NOT_VIP");
  }

  capacity(room) {
    if (!room.activeGameId) return MAX_PLAYERS;
    return getManifest(room.activeGameId)?.players.max || MAX_PLAYERS;
  }

  newestBot(room) {
    return room.players
      .filter((player) => player.isBot)
      .sort((a, b) => b.createdAt - a.createdAt)[0] || null;
  }

  touchHumans(room) {
    if (room.players.some((player) => !player.isBot && player.connected)) {
      room.lastHumanAt = this.now();
    }
  }

  tick() {
    const now = this.now();
    pruneRateLimits(now);
    for (const room of [...this.rooms.values()]) {
      if (!this.rooms.has(room.roomCode)) continue;
      if (this.expire(room, now)) continue;
      if (this.failoverVip(room, now)) this.broadcast(room);
    }
  }

  failoverVip(room, now) {
    const vip = room.players.find((player) => player.id === room.vipPlayerId);
    const candidates = room.players
      .filter((player) => !player.isBot && player.connected)
      .sort((a, b) => a.joinedAt - b.joinedAt);
    const vipGone = !vip || (!vip.connected && vip.disconnectedAt && now - vip.disconnectedAt >= VIP_FAILOVER_MS);
    if (!vipGone) return false;
    const next = candidates[0];
    if (!next || next.id === room.vipPlayerId) return false;
    room.vipPlayerId = next.id;
    return true;
  }

  expire(room, now) {
    if (room.players.some((player) => !player.isBot && player.connected)) {
      room.lastHumanAt = now;
    }
    const idle = now - room.lastHumanAt;
    const tooOld = now - room.createdAt >= ROOM_MAX_AGE_MS;
    const emptyLobby = (room.status === "LOBBY" || room.status === "CONFIGURING")
      && !room.players.some((player) => !player.isBot && player.connected)
      && idle >= LOBBY_EMPTY_MS;
    const emptyGame = room.status === "IN_GAME"
      && !room.players.some((player) => !player.isBot && player.connected)
      && idle >= IN_GAME_EMPTY_MS;
    if (tooOld || emptyLobby || emptyGame) {
      this.destroyRoom(room.roomCode, tooOld ? "max-age" : "empty");
      return true;
    }
    return false;
  }

  destroyRoom(roomCode, reason) {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    room.game?.destroy();
    this.io.to(this.socketRoom(room)).emit("platform:error", {
      code: "ROOM_NOT_FOUND",
      message: "La salle a été fermée."
    });
    for (const player of room.players) {
      if (player.token) this.playerIndex.delete(player.token);
    }
    this.displayIndex.delete(room.displayId);
    this.rooms.delete(room.roomCode);
    for (const socket of this.io.sockets.sockets.values()) {
      socket.leave(this.socketRoom(room));
    }
    log("info", "room destroyed", { roomCode, code: reason });
  }
}
