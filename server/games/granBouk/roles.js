// Source unique des textes de rôle. `power` : forme de la cible attendue.
export const ROLES = [
  { id: "VEILLEUSE", number: 1, label: "Veilleuse de brume", power: "ROLE", help: "Choisissez un rôle : la brume l'avale et il ne joue pas." },
  { id: "FLIBUSTIER", number: 2, label: "Flibustier", power: "ROLE", help: "Choisissez un rôle : à son appel, la moitié de ses pièces est à vous." },
  { id: "TROQUEUSE", number: 3, label: "Troqueuse", power: "CARDS", help: "Jetez jusqu'à 3 cartes, repiochez-en autant, plus une." },
  { id: "DOYENNE", number: 4, label: "Doyenne", power: "INCOME", help: "Vos Fêtes rapportent, et vous choisirez en premier à la prochaine manche." },
  { id: "PASSEUR", number: 5, label: "Passeur", power: "INCOME", help: "Vos Ports et vos Marchés rapportent, jusqu'à 4 pièces." },
  { id: "CULTIVATRICE", number: 6, label: "Cultivatrice", power: "INCOME", help: "Vos Jardins rapportent, et personne ne peut détruire chez vous." },
  { id: "BATISSEUR", number: 7, label: "Bâtisseur", power: "BUILDER", help: "Piochez une carte et bâtissez jusqu'à deux fois." },
  { id: "CYCLONE", number: 8, label: "Cyclone", power: "DESTROY", help: "Payez le coût d'un bâtiment adverse pour le raser." }
];

export function roleById(id) {
  return ROLES.find((role) => role.id === id) || null;
}
