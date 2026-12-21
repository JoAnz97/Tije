const COLS = 7;
const ROWS = 2;
const GAP = 8;
const ASPECT = 5.3 / 4.1;
const MIN_W = 44;

let observer = null;
let watched = null;
let locked = null;

function pxVar(el, name, fallback) {
  const probe = document.createElement("div");
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;width:var(${name});height:0`;
  el.appendChild(probe);
  const value = probe.offsetWidth || fallback;
  probe.remove();
  return value;
}

function boardSpace(table) {
  const board = table.querySelector(".tiset-board");
  const band = table.querySelector(".tiset-band");
  if (!board || !band) return null;
  const styles = getComputedStyle(board);
  const colCount = styles.gridTemplateColumns.split(" ").filter(Boolean).length || 1;
  const players = Number(table.dataset.players) || 1;
  const rowCount = Math.max(1, Math.ceil(players / colCount));
  const gap = parseFloat(styles.gap) || 8;
  const bandW = (board.clientWidth - gap * (colCount - 1)) / colCount;
  const bandH = (board.clientHeight - gap * (rowCount - 1)) / rowCount;
  const header = band.querySelector("header");
  const row = band.querySelector(".tiset-row");
  const round = band.querySelector(".tiset-round");
  const pad = row ? getComputedStyle(row) : null;
  const stacked = Boolean(row && getComputedStyle(row).flexDirection.includes("column"));
  let width = bandW;
  let height = bandH - (header?.offsetHeight || 36);
  if (pad) {
    width -= (parseFloat(pad.paddingLeft) || 0) + (parseFloat(pad.paddingRight) || 0);
    height -= (parseFloat(pad.paddingTop) || 0) + (parseFloat(pad.paddingBottom) || 0);
  }
  if (stacked) height -= (round?.offsetHeight || 28) + 6;
  else width -= (round?.offsetWidth || 72) + 10;
  return { width: Math.max(0, width), height: Math.max(0, height) };
}

function sizeFor(width, height, maxW, maxH) {
  let w = Math.min(maxW, (width - GAP * (COLS - 1)) / COLS);
  let h = Math.min(maxH, (height - GAP * (ROWS - 1)) / ROWS);
  if (w < MIN_W) w = MIN_W;
  if (h / w > ASPECT) h = w * ASPECT;
  else w = h / ASPECT;
  return { w, h };
}

function paintSize(table, w, h) {
  table.style.setProperty("--card-w", `${Math.round(w * 10) / 10}px`);
  table.style.setProperty("--card-h", `${Math.round(h * 10) / 10}px`);
}

function apply(table) {
  const space = boardSpace(table);
  if (!space || space.width < 32 || space.height < 32) return;
  const key = `${table.dataset.players}:${Math.round(space.width / 4) * 4}x${Math.round(space.height / 4) * 4}`;
  if (locked?.key === key) {
    paintSize(table, locked.w, locked.h);
    return;
  }
  const maxW = pxVar(table, "--card-max-w", 80);
  const maxH = pxVar(table, "--card-max-h", 104);
  const { w, h } = sizeFor(space.width, space.height, maxW, maxH);
  locked = { key, w, h };
  paintSize(table, w, h);
}

export function fitTiSetCards(root) {
  const table = root.querySelector(".tiset-table");
  if (!table) {
    observer?.disconnect();
    observer = null;
    watched = null;
    locked = null;
    return;
  }
  apply(table);
  if (!observer) {
    observer = new ResizeObserver(() => {
      if (watched) apply(watched);
    });
  }
  if (watched !== table) {
    observer.disconnect();
    observer.observe(table);
    const board = table.querySelector(".tiset-board");
    if (board) observer.observe(board);
    watched = table;
  }
}
