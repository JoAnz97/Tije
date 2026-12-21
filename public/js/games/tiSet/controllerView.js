import { avatarChip, esc } from "../../lib/html.js";
import { cardFace } from "./cards.js";

function mini(card, busted = false) {
  const { main } = cardFace(card);
  const showOut = busted && card.out;
  return `<span class="tiset-mini ${showOut ? "is-out" : ""}">${showOut ? `${esc(main)} OUT` : esc(main)}</span>`;
}

export function renderController(platform, state) {
  if (!state) return "";
  const me = state.players.find((player) => player.id === state.me);
  const busted = me?.status === "BUST";
  const row = me
    ? [
      ...me.mods.map((card) => mini({ ...card, kind: "MOD" })),
      ...me.actions.map((card) => mini({ ...card, kind: "ACTION" })),
      ...me.numbers.map((card) => mini({ ...card, kind: "NUMBER" }, busted))
    ].join("")
    : "";
  let body = `<p class="lead">En attente.</p>`;
  if (me?.status === "BUST") {
    body = `<p class="lead">OUT — doublon, cette manche ne compte pas.</p>`;
  } else if (me?.status === "FROZEN") {
    body = `<p class="lead">Stop — vos points sont gardés pour cette manche.</p>`;
  } else if (state.uiMode === "HIT_STAY") {
    const canStay = state.canStay !== false;
    body = `
      <p class="lead">${canStay ? "Tirer une carte, ou rester ?" : "Vous n'avez encore aucune carte : tirez."}</p>
      <div class="cta-col">
        <button type="button" class="cta" data-action="tiset-hit">Tirer</button>
        <button type="button" class="cta cta-ghost" data-action="tiset-stay" ${canStay ? "" : "disabled"}>Rester</button>
      </div>
    `;
  } else if (state.uiMode === "PICK_TARGET") {
    const label = state.pendingAction?.actionType === "GEL" ? "Stop" : state.pendingAction?.actionType === "TRIPLE" ? "Trois à la suite" : "Seconde chance";
    body = `
      <p class="lead">Sur qui jouer ${esc(label)} ?</p>
      <div class="targets">${(state.targets || []).map((target) => `
        <button type="button" class="target" data-action="tiset-target" data-id="${esc(target.id)}">
          ${avatarChip(target.avatar)}<span>${esc(target.name)}</span>
        </button>
      `).join("")}</div>
    `;
  } else if (state.uiMode === "GAME_OVER" || platform?.status === "POST_GAME") {
    const vip = platform?.players?.find((player) => player.id === state.me)?.isVip
      || (platform?.displayMode === "SINGLE_SCREEN");
    const winner = state.players.find((player) => player.id === state.winnerId);
    const score = winner?.score;
    const line = state.winnerName
      ? (score == null ? `${state.winnerName} gagne la partie.` : `${state.winnerName} gagne la partie avec ${score} points.`)
      : "Partie terminée.";
    body = `<h1 class="tiset-win-line">${esc(line)}</h1>${vip ? `<button type="button" class="cta" data-action="return-lobby">Retour au salon</button>` : ""}`;
  }
  const vip = platform?.players?.find((player) => player.id === state.me)?.isVip
    || platform?.displayMode === "SINGLE_SCREEN";
  const hostNav = vip
    ? `<div class="host-nav">
        <button type="button" class="text-btn" data-action="return-lobby">Retour</button>
        <button type="button" class="text-btn" data-action="go-home">Accueil</button>
      </div>`
    : "";
  return `
    <main class="sheet play tiset-hand">
      ${hostNav}
      <p class="eyebrow">Vous · ${me ? me.score : 0} pts</p>
      <div class="tiset-mini-row">${row || "<span class='empty'>Pas encore de carte</span>"}</div>
      ${state.timer ? `<p class="timer" data-ends-at="${state.timer.phaseEndsAt}" data-total="${state.timer.totalSec}"></p>` : ""}
      ${body}
    </main>
  `;
}
