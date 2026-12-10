import { esc } from "../../lib/html.js";
import { cardFace } from "./cards.js";

function face(card) {
  const { main, sub } = cardFace(card);
  const kind = card.kind === "MOD" ? "is-mod" : card.kind === "ACTION" ? "is-action" : "is-num";
  return `<span class="tiset-card ${kind}"><strong>${esc(main)}</strong><small>${esc(sub)}</small></span>`;
}

function band(player, meId) {
  const mine = player.id === meId;
  const down = player.status !== "ACTIVE";
  const status = player.status === "BUST" ? "cassé" : player.status === "FROZEN" ? "gelé" : player.status === "STAYED" ? "resté" : "";
  const mods = [
    ...player.mods.map((card) => face({ ...card, kind: "MOD" })),
    ...player.actions.map((card) => face({ ...card, kind: "ACTION" }))
  ].join("");
  const nums = player.numbers.map((card) => face({ ...card, kind: "NUMBER" })).join("");
  return `
    <article class="tiset-band ${mine ? "is-me" : ""} ${down ? "is-down" : ""}">
      <header>
        <h2>${esc(player.name)}${mine ? " <em>(moi)</em>" : ""}</h2>
        <p class="tiset-total"><span>Score total</span><strong>${player.score} points</strong></p>
      </header>
      <div class="tiset-row">
        <div class="tiset-cards">
          ${mods ? `<div class="tiset-mods">${mods}</div>` : ""}
          <div class="tiset-nums">${nums || "<span class='empty'>Aucune carte</span>"}</div>
        </div>
        <p class="tiset-round"><span>Manche en cours</span><strong>+ ${player.roundScore} points</strong>${status ? `<small>${status}</small>` : ""}</p>
      </div>
    </article>
  `;
}

export function renderTv(platform, state, local) {
  if (!state) return "";
  const meId = local?.myController?.me
    || (platform.displayMode === "SINGLE_SCREEN"
      ? platform.players.find((player) => player.isVip)?.id
      : null);
  const over = state.phase === "GAME_OVER";
  return `
    <main class="tiset-table ${platform.displayMode === "SINGLE_SCREEN" ? "is-solo" : "safe-frame"}">
      <header class="tiset-head">
        <p class="eyebrow">Ti-Sèt · Manche ${state.round}</p>
        <h1>${over ? esc(state.winnerName || "Fin") : "Ti-Sèt"}</h1>
        ${state.timer ? `<p class="timer" data-ends-at="${state.timer.phaseEndsAt}" data-total="${state.timer.totalSec}"></p>` : ""}
      </header>
      <div class="tiset-board">
        ${state.players.map((player) => band(player, meId)).join("")}
        <aside class="tiset-deck" aria-label="Pioche">
          <span class="tiset-pile"></span>
          <small>${state.deckLeft} cartes</small>
        </aside>
      </div>
    </main>
  `;
}

