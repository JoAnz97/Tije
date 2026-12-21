import assert from "node:assert/strict";
import { test } from "node:test";
import { checkWinCondition } from "./win.js";

function p(id, role, extra = {}) {
  return { id, role, alive: true, linkedId: null, ...extra };
}

test("village ne gagne pas tant qu'un prédateur lié est vivant", () => {
  const players = new Map([
    ["a", p("a", "PREDATEUR", { linkedId: "b" })],
    ["b", p("b", "HABITANT", { linkedId: "a" })],
    ["c", p("c", "HABITANT")]
  ]);
  assert.equal(checkWinCondition(players), null);
});

test("liés gagnent s'ils sont les deux derniers", () => {
  const players = new Map([
    ["a", p("a", "PREDATEUR", { linkedId: "b" })],
    ["b", p("b", "HABITANT", { linkedId: "a" })],
    ["c", p("c", "HABITANT", { alive: false })]
  ]);
  assert.equal(checkWinCondition(players), "LIES");
});

test("village gagne s'il n'y a plus aucun prédateur", () => {
  const players = new Map([
    ["a", p("a", "HABITANT")],
    ["b", p("b", "ORACLE")],
    ["c", p("c", "PREDATEUR", { alive: false })]
  ]);
  assert.equal(checkWinCondition(players), "VILLAGE");
});
