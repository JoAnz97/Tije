export const NUMBER_WORD = [
  "ZÉRO", "UN", "DEUX", "TROIS", "QUATRE", "CINQ", "SIX",
  "SEPT", "HUIT", "NEUF", "DIX", "ONZE", "DOUZE"
];

export function cardFace(card) {
  if (card.value === "DOUBLE") return { main: "×2", sub: "DOUBLE" };
  if (card.value === "GEL") return { main: "GEL", sub: "hors jeu" };
  if (card.value === "TRIPLE") return { main: "3", sub: "TRIPLE" };
  if (card.value === "SURSIS") return { main: "!", sub: "SURSIS" };
  if (card.kind === "MOD" && typeof card.value === "number") {
    return { main: `+${card.value}`, sub: "BONUS" };
  }
  return { main: String(card.value), sub: NUMBER_WORD[card.value] || "" };
}
