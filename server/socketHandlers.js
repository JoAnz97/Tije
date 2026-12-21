import { log } from "./config.js";
import { ERRORS, PlatformError } from "./errors.js";
import { assertEventAllowed } from "./rateLimit.js";

export function bindSocketHandlers(io, manager) {
  io.on("connection", (socket) => {
    manager.attach(socket);
    const actor = socket.data.actor;

    const wrap = (handler) => (payload) => {
      const body = payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {};
      try {
        assertEventAllowed(socket.id, Date.now());
        handler(body);
      } catch (error) {
        if (error instanceof PlatformError) {
          socket.emit("platform:error", { code: error.code, message: error.message });
          return;
        }
        log("error", error.message || "unexpected", { code: "INTERNAL" });
        socket.emit("platform:error", { code: "INTERNAL", message: ERRORS.INTERNAL });
      }
    };

    socket.on("room:create", wrap((body) => {
      if (actor.role !== "DISPLAY") throw new PlatformError("FORBIDDEN_ROLE");
      manager.createRoom(actor.id, socket, body.displayMode);
    }));

    socket.on("display:reclaim", wrap((body) => {
      if (actor.role !== "DISPLAY") throw new PlatformError("FORBIDDEN_ROLE");
      manager.reclaimDisplay(actor.id, socket, body.roomCode);
    }));

    socket.on("player:join", wrap((body) => {
      if (actor.role !== "PLAYER") throw new PlatformError("FORBIDDEN_ROLE");
      manager.joinPlayer(actor.id, socket, body);
    }));

    socket.on("room:select_game", wrap((body) => {
      manager.selectGame(actor, body.roomCode, body.gameId);
    }));

    socket.on("game:configure", wrap((body) => {
      manager.configure(actor, body.roomCode, body.settings);
    }));

    socket.on("game:start", wrap((body) => {
      manager.startGame(actor, body.roomCode);
    }));

    socket.on("room:add_bot", wrap((body) => {
      manager.addBot(actor, body.roomCode, body.difficulty);
    }));

    socket.on("room:update_bot", wrap((body) => {
      manager.updateBot(actor, body.roomCode, body.botId, body.difficulty);
    }));

    socket.on("room:remove_bot", wrap((body) => {
      manager.removeBot(actor, body.roomCode, body.botId);
    }));

    socket.on("room:convert_to_bot", wrap((body) => {
      manager.convertToBot(actor, body.roomCode, body.targetId);
    }));

    socket.on("room:return_lobby", wrap((body) => {
      manager.returnLobby(actor, body.roomCode);
    }));

    socket.on("room:close", wrap(() => {
      manager.closeRoom(actor);
    }));

    socket.on("game:action", wrap((body) => {
      manager.handleGameAction(actor, body.roomCode, body.actionType, body.payload);
    }));

    socket.on("disconnect", () => manager.onDisconnect(socket));
  });
}
