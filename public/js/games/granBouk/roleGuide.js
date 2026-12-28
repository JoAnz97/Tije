import { esc } from "../../lib/html.js";

export function roleOf(state, roleId) {
  return state.roleGuide.find((role) => role.id === roleId) || null;
}

/** État public d'un rôle ; ne dépend jamais du rôle du joueur. */
export function roleBadges(state, role) {
  const called = roleOf(state, state.calledRoleId);
  const badges = [];
  if (state.faceUpRoles.includes(role.id)) badges.push("écarté");
  if (called && role.number <= called.number) badges.push("appelé");
  if (state.fogRoleId === role.id) badges.push("dans la brume");
  if (state.theftRoleId === role.id) badges.push("visé par le vol");
  return badges;
}

export function renderRoleGuide(state) {
  return `
    <section class="panel gb-guide" aria-label="Aide-mémoire des rôles et des monuments">
      <h2>Les rôles</h2>
      <ol>${state.roleGuide.map((role) => `
        <li>
          <b class="gb-cost">${role.number}</b>
          <p><strong>${esc(role.label)}</strong>${roleBadges(state, role).map((badge) => `<em>${badge}</em>`).join("")}<br>${esc(role.help)}</p>
        </li>
      `).join("")}</ol>
      <h2>Les monuments</h2>
      <ul>${state.monumentGuide.map((item) => `
        <li><p><strong>${esc(item.name)}</strong><br>${esc(item.help)}</p></li>
      `).join("")}</ul>
      <button type="button" class="cta cta-ghost" data-action="gb-guide">Fermer</button>
    </section>
  `;
}
