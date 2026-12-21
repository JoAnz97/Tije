export function socketName(roomCode) {
  return `room:${roomCode}`;
}

function selfIdFor(room, socketId) {
  if (room.displayMode === "SINGLE_SCREEN" && socketId === room.displaySocketId) {
    return room.players.find((player) => !player.isBot)?.id || null;
  }
  return room.players.find((player) => player.socketId === socketId && !player.isBot)?.id || null;
}

export function emitPlatform(io, room, dto) {
  const targets = new Set();
  if (room.displaySocketId) targets.add(room.displaySocketId);
  for (const player of room.players) {
    if (player.isBot || !player.socketId) continue;
    targets.add(player.socketId);
  }
  for (const socketId of targets) {
    io.sockets.sockets.get(socketId)?.emit("platform:state", {
      ...dto,
      selfId: selfIdFor(room, socketId)
    });
  }
}

export function emitGame(io, room, { controllersOnly = false } = {}) {
  if (!room.game) return;
  if (!controllersOnly && room.displaySocketId) {
    io.sockets.sockets.get(room.displaySocketId)?.emit("game:tv_state", room.game.getPublicState());
  }
  for (const player of room.players) {
    if (player.isBot || !player.socketId) continue;
    const state = room.game.getPrivateState(player.id);
    if (!state) continue;
    io.sockets.sockets.get(player.socketId)?.emit("game:controller_state", state);
  }
}
