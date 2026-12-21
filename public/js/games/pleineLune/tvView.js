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
      <li data-id="${esc(player.id)}" data-alive="${player.alive ? "1" : "0"}" class="${player.alive ? "is-alive" : "is-dead"}">
        ${avatarChip(player.avatar)}
        <span>
          <strong>${esc(player.name)}</strong>
          <small>${player.alive ? "en vie" : esc(role)}</small>
        </span>
        ${player.votesReceived ? `<em class="vote-count" data-id="vote-${esc(player.id)}">${player.votesReceived}</em>` : ""}
      </li>
    `;
  }).join("");
  const deaths = (state.lastNightDeaths || []).map((death) => `
    <li data-id="death-${esc(death.id)}">${esc(death.name)} — ${esc(ROLE_LABEL[death.role] || death.role)}</li>
  `).join("");
  const winner = state.winner ? CAMP[state.winner] || state.winner : "";
  const narration = state.narrationText || "";
  return `
    <main class="safe-frame tv-game" data-phase="${esc(state.phase)}">
      <div class="sky" data-phase="${esc(state.phase)}" aria-hidden="true"><div class="moon"></div></div>
      <header class="tv-head">
        <p class="eyebrow">Jour ${state.dayNumber} · ${esc(PHASE[state.phase] || state.phase)}</p>
        <h1>${state.phase === "GAME_OVER" ? esc(winner) : "Pleine Lune"}</h1>
        ${state.phase === "GAME_OVER" || !state.timer?.totalSec ? "" : timer(state)}
      </header>
      <p class="narration" data-narration="${esc(narration)}"></p>
      ${state.progress?.label ? `<p class="progress">${esc(state.progress.label)}</p>` : ""}
      ${deaths && ["DAWN_REVEAL", "VOTE_RESULT", "VENGEUR_REVENGE", "GAME_OVER"].includes(state.phase) ? `<ul class="deaths">${deaths}</ul>` : ""}
      <ul class="tv-players">${cards}</ul>
      ${state.phase === "GAME_OVER" || platform?.status === "POST_GAME"
        ? `<button type="button" class="cta return-btn" data-action="return-lobby">Retour au salon</button>`
        : ""}
    </main>
  `;
}
