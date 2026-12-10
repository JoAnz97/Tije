import { randomInt } from "node:crypto";
import { ALPHABET, ROOM_CODE_LENGTH } from "./config.js";
import { PlatformError } from "./errors.js";

export function normalizeCode(value) {
  return String(value ?? "").trim().toUpperCase();
}

export function generateRoomCode(existing) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    let code = "";
    for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
      code += ALPHABET[randomInt(ALPHABET.length)];
    }
    if (!existing.has(code)) return code;
  }
  throw new PlatformError("INTERNAL", "Impossible de créer un code de salle.");
}
