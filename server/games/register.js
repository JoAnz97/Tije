import { GranBouk } from "./granBouk/GranBouk.js";
import { PleineLune } from "./pleineLune/PleineLune.js";
import { TiSet } from "./tiSet/TiSet.js";

export const GAMES = new Map([
  ["PLEINE_LUNE", PleineLune],
  ["TI_SET", TiSet],
  ["GRAN_BOUK", GranBouk]
]);

export function getGameClass(gameId) {
  return GAMES.get(gameId) || null;
}

export function getManifest(gameId) {
  return GAMES.get(gameId)?.getManifest() ?? null;
}

export function listManifests() {
  return [...GAMES.values()].map((Game) => Game.getManifest());
}
