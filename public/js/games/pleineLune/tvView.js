import { avatarChip, esc } from "../../lib/html.js";

const ROLE_LABEL = {
  PREDATEUR: "Prédateur",
  HABITANT: "Habitant",
  ORACLE: "Oracle",
  ALCHIMISTE: "Alchimiste",
  VENGEUR: "Vengeur",
  NOUEUR: "Noueur",
  SENTINELLE: "Sentinelle"
};

const CAMP = {
  VILLAGE: "Le Village",
  PREDATEURS: "Les Prédateurs",
  LIES: "Les Liés"
};

const PHASE = {
  ROLE_REVEAL: "Rôles",
  NIGHT_NOUEUR: "Nuit",
  NIGHT_LIES: "Liens",
  NIGHT_SENTINELLE: "Nuit",
  NIGHT_ORACLE: "Nuit",
  NIGHT_PREDATEURS: "Nuit",
  NIGHT_ALCHIMISTE: "Nuit",
  DAWN_REVEAL: "Aube",
  VENGEUR_REVENGE: "Vengeance",
  DAY_DEBATE: "Débat",
  DAY_VOTE: "Vote",
  VOTE_RESULT: "Résultat",
  GAME_OVER: "Fin"
};

function timer(state) {
  return `
    <div class="timer-wrap">
      <div class="timer-bar"><span data-bar></span></div>
      <p class="timer" data-ends-at="${state.timer.phaseEndsAt}" data-total="${state.timer.totalSec}"></p>
    </div>
  `;
}

export function renderTv(platform, state) {
  const meta = new Map((platform?.players || []).map((player) => [player.id, player]));
  const cards = state.players.map((player) => {
    const info = meta.get(player.id);
    const role = player.revealedRole ? ROLE_LABEL[player.revealedRole] || player.revealedRole : "";
    return `
      <li class="${player.alive ? "is-alive" : "is-dead"}">
        ${avatarChip(player.avatar)}
        <span>
          <strong>${esc(player.name)}</strong>
          <small>${player.alive ? (info?.isBot ? "bot" : "en vie") : esc(role)}</small>
        </span>
        ${player.votesReceived ? `<em>${player.votesReceived}</em>` : ""}
      </li>
    `;
  }).join("");
  const deaths = (state.lastNightDeaths || []).map((death) => `<li>${esc(death.name)} — ${esc(ROLE_LABEL[death.role] || death.role)}</li>`).join("");
  const winner = state.winner ? CAMP[state.winner] || state.winner : "";
  return `
    <main class="safe-frame tv-game">
      <header class="tv-head">
        <p class="eyebrow">Jour ${state.dayNumber} · ${esc(PHASE[state.phase] || state.phase)}</p>
        <h1>${state.phase === "GAME_OVER" ? esc(winner) : "Pleine Lune"}</h1>
        ${state.phase === "GAME_OVER" ? "" : timer(state)}
      </header>
      <p class="narration">${esc(state.narrationText)}</p>
      ${state.progress?.label ? `<p class="progress">${esc(state.progress.label)}</p>` : ""}
      ${deaths ? `<ul class="deaths">${deaths}</ul>` : ""}
      <ul class="tv-players">${cards}</ul>
      <button type="button" class="text-btn" data-action="return-lobby">${state.phase === "GAME_OVER" ? "Retour au salon" : "Interrompre la partie"}</button>
    </main>
  `;
}
