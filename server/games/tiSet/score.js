export function uniqueNumbers(seat) {
  return liveNumbers(seat).map((card) => card.value);
}

function liveNumbers(seat) {
  return (seat.numbers || []).filter((card) => !card.out);
}

export function hasSeptaine(seat) {
  if (seat.status === "BUST" || seat.status === "FROZEN") return false;
  const unique = new Set(liveNumbers(seat).map((card) => card.value));
  return unique.size >= 7;
}

export function rowScore(seat) {
  if (seat.status === "BUST") return 0;
  const sum = liveNumbers(seat).reduce((total, card) => total + card.value, 0);
  const doubled = seat.mods.some((card) => card.value === "DOUBLE") ? sum * 2 : sum;
  const plus = seat.mods.reduce((total, card) => (
    typeof card.value === "number" ? total + card.value : total
  ), 0);
  const bonus = hasSeptaine(seat) ? 15 : 0;
  return doubled + plus + bonus;
}
