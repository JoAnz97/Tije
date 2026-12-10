export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  }[char]));
}

const LOOK = {
  fox: ["#E07A3D", "Fx"],
  bear: ["#8D5A3C", "Br"],
  owl: ["#D6C27A", "Ol"],
  wolf: ["#8E98A8", "Wf"],
  cat: ["#D98A6A", "Ct"],
  rabbit: ["#E7D3C5", "Rb"],
  stag: ["#A9784A", "St"],
  raven: ["#3E4654", "Rv"],
  fox2: ["#C4512C", "F2"],
  boar: ["#6E4A5B", "Bo"],
  otter: ["#3E8F86", "Ot"],
  lynx: ["#C9A227", "Ln"]
};

export const AVATAR_IDS = Object.keys(LOOK);

export function avatarChip(id) {
  const look = LOOK[id] || ["#667084", "?"];
  return `<span class="avatar" style="background:${look[0]}">${look[1]}</span>`;
}
