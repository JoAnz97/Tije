import { esc } from "../../lib/html.js";
import { cardFace } from "./cards.js";

function face(card, busted = false) {
  const { main, sub } = cardFace(card);
  const kind = card.kind === "MOD" ? "is-mod" : card.kind === "ACTION" ? "is-action" : "is-num";
  const showOut = busted && card.out;
  const out = showOut ? " is-out" : "";
  return `<span class="tiset-card ${kind}${out}" data-id="${esc(card.id)}"><strong>${esc(main)}</strong><small>${showOut ? "OUT" : esc(sub)}</small></span>`;
}

function winLine(state) {
  const name = state.winnerName;
  if (!name) return "Partie terminée.";
  const winner = state.players.find((player) => player.id === state.winnerId);
  const score = winner?.score;
  if (score == null) return `${name} gagne la partie.`;
  return `${name} gagne la partie avec ${score} points.`;
}

function band(player, meId, currentId, winnerId) {
  const mine = player.id === meId;
  const turn = player.id === currentId;
  const down = player.status !== "ACTIVE" && player.status !== "BUST";
  const status = player.status === "BUST" ? "OUT" : player.status === "FROZEN" ? "stop" : player.status === "STAYED" ? "resté" : "";
  const busted = player.status === "BUST";
  const bonuses = [
    ...player.mods.map((card) => face({ ...card, kind: "MOD" })),
    ...player.actions.map((card) => face({ ...card, kind: "ACTION" }))
  ].join("");
  const nums = player.numbers.map((card) => face({ ...card, kind: "NUMBER" }, busted)).join("");
  return `
    <article class="tiset-band ${mine ? "is-me" : ""} ${turn ? "is-turn" : ""} ${player.id === winnerId ? "is-winner" : ""} ${down ? "is-down" : ""} ${player.status === "BUST" ? "is-out" : ""}" data-id="${esc(player.id)}" data-status="${esc(player.status)}">
      <header>
        <h2>${esc(player.name)}${mine ? " <em>(moi)</em>" : ""}${turn ? " <em class=\"tiset-turn\">tour</em>" : ""}${player.status === "BUST" ? " <strong class=\"tiset-out-tag\">OUT</strong>" : ""}</h2>
        <p class="tiset-total"><span>Total</span><strong>${player.score}</strong></p>
      </header>
      <div class="tiset-row">
        <div class="tiset-cards">
          <div class="tiset-hand">
            ${bonuses ? `<div class="tiset-mods">${bonuses}</div>` : ""}
            <div class="tiset-nums">${nums || "<span class='empty'>Aucune carte</span>"}</div>
          </div>
        </div>
        <p class="tiset-round"><span>Manche</span><strong data-round-score="${player.roundScore}" data-player="${esc(player.id)}">+${player.roundScore}</strong>${status ? `<small>${status}</small>` : ""}</p>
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
  const over = state.phase === "GAME_OVER" || platform?.status === "POST_GAME";
  const count = Math.max(1, state.players.length);
  const current = state.players.find((player) => player.id === state.currentId);
  return `
    <main class="tiset-table ${platform.displayMode === "SINGLE_SCREEN" ? "is-solo" : "safe-frame"}" data-players="${count}">
      ${state.flash?.type === "SURSIS" ? `<p class="flash-banner">Seconde chance — ${esc(state.flash.name || "un joueur")} reste</p>` : ""}
      <header class="tiset-head tv-head">
        <div>
          <p class="eyebrow">${over ? "Partie terminée" : `Ti-Sèt · Manche ${state.round}${current ? ` · ${esc(current.name)}` : ""}`}</p>
          <h1 class="${over ? "tiset-win-line" : ""}">${over ? esc(winLine(state)) : "Ti-Sèt"}</h1>
        </div>
        ${state.timer ? `<div class="timer-wrap"><div class="timer-bar"><span data-bar></span></div><p class="timer" data-ends-at="${state.timer.phaseEndsAt}" data-total="${state.timer.totalSec}"></p></div>` : ""}
        <aside class="tiset-deck" aria-label="Pioche">
          <span class="tiset-pile"></span>
          <small>${state.deckLeft}</small>
        </aside>
      </header>
      <div class="tiset-board">
        ${state.players.map((player) => band(player, meId, over ? null : state.currentId, over ? state.winnerId : null)).join("")}
      </div>
      ${over ? `<button type="button" class="cta return-btn" data-action="return-lobby">Retour au salon</button>` : ""}
    </main>
  `;
}
