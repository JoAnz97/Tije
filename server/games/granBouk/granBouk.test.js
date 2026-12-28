import assert from "node:assert/strict";
import { test } from "node:test";
import { MONUMENTS, buildDeck } from "./cards.js";
import { buildValue } from "./bots.js";
import { GranBouk } from "./GranBouk.js";
import { ROLES } from "./roles.js";
import { buildCost, draftSetup, rankSeats, roleIncome, scoreSeat, stolenCoins } from "./rules.js";

function seeded(seed) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function setup({ count = 3, bots = false, seed = 1, settings = {}, onEmit } = {}) {
  const timers = [];
  const now = { t: 1_000_000 };
  const out = { winner: null };
  let game = null;
  const cbs = {
    rng: seeded(seed),
    now: () => now.t,
    clock: {
      setTimeout(fn, ms) {
        const handle = { fn, at: now.t + ms };
        timers.push(handle);
        return handle;
      },
      clearTimeout(handle) {
        const index = timers.indexOf(handle);
        if (index >= 0) timers.splice(index, 1);
      }
    },
    emitTvState() { onEmit?.(game); },
    emitControllerState() {},
    emitAllControllers() {},
    onGameOver(winner) { out.winner = winner; }
  };
  const players = Array.from({ length: count }, (_, index) => ({
    id: `p${index}`,
    name: `P${index}`,
    avatar: "fox",
    isBot: bots,
    botDifficulty: bots ? (index % 2 ? "NOVICE" : "TACTICAL") : null,
    connected: true
  }));
  game = new GranBouk("TEST", players, { ...GranBouk.getManifest().defaultSettings, ...settings }, cbs);
  const step = () => {
    timers.sort((a, b) => a.at - b.at);
    const next = timers.shift();
    if (!next) return false;
    now.t = next.at;
    next.fn();
    return true;
  };
  return { game, step, out, now };
}

/** Attribue les rôles puis lance l'appel, sans passer par le draft. */
function withRoles(roleIds, options = {}) {
  const env = setup({ count: roleIds.length, ...options });
  const { game } = env;
  game.start();
  game.faceUpRoles = [];
  game.seats.forEach((seat, index) => { seat.roleId = roleIds[index]; });
  game.callRole(1);
  env.until = (roleId) => {
    for (let guard = 0; guard < 40; guard += 1) {
      if (game.phase === "TURN" && game.seat(game.currentId).roleId === roleId) return game.seat(game.currentId);
      if (game.phase === "TURN") {
        if (!game.turn.resourceDone) game.handleAction(game.currentId, "TAKE_COINS", {});
        game.handleAction(game.currentId, "END_TURN", {});
      } else if (game.phase === "CALL") env.step();
      else break;
    }
    return null;
  };
  return env;
}

const card = (id, family, cost, points = cost) => ({ id, name: `Nom ${id}`, family, cost, points });
const refused = (game, code, ...args) => {
  const before = JSON.stringify([game.seats, game.turn, game.deck, game.discard]);
  assert.throws(() => game.handleAction(...args), (error) => error.code === code);
  assert.equal(JSON.stringify([game.seats, game.turn, game.deck, game.discard]), before);
};
const cardCount = (game) => game.deck.length + game.discard.length + (game.turn?.drawChoice?.length || 0)
  + game.seats.reduce((total, seat) => total + seat.hand.length + seat.city.length, 0);

test("paquet : 66 cartes, identifiants uniques", () => {
  const deck = buildDeck();
  assert.equal(deck.length, 66);
  assert.equal(new Set(deck.map((item) => item.id)).size, 66);
  assert.equal(deck.filter((item) => !item.family).length, 6);
});

test("draft : n + 1 rôles proposés, sans doublon", () => {
  for (let count = 3; count <= 7; count += 1) {
    const { faceUp, hidden, pool } = draftSetup(count, ROLES.map((role) => role.id));
    assert.equal(pool.length, count + 1);
    assert.equal(new Set([...faceUp, ...hidden, ...pool]).size, 8);
    const { game, step } = setup({ count });
    game.start();
    while (game.phase === "DRAFT") step();
    assert.equal(new Set(game.seats.map((seat) => seat.roleId)).size, count);
  }
});

test("exemples chiffrés : vol, revenus, score", () => {
  assert.equal(stolenCoins(5), 3);
  assert.equal(stolenCoins(0), 0);
  const city = [card("a", "PORT", 1), card("b", "PORT", 1), card("c", "PORT", 1), card("d", "MARCHE", 1), card("e", "MARCHE", 1)];
  assert.equal(roleIncome("PASSEUR", city), 4);
  assert.equal(roleIncome("DOYENNE", city), 0);
  const full = [
    card("1", "PORT", 1), card("2", "JARDIN", 2), card("3", "MARCHE", 3), card("4", "FETE", 3),
    card("5", "PORT", 4), card("6", "JARDIN", 5), card("7", null, 6, 8)
  ];
  assert.equal(scoreSeat({ id: "x", city: full }, "x").total, 31);
});

test("égalités : pièces puis plus petit rôle", () => {
  const seat = (id, coins, roleId) => ({ id, coins, roleId, city: [] });
  assert.equal(rankSeats([seat("a", 1, "VEILLEUSE"), seat("b", 2, "CYCLONE")], null)[0].id, "b");
  assert.equal(rankSeats([seat("a", 2, "CYCLONE"), seat("b", 2, "DOYENNE")], null)[0].id, "b");
});

test("brume : le rôle est passé, titulaire caché jusqu'à la fin de manche", () => {
  const { game, until, step } = withRoles(["VEILLEUSE", "DOYENNE", "BATISSEUR"]);
  game.firstPlayerId = "p0";
  until("VEILLEUSE");
  game.handleAction("p0", "USE_POWER", { roleId: "DOYENNE" });
  until("BATISSEUR");
  assert.equal(game.getPublicState().players[1].roleId, null);
  assert.equal(game.firstPlayerId, "p0");
  game.handleAction("p2", "TAKE_COINS", {});
  game.handleAction("p2", "END_TURN", {});
  while (game.phase === "CALL") step();
  assert.equal(game.phase, "ROUND_END");
  assert.equal(game.getPublicState().players[1].roleId, "DOYENNE");
});

test("brume sur le Flibustier : aucun vol", () => {
  const { game, until } = withRoles(["VEILLEUSE", "FLIBUSTIER", "PASSEUR"]);
  until("VEILLEUSE");
  game.handleAction("p0", "USE_POWER", { roleId: "FLIBUSTIER" });
  assert.equal(until("PASSEUR").coins, 2);
});

test("vol : moitié arrondie au supérieur, sans effet sur un rôle absent", () => {
  const { game, until } = withRoles(["FLIBUSTIER", "PASSEUR", "CYCLONE"]);
  game.seat("p1").coins = 5;
  until("FLIBUSTIER");
  refused(game, "INVALID_TARGET", "p0", "USE_POWER", { roleId: "VEILLEUSE" });
  game.handleAction("p0", "USE_POWER", { roleId: "PASSEUR" });
  assert.equal(until("PASSEUR").coins, 2);
  assert.equal(game.seat("p0").coins, 7);

  const other = withRoles(["FLIBUSTIER", "PASSEUR", "CYCLONE"]);
  other.until("FLIBUSTIER");
  other.game.handleAction("p0", "USE_POWER", { roleId: "BATISSEUR" });
  other.until("CYCLONE");
  assert.equal(other.game.seat("p0").coins, 4);
});

test("Troqueuse : autant de cartes, plus une", () => {
  const { game, until } = withRoles(["TROQUEUSE", "PASSEUR", "CYCLONE"]);
  const seat = until("TROQUEUSE");
  refused(game, "INVALID_TARGET", "p0", "USE_POWER", { cardIds: [] });
  refused(game, "INVALID_TARGET", "p0", "USE_POWER", { cardIds: ["inconnue"] });
  game.handleAction("p0", "USE_POWER", { cardIds: seat.hand.slice(0, 2).map((item) => item.id) });
  assert.equal(seat.hand.length, 4);
  refused(game, "PHASE_MISMATCH", "p0", "USE_POWER", { cardIds: [seat.hand[0].id] });
  assert.equal(cardCount(game), 66);
});

test("revenus : Doyenne prend aussi la main, Cultivatrice touche ses Jardins", () => {
  const { game, until } = withRoles(["DOYENNE", "CULTIVATRICE", "CYCLONE"]);
  game.firstPlayerId = "p2";
  game.seat("p0").city = [card("f", "FETE", 1)];
  game.seat("p1").city = [card("j1", "JARDIN", 1), card("j2", "JARDIN", 2)];
  until("DOYENNE");
  game.handleAction("p0", "USE_POWER", {});
  assert.equal(game.seat("p0").coins, 3);
  assert.equal(game.firstPlayerId, "p0");
  until("CULTIVATRICE");
  game.handleAction("p1", "USE_POWER", {});
  assert.equal(game.seat("p1").coins, 4);
});

test("Bâtisseur : une carte et deux constructions", () => {
  const { game, until } = withRoles(["BATISSEUR", "PASSEUR", "CYCLONE"]);
  const seat = until("BATISSEUR");
  seat.coins = 10;
  seat.hand = [card("a", "PORT", 1), card("b", "PORT", 1), card("c", "PORT", 1)];
  refused(game, "PHASE_MISMATCH", "p0", "BUILD", { cardId: "a" });
  game.handleAction("p0", "TAKE_COINS", {});
  game.handleAction("p0", "BUILD", { cardId: "a" });
  refused(game, "PHASE_MISMATCH", "p0", "BUILD", { cardId: "b" });
  game.handleAction("p0", "USE_POWER", {});
  game.handleAction("p0", "BUILD", { cardId: "b" });
  refused(game, "PHASE_MISMATCH", "p0", "BUILD", { cardId: "c" });
  assert.equal(seat.hand.length, 2);
});

test("Cyclone : paie le coût, indemnise, respecte les protections", () => {
  const { game, until } = withRoles(["CYCLONE", "CULTIVATRICE", "PASSEUR"], { settings: { targetBuildings: 5 } });
  game.seat("p1").city = [card("j", "JARDIN", 1)];
  game.seat("p2").city = [card("x", "PORT", 3), card("y", null, 6, 8)];
  const seat = until("CYCLONE");
  seat.coins = 4;
  const before = game.seat("p2").coins;
  refused(game, "INVALID_TARGET", "p0", "USE_POWER", { playerId: "p1", cardId: "j" });
  refused(game, "INVALID_TARGET", "p0", "USE_POWER", { playerId: "p2", cardId: "y" });
  game.handleAction("p0", "USE_POWER", { playerId: "p2", cardId: "x" });
  assert.equal(seat.coins, 1);
  assert.equal(game.seat("p2").coins, before + 1);
  assert.equal(game.seat("p2").city.length, 1);

  const full = withRoles(["CYCLONE", "TROQUEUSE", "PASSEUR"], { settings: { targetBuildings: 5 } });
  full.game.seat("p1").city = [1, 2, 3, 4, 5].map((value) => card(`k${value}`, "PORT", 1));
  full.until("CYCLONE");
  refused(full.game, "INVALID_TARGET", "p0", "USE_POWER", { playerId: "p1", cardId: "k1" });
});

test("Cultivatrice dans la brume : plus de protection", () => {
  const { game, until } = withRoles(["VEILLEUSE", "CULTIVATRICE", "CYCLONE"]);
  game.seat("p1").city = [card("j", "JARDIN", 1)];
  until("VEILLEUSE");
  game.handleAction("p0", "USE_POWER", { roleId: "CULTIVATRICE" });
  until("CYCLONE");
  game.handleAction("p2", "USE_POWER", { playerId: "p1", cardId: "j" });
  assert.equal(game.seat("p1").city.length, 0);
});

test("refus sans effet : joueur, ressource, pièces, doublon", () => {
  const { game, until } = withRoles(["PASSEUR", "DOYENNE", "CYCLONE"]);
  const seat = until("PASSEUR");
  refused(game, "PHASE_MISMATCH", "p1", "TAKE_COINS", {});
  refused(game, "PHASE_MISMATCH", "p0", "END_TURN", {});
  refused(game, "PHASE_MISMATCH", "p0", "INCONNU", {});
  game.handleAction("p0", "TAKE_COINS", {});
  refused(game, "PHASE_MISMATCH", "p0", "TAKE_COINS", {});
  refused(game, "PHASE_MISMATCH", "p0", "DRAW_CARDS", {});
  const cheap = card("a", "PORT", 1);
  seat.hand = [cheap, card("b", null, 6, 8)];
  seat.city = [{ ...cheap, id: "z" }];
  refused(game, "ALREADY_BUILT", "p0", "BUILD", { cardId: "a" });
  refused(game, "NOT_ENOUGH_COINS", "p0", "BUILD", { cardId: "b" });
  refused(game, "INVALID_TARGET", "p0", "BUILD", { cardId: "absente" });
});

test("pioche : 2 vues, 1 gardée ; défausse remélangée ; vide, pièces seulement", () => {
  const { game, until } = withRoles(["PASSEUR", "DOYENNE", "CYCLONE"]);
  until("DOYENNE");
  game.discard.push(...game.deck.splice(0));
  game.handleAction("p1", "DRAW_CARDS", {});
  const [first] = game.turn.drawChoice;
  refused(game, "PHASE_MISMATCH", "p1", "END_TURN", {});
  game.handleAction("p1", "KEEP_CARD", { cardId: first.id });
  assert.equal(game.seat("p1").hand.length, 4);
  assert.equal(cardCount(game), 66);
  game.handleAction("p1", "END_TURN", {});
  game.deck = [];
  game.discard = [];
  until("PASSEUR");
  assert.equal(game.getPrivateState("p0").actions.draw, false);
  refused(game, "PHASE_MISMATCH", "p0", "DRAW_CARDS", {});
});

test("délais : draft et tour avancent seuls, carte à départager comprise", () => {
  const { game, until, step } = withRoles(["PASSEUR", "TROQUEUSE", "CYCLONE"]);
  const first = until("TROQUEUSE");
  game.handleAction("p1", "DRAW_CARDS", {});
  step();
  assert.equal(first.hand.length, 4);
  assert.equal(game.phase, "CALL");
  const next = until("PASSEUR");
  step();
  assert.equal(next.coins, 4);
});

test("conversion en bot et retour de l'humain, au draft puis en tour", () => {
  const { game, step } = setup();
  game.start();
  const drafter = game.currentId;
  game.convertSeatToBot(drafter);
  step();
  assert.ok(game.seat(drafter).roleId);
  game.restoreHuman(drafter);
  while (game.phase !== "TURN") step();
  const id = game.currentId;
  game.convertSeatToBot(id);
  step();
  assert.ok(game.turn.resourceDone || game.turn.drawChoice || game.turn.powerUsed);
  game.restoreHuman(id);
  assert.equal([...game.timers].filter((entry) => entry.kind === "bot").length, 0);
  assert.equal(game.getPrivateState(id).myRoleId, game.seat(id).roleId);
});

test("aide-mémoire : 8 rôles, une phrase chacun", () => {
  const { game } = setup();
  game.start();
  const { roleGuide } = game.getPublicState();
  assert.equal(roleGuide.length, 8);
  for (const role of roleGuide) assert.deepEqual([Boolean(role.help), Object.keys(role).length], [true, 4]);
});

const monument = (power) => ({ ...card(power, null, 6, 8), power });

test("monuments : six effets décrits, remise et points", () => {
  assert.equal(new Set(MONUMENTS.map((item) => item.power)).size, 6);
  assert.ok(buildDeck().filter((item) => !item.family).every((item) => item.power && item.help));
  const bridge = { city: [monument("PONT"), card("p", "PORT", 2)] };
  assert.equal(buildCost(card("a", "JARDIN", 3), bridge), 2);
  assert.equal(buildCost(card("b", "JARDIN", 1), bridge), 1);
  assert.equal(buildCost(card("c", "PORT", 3), bridge), 3);
  assert.equal(buildCost(card("d", null, 6, 8), bridge), 6);
  const city = [card("1", "PORT", 1), card("2", "PORT", 2), card("3", "JARDIN", 1)];
  assert.equal(scoreSeat({ id: "x", city: [...city, monument("ARBRE")] }, null).monuments, 2);
  assert.equal(scoreSeat({ id: "x", city: [...city, monument("BELVEDERE")] }, null).monuments, 1);
  assert.equal(scoreSeat({ id: "x", city }, null).monuments, 0);
});

test("bots : le pouvoir des monuments compte dans le choix", () => {
  const ones = [card("1", "PORT", 1), card("2", "FETE", 1), card("3", "MARCHE", 1)];
  assert.ok(buildValue(monument("ARBRE"), ones) > buildValue(monument("HORLOGE"), ones));
  assert.ok(buildValue(monument("PONT"), []) > buildValue(monument("ARBRE"), []));
  const city = [monument("BELVEDERE"), card("p", "PORT", 1), card("q", "PORT", 2), card("j", "JARDIN", 1)];
  assert.ok(buildValue(card("k", "JARDIN", 2), city) > buildValue(card("r", "PORT", 2), city));
});

test("Pont des alizés : prix affiché et payé", () => {
  const { game, until } = withRoles(["PASSEUR", "DOYENNE", "CYCLONE"]);
  const seat = until("PASSEUR");
  seat.city = [monument("PONT")];
  seat.hand = [card("a", "JARDIN", 5)];
  game.handleAction("p0", "TAKE_COINS", {});
  assert.equal(game.getPrivateState("p0").hand[0].price, 4);
  game.handleAction("p0", "BUILD", { cardId: "a" });
  assert.equal(seat.coins, 0);
});

test("Horloge, Observatoire et Fontaine : pièces reçues", () => {
  const { game, until, step } = withRoles(["VEILLEUSE", "PASSEUR", "CYCLONE"]);
  game.seat("p1").city = [monument("HORLOGE"), monument("OBSERVATOIRE"), { ...monument("FONTAINE"), cost: 1 }];
  until("VEILLEUSE");
  game.handleAction("p0", "USE_POWER", { roleId: "PASSEUR" });
  until("CYCLONE");
  assert.equal(game.seat("p1").coins, 3);
  game.handleAction("p2", "USE_POWER", { playerId: "p1", cardId: "FONTAINE" });
  assert.equal(game.seat("p1").coins, 6);
  game.handleAction("p2", "TAKE_COINS", {});
  game.handleAction("p2", "END_TURN", {});
  while (game.phase === "CALL") step();
  assert.equal(game.seat("p1").coins, 9);
});

test("fin forcée après 15 manches", () => {
  const { game, step, out } = setup();
  game.start();
  while (step());
  assert.equal(game.round, 15);
  assert.equal(game.phase, "GAME_OVER");
  assert.ok(out.winner);
});

/** Aucune donnée secrète dans les vues auxquelles elle n'appartient pas. */
function checkSecrets(game) {
  const views = [[null, game.getPublicState()], ...game.seats.map((seat) => [seat.id, game.getPrivateState(seat.id)])];
  for (const [viewer, view] of views) {
    const text = JSON.stringify(view);
    const secret = [...game.deck];
    if (viewer !== game.currentId) secret.push(...(game.turn?.drawChoice || []));
    for (const seat of game.seats) {
      if (seat.id !== viewer) secret.push(...seat.hand);
      const shown = view.players.find((player) => player.id === seat.id);
      assert.equal(shown.roleId, seat.revealed ? seat.roleId : null);
      assert.equal("hand" in shown, false);
    }
    for (const item of secret) assert.equal(text.includes(`"${item.id}"`), false);
    assert.equal("hiddenRoles" in view || "draftPool" in view, false);
    if (viewer !== game.currentId) assert.equal(view.draftChoices?.length || 0, 0);
  }
}

test("simulation : 200 parties de bots, secrets et cartes conservés", () => {
  const rounds = [];
  for (let index = 0; index < 200; index += 1) {
    const { game, step, out } = setup({
      count: 3 + (index % 5),
      bots: true,
      seed: index + 1,
      onEmit(current) {
        assert.equal(cardCount(current), 66);
        assert.ok(current.seats.every((seat) => seat.coins >= 0));
        if (index < 10) checkSecrets(current);
      }
    });
    game.start();
    let steps = 0;
    while (step()) assert.ok((steps += 1) < 5000);
    assert.equal(game.phase, "GAME_OVER");
    assert.ok(out.winner);
    rounds.push(game.round);
  }
  const natural = rounds.filter((value) => value < 15).length;
  console.log(`manches : moyenne ${(rounds.reduce((a, b) => a + b, 0) / 200).toFixed(1)}, avant la limite ${natural}/200`);
});
