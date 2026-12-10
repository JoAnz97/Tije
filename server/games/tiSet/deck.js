export function buildDeck() {
  const cards = [];
  let seq = 0;
  const add = (kind, value) => {
    seq += 1;
    cards.push({ id: `c${seq}`, kind, value });
  };
  add("NUMBER", 0);
  for (let value = 1; value <= 12; value += 1) {
    for (let copy = 0; copy < value; copy += 1) add("NUMBER", value);
  }
  for (const plus of [2, 4, 6, 8, 10]) add("MOD", plus);
  add("MOD", "DOUBLE");
  for (let copy = 0; copy < 3; copy += 1) {
    add("ACTION", "GEL");
    add("ACTION", "TRIPLE");
    add("ACTION", "SURSIS");
  }
  return cards;
}

export function shuffle(items, rng) {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}
