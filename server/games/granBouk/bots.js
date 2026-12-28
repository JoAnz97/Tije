const ROLE_FAMILIES = {
  DOYENNE: ["FETE"],
  PASSEUR: ["PORT", "MARCHE"],
  CULTIVATRICE: ["JARDIN"]
};

function countFamilies(city, roleId) {
  const families = ROLE_FAMILIES[roleId] || [];
  return city.filter((card) => families.includes(card.family)).length;
}

function best(items, valueOf) {
  return items.reduce((top, item) => (top === null || valueOf(item) > valueOf(top) ? item : top), null);
}

function any(items, rng) {
  return items[Math.floor(rng() * items.length)];
}

function leaderOf(view) {
  return best(view.players.filter((player) => player.id !== view.me), (player) => player.city.length * 10 + player.score.total);
}

function draftValue(roleId, view, me) {
  if (ROLE_FAMILIES[roleId]) return 1 + countFamilies(me.city, roleId);
  if (roleId === "BATISSEUR") return me.coins >= 4 ? 4 : 2;
  if (roleId === "TROQUEUSE") return view.hand.length >= 2 ? 2 : 1;
  if (roleId === "CYCLONE") return leaderOf(view).city.length >= view.targetBuildings - 2 ? 4 : 1;
  return 2;
}

/** Estime le rôle qu'un adversaire a le plus intérêt à prendre. */
function likelyRole(roles, player, rng) {
  const weights = new Map(roles.map((id) => [id, 1 + countFamilies(player.city, id) + rng() * 2]));
  return best(roles, (id) => weights.get(id));
}

/** Gain attendu du pouvoir d'un monument, en équivalent points. */
function monumentValue(power, city) {
  const count = (test) => city.filter(test).length;
  if (power === "ARBRE") return count((card) => card.cost === 1);
  if (power === "BELVEDERE") return Math.min(count((card) => card.family === "PORT"), count((card) => card.family === "JARDIN"));
  if (power === "PONT") return ["PORT", "JARDIN", "MARCHE", "FETE"].filter((family) => !city.some((card) => card.family === family)).length / 2;
  return power === "HORLOGE" ? 0.5 : 1;
}

export function buildValue(card, city) {
  if (card.power) return card.points + monumentValue(card.power, city);
  const missing = !city.some((item) => item.family === card.family);
  // Points que cette carte ajoute aux monuments déjà bâtis (Arbre, Belvédère).
  const bonus = city
    .filter((item) => item.power === "ARBRE" || item.power === "BELVEDERE")
    .reduce((total, item) => total + monumentValue(item.power, [...city, card]) - monumentValue(item.power, city), 0);
  return card.points + (missing ? 2 : 0) + bonus;
}

function powerPayload(view, me, tactical, rng) {
  const { kind, roles, targets } = view.actions.power;
  if (kind === "ROLE") {
    if (!tactical) return { roleId: any(roles, rng) };
    const rivals = view.players.filter((player) => player.id !== view.me);
    const aim = view.myRoleId === "FLIBUSTIER" ? best(rivals, (player) => player.coins) : leaderOf(view);
    return { roleId: likelyRole(roles, aim, rng) };
  }
  if (kind === "CARDS") {
    const spare = view.hand.filter((card) => me.city.some((item) => item.name === card.name) || card.price > me.coins + 2);
    const cards = tactical ? spare : view.hand.slice(0, 1);
    return cards.length ? { cardIds: cards.slice(0, 3).map((card) => card.id) } : null;
  }
  if (kind === "DESTROY") {
    if (!tactical) return any(targets, rng);
    const leader = leaderOf(view);
    const close = leader.city.length >= view.targetBuildings - 2;
    const options = leader.city.filter((card) => (
      targets.some((target) => target.cardId === card.id) && (close || card.cost <= 1)
    ));
    const card = best(options, (item) => item.points);
    return card ? { playerId: leader.id, cardId: card.id } : null;
  }
  return {};
}

/** Ne lit que la vue privée du siège : le bot n'en sait pas plus qu'un humain. */
export function pickAction(view, difficulty, rng) {
  const tactical = difficulty === "TACTICAL";
  const me = view.players.find((player) => player.id === view.me);
  const act = (actionType, payload = {}) => ({ actionType, payload, delayMs: 900 });

  if (view.draftChoices.length) {
    if (!tactical) return act("DRAFT_PICK", { roleId: any(view.draftChoices, rng) });
    const values = new Map(view.draftChoices.map((id) => [id, draftValue(id, view, me) + rng() * 2]));
    return act("DRAFT_PICK", { roleId: best(view.draftChoices, (id) => values.get(id)) });
  }
  if (view.drawChoice) {
    const card = tactical ? best(view.drawChoice, (item) => buildValue(item, me.city)) : any(view.drawChoice, rng);
    return act("KEEP_CARD", { cardId: card.id });
  }
  const actions = view.actions;
  if (!actions) return null;
  if (actions.coins) {
    const fresh = view.hand.filter((card) => !me.city.some((item) => item.name === card.name));
    const wantsCard = tactical ? !fresh.length : !view.hand.length || rng() < 0.3;
    return act(actions.draw && wantsCard ? "DRAW_CARDS" : "TAKE_COINS");
  }
  // Raser ou troquer passe après la construction ; les autres pouvoirs avant.
  const late = ["CARDS", "DESTROY"].includes(actions.power?.kind);
  const power = actions.power && (!late || !actions.build.length) ? powerPayload(view, me, tactical, rng) : null;
  if (power) return act("USE_POWER", power);
  if (actions.build.length) {
    const cards = view.hand.filter((card) => actions.build.includes(card.id));
    const card = tactical ? best(cards, (item) => buildValue(item, me.city)) : any(cards, rng);
    return act("BUILD", { cardId: card.id });
  }
  return act("END_TURN");
}
