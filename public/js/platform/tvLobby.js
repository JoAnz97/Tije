import { avatarChip, esc } from "../lib/html.js";

const ROLE_LABEL = {
  PREDATEUR: "Prédateurs",
  ORACLE: "Oracle",
  ALCHIMISTE: "Alchimiste",
  VENGEUR: "Vengeur",
  NOUEUR: "Noueur",
  SENTINELLE: "Sentinelle"
};

function hintHtml(platform) {
  const solo = platform.displayMode === "SINGLE_SCREEN";
  const roles = platform.gameSettings?.roles
    ? Object.entries(platform.gameSettings.roles)
      .filter(([, count]) => count > 0)
      .map(([role, count]) => `<li>${esc(ROLE_LABEL[role] || role)} · ${count}</li>`)
      .join("")
    : "";
  const score = platform.gameSettings?.targetScore
    ? `<p class="hud-line">Objectif ${esc(String(platform.gameSettings.targetScore))} pts</p>`
    : platform.gameSettings?.targetBuildings
      ? `<p class="hud-line">Objectif ${esc(String(platform.gameSettings.targetBuildings))} bâtiments</p>`
      : "";
  if (platform.activeGameId) {
    return `${roles ? `<ul class="role-sum">${roles}</ul>` : ""}${score}<p class="hud-line">Le VIP règle la partie${solo ? "" : " sur son téléphone"}.</p>`;
  }
  return solo
    ? `<p class="hud-line">Choisissez Ti-Sèt, ajoutez des bots, lancez.</p>`
    : `<p class="hud-line">Scannez le code, puis le VIP choisit un jeu.</p>`;
}

function stripHtml(platform) {
  const max = platform.catalog?.find((item) => item.gameId === platform.activeGameId)?.players.max || 16;
  const seats = [];
  for (let index = 0; index < Math.max(platform.players.length, Math.min(max, Math.max(4, platform.players.length))); index += 1) {
    const player = platform.players[index];
    if (player) {
      seats.push(`
        <li data-id="${esc(player.id)}" class="${player.connected || player.isBot ? "" : "is-away"}">
          ${avatarChip(player.avatar)}
          <span>
            <strong>${esc(player.name)}</strong>
            <small>${player.isVip ? "VIP" : player.isBot ? "bot" : player.connected ? "prêt" : "absent"}</small>
          </span>
        </li>`);
    } else {
      seats.push(`<li class="is-slot" data-id="slot-${index}"><span><strong>J${index + 1}</strong><small>libre</small></span></li>`);
    }
  }
  return `<ul class="player-strip">${seats.join("")}</ul>`;
}

function voiceHtml(platform) {
  if (platform.displayMode === "SINGLE_SCREEN" || platform.activeGameId !== "PLEINE_LUNE") return "";
  const voiceOn = typeof localStorage !== "undefined" && localStorage.getItem("arcade.voice") === "1";
  return `<button type="button" class="cta ${voiceOn ? "is-on" : ""}" data-action="voice">${voiceOn ? "Voix activée" : "Activer la voix"}</button>`;
}

export function renderTvLobby(platform) {
  const solo = platform.displayMode === "SINGLE_SCREEN";
  return `
    <main class="safe-frame lobby-tv">
      <div class="lobby-hud">
        <div class="lobby-copy">
          <button type="button" class="text-btn" data-action="back">Retour</button>
          <p class="eyebrow">Salle</p>
          <h1 class="room-code">${esc(platform.roomCode)}</h1>
          ${solo ? "" : `<p class="join-url">${esc(platform.joinBase || location.origin)}/?r=${esc(platform.roomCode)}</p>`}
          <div class="lobby-hint">${hintHtml(platform)}</div>
          <div class="lobby-voice">${voiceHtml(platform)}</div>
        </div>
        ${solo ? "" : `<div class="lobby-qr"><canvas class="qr" width="280" height="280" aria-label="QR code de la salle"></canvas></div>`}
      </div>
      <div class="lobby-players">
        <p class="eyebrow">Joueurs</p>
        ${stripHtml(platform)}
      </div>
    </main>
  `;
}

export function patchTvLobby(root, platform) {
  const hud = root.querySelector(".lobby-tv");
  if (!hud || !platform) return false;
  const hint = root.querySelector(".lobby-hint");
  if (hint) hint.innerHTML = hintHtml(platform);
  const voice = root.querySelector(".lobby-voice");
  if (voice) voice.innerHTML = voiceHtml(platform);
  const code = root.querySelector(".room-code");
  if (code && platform.roomCode) code.textContent = platform.roomCode;
  const players = root.querySelector(".lobby-players");
  if (players) {
    const title = players.querySelector(".eyebrow");
    players.innerHTML = `${title ? title.outerHTML : "<p class=\"eyebrow\">Joueurs</p>"}${stripHtml(platform)}`;
  }
  return true;
}
