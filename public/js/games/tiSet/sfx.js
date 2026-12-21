const FILES = {
  deal: "/audio/tiSet/deal.wav",
  bust: "/audio/tiSet/bust.wav",
  stay: "/audio/tiSet/stay.wav",
  freeze: "/audio/tiSet/freeze.wav",
  sursis: "/audio/tiSet/sursis.wav",
  sept: "/audio/tiSet/sept.wav",
  win: "/audio/tiSet/win.wav"
};

function countCards(player) {
  return (player.numbers?.length || 0) + (player.mods?.length || 0) + (player.actions?.length || 0);
}

export function playSfx(name) {
  const src = FILES[name];
  if (!src) return;
  const audio = new Audio(src);
  audio.play().catch(() => {});
}

export function tickTiSetSfx(session, state) {
  if (!state?.players) return;
  const prev = session.lastTiSetSnap;
  const snap = {
    phase: state.phase,
    flash: state.flash?.type || "",
    players: state.players.map((player) => ({
      id: player.id,
      status: player.status,
      cards: countCards(player),
      nums: player.numbers?.length || 0
    }))
  };
  session.lastTiSetSnap = snap;
  if (!prev) return;

  if (state.phase === "GAME_OVER" && prev.phase !== "GAME_OVER") {
    playSfx("win");
    return;
  }
  if (snap.flash === "SURSIS" && prev.flash !== "SURSIS") {
    playSfx("sursis");
    return;
  }

  const before = new Map(prev.players.map((player) => [player.id, player]));
  for (const player of snap.players) {
    const last = before.get(player.id);
    if (!last) continue;
    if (player.status === "BUST" && last.status !== "BUST") {
      playSfx("bust");
      return;
    }
    if (player.status === "FROZEN" && last.status !== "FROZEN") {
      playSfx("freeze");
      return;
    }
    if (player.status === "STAYED" && last.status !== "STAYED") {
      playSfx("stay");
      return;
    }
    if (player.nums >= 7 && last.nums < 7) {
      playSfx("sept");
      return;
    }
  }
  if (snap.players.some((player) => player.cards > (before.get(player.id)?.cards || 0))) {
    playSfx("deal");
  }
}
