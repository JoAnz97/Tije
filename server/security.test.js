import assert from "node:assert/strict";
import { test } from "node:test";
import { authMiddleware } from "./auth.js";
import {
  CREATE_LIMIT,
  EVENT_LIMIT,
  JOIN_LIMIT,
  MAX_ROOMS,
  allowedSocketOrigin,
  clientIp
} from "./config.js";
import { PlatformError } from "./errors.js";
import { RoomManager } from "./RoomManager.js";
import {
  assertCreateAllowed,
  assertEventAllowed,
  assertJoinAllowed,
  resetRateLimits
} from "./rateLimit.js";

function uuid() {
  return crypto.randomUUID();
}

function fakeIo() {
  const sockets = new Map();
  return {
    sockets: { sockets },
    to() {
      return { emit() {} };
    }
  };
}

function fakeSocket(role, id, ip = "203.0.113.10") {
  const socket = {
    id: uuid(),
    handshake: { address: ip, headers: {} },
    data: { actor: { role, id } },
    join() {},
    leave() {},
    emit() {}
  };
  return socket;
}

function register(io, socket) {
  io.sockets.sockets.set(socket.id, socket);
}

function manager() {
  return new RoomManager(fakeIo());
}

function openRoom(mgr, displayMode = "DUAL_SCREEN") {
  const displayId = uuid();
  const socket = fakeSocket("DISPLAY", displayId);
  register(mgr.io, socket);
  const room = mgr.createRoom(displayId, socket, displayMode);
  return { displayId, socket, room };
}

function join(mgr, room, token = uuid(), name = "Ada") {
  const socket = fakeSocket("PLAYER", token);
  register(mgr.io, socket);
  mgr.joinPlayer(token, socket, { roomCode: room.roomCode, name, avatar: "fox" });
  const player = mgr.playerByToken(room, token);
  return { token, socket, player };
}

test("auth refuse un id qui n'est pas un UUID", () => {
  let err = null;
  authMiddleware({ handshake: { auth: { role: "PLAYER", playerId: "bot-1" } }, data: {} }, (error) => {
    err = error;
  });
  assert.equal(err?.message, "unauthorized");
});

test("auth accepte un UUID v4 joueur", () => {
  const socket = { handshake: { auth: { role: "PLAYER", playerId: uuid() } }, data: {} };
  let err = "pending";
  authMiddleware(socket, (error) => {
    err = error;
  });
  assert.equal(err, undefined);
  assert.equal(socket.data.actor.role, "PLAYER");
});

test("le jeton n'est pas dans le DTO ; un publicId ne vole pas le siège", () => {
  resetRateLimits();
  const mgr = manager();
  const { room } = openRoom(mgr);
  const alice = join(mgr, room, uuid(), "Alice");
  const dto = mgr.serializePlatform(room);
  assert.equal(dto.players.length, 1);
  assert.equal(dto.players[0].id, alice.player.id);
  assert.equal(dto.players[0].token, undefined);
  assert.notEqual(dto.players[0].id, alice.token);

  const thief = join(mgr, room, alice.player.id, "Voleur");
  assert.notEqual(thief.player.id, alice.player.id);
  assert.equal(room.players.length, 2);
  assert.equal(mgr.playerByToken(room, alice.token).name, "Alice");
  assert.equal(mgr.playerByToken(room, alice.player.id)?.name, "Voleur");
});

test("reconnecter avec le jeton retrouve le même siège public", () => {
  resetRateLimits();
  const mgr = manager();
  const { room } = openRoom(mgr);
  const token = uuid();
  const first = join(mgr, room, token, "Ada");
  const publicId = first.player.id;
  const again = join(mgr, room, token, "Ada");
  assert.equal(again.player.id, publicId);
  assert.equal(room.players.length, 1);
});

test("DISPLAY dual-screen ne peut pas choisir le jeu ni revenir au salon", () => {
  resetRateLimits();
  const mgr = manager();
  const { displayId, room } = openRoom(mgr);
  const vip = join(mgr, room, uuid(), "Vip");
  mgr.selectGame({ role: "PLAYER", id: vip.token }, room.roomCode, "TI_SET");
  assert.equal(room.status, "CONFIGURING");
  assert.throws(
    () => mgr.selectGame({ role: "DISPLAY", id: displayId }, room.roomCode, "PLEINE_LUNE"),
    (error) => error instanceof PlatformError && error.code === "NOT_VIP"
  );
  assert.throws(
    () => mgr.returnLobby({ role: "DISPLAY", id: displayId }, room.roomCode),
    (error) => error instanceof PlatformError && error.code === "NOT_VIP"
  );
  mgr.returnLobby({ role: "PLAYER", id: vip.token }, room.roomCode);
  assert.equal(room.status, "LOBBY");
});

test("DISPLAY solo reste VIP", () => {
  resetRateLimits();
  const mgr = manager();
  const { displayId, room } = openRoom(mgr, "SINGLE_SCREEN");
  mgr.selectGame({ role: "DISPLAY", id: displayId }, room.roomCode, "TI_SET");
  assert.equal(room.status, "CONFIGURING");
  assert.equal(room.activeGameId, "TI_SET");
});

test("plafond de salles", () => {
  resetRateLimits();
  const mgr = manager();
  for (let index = 0; index < MAX_ROOMS; index += 1) {
    mgr.rooms.set(`F${index}`, { roomCode: `F${index}` });
  }
  const displayId = uuid();
  const socket = fakeSocket("DISPLAY", displayId, "198.51.100.9");
  register(mgr.io, socket);
  assert.throws(
    () => mgr.createRoom(displayId, socket, "DUAL_SCREEN"),
    (error) => error instanceof PlatformError && error.code === "ROOM_CAP"
  );
});

test("rate-limit join / create / events", () => {
  resetRateLimits();
  const now = 1_000;
  for (let index = 0; index < JOIN_LIMIT; index += 1) assertJoinAllowed("10.0.0.1", now);
  assert.throws(() => assertJoinAllowed("10.0.0.1", now), (error) => error.code === "RATE_LIMITED");
  assertJoinAllowed("10.0.0.2", now);

  for (let index = 0; index < CREATE_LIMIT; index += 1) assertCreateAllowed("10.0.0.3", now);
  assert.throws(() => assertCreateAllowed("10.0.0.3", now), (error) => error.code === "RATE_LIMITED");

  const socketId = "sock-1";
  for (let index = 0; index < EVENT_LIMIT; index += 1) assertEventAllowed(socketId, now);
  assert.throws(() => assertEventAllowed(socketId, now), (error) => error.code === "RATE_LIMITED");
  assertEventAllowed("sock-2", now);
});

test("origines socket : LAN et PUBLIC_URL, pas un site tiers", () => {
  allowedSocketOrigin(undefined, (_err, ok) => assert.equal(ok, true));
  allowedSocketOrigin("http://localhost:3000", (_err, ok) => assert.equal(ok, true));
  allowedSocketOrigin("http://192.168.1.24:3000", (_err, ok) => assert.equal(ok, true));
  allowedSocketOrigin("https://evil.example", (_err, ok) => assert.equal(ok, false));
});

test("IP client : X-Forwarded-For seulement si TRUST_PROXY", () => {
  const socket = {
    handshake: {
      address: "127.0.0.1",
      headers: { "x-forwarded-for": "203.0.113.50, 10.0.0.1" }
    }
  };
  assert.equal(clientIp(socket), "127.0.0.1");
});
