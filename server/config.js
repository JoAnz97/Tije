import os from "node:os";

export const PORT = Number(process.env.PORT) || 3000;
export const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;
export const NODE_ENV = process.env.NODE_ENV || "development";

export function hostJoinBase() {
  const explicit = process.env.PUBLIC_URL;
  if (explicit && !/\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(explicit)) {
    return explicit.replace(/\/$/, "");
  }
  const addresses = [];
  for (const [name, entries] of Object.entries(os.networkInterfaces())) {
    if (name === "docker0" || name.startsWith("br-") || name.startsWith("veth")) continue;
    for (const entry of entries || []) {
      const ipv4 = entry.family === "IPv4" || entry.family === 4;
      if (ipv4 && !entry.internal) addresses.push(entry.address);
    }
  }
  const ip = addresses.find((address) => address.startsWith("192.168.") || address.startsWith("10."))
    || addresses[0];
  return `http://${ip || "127.0.0.1"}:${PORT}`;
}

export const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 4;
export const MAX_PLAYERS = 16;
export const JOIN_LIMIT = 10;
export const JOIN_WINDOW_MS = 60_000;
export const VIP_FAILOVER_MS = 30_000;
export const LOBBY_EMPTY_MS = 15 * 60 * 1000;
export const IN_GAME_EMPTY_MS = 5 * 60 * 1000;
export const ROOM_MAX_AGE_MS = 3 * 60 * 60 * 1000;
export const JANITOR_MS = 5_000;
export const NAME_MAX = 16;

export function log(level, msg, extra = {}) {
  console.log(JSON.stringify({ level, msg, ...extra }));
}
