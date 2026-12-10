const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function newId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function remember(key) {
  const current = localStorage.getItem(key);
  if (UUID_V4.test(current || "")) return current;
  const created = newId();
  localStorage.setItem(key, created);
  return created;
}

export function loadIdentity() {
  return {
    displayId: remember("arcade.displayId"),
    playerId: remember("arcade.playerId"),
    role: localStorage.getItem("arcade.role") || "",
    roomCode: localStorage.getItem("arcade.roomCode") || "",
    playerName: localStorage.getItem("arcade.playerName") || "",
    avatar: localStorage.getItem("arcade.avatar") || "fox"
  };
}

export function saveSession({ role, roomCode, playerName, avatar }) {
  if (role != null) localStorage.setItem("arcade.role", role);
  if (roomCode != null) localStorage.setItem("arcade.roomCode", roomCode);
  if (playerName != null) localStorage.setItem("arcade.playerName", playerName);
  if (avatar != null) localStorage.setItem("arcade.avatar", avatar);
}
