export function socketName(roomCode) {
  return `room:${roomCode}`;
}

export function emitPlatform(io, room, dto) {
  io.to(socketName(room.roomCode)).emit("platform:state", dto);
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
