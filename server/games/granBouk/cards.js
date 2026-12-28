export { shuffle } from "../tiSet/deck.js";

export const FAMILIES = ["PORT", "JARDIN", "MARCHE", "FETE"];

// Un nom par coût, de 1 à 5.
const NAMES = {
  PORT: ["Ponton de bois", "Case à filets", "Chantier de yoles", "Phare du récif", "Grande darse"],
  JARDIN: ["Carré d'ignames", "Bananeraie", "Moulin à manioc", "Serre aux orchidées", "Verger suspendu"],
  MARCHE: ["Étal d'épices", "Charrette à sorbets", "Atelier de vannerie", "Halle aux madras", "Galerie des artisans"],
  FETE: ["Kiosque à tambours", "Piste de danse", "Atelier de masques", "Scène du carnaval", "Théâtre de plein air"]
};
const COPIES = [4, 4, 4, 2, 1];

// Source unique des textes de monument ; `power` identifie l'effet dans les règles.
export const MONUMENTS = [
  { power: "HORLOGE", name: "Horloge des marées", help: "Si la brume vous prive de votre tour, recevez 3 pièces en fin de manche." },
  { power: "PONT", name: "Pont des alizés", help: "Bâtir une famille absente de votre quartier coûte 1 pièce de moins." },
  { power: "ARBRE", name: "Arbre aux lanternes", help: "Fin de partie : +1 point par bâtiment de coût 1 chez vous." },
  { power: "FONTAINE", name: "Fontaine du volcan", help: "Si le Cyclone rase un de vos bâtiments, recevez 3 pièces au lieu d'une." },
  { power: "OBSERVATOIRE", name: "Observatoire des pluies", help: "À chaque appel du Cyclone, présent ou non, recevez 1 pièce." },
  { power: "BELVEDERE", name: "Belvédère du lagon", help: "Fin de partie : +1 point par paire Port et Jardin chez vous." }
];

export function buildDeck() {
  const cards = [];
  const add = (name, family, cost, points) => {
    cards.push({ id: `g${cards.length + 1}`, name, family, cost, points });
  };
  for (const family of FAMILIES) {
    NAMES[family].forEach((name, index) => {
      for (let copy = 0; copy < COPIES[index]; copy += 1) add(name, family, index + 1, index + 1);
    });
  }
  for (const { name, power, help } of MONUMENTS) {
    add(name, null, 6, 8);
    Object.assign(cards.at(-1), { power, help });
  }
  return cards;
}
