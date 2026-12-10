import { getGameClass, getManifest, listManifests } from "./games/register.js";

export function catalogFor(displayMode) {
  return listManifests().map((manifest) => ({
    gameId: manifest.gameId,
    title: manifest.title,
    tagline: manifest.tagline,
    supportedDisplayModes: manifest.supportedDisplayModes,
    players: manifest.players,
    botDifficulties: manifest.botDifficulties,
    compatible: manifest.supportedDisplayModes.includes(displayMode)
  }));
}

export { getGameClass, getManifest };
