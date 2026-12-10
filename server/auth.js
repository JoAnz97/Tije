const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function authMiddleware(socket, next) {
  const auth = socket.handshake.auth || {};
  const role = auth.role;
  const id = role === "DISPLAY" ? auth.displayId : auth.playerId;
  if ((role !== "DISPLAY" && role !== "PLAYER") || !UUID_V4.test(String(id || ""))) {
    next(new Error("unauthorized"));
    return;
  }
  socket.data.actor = { role, id: String(id).toLowerCase() };
  next();
}
