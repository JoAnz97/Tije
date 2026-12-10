import { renderController } from "./controllerView.js";
import { renderTv } from "./tvView.js";

export function renderTiSet(kind, platform, state, local) {
  if (!state) return "";
  if (kind === "tv") return renderTv(platform, state, local);
  return renderController(platform, state);
}
