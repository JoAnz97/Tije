import { avatarChip, esc } from "../lib/html.js";

const ROLE_LABEL = {
  PREDATEUR: "Prédateurs",
  ORACLE: "Oracle",
  ALCHIMISTE: "Alchimiste",
  VENGEUR: "Vengeur",
  NOUEUR: "Noueur",
  SENTINELLE: "Sentinelle"
};

function me(platform, playerId) {
  return platform.players.find((player) => player.id === playerId)
    || platform.players.find((player) => player.isVip);
}

export function renderMobileLobby(platform, playerId) {
  const self = me(platform, playerId);
  const vip = Boolean(self?.isVip);
  const games = (platform.catalog || []).filter((item) => item.compatible);
  const settings = platform.gameSettings || {};
  const roles = settings.roles || {};
  const gameList = `<div class="game-pick">${games.map((item) => `
    <button type="button" class="game-card ${item.gameId === "PLEINE_LUNE" ? "is-lune" : item.gameId === "GRAN_BOUK" ? "is-granbouk" : "is-tiset"}" data-action="select-game" data-game="${esc(item.gameId)}">
      <p class="eyebrow">${item.gameId === "PLEINE_LUNE" ? "Déduction" : "Cartes"}</p>
      <h2>${esc(item.title)}</h2>
      <p>${esc(item.tagline || "")}</p>
      <small>${item.players.min} à ${item.players.max} joueurs, dont ${item.players.minHumanPlayers} humain${item.players.minHumanPlayers > 1 ? "s" : ""}.</small>
    </button>
  `).join("")}</div>`;
  const specials = Object.keys(ROLE_LABEL).reduce((total, role) => total + Number(roles[role] || 0), 0);
  const habitants = Math.max(0, platform.players.length - specials);
  const steppers = Object.keys(ROLE_LABEL).map((role) => `
    <div class="stepper">
      <span>${ROLE_LABEL[role]}</span>
      <button type="button" data-action="role-delta" data-role="${role}" data-delta="-1">−</button>
      <strong>${roles[role] ?? 0}</strong>
      <button type="button" data-action="role-delta" data-role="${role}" data-delta="1">+</button>
    </div>
  `).join("");
  const bots = platform.players.filter((player) => player.isBot).map((player) => `
    <li>
      ${avatarChip(player.avatar)}
      <span>${esc(player.name)}</span>
      <button type="button" data-action="bot-diff" data-bot="${esc(player.id)}" data-diff="${player.botDifficulty === "TACTICAL" ? "NOVICE" : "TACTICAL"}">${esc(player.botDifficulty)}</button>
      <button type="button" data-action="remove-bot" data-bot="${esc(player.id)}">Retirer</button>
    </li>
  `).join("");
  const humans = platform.players.filter((player) => !player.isBot);
  return `
    <main class="sheet">
      <button type="button" class="text-btn" data-action="back">Retour</button>
      <p class="eyebrow">Salle ${esc(platform.roomCode)}</p>
      <h1>${esc(self?.name || "Joueur")}</h1>
      <ul class="people">${platform.players.map((player) => `
        <li data-id="${esc(player.id)}" class="${player.connected || player.isBot ? "" : "is-away"}">
          ${avatarChip(player.avatar)}
          <span><strong>${esc(player.name)}</strong><small>${player.isVip ? "VIP" : player.isBot ? "bot" : ""}</small></span>
        </li>
      `).join("")}</ul>
      ${vip && platform.status === "LOBBY" ? gameList : ""}
      ${vip && platform.status === "CONFIGURING" ? `
        ${platform.activeGameId === "PLEINE_LUNE" ? `
        <section class="panel">
          <h2>Composition</h2>
          ${steppers}
          <div class="stepper">
            <span>Habitants</span>
            <strong>${habitants}</strong>
          </div>
          <p class="fine">Les places restantes sont des Habitants (${platform.players.length} joueurs).</p>
          <div class="stepper">
            <span>Débat (secondes)</span>
            <button type="button" data-action="day-delta" data-delta="-30">−</button>
            <strong>${settings.dayDurationSec}</strong>
            <button type="button" data-action="day-delta" data-delta="30">+</button>
          </div>
          <button type="button" class="choice ${settings.secretVote ? "is-on" : ""}" data-action="toggle" data-key="secretVote">Vote secret</button>
          <button type="button" class="choice ${settings.voiceNarration ? "is-on" : ""}" data-action="toggle" data-key="voiceNarration">Voix sur la TV</button>
        </section>
        ` : ""}
        ${platform.activeGameId === "TI_SET" ? `
        <section class="panel">
          <h2>Objectif</h2>
          <div class="stepper">
            <span>Score à atteindre</span>
            <button type="button" data-action="score-delta" data-delta="-50">−</button>
            <strong>${settings.targetScore || 200}</strong>
            <button type="button" data-action="score-delta" data-delta="50">+</button>
          </div>
        </section>
        ` : ""}
        ${platform.activeGameId === "GRAN_BOUK" ? `
        <section class="panel">
          <h2>Objectif</h2>
          <div class="stepper">
            <span>Bâtiments à bâtir</span>
            <button type="button" data-action="buildings-delta" data-delta="-1">−</button>
            <strong>${settings.targetBuildings}</strong>
            <button type="button" data-action="buildings-delta" data-delta="1">+</button>
          </div>
        </section>
        ` : ""}
        <section class="panel">
          <h2>Bots</h2>
          <ul class="bot-list">${bots || "<li>Aucun bot.</li>"}</ul>
          <button type="button" class="cta cta-ghost" data-action="add-bot">Ajouter un bot</button>
        </section>
        <button type="button" class="cta" data-action="start">Lancer la partie</button>
        <p class="fine">${humans.length} humain${humans.length > 1 ? "s" : ""}, ${platform.players.length} au total.</p>
      ` : ""}
      ${!vip ? `<p class="lead">Le VIP prépare la partie.</p>` : ""}
      ${platform.status === "POST_GAME" ? `<p class="lead">La partie est terminée.</p>${vip ? `<button type="button" class="cta" data-action="return-lobby">Retour au salon</button>` : ""}` : ""}
    </main>
  `;
}
