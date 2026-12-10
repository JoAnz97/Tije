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

function play(deck, settings = {}) {
  const timers = [];
  const now = { t: 1_000_000 };
  const cbs = {
    deck: deck.slice(),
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
    }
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

test("doublon de nombre et gel = 0 ce tour", () => {
  assert.equal(rowScore({ status: "BUST", numbers: [n(12)], mods: [] }), 0);
  assert.equal(rowScore({ status: "FROZEN", numbers: [n(12), n(11)], mods: [mod(6)] }), 0);
});

test("gel met la cible à 0 ce tour sans toucher le score de partie", () => {
  const { game } = play([n(9), n(8), act("GEL")]);
  assert.equal(game.waiting, "TARGET");
  assert.equal(game.pendingAction.actionType, "GEL");
  game.handleAction("a", "PICK_TARGET", { targetId: "b" });
  assert.equal(game.seat("b").status, "FROZEN");
  assert.equal(game.seat("b").score, 0);
  assert.equal(rowScore(game.seat("b")), 0);
});

test("sursis : carte immédiate, doublon jeté", () => {
  const { game } = play([n(8), n(7), n(12), act("SURSIS")]);
  const a = game.seat("a");
  assert.equal(a.sursis, true);
  assert.equal(a.numbers[0].value, 12);
  assert.equal(game.waiting, "DECISION");
});

test("sursis sauve un doublon", () => {
  const { game } = play([n(4), n(12), n(5), n(11), n(12), act("SURSIS")]);
  game.handleAction("a", "HIT", {});
  const a = game.seat("a");
  assert.equal(a.status, "ACTIVE");
  assert.equal(a.sursis, false);
  assert.equal(a.numbers.length, 1);
  assert.equal(a.numbers[0].value, 12);
});

test("triple : gel pendant les 3 se joue après, même si cassé", () => {
  const { game } = play([
    n(2),
    n(1),
    n(9),
    n(8),
    n(8),
    act("GEL"),
    act("TRIPLE")
  ]);
  assert.equal(game.waiting, "TARGET");
  assert.equal(game.pendingAction.actionType, "TRIPLE");
  game.handleAction("a", "PICK_TARGET", { targetId: "a" });
  assert.equal(game.seat("a").status, "BUST");
  assert.equal(game.waiting, "TARGET");
  assert.equal(game.pendingAction.actionType, "GEL");
  assert.equal(game.pendingAction.chooserId, "a");
  game.handleAction("a", "PICK_TARGET", { targetId: "b" });
  assert.equal(game.seat("b").status, "FROZEN");
});

test("septaine +15 et plus haut score gagne", () => {
  const { game, cbs } = play(
    [n(6), n(5), n(4), n(3), n(2), n(1), n(11), n(10), n(0)],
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
