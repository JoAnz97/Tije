export function pickAction(view, difficulty, rng) {
  if (view.uiMode === "PICK_TARGET") {
    const others = view.targets.filter((target) => target.id !== view.me);
    if (view.pendingAction === "GEL" && others.length && difficulty === "TACTICAL") {
      others.sort((a, b) => b.roundScore - a.roundScore);
      return { actionType: "PICK_TARGET", payload: { targetId: others[0].id }, delayMs: 900 };
    }
    const pool = view.targets.length ? view.targets : [{ id: view.me }];
    const pick = pool[Math.floor(rng() * pool.length)];
    return { actionType: "PICK_TARGET", payload: { targetId: pick.id }, delayMs: 700 };
  }
  if (view.uiMode !== "HIT_STAY") return null;
  const unique = view.myNumbers;
  if (difficulty === "TACTICAL" && view.bustRisk >= 0.4 && unique >= 3) {
    return { actionType: "STAY", payload: {}, delayMs: 800 };
  }
  if (unique >= 6) return { actionType: "STAY", payload: {}, delayMs: 600 };
  if (unique >= 4 && rng() < 0.45) return { actionType: "STAY", payload: {}, delayMs: 900 };
  return { actionType: "HIT", payload: {}, delayMs: 700 };
}
