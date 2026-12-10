export function uniqueNumbers(seat) {
  return seat.numbers.map((card) => card.value);
}

export function hasSeptaine(seat) {
  return seat.numbers.length >= 7;
}

export function rowScore(seat) {
  if (seat.status === "BUST" || seat.status === "FROZEN") return 0;
  const sum = seat.numbers.reduce((total, card) => total + card.value, 0);
  const doubled = seat.mods.some((card) => card.value === "DOUBLE") ? sum * 2 : sum;
  const plus = seat.mods.reduce((total, card) => (
    typeof card.value === "number" ? total + card.value : total
  ), 0);
  const bonus = hasSeptaine(seat) ? 15 : 0;
  return doubled + plus + bonus;
}
