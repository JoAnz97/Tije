import { esc } from "../../lib/html.js";

const FAMILY = {
  PORT: { symbol: "≈", label: "Port" },
  JARDIN: { symbol: "♣", label: "Jardin" },
  MARCHE: { symbol: "◆", label: "Marché" },
  FETE: { symbol: "★", label: "Fête" }
};
const MONUMENT = { symbol: "▲", label: "Monument" };

/** Contenu d'une carte ; l'appelant choisit la balise qui l'entoure. `withHelp` : effet du monument. */
export function cardFace(card, withHelp = false) {
  const { symbol, label } = FAMILY[card.family] || MONUMENT;
  const points = card.points === card.cost ? "" : ` · ${card.points} pts`;
  return `<b class="gb-cost">${card.price ?? card.cost}</b><span class="gb-name">${esc(card.name)}<small>${symbol} ${label}${points}</small>${withHelp && card.help ? `<small>${esc(card.help)}</small>` : ""}</span>`;
}

export function cardClass(card) {
  return `gb-card gb-${(card.family || "monument").toLowerCase()}`;
}
