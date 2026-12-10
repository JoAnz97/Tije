import { JOIN_LIMIT, JOIN_WINDOW_MS } from "./config.js";
import { PlatformError } from "./errors.js";

const hits = new Map();

export function assertJoinAllowed(ip, now) {
  const key = ip || "unknown";
  const current = hits.get(key);
  if (!current || now - current.windowStart >= JOIN_WINDOW_MS) {
    hits.set(key, { count: 1, windowStart: now });
    return;
  }
  current.count += 1;
  if (current.count > JOIN_LIMIT) throw new PlatformError("RATE_LIMITED");
}

export function pruneJoinLimits(now) {
  for (const [ip, entry] of hits) {
    if (now - entry.windowStart >= JOIN_WINDOW_MS) hits.delete(ip);
  }
}
