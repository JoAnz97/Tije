import os from "node:os";

export const PORT = Number(process.env.PORT) || 3000;
export const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;
export const NODE_ENV = process.env.NODE_ENV || "development";
export const TRUST_PROXY = process.env.TRUST_PROXY === "1" || process.env.TRUST_PROXY === "true";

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
  const ip = addresses.find((address) => address.startsWith("192.168.") || address.startsWith("10.") || address.startsWith("172."))
    || addresses[0];
  return `http://${ip || "127.0.0.1"}:${PORT}`;
}

export const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 4;
export const MAX_PLAYERS = 16;
export const MAX_ROOMS = 40;
export const JOIN_LIMIT = 10;
export const JOIN_WINDOW_MS = 60_000;
export const CREATE_LIMIT = 8;
export const CREATE_WINDOW_MS = 10 * 60 * 1000;
export const EVENT_LIMIT = 40;
export const EVENT_WINDOW_MS = 1_000;
export const VIP_FAILOVER_MS = 30_000;
export const LOBBY_EMPTY_MS = 15 * 60 * 1000;
export const IN_GAME_EMPTY_MS = 5 * 60 * 1000;
export const ROOM_MAX_AGE_MS = 3 * 60 * 60 * 1000;
export const JANITOR_MS = 5_000;
export const NAME_MAX = 16;

export function log(level, msg, extra = {}) {
  console.log(JSON.stringify({ level, msg, ...extra }));
}

export function publicOrigin() {
  try {
    return new URL(PUBLIC_URL).origin;
  } catch {
    return `http://localhost:${PORT}`;
  }
}

export function allowedSocketOrigin(origin, callback) {
  if (!origin) {
    callback(null, true);
    return;
  }
  let host = "";
  try {
    host = new URL(origin).hostname;
  } catch {
    callback(null, false);
    return;
  }
  const published = publicOrigin();
  const ok = origin === published
    || host === "localhost"
    || host === "127.0.0.1"
    || /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)
    || /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
    || /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host);
  callback(null, ok);
}

export function clientIp(socket) {
  if (TRUST_PROXY) {
    const forwarded = socket.handshake?.headers?.["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) {
      return forwarded.split(",")[0].trim();
    }
  }
  return socket.handshake?.address || "unknown";
}

export function securityHeaders(https) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": [
      "default-src 'self'",
      "connect-src 'self'",
      "media-src 'self'",
      "img-src 'self' data:",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'"
    ].join("; ")
  };
  if (https) headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  return headers;
}
