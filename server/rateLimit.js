import {
  CREATE_LIMIT,
  CREATE_WINDOW_MS,
  EVENT_LIMIT,
  EVENT_WINDOW_MS,
  JOIN_LIMIT,
  JOIN_WINDOW_MS
} from "./config.js";
import { PlatformError } from "./errors.js";

const joins = new Map();
const creates = new Map();
const events = new Map();

function hit(store, key, now, limit, windowMs) {
  const current = store.get(key);
  if (!current || now - current.windowStart >= windowMs) {
    store.set(key, { count: 1, windowStart: now });
    return;
  }
  current.count += 1;
  if (current.count > limit) throw new PlatformError("RATE_LIMITED");
}

function pruneMap(store, now, windowMs) {
  for (const [key, entry] of store) {
    if (now - entry.windowStart >= windowMs) store.delete(key);
  }
}

export function assertJoinAllowed(ip, now) {
  hit(joins, ip || "unknown", now, JOIN_LIMIT, JOIN_WINDOW_MS);
}

export function assertCreateAllowed(ip, now) {
  hit(creates, ip || "unknown", now, CREATE_LIMIT, CREATE_WINDOW_MS);
}

export function assertEventAllowed(socketId, now) {
  hit(events, socketId || "unknown", now, EVENT_LIMIT, EVENT_WINDOW_MS);
}

export function pruneRateLimits(now) {
  pruneMap(joins, now, JOIN_WINDOW_MS);
  pruneMap(creates, now, CREATE_WINDOW_MS);
  pruneMap(events, now, EVENT_WINDOW_MS);
}

export function resetRateLimits() {
  joins.clear();
  creates.clear();
  events.clear();
}

export const pruneJoinLimits = pruneRateLimits;
