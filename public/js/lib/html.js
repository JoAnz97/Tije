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
  fox: "#E07A3D",
  bear: "#8D5A3C",
  owl: "#D6C27A",
  wolf: "#8E98A8",
  cat: "#D98A6A",
  rabbit: "#E7D3C5",
  stag: "#A9784A",
  raven: "#3E4654",
  fox2: "#C4512C",
  boar: "#6E4A5B",
  otter: "#3E8F86",
  lynx: "#C9A227"
};

const SHAPE = {
  fox: '<polygon points="6,10 2,3 9,7"/><polygon points="18,10 22,3 15,7"/><ellipse cx="12" cy="14" rx="8" ry="7"/><ellipse cx="9" cy="13" rx="1.2" ry="1.6"/><ellipse cx="15" cy="13" rx="1.2" ry="1.6"/>',
  bear: '<circle cx="6.5" cy="7" r="3.2"/><circle cx="17.5" cy="7" r="3.2"/><circle cx="12" cy="13.5" r="8"/>',
  owl: '<polygon points="5,8 7,2 10,7"/><polygon points="19,8 17,2 14,7"/><circle cx="12" cy="13" r="8"/><circle cx="9" cy="12" r="2.4"/><circle cx="15" cy="12" r="2.4"/>',
  wolf: '<polygon points="5,9 3,3 9,7"/><polygon points="19,9 21,3 15,7"/><ellipse cx="12" cy="13" rx="8" ry="6.5"/><polygon points="12,14 22,16 12,18"/>',
  cat: '<polygon points="5,11 4,3 10,8"/><polygon points="19,11 20,3 14,8"/><ellipse cx="12" cy="14" rx="8" ry="7"/>',
  rabbit: '<ellipse cx="8" cy="6" rx="2.2" ry="5.5"/><ellipse cx="16" cy="6" rx="2.2" ry="5.5"/><ellipse cx="12" cy="15" rx="7.5" ry="6.5"/>',
  stag: '<polygon points="5,8 2,2 7,6 9,1 11,7"/><polygon points="19,8 22,2 17,6 15,1 13,7"/><ellipse cx="12" cy="14.5" rx="7.5" ry="6.5"/>',
  raven: '<polygon points="12,6 4,12 12,20 14,14 22,12 14,10"/><circle cx="10" cy="11" r="1.3"/>',
  fox2: '<polygon points="5,9 1,2 10,7"/><polygon points="19,9 23,2 14,7"/><ellipse cx="12" cy="14" rx="8" ry="7"/><polygon points="12,15 18,20 12,18"/>',
  boar: '<ellipse cx="12" cy="13" rx="8.5" ry="7"/><rect x="18" y="12" width="5" height="3.2" rx="1.4"/><circle cx="6" cy="8" r="2.2"/><circle cx="11" cy="7.5" r="2.2"/>',
  otter: '<ellipse cx="13" cy="13" rx="8" ry="6"/><ellipse cx="6" cy="16" rx="3.5" ry="2.2"/><circle cx="18" cy="11" r="1.2"/>',
  lynx: '<polygon points="5,10 3,2 10,8"/><polygon points="19,10 21,2 14,8"/><ellipse cx="12" cy="14" rx="8" ry="7"/><rect x="2.5" y="1" width="1.4" height="4"/><rect x="20.1" y="1" width="1.4" height="4"/>'
};

export const AVATAR_IDS = Object.keys(LOOK);

function inkFor(bg) {
  const n = parseInt(bg.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140 ? "#F4F1EA" : "#140e08";
}

export function avatarChip(id) {
  const bg = LOOK[id] || "#667084";
  const ink = inkFor(bg);
  const shape = SHAPE[id] || '<circle cx="12" cy="12" r="7"/>';
  return `<span class="avatar" style="background:${bg};color:${ink}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${shape}</svg></span>`;
}
