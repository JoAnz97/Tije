function randomItem(items, rng) {
  if (!items.length) return null;
  return items[Math.floor(rng() * items.length)];
}

function brief(player) {
  return { id: player.id, name: player.name, avatar: player.avatar };
}

export function emptyMemory() {
  return {
    publicDeaths: [],
    revealedRoles: {},
    voteHistory: [],
    myInspections: [],
    packIds: []
  };
}

export function reconstructMemory(game, playerId) {
  const me = game.players.get(playerId);
  me.isBot = true;
  me.botDifficulty = "TACTICAL";
  me.botMemory = {
    publicDeaths: game.publicDeathLog.slice(),
    revealedRoles: Object.fromEntries(game.publicDeathLog.map((death) => [death.id, death.role])),
    voteHistory: game.voteLog.slice(),
    myInspections: me.inspections.slice(),
    packIds: [...game.players.values()]
      .filter((player) => player.alive && player.role === "PREDATEUR")
      .map((player) => player.id)
  };
}

export function buildBotView(game, botId) {
  const me = game.players.get(botId);
  const living = [...game.players.values()].filter((player) => player.alive);
  const revealedRoles = Object.fromEntries(game.publicDeathLog.map((death) => [death.id, death.role]));
  const view = {
    selfId: botId,
    phase: game.phase,
    role: me.role,
    dayNumber: game.dayNumber,
    targets: [],
    voteHistory: game.voteLog,
    revealedRoles,
    inspections: me.role === "ORACLE" ? me.inspections : [],
    potions: me.role === "ALCHIMISTE" ? { ...me.potions } : null,
    nightVictimId: me.role === "ALCHIMISTE" ? game.nightVictimId : null,
    humanPackVotes: [],
    humanPackHovers: [],
    currentVotes: [],
    myHoverId: me.packHoverId || null,
    myVoteId: me.packVoteId || null
  };

  if (game.phase === "NIGHT_NOUEUR") {
    view.targets = living.map(brief);
  } else if (game.phase === "NIGHT_SENTINELLE") {
    view.targets = living.filter((player) => player.id !== me.lastProtectedId).map(brief);
  } else if (game.phase === "NIGHT_ORACLE") {
    view.targets = living.filter((player) => player.id !== me.id).map(brief);
  } else if (game.phase === "NIGHT_PREDATEURS" && me.role === "PREDATEUR") {
    view.targets = living.filter((player) => player.role !== "PREDATEUR").map(brief);
    for (const player of living) {
      if (player.role !== "PREDATEUR" || player.isBot || player.id === me.id) continue;
      if (player.packVoteId) view.humanPackVotes.push(player.packVoteId);
      if (player.packHoverId) view.humanPackHovers.push(player.packHoverId);
    }
  } else if (game.phase === "NIGHT_ALCHIMISTE") {
    view.targets = living.filter((player) => player.id !== me.id).map(brief);
  } else if (game.phase === "DAY_VOTE") {
    view.targets = living.filter((player) => player.id !== me.id).map(brief);
    if (!game.settings.secretVote) {
      view.currentVotes = living
        .map((player) => player.dayVoteId)
        .filter((targetId) => Boolean(targetId));
    }
  } else if (game.phase === "VENGEUR_REVENGE") {
    view.targets = living.map(brief);
  }
  return view;
}

function delayMs(rng) {
  return 2000 + Math.floor(rng() * 2001);
}

function yesterdayCounts(view) {
  const counts = new Map();
  for (const vote of view.voteHistory) {
    if (vote.day !== view.dayNumber - 1 || !vote.targetId) continue;
    counts.set(vote.targetId, (counts.get(vote.targetId) || 0) + 1);
  }
  return counts;
}

function bestYesterday(view) {
  const counts = yesterdayCounts(view);
  const ranked = view.targets
    .filter((target) => counts.has(target.id))
    .sort((a, b) => counts.get(b.id) - counts.get(a.id) || (a.id < b.id ? -1 : 1));
  return ranked[0] || null;
}

function innocentVoters(view) {
  const innocents = new Set(
    Object.entries(view.revealedRoles)
      .filter(([, role]) => role === "HABITANT")
      .map(([id]) => id)
  );
  const counts = new Map();
  for (const vote of view.voteHistory) {
    if (!vote.targetId || !innocents.has(vote.targetId)) continue;
    counts.set(vote.voterId, (counts.get(vote.voterId) || 0) + 1);
  }
  const ranked = view.targets
    .filter((target) => counts.has(target.id))
    .sort((a, b) => counts.get(b.id) - counts.get(a.id));
  return ranked[0] || null;
}

function pickNovice(view, rng) {
  if (view.phase === "NIGHT_NOUEUR") {
    const first = randomItem(view.targets, rng);
    const rest = view.targets.filter((target) => target.id !== first?.id);
    const second = randomItem(rest, rng);
    if (!first || !second) return null;
    return { actionType: "LINK_PAIR", payload: { targetIds: [first.id, second.id] } };
  }
  if (view.phase === "NIGHT_ALCHIMISTE") {
    const options = [{ heal: false, poisonTargetId: null }];
    const canHeal = Boolean(view.potions?.heal && view.nightVictimId);
    if (canHeal) options.push({ heal: true, poisonTargetId: null });
    if (view.potions?.poison) {
      for (const target of view.targets) {
        options.push({ heal: false, poisonTargetId: target.id });
        if (canHeal) options.push({ heal: true, poisonTargetId: target.id });
      }
    }
    return { actionType: "ALCHEMIST_ACTION", payload: randomItem(options, rng) };
  }
  const target = randomItem(view.targets, rng);
  if (!target) return null;
  if (view.phase === "NIGHT_SENTINELLE") {
    return { actionType: "SENTINEL_PROTECT", payload: { targetId: target.id } };
  }
  if (view.phase === "NIGHT_ORACLE") {
    return { actionType: "ORACLE_INSPECT", payload: { targetId: target.id } };
  }
  if (view.phase === "NIGHT_PREDATEURS") {
    if (view.myHoverId) return { actionType: "PACK_VOTE", payload: { targetId: view.myHoverId } };
    return { actionType: "PACK_HOVER", payload: { targetId: target.id } };
  }
  if (view.phase === "DAY_DEBATE") {
    return { actionType: "READY_TO_VOTE", payload: { ready: true } };
  }
  if (view.phase === "DAY_VOTE") {
    return { actionType: "DAY_VOTE", payload: { targetId: target.id } };
  }
  if (view.phase === "VENGEUR_REVENGE") {
    return { actionType: "VENGEUR_SHOOT", payload: { targetId: target.id } };
  }
  return null;
}

function pickTactical(view, rng) {
  if (view.phase === "NIGHT_PREDATEURS") {
    const aligned = view.humanPackVotes[0] || view.humanPackHovers[0];
    const pick = (aligned && view.targets.some((target) => target.id === aligned))
      ? aligned
      : bestYesterday(view)?.id;
    if (view.myHoverId) {
      return { actionType: "PACK_VOTE", payload: { targetId: pick || view.myHoverId } };
    }
    if (pick) return { actionType: "PACK_HOVER", payload: { targetId: pick } };
    return pickNovice(view, rng);
  }
  if (view.phase === "NIGHT_ORACLE") {
    const seen = new Set(view.inspections.map((item) => item.targetId));
    const unseen = view.targets.filter((target) => !seen.has(target.id));
    const pool = unseen.length ? unseen : view.targets;
    const counts = yesterdayCounts(view);
    const ranked = pool.slice().sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0));
    const target = ranked[0];
    if (!target) return null;
    return { actionType: "ORACLE_INSPECT", payload: { targetId: target.id } };
  }
  if (view.phase === "NIGHT_ALCHIMISTE") {
    let heal = false;
    if (view.potions?.heal && view.nightVictimId) {
      heal = view.nightVictimId === view.selfId || view.dayNumber <= 2;
    }
    let poisonTargetId = null;
    if (view.potions?.poison && view.dayNumber >= 2) {
      const suspect = innocentVoters(view);
      if (suspect && suspect.id !== view.nightVictimId) poisonTargetId = suspect.id;
    }
    return { actionType: "ALCHEMIST_ACTION", payload: { heal, poisonTargetId } };
  }
  if (view.phase === "DAY_VOTE") {
    const suspect = innocentVoters(view);
    if (suspect) return { actionType: "DAY_VOTE", payload: { targetId: suspect.id } };
    if (view.currentVotes.length) {
      const tally = new Map();
      for (const id of view.currentVotes) tally.set(id, (tally.get(id) || 0) + 1);
      const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1]);
      const uniqueLead = ranked.length === 1 || ranked[0][1] > ranked[1][1];
      if (uniqueLead && view.targets.some((target) => target.id === ranked[0][0])) {
        return { actionType: "DAY_VOTE", payload: { targetId: ranked[0][0] } };
      }
    }
    return pickNovice(view, rng);
  }
  return pickNovice(view, rng);
}

export function pickAction(view, difficulty, rng) {
  const choice = difficulty === "TACTICAL" ? pickTactical(view, rng) : pickNovice(view, rng);
  if (!choice) return null;
  const extra = view.phase === "NIGHT_PREDATEURS" && choice.actionType === "PACK_HOVER" ? 1200 : 0;
  return { ...choice, delayMs: delayMs(rng) + extra };
}
