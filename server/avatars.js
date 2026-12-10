import { PlatformError } from "./errors.js";
import { NAME_MAX } from "./config.js";

export const AVATARS = [
  "fox", "bear", "owl", "wolf", "cat", "rabbit",
  "stag", "raven", "fox2", "boar", "otter", "lynx"
];

export function normalizeAvatar(value) {
  if (value == null || value === "") return "fox";
  if (!AVATARS.includes(value)) {
    throw new PlatformError("INVALID_AVATAR");
  }
  return value;
}

export function normalizeName(value) {
  const name = String(value ?? "").trim();
  if (name.length < 1 || name.length > NAME_MAX) {
    throw new PlatformError("INVALID_NAME");
  }
  if (/[\u0000-\u001F\u007F]/.test(name)) {
    throw new PlatformError("INVALID_NAME");
  }
  return name;
}
