import { lineClues } from './nonogram-engine.mjs';

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Exact O(N * K) line propagation for Nonogram solvability verification.
function deduceLine(line, clues) {
  const n = line.length, k = clues.length;
  const memo = Array.from({ length: n + 1 }, () => new Uint8Array(k + 1));
  memo[n][k] = 1;

  function canPlace(pos, len) {
    if (pos + len > n) return false;
    for (let i = pos; i < pos + len; i++) if (line[i] === -1) return false;
    if (pos + len < n && line[pos + len] === 1) return false;
    return true;
  }

  for (let pos = n - 1; pos >= 0; pos--) {
    for (let ci = k; ci >= 0; ci--) {
      let ok = 0;
      if (line[pos] !== 1 && memo[pos + 1][ci]) ok = 1;
      if (!ok && ci < k) {
        const len = clues[ci];
        if (canPlace(pos, len)) {
          const nextPos = pos + len === n ? n : pos + len + 1;
          if (memo[nextPos][ci + 1]) ok = 1;
        }
      }
      memo[pos][ci] = ok;
    }
  }
  if (!memo[0][0]) return null;

  const reach = Array.from({ length: n + 1 }, () => new Uint8Array(k + 1));
  const canFill = new Uint8Array(n);
  const canEmpty = new Uint8Array(n);
  reach[0][0] = 1;

  for (let pos = 0; pos < n; pos++) {
    for (let ci = 0; ci <= k; ci++) {
      if (!reach[pos][ci]) continue;
      if (line[pos] !== 1 && memo[pos + 1][ci]) {
        reach[pos + 1][ci] = 1;
        canEmpty[pos] = 1;
      }
      if (ci < k) {
        const len = clues[ci];
        if (canPlace(pos, len)) {
          const nextPos = pos + len === n ? n : pos + len + 1;
          if (memo[nextPos][ci + 1]) {
            reach[nextPos][ci + 1] = 1;
            for (let t = pos; t < pos + len; t++) canFill[t] = 1;
            if (pos + len < n) canEmpty[pos + len] = 1;
          }
        }
      }
    }
  }

  const updates = [];
  for (let i = 0; i < n; i++) {
    if (line[i] !== 0) continue;
    if (canFill[i] && !canEmpty[i]) updates.push([i, 1]);
    else if (canEmpty[i] && !canFill[i]) updates.push([i, -1]);
  }
  return updates;
}

export function isLineSolvable(puzzle) {
  const { rows, cols, rowClues, colClues } = puzzle;
  const cells = new Int8Array(rows * cols);
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = 0; r < rows; r++) {
      const line = [];
      for (let c = 0; c < cols; c++) line.push(cells[r * cols + c]);
      const updates = deduceLine(line, rowClues[r]);
      if (!updates) return false;
      for (const [c, val] of updates) { cells[r * cols + c] = val; changed = true; }
    }
    for (let c = 0; c < cols; c++) {
      const line = [];
      for (let r = 0; r < rows; r++) line.push(cells[r * cols + c]);
      const updates = deduceLine(line, colClues[c]);
      if (!updates) return false;
      for (const [r, val] of updates) { cells[r * cols + c] = val; changed = true; }
    }
  }
  for (let i = 0; i < cells.length; i++) if (cells[i] === 0) return false;
  return true;
}

function buildPattern(size, rng) {
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  const symmetric = rng() < 0.65;
  const blobs = size >= 15 ? 7 : 5;
  // Seed coherent rectangular/bar shapes for satisfying human deductions
  for (let b = 0; b < blobs; b++) {
    const h = 2 + Math.floor(rng() * Math.max(3, Math.floor(size * 0.48)));
    const w = 2 + Math.floor(rng() * Math.max(3, Math.floor(size * 0.48)));
    const r0 = Math.floor(rng() * (size - h + 1));
    const c0 = symmetric ? Math.floor(rng() * Math.ceil((size - w + 1) / 2)) : Math.floor(rng() * (size - w + 1));
    const val = b === blobs - 1 && rng() < 0.35 ? 0 : 1;
    for (let r = r0; r < r0 + h; r++) {
      for (let c = c0; c < c0 + w; c++) {
        grid[r][c] = val;
        if (symmetric) grid[r][size - 1 - c] = val;
      }
    }
  }
  // Light structured toggle to hit ideal ~58%-68% fill ratio
  const flips = Math.floor(size * 0.7);
  for (let f = 0; f < flips; f++) {
    const r = Math.floor(rng() * size);
    const c = symmetric ? Math.floor(rng() * Math.ceil(size / 2)) : Math.floor(rng() * size);
    const next = grid[r][c] ? 0 : 1;
    grid[r][c] = next;
    if (symmetric) grid[r][size - 1 - c] = next;
  }
  let filled = 0;
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) filled += grid[r][c];
  const ratio = filled / (size * size);
  if (ratio < 0.45 || ratio > 0.78) return null;
  const rowClues = grid.map(row => lineClues(row));
  const colClues = Array.from({ length: size }, (_, c) => lineClues(grid.map(row => row[c])));
  // Avoid trivial all-empty lines
  if (rowClues.some(cl => !cl.length) || colClues.some(cl => !cl.length)) return null;
  return { rowClues, colClues };
}

export function generateNonogramPuzzle(seed = 1, size = 10, idPrefix = 'unlimited') {
  const safeSize = size === 15 ? 15 : 10;
  for (let offset = 0; offset < 160; offset++) {
    const rng = mulberry32((seed >>> 0) + offset * 6971 + safeSize * 3571);
    const built = buildPattern(safeSize, rng);
    if (!built) continue;
    const puzzle = {
      id: `${idPrefix}-${safeSize}x${safeSize}-${seed >>> 0}`,
      name: `${idPrefix === 'daily' ? 'Daily' : 'Unlimited'} ${safeSize}×${safeSize}`,
      size: `${safeSize} × ${safeSize}`,
      rows: safeSize,
      cols: safeSize,
      rowClues: built.rowClues,
      colClues: built.colClues,
    };
    if (isLineSolvable(puzzle)) return puzzle;
  }
  // Guaranteed line-solvable fallback
  const fallbackGrid = Array.from({ length: safeSize }, (_, r) =>
    Array.from({ length: safeSize }, (_, c) => (r === 0 || r === safeSize - 1 || c === 0 || c === safeSize - 1 || Math.abs(r - c) <= 1) ? 1 : 0));
  return {
    id: `${idPrefix}-${safeSize}x${safeSize}-${seed >>> 0}`,
    name: `${idPrefix === 'daily' ? 'Daily' : 'Unlimited'} ${safeSize}×${safeSize}`,
    size: `${safeSize} × ${safeSize}`,
    rows: safeSize,
    cols: safeSize,
    rowClues: fallbackGrid.map(row => lineClues(row)),
    colClues: Array.from({ length: safeSize }, (_, c) => lineClues(fallbackGrid.map(row => row[c]))),
  };
}

export function dailyNonogramPuzzle(dayStr) {
  let h = 2166136261;
  for (const ch of `puzzlefern-nonogram-daily:${dayStr}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const puzzle = generateNonogramPuzzle(h >>> 0, 10, 'daily');
  return { ...puzzle, id: `daily-${dayStr}`, name: `Daily Nonogram · ${dayStr}` };
}
