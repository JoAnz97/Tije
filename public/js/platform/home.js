import { AVATAR_IDS, avatarChip, esc } from "../lib/html.js";

export function renderHome() {
  return `
    <main class="home">
      <p class="eyebrow">Salon</p>
      <h1>Arcade TV</h1>
      <p class="lead">Un écran pour tout le monde. Un téléphone pour vos secrets.</p>
      <div class="cta-col">
        <button type="button" class="cta" data-action="host">Héberger sur la TV</button>
        <button type="button" class="cta cta-ghost" data-action="show-join">Rejoindre une salle</button>
        <button type="button" class="cta cta-ghost" data-action="solo">Jouer en solo</button>
      </div>
      <p class="fine">Si le serveur redémarre, les salles en cours sont perdues.</p>
    </main>
  `;
}

export function renderJoin(session) {
  const avatars = AVATAR_IDS.map((id) => `
    <button type="button" class="avatar-pick ${id === session.joinAvatar ? "is-selected" : ""}" data-action="avatar" data-avatar="${id}">
      ${avatarChip(id)}
    </button>
  `).join("");
  return `
    <main class="sheet">
      <button type="button" class="text-btn" data-action="home">Retour</button>
      <h1>Rejoindre</h1>
      <label class="field">Code de la salle
        <input id="room-code" maxlength="4" autocapitalize="characters" value="${esc(session.joinCode)}">
      </label>
      <label class="field">Pseudo
        <input id="player-name" maxlength="16" value="${esc(session.joinName)}" placeholder="Votre prénom">
      </label>
      <p class="field-label">Avatar</p>
      <div class="avatar-grid">${avatars}</div>
      <button type="button" class="cta" data-action="join">Entrer dans la salle</button>
    </main>
  `;
}

export function renderSolo() {
  return `
    <main class="sheet">
      <button type="button" class="text-btn" data-action="home">Retour</button>
      <h1>Solo</h1>
      <p class="lead">Aucun jeu solo disponible pour le moment.</p>
    </main>
  `;
}
