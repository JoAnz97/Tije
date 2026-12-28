export const ERRORS = {
  ROOM_NOT_FOUND: "Cette salle n'existe pas.",
  ROOM_MISMATCH: "Cette action ne correspond pas à votre salle.",
  ROOM_FULL: "La salle est pleine.",
  ALREADY_IN_GAME: "Vous êtes déjà dans une partie.",
  DISPLAY_TAKEN: "Un écran est déjà lié à cette salle.",
  DISPLAY_MISMATCH: "Cet écran n'est pas celui de la salle.",
  NOT_VIP: "Seul le VIP peut faire cette action.",
  FORBIDDEN_ROLE: "Votre écran ne peut pas faire cette action.",
  INVALID_NAME: "Le pseudo doit contenir de 1 à 16 caractères.",
  INVALID_AVATAR: "Cet avatar n'est pas disponible.",
  INVALID_DIFFICULTY: "Cette difficulté n'existe pas.",
  INVALID_COMP: "Trop de rôles spéciaux pour le nombre de joueurs. Les places restantes sont des Habitants.",
  NOT_ENOUGH_HUMANS: "Pas assez de joueurs humains.",
  NOT_ENOUGH_PLAYERS: "Le nombre de joueurs ne convient pas à ce jeu.",
  GAME_INCOMPATIBLE: "Ce jeu ne se joue pas sur cet écran.",
  UNKNOWN_GAME: "Ce jeu est inconnu.",
  BAD_STATUS: "Action impossible à cette étape.",
  PHASE_MISMATCH: "Cette action n'est pas possible maintenant.",
  INVALID_TARGET: "Cette cible n'est pas valide.",
  ALREADY_SUBMITTED: "Vous avez déjà joué pour cette phase.",
  NOT_ENOUGH_COINS: "Vous n'avez pas assez de pièces.",
  ALREADY_BUILT: "Ce bâtiment est déjà dans votre quartier.",
  LAST_HUMAN: "Le dernier humain ne peut pas être remplacé.",
  TARGET_NOT_DISCONNECTABLE: "Ce joueur est encore là, ou parti depuis moins de 30 secondes.",
  RATE_LIMITED: "Trop de tentatives. Réessayez dans une minute.",
  ROOM_CAP: "Trop de salles ouvertes. Réessayez plus tard.",
  INTERNAL: "Erreur interne."
};

export class PlatformError extends Error {
  constructor(code, message) {
    super(message || ERRORS[code] || ERRORS.INTERNAL);
    this.name = "PlatformError";
    this.code = code;
  }
}
