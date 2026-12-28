import { FAMILIES } from "./cards.js";
import { roleById } from "./roles.js";

const INCOME = {
  DOYENNE: { families: ["FETE"], max: Infinity },
  PASSEUR: { families: ["PORT", "MARCHE"], max: 4 },
  CULTIVATRICE: { families: ["JARDIN"], max: Infinity }
};

/** Répartit des rôles déjà mélangés : il en reste toujours `count + 1` à proposer. */
export function draftSetup(count, shuffledIds) {
  const faceUpCount = Math.max(0, 6 - count);
  const hiddenCount = count < 7 ? 1 : 0;
  return {
    faceUp: shuffledIds.slice(0, faceUpCount),
    hidden: shuffledIds.slice(faceUpCount, faceUpCount + hiddenCount),
    pool: shuffledIds.slice(faceUpCount + hiddenCount)
  };
}

export function roleIncome(roleId, city) {
  const rule = INCOME[roleId];
  if (!rule) return 0;
  return Math.min(rule.max, city.filter((card) => rule.families.includes(card.family)).length);
}

export function hasMonument(seat, power) {
  return seat.city.some((card) => card.power === power);
}

/** Coût réel pour ce siège, remise du Pont des alizés comprise. */
export function buildCost(card, seat) {
  const newFamily = card.family && !seat.city.some((item) => item.family === card.family);
  return newFamily && hasMonument(seat, "PONT") ? Math.max(1, card.cost - 1) : card.cost;
}

function monumentPoints(seat) {
  const count = (test) => seat.city.filter(test).length;
  let points = 0;
  if (hasMonument(seat, "ARBRE")) points += count((card) => card.cost === 1);
  if (hasMonument(seat, "BELVEDERE")) {
    points += Math.min(count((card) => card.family === "PORT"), count((card) => card.family === "JARDIN"));
  }
  return points;
}

export function stolenCoins(coins) {
  return Math.ceil(coins / 2);
}

/** Protection : la Cultivatrice n'est révélée avant la fin de manche que si elle a joué. */
export function isProtected(seat, targetBuildings) {
  return seat.city.length >= targetBuildings || (seat.roleId === "CULTIVATRICE" && seat.revealed);
}

export function canDestroy(attacker, victim, card, targetBuildings) {
  return attacker.id !== victim.id && !isProtected(victim, targetBuildings) && attacker.coins >= card.cost;
}

export function scoreSeat(seat, firstToFinishId) {
  const buildings = seat.city.reduce((total, card) => total + card.points, 0);
  const families = FAMILIES.every((family) => seat.city.some((card) => card.family === family)) ? 3 : 0;
  const first = seat.id === firstToFinishId ? 2 : 0;
  const monuments = monumentPoints(seat);
  return { buildings, families, first, monuments, total: buildings + families + first + monuments };
}

export function rankSeats(seats, firstToFinishId) {
  return seats.slice().sort((a, b) => (
    scoreSeat(b, firstToFinishId).total - scoreSeat(a, firstToFinishId).total
    || b.coins - a.coins
    || (roleById(a.roleId)?.number || 9) - (roleById(b.roleId)?.number || 9)
  ));
}
