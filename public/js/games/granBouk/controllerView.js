import { avatarChip, esc } from "../../lib/html.js";
import { cardClass, cardFace } from "./cards.js";
import { renderRoleGuide, roleOf } from "./roleGuide.js";

function cardButton(card, action, { disabled = false, selected = false, extra = "" } = {}) {
  return `<button type="button" class="${cardClass(card)} ${selected ? "is-selected" : ""}" data-action="${action}" data-id="${esc(card.id)}" ${extra} ${disabled ? "disabled" : ""}>${cardFace(card, true)}</button>`;
}

function roleButtons(state, ids, action) {
  return ids.map((id) => {
    const role = roleOf(state, id);
    return `<button type="button" class="choice gb-role" data-action="${action}" data-id="${esc(id)}"><b class="gb-cost">${role.number}</b><span><strong>${esc(role.label)}</strong><small>${esc(role.help)}</small></span></button>`;
  }).join("");
}

function powerHtml(state, pick) {
  const power = state.actions.power;
  if (!power) return "";
  if (power.kind === "INCOME") {
    return `<button type="button" class="cta cta-ghost" data-action="gb-power">Pouvoir : toucher ${power.amount} pièce${power.amount > 1 ? "s" : ""}</button>`;
  }
  if (power.kind === "BUILDER") {
    return `<button type="button" class="cta cta-ghost" data-action="gb-power">Pouvoir : 1 carte et 1 chantier de plus</button>`;
  }
  if (!pick.open) return `<button type="button" class="cta cta-ghost" data-action="gb-power-open">Utiliser mon pouvoir</button>`;
  let body = "";
  if (power.kind === "ROLE") body = roleButtons(state, power.roles, "gb-power-role");
  if (power.kind === "CARDS") {
    body = `<p class="fine">Touchez 1 à ${power.max} cartes de votre main, puis validez.</p>
      <button type="button" class="cta" data-action="gb-power-cards" ${pick.cards.length ? "" : "disabled"}>Échanger ${pick.cards.length} carte${pick.cards.length > 1 ? "s" : ""}</button>`;
  }
  if (power.kind === "DESTROY") {
    body = state.players.map((player) => {
      const cards = player.city.filter((card) => power.targets.some((target) => target.cardId === card.id));
      if (!cards.length) return "";
      return `<h3>${esc(player.name)}</h3>${cards.map((card) => cardButton(card, "gb-power-destroy", { extra: `data-player="${esc(player.id)}"` })).join("")}`;
    }).join("");
  }
  return `<section class="panel"><h2>Votre pouvoir</h2>${body}<button type="button" class="text-btn" data-action="gb-power-open">Annuler</button></section>`;
}

function turnHtml(state, pick) {
  const actions = state.actions;
  if (state.drawChoice) {
    return `<p class="lead">Gardez une carte.</p>${state.drawChoice.map((card) => cardButton(card, "gb-keep")).join("")}`;
  }
  return `
    <p class="lead">${actions.coins ? "À vous : prenez une ressource." : actions.build.length ? "Touchez une carte pour la bâtir." : "Terminez votre tour quand vous êtes prêt."}</p>
    ${actions.coins ? `<div class="gb-pair">
      <button type="button" class="cta" data-action="gb-coins">2 pièces</button>
      <button type="button" class="cta" data-action="gb-draw" ${actions.draw ? "" : "disabled"}>Piocher</button>
    </div>` : ""}
    ${powerHtml(state, pick)}
    ${actions.end ? `<button type="button" class="cta" data-action="gb-end">Finir mon tour</button>` : ""}
  `;
}

function handHtml(state, pick) {
  const trading = pick.open && state.actions?.power?.kind === "CARDS";
  const cards = state.hand.map((card) => (trading
    ? cardButton(card, "gb-select", { selected: pick.cards.includes(card.id) })
    : cardButton(card, "gb-build", { disabled: !state.actions?.build.includes(card.id) })));
  return `<h2>Votre main</h2>${cards.join("") || `<p class="empty">Aucune carte.</p>`}`;
}

function roleHtml(state, local) {
  const role = roleOf(state, state.myRoleId);
  if (!role) return "";
  return `<button type="button" class="choice gb-secret" data-action="gb-role" aria-expanded="${Boolean(local.gbRoleOpen)}">${local.gbRoleOpen
    ? `<strong>${role.number}. ${esc(role.label)}</strong><small>${esc(role.help)}</small>`
    : "Toucher pour voir mon rôle"}</button>`;
}

function statusHtml(state) {
  const current = state.players.find((player) => player.id === state.currentId);
  if (state.phase === "DRAFT") return `<p class="lead">${esc(current?.name || "")} choisit un rôle.</p>`;
  if (state.phase === "TURN") return `<p class="lead">${esc(current?.name || "")} joue : ${esc(roleOf(state, state.calledRoleId).label)}.</p>`;
  if (state.phase === "CALL") return `<p class="lead">Appel : ${esc(roleOf(state, state.calledRoleId).label)}…</p>`;
  return `<p class="lead">Fin de la manche.</p>`;
}

function absentHtml(platform) {
  return platform.players.filter((player) => !player.isBot && !player.connected).map((player) => `
    <button type="button" class="target" data-action="convert" data-id="${esc(player.id)}">${avatarChip(player.avatar)}<span>Remplacer ${esc(player.name)} par un bot</span></button>
  `).join("");
}

export function renderController(platform, state, local) {
  const me = state.players.find((player) => player.id === state.me);
  const vip = platform.players.find((player) => player.id === state.me)?.isVip;
  const pick = local.gbPick;
  const over = state.phase === "GAME_OVER";
  let body;
  if (over) {
    const winner = state.players.find((player) => player.id === state.winnerId);
    body = `<h1>${esc(winner?.name || "")} gagne</h1><p class="lead">Votre score : ${me.score.total} points (bâtiments ${me.score.buildings}, familles +${me.score.families}, premier +${me.score.first}, monuments +${me.score.monuments}).</p>
      ${vip ? `<button type="button" class="cta" data-action="return-lobby">Retour au salon</button>` : ""}`;
  } else if (state.draftChoices.length) {
    body = `<p class="lead">Choisissez votre rôle en secret.</p>${roleButtons(state, state.draftChoices, "gb-draft")}${handHtml(state, pick)}`;
  } else {
    body = `${roleHtml(state, local)}${state.actions ? turnHtml(state, pick) : statusHtml(state)}${handHtml(state, pick)}`;
  }
  return `
    <main class="sheet play gb-hand">
      ${vip ? `<div class="host-nav">
        <button type="button" class="text-btn" data-action="return-lobby">Retour</button>
        <button type="button" class="text-btn" data-action="go-home">Accueil</button>
      </div>` : ""}
      <header class="gb-bar">
        <p><strong>${me.coins}</strong> pièces · <strong>${me.city.length}/${state.targetBuildings}</strong> bâtis</p>
        ${state.timer ? `<p class="timer" data-ends-at="${state.timer.phaseEndsAt}" data-total="${state.timer.totalSec}"></p>` : ""}
        <button type="button" class="nav-toggle" data-action="gb-guide" aria-expanded="${Boolean(local.gbGuideOpen)}">Rôles</button>
      </header>
      ${local.gbGuideOpen ? renderRoleGuide(state) : ""}
      ${vip ? absentHtml(platform) : ""}
      ${body}
      ${me.city.length && !over ? `<h2>Votre quartier</h2><ul class="gb-city">${me.city.map((card) => `<li class="${cardClass(card)}">${cardFace(card, true)}</li>`).join("")}</ul>` : ""}
    </main>
  `;
}
