import { renderController } from "./controllerView.js";
import { renderTv } from "./tvView.js";

export function renderGame(kind, platform, state, local) {
  if (!state) return "";
  if (kind === "tv") return renderTv(platform, state);
  return renderController(platform, state, local);
}
