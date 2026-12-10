import { avatarChip, esc } from "../lib/html.js";

function people(players) {
  if (!players.length) return `<p class="empty">En attente des joueurs.</p>`;
  return `<ul class="people">${players.map((player) => `
    <li class="${player.connected || player.isBot ? "" : "is-away"}">
      ${avatarChip(player.avatar)}
      <span>
        <strong>${esc(player.name)}</strong>
        <small>${player.isVip ? "VIP" : player.isBot ? player.botDifficulty : player.connected ? "présent" : "absent"}</small>
      </span>
    </li>
  `).join("")}</ul>`;
}

export function renderTvLobby(platform) {
  const solo = platform.displayMode === "SINGLE_SCREEN";
  const roles = platform.gameSettings?.roles
    ? Object.entries(platform.gameSettings.roles).map(([role, count]) => `<li>${esc(role)} · ${count}</li>`).join("")
    : "";
  const score = platform.gameSettings?.targetScore
    ? `<p>Objectif ${esc(String(platform.gameSettings.targetScore))} points.</p>`
    : "";
  const hint = platform.activeGameId
    ? `${roles ? `<ul class="role-sum">${roles}</ul>` : ""}${score}<p>Le VIP règle la partie${solo ? "" : " sur son téléphone"}.</p>`
    : solo
      ? `<p>Choisissez Ti-Sèt, ajoutez des bots, lancez.</p>`
      : `<p>Scannez le code, puis le VIP choisit un jeu.</p>`;
  return `
    <main class="safe-frame lobby-tv">
      <div class="lobby-copy">
        <button type="button" class="text-btn" data-action="back">Retour</button>
        <p class="eyebrow">Salle</p>
        <h1 class="room-code">${esc(platform.roomCode)}</h1>
        ${solo ? "" : `<p class="join-url">${esc(platform.joinBase || location.origin)}/?r=${esc(platform.roomCode)}</p>`}
        ${hint}
        ${solo ? "" : `<button type="button" class="cta cta-ghost" data-action="voice">Activer la voix</button>`}
      </div>
      <div class="lobby-side">
        ${solo ? "" : `<canvas class="qr" width="280" height="280" aria-label="QR code de la salle"></canvas>`}
        ${people(platform.players)}
      </div>
    </main>
  `;
}
