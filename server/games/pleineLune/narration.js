import { CAMP_LABEL, ROLE_LABEL } from "./roles.js";

const CAUSE = {
  PACK: "les Prédateurs",
  POISON: "le poison",
  GRIEF: "le chagrin",
  VENGEUR: "le Vengeur",
  VOTE: "le vote du village"
};

function deathLine(death) {
  const role = ROLE_LABEL[death.role] || "Inconnu";
  const cause = CAUSE[death.cause] || "la nuit";
  return `${death.name} quitte le village (${role}, ${cause}).`;
}

export function narrationText(game) {
  const deaths = game.lastNightDeaths || [];
  switch (game.phase) {
    case "ROLE_REVEAL":
      return "La nuit tombe. Chacun découvre qui il est vraiment.";
    case "NIGHT_NOUEUR":
      return "Le Noueur tisse un lien entre deux âmes.";
    case "NIGHT_LIES":
      return "Deux destins viennent de se lier.";
    case "NIGHT_SENTINELLE":
      return "La Sentinelle veille et choisit qui protéger.";
    case "NIGHT_ORACLE":
      return "L'Oracle scrute les songes.";
    case "NIGHT_PREDATEURS":
      return "Les Prédateurs se réveillent et choisissent leur proie.";
    case "NIGHT_ALCHIMISTE":
      return "L'Alchimiste hésite devant ses fioles.";
    case "DAWN_REVEAL":
      if (!deaths.length) return "L'aube se lève. La nuit n'a fait aucune victime.";
      return `L'aube se lève. ${deaths.map(deathLine).join(" ")}`;
    case "VENGEUR_REVENGE":
      return "Le Vengeur brandit son arme une dernière fois.";
    case "DAY_DEBATE":
      return "Le jour se lève. Le village débat.";
    case "DAY_VOTE":
      return "Le village désigne quelqu'un.";
    case "VOTE_RESULT":
      if (!deaths.length) return "Égalité au sommet : personne ne quitte le village.";
      return deaths.map(deathLine).join(" ");
    case "GAME_OVER":
      return `${CAMP_LABEL[game.winner] || "Personne"} l'emporte.`;
    default:
      return "";
  }
}
