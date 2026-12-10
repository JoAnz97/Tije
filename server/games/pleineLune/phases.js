export const PHASE_SEC = {
  ROLE_REVEAL: 10,
  NIGHT_NOUEUR: 25,
  NIGHT_LIES: 5,
  NIGHT_SENTINELLE: 20,
  NIGHT_ORACLE: 20,
  NIGHT_PREDATEURS: 30,
  NIGHT_ALCHIMISTE: 25,
  DAWN_REVEAL: 8,
  VENGEUR_REVENGE: 20,
  DAY_VOTE: 30,
  VOTE_RESULT: 8
};

export function nightSequence(settings, dayNumber) {
  const roles = settings.roles || {};
  const sequence = [];
  if (dayNumber === 1 && (roles.NOUEUR || 0) > 0) {
    sequence.push("NIGHT_NOUEUR", "NIGHT_LIES");
  }
  if ((roles.SENTINELLE || 0) > 0) sequence.push("NIGHT_SENTINELLE");
  if ((roles.ORACLE || 0) > 0) sequence.push("NIGHT_ORACLE");
  sequence.push("NIGHT_PREDATEURS");
  if ((roles.ALCHIMISTE || 0) > 0) sequence.push("NIGHT_ALCHIMISTE");
  sequence.push("DAWN_REVEAL");
  return sequence;
}
