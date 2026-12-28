import { avatarChip, esc } from "../../lib/html.js";
import { cardClass, cardFace } from "./cards.js";
import { roleBadges, roleOf } from "./roleGuide.js";

function headline(state) {
  const current = state.players.find((player) => player.id === state.currentId);
  const role = roleOf(state, state.calledRoleId);
  if (state.phase === "DRAFT") return { title: "Choix des rôles", text: `${current?.name || ""} choisit en secret.` };
  if (state.phase === "CALL") return { title: `${role.number}. ${role.label}`, text: "Qui répond à l'appel ?" };
  if (state.phase === "TURN") return { title: `${role.label} : ${current?.name || ""}`, text: role.help };
  if (state.phase === "ROUND_END") {
    return { title: "Fin de la manche", text: state.firstToFinishId ? "Un quartier est complet : place aux scores." : "Les rôles sont dévoilés." };
  }
  const winner = state.players.find((player) => player.id === state.winnerId);
  return { title: `${winner?.name || ""} gagne la partie`, text: `${winner?.score.total ?? 0} points` };
}

function roleStrip(state) {
  return `<ol class="gb-strip">${state.roleGuide.map((role) => {
    const badges = roleBadges(state, role);
    const note = badges.filter((badge) => badge !== "appelé").join(", ");
    const past = badges.includes("appelé") || badges.includes("écarté");
    return `<li class="${past ? "is-past" : ""} ${role.id === state.calledRoleId ? "is-called" : ""}"><b>${role.number}</b> ${esc(role.label)}${note ? `<small>${note}</small>` : ""}</li>`;
  }).join("")}</ol>`;
}

function district(state, player) {
  const role = roleOf(state, player.roleId);
  return `
    <article class="gb-district ${player.id === state.currentId ? "is-turn" : ""}">
      <header>
        ${avatarChip(player.avatar)}
        <div><h2>${esc(player.name)}</h2><small>${role ? esc(role.label) : "Rôle secret"}${player.id === state.firstPlayerId ? " · 1er au choix" : ""}</small></div>
        <strong>${player.score.total} pts</strong>
      </header>
      <p class="gb-stock">${player.coins} pièces · ${player.handCount} cartes · ${player.city.length}/${state.targetBuildings} bâtis</p>
      <ul>${player.city.map((card) => `<li class="${cardClass(card)}" data-id="${esc(card.id)}">${cardFace(card)}</li>`).join("")}</ul>
    </article>
  `;
}

function scores(state) {
  const rows = state.ranking.map((id) => state.players.find((player) => player.id === id));
  return `
    <table class="gb-scores">
      <thead><tr><th>Joueur</th><th>Bâtiments</th><th>4 familles</th><th>1er complet</th><th>Monuments</th><th>Total</th><th>Pièces</th></tr></thead>
      <tbody>${rows.map((player) => `
        <tr class="${player.id === state.winnerId ? "is-winner" : ""}">
          <td>${esc(player.name)}</td><td>${player.score.buildings}</td><td>+${player.score.families}</td>
          <td>+${player.score.first}</td><td>+${player.score.monuments}</td><td><strong>${player.score.total}</strong></td><td>${player.coins}</td>
        </tr>`).join("")}
      </tbody>
    </table>
  `;
}

export function renderTv(state) {
  const { title, text } = headline(state);
  const over = state.phase === "GAME_OVER";
  return `
    <main class="safe-frame gb-table" data-players="${state.players.length}">
      <header class="tv-head">
        <div>
          <p class="eyebrow">Gran Bouk · Manche ${state.round}/${state.maxRounds}</p>
          <h1>${esc(title)}</h1>
          <p class="gb-help">${esc(text)}</p>
        </div>
        ${state.timer ? `<div class="timer-wrap"><div class="timer-bar"><span data-bar></span></div><p class="timer" data-ends-at="${state.timer.phaseEndsAt}" data-total="${state.timer.totalSec}"></p></div>` : ""}
      </header>
      ${over ? scores(state) : `
        ${roleStrip(state)}
        <div class="gb-board">${state.players.map((player) => district(state, player)).join("")}</div>
        <div class="gb-events">${state.events.slice(-2).map((text) => `<p>${esc(text)}</p>`).join("")}</div>
      `}
    </main>
  `;
}
