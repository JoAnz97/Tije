const CLIP = {
  ROLE_REVEAL: "role_reveal",
  NIGHT_NOUEUR: "night_noueur",
  NIGHT_LIES: "night_lies",
  NIGHT_SENTINELLE: "night_sentinelle",
  NIGHT_ORACLE: "night_oracle",
  NIGHT_PREDATEURS: "night_predateurs",
  NIGHT_ALCHIMISTE: "night_alchimiste",
  VENGEUR_REVENGE: "vengeur",
  DAY_DEBATE: "day_debate",
  DAY_VOTE: "day_vote"
};

export function clipForNarration(state) {
  if (!state?.phase || state.gameId !== "PLEINE_LUNE") return "";
  if (state.phase === "DAWN_REVEAL") {
    const name = (state.lastNightDeaths || []).length ? "dawn_deaths" : "dawn_none";
    return `/audio/pleineLune/${name}.wav`;
  }
  if (state.phase === "VOTE_RESULT") {
    const name = (state.lastNightDeaths || []).length ? "vote_out" : "vote_tie";
    return `/audio/pleineLune/${name}.wav`;
  }
  if (state.phase === "GAME_OVER") {
    const map = { VILLAGE: "win_village", PREDATEURS: "win_predateurs", LIES: "win_lies" };
    const name = map[state.winner] || "win_village";
    return `/audio/pleineLune/${name}.wav`;
  }
  const name = CLIP[state.phase];
  return name ? `/audio/pleineLune/${name}.wav` : "";
}
