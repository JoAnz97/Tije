function mixedIds(players) {
  const mixed = new Set();
  for (const player of players.values()) {
    if (!player.linkedId || mixed.has(player.id)) continue;
    const other = players.get(player.linkedId);
    if (!other) continue;
    const mixedCamp = (player.role === "PREDATEUR") !== (other.role === "PREDATEUR");
    if (mixedCamp) {
      mixed.add(player.id);
      mixed.add(other.id);
    }
  }
  return mixed;
}

export function checkWinCondition(players) {
  const alive = [...players.values()].filter((player) => player.alive);
  if (alive.length === 2) {
    const [first, second] = alive;
    if (first.linkedId === second.id && second.linkedId === first.id) return "LIES";
  }
  const mixed = mixedIds(players);
  const predators = alive.filter((player) => player.role === "PREDATEUR");
  const activePredators = predators.filter((player) => !mixed.has(player.id));
  if (predators.length === 0 && alive.length >= 1) return "VILLAGE";
  if (activePredators.length >= alive.length - activePredators.length) return "PREDATEURS";
  return null;
}
