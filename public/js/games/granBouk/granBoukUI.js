import { renderController } from "./controllerView.js";
import { renderTv } from "./tvView.js";

export function renderGranBouk(kind, platform, state, local) {
  if (!state) return "";
  return kind === "tv" ? renderTv(state) : renderController(platform, state, local);
}
