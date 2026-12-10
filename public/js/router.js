export function screenOf(session) {
  if (!session.platform) {
    if (session.intent === "SOLO") return "SOLO_EMPTY";
    return session.intent === "JOIN" ? "JOIN_FORM" : "HOME";
  }
  const playing = session.platform.status === "IN_GAME" || session.platform.status === "POST_GAME";
  const starting = session.platform.status === "CONFIGURING";
  const solo = session.platform.displayMode === "SINGLE_SCREEN";
  if (session.role === "DISPLAY" && solo) {
    return session.tvGame && playing ? "SOLO_GAME" : "SOLO_LOBBY";
  }
  if (session.role === "DISPLAY") return session.tvGame && (playing || starting) ? "TV_GAME" : "TV_LOBBY";
  if (session.role === "PLAYER") return session.myController && (playing || starting) ? "MOBILE_GAME" : "MOBILE_LOBBY";
  return "HOME";
}
