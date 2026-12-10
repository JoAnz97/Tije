const EXP = new Array(512);
const LOG = new Array(256);
let value = 1;
for (let index = 0; index < 255; index += 1) {
  EXP[index] = value;
  LOG[value] = index;
  value <<= 1;
  if (value & 0x100) value ^= 0x11d;
}
for (let index = 255; index < 512; index += 1) EXP[index] = EXP[index - 255];

function mul(left, right) {
  if (left === 0 || right === 0) return 0;
  return EXP[LOG[left] + LOG[right]];
}

const BLOCKS = {
  1: [{ n: 1, data: 16, ecc: 10 }],
  2: [{ n: 1, data: 28, ecc: 16 }],
  3: [{ n: 1, data: 44, ecc: 26 }],
  4: [{ n: 2, data: 32, ecc: 18 }],
  5: [{ n: 2, data: 43, ecc: 24 }],
  6: [{ n: 4, data: 27, ecc: 16 }]
};

const ALIGN = {
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34]
};

function capacity(version) {
  return BLOCKS[version].reduce((sum, group) => sum + group.n * group.data, 0);
}

function rsRemainder(data, degree) {
  let poly = [1];
  let root = 1;
  for (let index = 0; index < degree; index += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let term = 0; term < poly.length; term += 1) {
      next[term] ^= poly[term];
      next[term + 1] ^= mul(poly[term], root);
    }
    poly = next;
    root = mul(root, 2);
  }
  const rest = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest[0];
    rest.copyWithin(0, 1);
    rest[degree - 1] = 0;
    if (factor !== 0) {
      for (let index = 0; index < degree; index += 1) rest[index] ^= mul(poly[index + 1], factor);
    }
  }
  return rest;
}

function dataBytes(text, version) {
  const bytes = [...new TextEncoder().encode(text)];
  const bits = [];
  const push = (chunk, length) => {
    for (let shift = length - 1; shift >= 0; shift -= 1) bits.push((chunk >>> shift) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  for (const byte of bytes) push(byte, 8);
  const room = capacity(version) * 8;
  push(0, Math.min(4, Math.max(0, room - bits.length)));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let index = 0; index < bits.length; index += 8) {
    let byte = 0;
    for (let shift = 0; shift < 8; shift += 1) byte = (byte << 1) | bits[index + shift];
    data.push(byte);
  }
  const pads = [0xec, 0x11];
  let pad = 0;
  while (data.length < capacity(version)) {
    data.push(pads[pad % 2]);
    pad += 1;
  }
  return data;
}

function interleave(version, data) {
  const blocks = [];
  let offset = 0;
  for (const group of BLOCKS[version]) {
    for (let index = 0; index < group.n; index += 1) {
      const slice = data.slice(offset, offset + group.data);
      offset += group.data;
      blocks.push({ data: slice, ecc: rsRemainder(slice, group.ecc) });
    }
  }
  const out = [];
  const longest = Math.max(...blocks.map((block) => block.data.length));
  for (let index = 0; index < longest; index += 1) {
    for (const block of blocks) if (index < block.data.length) out.push(block.data[index]);
  }
  const eccLength = blocks[0].ecc.length;
  for (let index = 0; index < eccLength; index += 1) {
    for (const block of blocks) out.push(block.ecc[index]);
  }
  return out;
}

function blank(size) {
  return Array.from({ length: size }, () => Array(size).fill(false));
}

function reserveFinder(matrix, reserved, row, col) {
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const y = row + dr;
      const x = col + dc;
      if (y < 0 || x < 0 || y >= matrix.length || x >= matrix.length) continue;
      const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const dark = inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
      matrix[y][x] = dark;
      reserved[y][x] = true;
    }
  }
}

function reserveAlignment(matrix, reserved, row, col) {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const y = row + dr;
      const x = col + dc;
      matrix[y][x] = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      reserved[y][x] = true;
    }
  }
}

function formatBits(mask) {
  let rem = mask;
  for (let index = 0; index < 10; index += 1) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  return ((mask << 10) | rem) ^ 0x5412;
}

function drawFormat(matrix, mask) {
  const bits = formatBits(mask);
  const bit = (index) => ((bits >>> index) & 1) === 1;
  const size = matrix.length;
  for (let index = 0; index <= 5; index += 1) matrix[index][8] = bit(index);
  matrix[7][8] = bit(6);
  matrix[8][8] = bit(7);
  matrix[8][7] = bit(8);
  for (let index = 9; index < 15; index += 1) matrix[8][14 - index] = bit(index);
  for (let index = 0; index < 8; index += 1) matrix[8][size - 1 - index] = bit(index);
  for (let index = 8; index < 15; index += 1) matrix[size - 15 + index][8] = bit(index);
  matrix[size - 8][8] = true;
}

function maskBit(mask, row, col) {
  if (mask === 0) return (row + col) % 2 === 0;
  if (mask === 1) return row % 2 === 0;
  if (mask === 2) return col % 3 === 0;
  if (mask === 3) return (row + col) % 3 === 0;
  if (mask === 4) return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
  if (mask === 5) return ((row * col) % 2) + ((row * col) % 3) === 0;
  if (mask === 6) return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
  return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
}

function penalty(matrix) {
  const size = matrix.length;
  let score = 0;
  const run = (line) => {
    let count = 1;
    for (let index = 1; index < line.length; index += 1) {
      if (line[index] === line[index - 1]) count += 1;
      else {
        if (count >= 5) score += 3 + count - 5;
        count = 1;
      }
    }
    if (count >= 5) score += 3 + count - 5;
  };
  for (let row = 0; row < size; row += 1) run(matrix[row]);
  for (let col = 0; col < size; col += 1) run(matrix.map((row) => row[col]));
  for (let row = 0; row < size - 1; row += 1) {
    for (let col = 0; col < size - 1; col += 1) {
      const color = matrix[row][col];
      if (color === matrix[row][col + 1] && color === matrix[row + 1][col] && color === matrix[row + 1][col + 1]) {
        score += 3;
      }
    }
  }
  let dark = 0;
  for (const row of matrix) for (const cell of row) if (cell) dark += 1;
  score += 10 * Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5);
  return score;
}

export function encodeQr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let version = 1;
  while (version <= 6 && (4 + 8 + bytes.length * 8) > capacity(version) * 8) version += 1;
  if (version > 6) throw new Error("QR trop long");
  const codewords = interleave(version, dataBytes(text, version));
  const size = 21 + (version - 1) * 4;
  const matrix = blank(size);
  const reserved = blank(size);
  reserveFinder(matrix, reserved, 0, 0);
  reserveFinder(matrix, reserved, 0, size - 7);
  reserveFinder(matrix, reserved, size - 7, 0);
  const coords = ALIGN[version] || [];
  for (const row of coords) {
    for (const col of coords) {
      if (reserved[row][col]) continue;
      reserveAlignment(matrix, reserved, row, col);
    }
  }
  for (let index = 0; index < size; index += 1) {
    if (!reserved[6][index]) {
      matrix[6][index] = index % 2 === 0;
      reserved[6][index] = true;
    }
    if (!reserved[index][6]) {
      matrix[index][6] = index % 2 === 0;
      reserved[index][6] = true;
    }
  }
  matrix[size - 8][8] = true;
  reserved[size - 8][8] = true;
  for (let index = 0; index < 9; index += 1) {
    reserved[8][index] = true;
    reserved[index][8] = true;
  }
  for (let index = 0; index < 8; index += 1) {
    reserved[8][size - 1 - index] = true;
    reserved[size - 1 - index][8] = true;
  }
  const bits = [];
  for (const byte of codewords) {
    for (let shift = 7; shift >= 0; shift -= 1) bits.push((byte >>> shift) & 1);
  }
  let cursor = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = col - offset;
        if (reserved[row][x]) continue;
        matrix[row][x] = cursor < bits.length ? bits[cursor] === 1 : false;
        cursor += 1;
      }
    }
    upward = !upward;
  }
  let best = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const copy = matrix.map((row, y) => row.map((cell, x) => (reserved[y][x] ? cell : cell !== maskBit(mask, y, x))));
    drawFormat(copy, mask);
    const score = penalty(copy);
    if (score < bestScore) {
      bestScore = score;
      best = copy;
    }
  }
  return best;
}

export function drawQr(canvas, text) {
  let matrix;
  try {
    matrix = encodeQr(text);
  } catch {
    return;
  }
  const quiet = 4;
  const cells = matrix.length + quiet * 2;
  const scale = Math.max(3, Math.floor(280 / cells));
  const size = cells * scale;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  context.fillStyle = "#F4F1EA";
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#0B1020";
  for (let row = 0; row < matrix.length; row += 1) {
    for (let col = 0; col < matrix.length; col += 1) {
      if (!matrix[row][col]) continue;
      context.fillRect((col + quiet) * scale, (row + quiet) * scale, scale, scale);
    }
  }
}
