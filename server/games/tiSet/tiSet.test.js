import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDeck } from "./deck.js";
import { hasSeptaine, rowScore } from "./score.js";
import { TiSet } from "./TiSet.js";

let seq = 0;
function n(value) {
  seq += 1;
  return { id: `n${seq}`, kind: "NUMBER", value };
}
function mod(value) {
  seq += 1;
  return { id: `m${seq}`, kind: "MOD", value };
}
function act(value) {
  seq += 1;
  return { id: `a${seq}`, kind: "ACTION", value };
}

function play(deck, settings = {}, extraCbs = {}) {
  const timers = [];
  const now = { t: 1_000_000 };
  const cbs = {
    deck: deck.slice(),
    rng: () => 0,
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
    emitTvState() {},
    emitControllerState() {},
    emitAllControllers() {},
    onGameOver(winner) {
      cbs.winner = winner;
    },
    ...extraCbs
  };
  const players = ["a", "b", "c"].map((id) => ({
    id,
    name: id.toUpperCase(),
    avatar: "fox",
    isBot: false,
    connected: true
  }));
  const game = new TiSet("TEST", players, { targetScore: 200, decisionSec: 15, ...settings }, cbs);
  game.start();
  return { game, cbs };
}

test("paquet 94 cartes", () => {
  assert.equal(buildDeck().length, 94);
});

test("11+5+12 et +4 = 32", () => {
  assert.equal(rowScore({
    status: "ACTIVE",
    numbers: [n(11), n(5), n(12)],
    mods: [mod(4)]
  }), 32);
});

test("mêmes nombres et DOUBLE = 56 ; 3+8+11 DOUBLE = 44", () => {
  assert.equal(rowScore({
    status: "ACTIVE",
    numbers: [n(11), n(5), n(12)],
    mods: [mod("DOUBLE")]
  }), 56);
  assert.equal(rowScore({
    status: "ACTIVE",
    numbers: [n(3), n(8), n(11)],
    mods: [mod("DOUBLE")]
  }), 44);
});

test("zéro ne rapporte rien et compte pour la septaine", () => {
  assert.equal(rowScore({
    status: "ACTIVE",
    numbers: [n(0)],
    mods: []
  }), 0);
  const seven = {
    status: "ACTIVE",
    numbers: [n(0), n(1), n(2), n(3), n(4), n(5), n(6)],
    mods: []
  };
  assert.equal(hasSeptaine(seven), true);
  assert.equal(rowScore(seven), 36);
});

test("distribution et tours commencent à gauche du donneur", () => {
  const { game } = play([n(1), n(2), n(3)]);
  assert.equal(game.dealerIndex, 0);
  assert.equal(game.seat("b").numbers[0].value, 3);
  assert.equal(game.seat("c").numbers[0].value, 2);
  assert.equal(game.seat("a").numbers[0].value, 1);
  assert.equal(game.currentId, "b");
});

test("le premier donneur est tiré au hasard", () => {
  const { game } = play([n(1), n(2), n(3)], {}, { rng: () => 0.5 });
  assert.equal(game.dealerIndex, 1);
  assert.equal(game.seat("c").numbers[0].value, 3);
  assert.equal(game.seat("a").numbers[0].value, 2);
  assert.equal(game.seat("b").numbers[0].value, 1);
  assert.equal(game.currentId, "c");
});

test("doublon : la carte est posée et le joueur est OUT", () => {
  const { game } = play([n(7), n(1), n(2), n(7)]);
  game.handleAction("b", "HIT", {});
  const b = game.seat("b");
  assert.equal(b.status, "BUST");
  assert.equal(b.numbers.length, 2);
  assert.equal(b.numbers[0].value, 7);
  assert.equal(b.numbers[1].value, 7);
  assert.equal(b.numbers[1].out, true);
  assert.equal(rowScore(b), 0);
  assert.equal(hasSeptaine(b), false);
});

test("gel sécurise les points au lieu de les annuler", () => {
  assert.equal(rowScore({ status: "FROZEN", numbers: [n(12), n(11)], mods: [mod(6)] }), 29);
  const { game } = play([act("GEL"), n(10), n(11), n(12)]);
  assert.equal(game.currentId, "b");
  game.handleAction("b", "HIT", {});
  assert.equal(game.pendingAction.actionType, "GEL");
  assert.equal(game.seat("b").actions[0]?.value, "GEL");
  game.handleAction("b", "PICK_TARGET", { targetId: "a" });
  assert.equal(game.seat("a").status, "FROZEN");
  assert.equal(game.seat("a").actions[0]?.value, "GEL");
  assert.equal(game.seat("b").actions.some((card) => card.value === "GEL"), false);
  assert.equal(rowScore(game.seat("a")), 10);
  game.handleAction("c", "STAY", {});
  game.handleAction("b", "STAY", {});
  assert.equal(game.seat("a").score, 10);
  assert.equal(game.seat("b").score, 12);
  assert.equal(game.seat("c").score, 11);
});

test("un sursis seul permet de rester, pour 0 point", () => {
  const { game } = play([n(3), n(1), n(2), act("SURSIS")]);
  assert.equal(game.currentId, "b");
  assert.equal(game.seat("b").numbers.length, 0);
  game.handleAction("b", "STAY", {});
  assert.equal(game.seat("b").status, "STAYED");
  game.handleAction("c", "STAY", {});
  game.handleAction("a", "STAY", {});
  assert.equal(game.seat("b").score, 0);
});

test("sursis : pas de carte supplémentaire, le doublon est jeté", () => {
  const { game } = play([n(4), n(12), n(12), n(11), n(5), act("SURSIS")]);
  const b = game.seat("b");
  assert.equal(b.sursis, true);
  assert.equal(b.numbers.length, 0);
  game.handleAction("b", "HIT", {});
  assert.equal(b.numbers[0].value, 12);
  game.handleAction("c", "STAY", {});
  game.handleAction("a", "STAY", {});
  game.handleAction("b", "HIT", {});
  assert.equal(b.status, "ACTIVE");
  assert.equal(b.sursis, false);
  assert.equal(b.numbers.length, 1);
  assert.equal(b.numbers[0].value, 12);
  assert.equal(game.currentId, "b");
  assert.equal(game.waiting, "DECISION");
  assert.equal(game.flash?.type, "SURSIS");
});

test("seconde sursis offerte à un autre joueur sans sursis", () => {
  const { game } = play([act("SURSIS"), n(4), n(5), act("SURSIS")]);
  assert.equal(game.seat("b").sursis, true);
  game.handleAction("b", "HIT", {});
  assert.equal(game.pendingAction.actionType, "SURSIS");
  assert.equal(game.seat("b").actions.filter((card) => card.value === "SURSIS").length, 2);
  assert.throws(() => game.handleAction("b", "PICK_TARGET", { targetId: "b" }));
  game.handleAction("b", "PICK_TARGET", { targetId: "c" });
  assert.equal(game.seat("c").sursis, true);
  assert.equal(game.seat("b").actions.length, 1);
  assert.equal(game.seat("c").actions[0].value, "SURSIS");
});

test("triple : gel pendant les 3 est défaussé si le joueur saute", () => {
  const { game } = play([
    n(2),
    n(1),
    n(9),
    n(8),
    n(8),
    act("GEL"),
    act("TRIPLE"),
    n(4),
    n(5)
  ]);
  assert.equal(game.pendingAction.actionType, "TRIPLE");
  assert.equal(game.currentId, "a");
  assert.equal(game.seat("a").actions.some((card) => card.value === "TRIPLE"), true);
  game.handleAction("a", "PICK_TARGET", { targetId: "a" });
  assert.equal(game.seat("a").actions.some((card) => card.value === "TRIPLE"), false);
  assert.equal(game.seat("a").status, "BUST");
  assert.equal(game.waiting, "DECISION");
  assert.equal(game.seat("b").status, "ACTIVE");
});

test("septaine +15 et plus haut score gagne", () => {
  const { game, cbs } = play(
    [n(6), n(5), n(4), n(3), n(2), n(1), n(0), n(9), n(8)],
    { targetScore: 15 }
  );
  for (let step = 0; step < 20 && !game.winnerId; step += 1) {
    if (game.waiting !== "DECISION") break;
    if (game.currentId === "a") game.handleAction("a", "HIT", {});
    else game.handleAction(game.currentId, "STAY", {});
  }
  assert.equal(hasSeptaine(game.seat("a")), true);
  assert.equal(game.winnerId, "a");
  assert.equal(cbs.winner, "a");
  assert.equal(game.seat("a").score, 36);
});

test("une carte OUT recyclée n'est plus OUT pour le joueur suivant", () => {
  const { game } = play([n(9), n(8), n(7)]);
  const recycled = { id: "recycled-7", kind: "NUMBER", value: 7, out: true };
  game.deck = [recycled];
  game.waiting = null;
  game.winnerId = null;
  game.flow = "PLAY";
  game.giveCard("a", "HIT");
  const card = game.seat("a").numbers.find((item) => item.id === "recycled-7");
  assert.ok(card);
  assert.equal(Boolean(card.out), false);
  assert.equal(game.seat("a").status, "ACTIVE");
  const shown = game.getPublicState().players.find((player) => player.id === "a")
    .numbers.find((item) => item.id === "recycled-7");
  assert.equal(shown.out, false);
});
