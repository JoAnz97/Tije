import express from "express";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { authMiddleware } from "./auth.js";
import { NODE_ENV, PORT, log } from "./config.js";
import { RoomManager } from "./RoomManager.js";
import { bindSocketHandlers } from "./socketHandlers.js";

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public");
const app = express();
app.disable("x-powered-by");
app.get("/health", (_req, res) => {
  res.json({ ok: true });
});
app.head("/", (_req, res) => {
  res.sendStatus(200);
});
app.use((req, res, next) => {
  if (req.path === "/" || req.path === "/sw.js" || /\.(html|js|css)$/.test(req.path)) {
    res.setHeader("Cache-Control", "no-cache");
  }
  next();
});
app.use(express.static(publicDir));

const httpServer = createServer(app);
const io = new Server(httpServer, {
  path: "/socket.io",
  transports: ["websocket"]
});
io.use(authMiddleware);

const manager = new RoomManager(io);
bindSocketHandlers(io, manager);
manager.startJanitor();

httpServer.listen(PORT, () => {
  log("info", "listening", { port: PORT, env: NODE_ENV });
});
