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

function timer(state) {
  if (!state.timer?.totalSec) return "";
  return `
    <div class="timer-wrap">
      <div class="timer-bar"><span data-bar></span></div>
      <p class="timer" data-ends-at="${state.timer.phaseEndsAt}" data-total="${state.timer.totalSec}"></p>
    </div>
  `;
}

function targetButton(target, action, selected, disabled = false) {
  const hover = action === "pack-vote" ? ` data-hover="${esc(target.id)}"` : "";
  return `
    <button type="button" class="target ${selected ? "is-selected" : ""}" data-action="${action}" data-id="${esc(target.id)}"${hover} ${disabled ? "disabled" : ""}>
      ${avatarChip(target.avatar)}
      <span>${esc(target.name)}</span>
    </button>
  `;
}

export function renderController(platform, state, local) {
  const data = state.actionData || {};
  const mode = state.uiMode;
  const locked = data.hasSubmitted ? "disabled" : "";
  let body = "";
  if (mode === "ROLE_CARD") {
    body = data.hasSubmitted
      ? `<p class="lead">En attente des autres joueurs.</p>`
      : `<p class="lead">Lisez votre rôle. Personne d'autre ne doit le voir. Validez quand vous l'avez compris.</p>
        <button type="button" class="cta" data-action="ack-role">J'ai compris</button>`;
  } else if (mode === "SLEEP") {
    body = `<p class="lead">Vous dormez.</p>`;
  } else if (mode === "DEAD_SPECTATOR") {
    body = `<p class="lead">Vous observez le village.</p>`;
  } else if (mode === "GAME_OVER") {
    body = `<h1>${esc(CAMP[state.winner] || "Fin")}</h1>`;
  } else if (mode === "ACTION_NOUEUR") {
    const picks = state.actionData.targets.map((target) => targetButton(target, "link-toggle", local.link.includes(target.id))).join("");
    body = `
      <p class="lead">Choisissez deux joueurs à lier.</p>
      <div class="targets">${picks}</div>
      <button type="button" class="cta" data-action="link-send" ${local.link.length === 2 ? "" : "disabled"}>Sceller le lien</button>
    `;
  } else if (mode === "ACTION_PACK") {
    const mates = (data.packMates || []).map((mate) => {
      const lockedName = state.actionData.targets.find((target) => target.id === mate.lockedTargetId)?.name;
      const hoverName = state.actionData.targets.find((target) => target.id === mate.hoverTargetId)?.name;
      const text = lockedName ? `verrouille ${lockedName}` : hoverName ? `regarde ${hoverName}` : "hésite";
      return `<li>${esc(mate.name)} ${esc(text)}</li>`;
    }).join("");
    body = `
      <p class="lead">Choisissez une proie, puis verrouillez.</p>
      ${mates ? `<ul class="mates">${mates}</ul>` : ""}
      <div class="targets">${data.targets.map((target) => targetButton(target, "pack-vote", data.selectedId === target.id)).join("")}</div>
      <button type="button" class="cta" data-action="pack-lock" ${data.selectedId ? "" : "disabled"}>Verrouiller</button>
    `;
  } else if (mode === "ACTION_ALCHEMIST") {
    const context = data.alchemistContext;
    const victim = context?.nightVictimName
      ? `<p class="lead">Victime de la nuit : ${esc(context.nightVictimName)}.</p>`
      : `<p class="lead">Les Prédateurs n'ont choisi personne.</p>`;
    const poisons = (context?.targets || []).map((target) => targetButton(target, "alch-poison", local.poisonId === target.id)).join("");
    body = `
      ${victim}
      ${context?.canHeal ? `<button type="button" class="choice ${local.heal ? "is-on" : ""}" data-action="alch-heal">Utiliser la guérison</button>` : ""}
      ${context?.canPoison ? `<div class="targets">${poisons}</div>` : `<p>Plus de poison.</p>`}
      <button type="button" class="cta" data-action="alch-send" ${locked}>Valider la nuit</button>
    `;
  } else if (mode === "TARGET_SELECT") {
    body = `
      <div class="targets">${data.targets.map((target) => targetButton(target, "pick-target", false, data.hasSubmitted)).join("")}</div>
      ${state.phase === "DAY_VOTE" ? `<button type="button" class="cta cta-ghost" data-action="vote-blank" ${locked}>Vote blanc</button>` : ""}
    `;
  } else if (mode === "DEBATE_WAIT") {
    body = `
      <p class="lead">Débattez à voix haute, puis passez au vote.</p>
      <button type="button" class="cta" data-action="ready" ${locked}>Passer au vote</button>
    `;
  }
  const board = (state.board || []).map((player) => `
    <li class="${player.alive ? "" : "is-dead"}">${esc(player.name)}${player.revealedRole ? ` — ${esc(ROLE_LABEL[player.revealedRole] || player.revealedRole)}` : ""}</li>
  `).join("");
  const inspect = data.inspectionResult
    ? `<p class="vision">Vision : ${esc(data.inspectionResult.targetName)} est ${esc(ROLE_LABEL[data.inspectionResult.role] || data.inspectionResult.role)}.</p>`
    : "";
  const self = platform?.players?.find((player) => player.id === state.me.id);
  const absent = (platform?.players || []).filter((player) => !player.isBot && !player.connected && player.id !== state.me.id);
  const convert = self?.isVip && state.phase !== "GAME_OVER" && absent.length
    ? `<section class="panel"><h2>Absents</h2>${absent.map((player) => `
        <button type="button" class="text-btn" data-action="convert" data-id="${esc(player.id)}">Remplacer ${esc(player.name)} par un bot</button>
      `).join("")}</section>`
    : "";
  const hostNav = self?.isVip || platform?.displayMode === "SINGLE_SCREEN"
    ? `<div class="host-nav">
        <button type="button" class="text-btn" data-action="return-lobby">Retour</button>
        <button type="button" class="text-btn" data-action="go-home">Accueil</button>
      </div>`
    : "";
  return `
    <main class="sheet play">
      ${hostNav}
      ${timer(state)}
      <p class="narration">${esc(state.narrationText || "")}</p>
      ${inspect}
      ${body}
      ${mode === "DEAD_SPECTATOR" || mode === "GAME_OVER" ? `<ul class="board">${board}</ul>` : ""}
      ${convert}
      ${self?.isVip && (state.phase === "GAME_OVER" || platform?.status === "POST_GAME") ? `<button type="button" class="cta" data-action="return-lobby">Retour au salon</button>` : ""}
    </main>
  `;
}
