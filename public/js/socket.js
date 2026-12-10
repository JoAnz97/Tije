let socket = null;
const listeners = new Map();

export function on(event, handler) {
  listeners.set(event, handler);
  socket?.off(event, handler);
  socket?.on(event, handler);
}

export function connect(auth) {
  if (!globalThis.io) throw new Error("Socket.io indisponible");
  socket?.disconnect();
  socket = globalThis.io({ transports: ["websocket"], auth });
  for (const [event, handler] of listeners) socket.on(event, handler);
  return socket;
}

export function emit(event, payload) {
  socket?.emit(event, payload);
}

export function disconnect() {
  socket?.disconnect();
  socket = null;
}
