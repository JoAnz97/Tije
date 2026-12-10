import { avatarChip, esc } from "../../lib/html.js";
import { cardFace } from "./cards.js";

function mini(card) {
  const { main } = cardFace(card);
  return `<span class="tiset-mini">${esc(main)}</span>`;
}

export function renderController(platform, state) {
  if (!state) return "";
  const me = state.players.find((player) => player.id === state.me);
  const row = me
    ? [
      ...me.mods.map((card) => mini({ ...card, kind: "MOD" })),
      ...me.actions.map((card) => mini({ ...card, kind: "ACTION" })),
      ...me.numbers.map((card) => mini({ ...card, kind: "NUMBER" }))
    ].join("")
    : "";
  let body = `<p class="lead">En attente.</p>`;
  if (state.uiMode === "HIT_STAY") {
    body = `
      <p class="lead">Tirer une carte, ou rester ?</p>
      <div class="cta-col">
        <button type="button" class="cta" data-action="tiset-hit">Tirer</button>
        <button type="button" class="cta cta-ghost" data-action="tiset-stay">Rester</button>
      </div>
    `;
  } else if (state.uiMode === "PICK_TARGET") {
    const label = state.pendingAction?.actionType === "GEL" ? "Gel" : state.pendingAction?.actionType === "TRIPLE" ? "Triple" : "Sursis";
    body = `
      <p class="lead">Sur qui jouer ${esc(label)} ?</p>
      <div class="targets">${(state.targets || []).map((target) => `
        <button type="button" class="target" data-action="tiset-target" data-id="${esc(target.id)}">
          ${avatarChip(target.avatar)}<span>${esc(target.name)}</span>
        </button>
      `).join("")}</div>
    `;
  } else if (state.uiMode === "GAME_OVER") {
    body = `<h1>${esc(state.winnerName || "Fin")}</h1>`;
  }
  return `
    <main class="sheet play tiset-hand">
      <p class="eyebrow">Vous · ${me ? me.score : 0} pts</p>
      <div class="tiset-mini-row">${row || "<span class='empty'>Pas encore de carte</span>"}</div>
      ${state.timer ? `<p class="timer" data-ends-at="${state.timer.phaseEndsAt}" data-total="${state.timer.totalSec}"></p>` : ""}
      ${body}
    </main>
  `;
}
