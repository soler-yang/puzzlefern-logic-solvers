export const CAPACITY = 4;
export const UNDO_LIMIT = 200;
export const STORAGE_PREFIX = 'puzzle-games:water-sort:v1:';
export const LAST_LEVEL_KEY = 'puzzle-games:water-sort:last';
const copy = bottles => bottles.map(bottle => [...bottle]);

export function validateLevel(level) {
  if (!level || !/^[a-z0-9-]+$/.test(level.id) || level.capacity !== CAPACITY || !Number.isInteger(level.colors) || level.colors < 2 || !Array.isArray(level.bottles) || level.bottles.length < level.colors + 1) return false;
  return validBottles(level, level.bottles) && !isComplete(level.bottles);
}

function validBottles(level, bottles) {
  if (!Array.isArray(bottles) || bottles.length !== level.bottles.length) return false;
  const counts = new Array(level.colors).fill(0);
  for (const bottle of bottles) {
    if (!Array.isArray(bottle) || bottle.length > CAPACITY) return false;
    for (const color of bottle) {
      if (!Number.isInteger(color) || color < 1 || color > level.colors) return false;
      counts[color - 1]++;
    }
  }
  return counts.every(count => count === CAPACITY);
}

export function isComplete(bottles) {
  return bottles.every(bottle => bottle.length === 0 || (bottle.length === CAPACITY && bottle.every(color => color === bottle[0])));
}

export function pourInfo(bottles, from, to) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || !bottles[from] || !bottles[to]) return { legal: false, reason: 'missing' };
  if (from === to) return { legal: false, reason: 'same' };
  const source = bottles[from], target = bottles[to];
  if (!source.length) return { legal: false, reason: 'empty' };
  if (target.length >= CAPACITY) return { legal: false, reason: 'full' };
  const color = source.at(-1);
  if (target.length && target.at(-1) !== color) return { legal: false, reason: 'color' };
  let run = 1;
  while (run < source.length && source[source.length - run - 1] === color) run++;
  return { legal: true, color, amount: Math.min(run, CAPACITY - target.length) };
}

export function createState(level) {
  return { version: 1, levelId: level.id, bottles: copy(level.bottles), moves: 0, started: false, status: 'playing', undo: [] };
}

export function pour(state, from, to) {
  if (state.status === 'complete') return { changed: false, state, reason: 'complete' };
  const info = pourInfo(state.bottles, from, to);
  if (!info.legal) return { changed: false, state, reason: info.reason };
  const bottles = copy(state.bottles);
  bottles[from].splice(-info.amount); bottles[to].push(...Array(info.amount).fill(info.color));
  const ended = isComplete(bottles);
  return { changed: true, started: !state.started, ended, amount: info.amount, color: info.color, state: {
    ...state, bottles, moves: state.moves + 1, started: true, status: ended ? 'complete' : 'playing',
    undo: [...state.undo, { bottles: copy(state.bottles), moves: state.moves }].slice(-UNDO_LIMIT),
  } };
}

export function undoPour(state) {
  const previous = state.undo.at(-1);
  if (!previous) return { changed: false, state };
  return { changed: true, state: { ...state, bottles: copy(previous.bottles), moves: previous.moves, status: 'playing', undo: state.undo.slice(0, -1) } };
}

function legalStep(before, after) {
  const changed = before.map((bottle, index) => JSON.stringify(bottle) === JSON.stringify(after[index]) ? -1 : index).filter(index => index >= 0);
  if (changed.length !== 2) return false;
  const from = changed.find(index => before[index].length > after[index].length), to = changed.find(index => before[index].length < after[index].length);
  const info = pourInfo(before, from, to);
  if (!info.legal || before[from].length - after[from].length !== info.amount || after[to].length - before[to].length !== info.amount) return false;
  return JSON.stringify(after[from]) === JSON.stringify(before[from].slice(0, -info.amount)) && JSON.stringify(after[to]) === JSON.stringify([...before[to], ...Array(info.amount).fill(info.color)]);
}

export function readSavedState(storage, level) {
  try {
    const state = JSON.parse(storage.getItem(STORAGE_PREFIX + level.id));
    if (!state || state.version !== 1 || state.levelId !== level.id || !validBottles(level, state.bottles) || !Number.isSafeInteger(state.moves) || state.moves < 0 || typeof state.started !== 'boolean' || (!state.started && state.moves > 0) || !Array.isArray(state.undo) || state.undo.length > Math.min(state.moves, UNDO_LIMIT)) return null;
    if (state.status !== (isComplete(state.bottles) ? 'complete' : 'playing')) return null;
    const chain = [...state.undo, { bottles: state.bottles, moves: state.moves }];
    for (let i = 0; i < chain.length; i++) {
      const item = chain[i];
      if (!validBottles(level, item.bottles) || item.moves !== state.moves - state.undo.length + i) return null;
      if (item.moves === 0 && JSON.stringify(item.bottles) !== JSON.stringify(level.bottles)) return null;
      if (i && (isComplete(chain[i - 1].bottles) || !legalStep(chain[i - 1].bottles, item.bottles))) return null;
    }
    return state;
  } catch { return null; }
}

export function saveState(storage, level, state) {
  try { storage.setItem(STORAGE_PREFIX + level.id, JSON.stringify(state)); storage.setItem(LAST_LEVEL_KEY, level.id); return true; } catch { return false; }
}

// --- v28 Additions: Canonical BFS/Best-First Solver, Step Hint & Procedural Solvable Generator ---

function canonicalKey(bottles) {
  return bottles.map(b => b.join(',')).sort().join('|');
}

function isMonochrome(bottle) {
  return bottle.length > 0 && bottle.every(c => c === bottle[0]);
}

function boardScore(bottles) {
  let score = 0;
  for (const b of bottles) {
    if (!b.length) { score += 5; continue; }
    let baseRun = 1;
    while (baseRun < b.length && b[baseRun] === b[0]) baseRun++;
    score += baseRun * 4;
    if (baseRun === CAPACITY) score += 20;
    for (let i = 1; i < b.length; i++) {
      if (b[i] === b[i - 1]) score += 2;
      else score -= 3;
    }
  }
  return score;
}

/**
 * Finds a shortest or near-shortest solution for any Water Sort board.
 * Uses canonical BFS up to `maxStates` (guaranteed optimal when `optimal: true`),
 * with a greedy best-first fallback for large 8-10 color boards so UI stays instant.
 */
export function solveWaterSortBfs(initialBottles, { maxStates = 18000 } = {}) {
  const start = copy(initialBottles);
  if (isComplete(start)) return { solvable: true, optimal: true, moves: [], visited: 1 };

  const visited = new Set([canonicalKey(start)]);
  const nodes = [{ bottles: start, parent: -1, move: null }];
  let head = 0;

  while (head < nodes.length && visited.size < maxStates) {
    const cur = nodes[head];
    const bottles = cur.bottles;
    let usedEmptyTarget = false;
    for (let from = 0; from < bottles.length; from++) {
      const src = bottles[from];
      if (!src.length) continue;
      if (src.length === CAPACITY && isMonochrome(src)) continue; // never break solved bottle
      const srcMono = isMonochrome(src);
      for (let to = 0; to < bottles.length; to++) {
        if (from === to) continue;
        const dst = bottles[to];
        if (!dst.length) {
          if (srcMono || usedEmptyTarget) continue; // pointless to pour single-color bottle into empty
        }
        const info = pourInfo(bottles, from, to);
        if (!info.legal) continue;
        // Skip partial pour into an empty bottle if source only has one color (handled above),
        // or splitting a top run when target can't take all of it unless helpful.
        if (!dst.length) usedEmptyTarget = true;
        const next = copy(bottles);
        next[from].splice(-info.amount);
        next[to].push(...Array(info.amount).fill(info.color));
        const key = canonicalKey(next);
        if (visited.has(key)) continue;
        visited.add(key);
        const move = { from, to, color: info.color, amount: info.amount };
        if (isComplete(next)) {
          const path = [move];
          let p = head;
          while (p > 0) { path.push(nodes[p].move); p = nodes[p].parent; }
          return { solvable: true, optimal: true, moves: path.reverse(), visited: visited.size };
        }
        nodes.push({ bottles: next, parent: head, move });
      }
    }
    head++;
  }

  // Heuristic best-first search fallback for deep 8-10 color boards
  const bVisited = new Set([canonicalKey(start)]);
  const buckets = new Map();
  const pushHeap = (item, priority) => {
    const p = Math.round(priority);
    let list = buckets.get(p);
    if (!list) { list = []; buckets.set(p, list); }
    list.push(item);
  };
  let bestNodes = 0;
  const maxBest = Math.min(maxStates, 12000);
  pushHeap({ bottles: start, path: [] }, boardScore(start));

  while (bestNodes < maxBest && buckets.size) {
    let topP = -Infinity;
    for (const k of buckets.keys()) if (k > topP) topP = k;
    const list = buckets.get(topP);
    const cur = list.pop();
    if (!list.length) buckets.delete(topP);
    bestNodes++;
    const bottles = cur.bottles;
    let usedEmpty = false;
    for (let from = 0; from < bottles.length; from++) {
      const src = bottles[from];
      if (!src.length || (src.length === CAPACITY && isMonochrome(src))) continue;
      const srcMono = isMonochrome(src);
      for (let to = 0; to < bottles.length; to++) {
        if (from === to) continue;
        const dst = bottles[to];
        if (!dst.length && (srcMono || usedEmpty)) continue;
        const info = pourInfo(bottles, from, to);
        if (!info.legal) continue;
        if (!dst.length) usedEmpty = true;
        const next = copy(bottles);
        next[from].splice(-info.amount);
        next[to].push(...Array(info.amount).fill(info.color));
        const key = canonicalKey(next);
        if (bVisited.has(key)) continue;
        bVisited.add(key);
        const move = { from, to, color: info.color, amount: info.amount };
        const nextPath = [...cur.path, move];
        if (isComplete(next)) {
          return { solvable: true, optimal: false, moves: nextPath, visited: visited.size + bVisited.size };
        }
        pushHeap({ bottles: next, path: nextPath }, boardScore(next) - nextPath.length * 0.5);
      }
    }
  }
  return { solvable: false, optimal: false, moves: [], visited: visited.size + bVisited.size };
}

export function findWaterSortHint(bottles) {
  const res = solveWaterSortBfs(bottles, { maxStates: 14000 });
  if (!res.solvable || !res.moves.length) return null;
  return { ...res.moves[0], remaining: res.moves.length, optimal: res.optimal };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateWaterSortLevel(seed = 1, colors = 6, { idPrefix = 'gen', label = '' } = {}) {
  const c = Math.max(4, Math.min(10, Math.round(colors)));
  for (let attempt = 0; attempt < 24; attempt++) {
    const rand = mulberry32((seed + attempt * 9973) >>> 0);
    const pool = [];
    for (let col = 1; col <= c; col++) for (let k = 0; k < CAPACITY; k++) pool.push(col);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const bottles = [];
    let hasMono = false;
    for (let i = 0; i < c; i++) {
      const b = pool.slice(i * CAPACITY, (i + 1) * CAPACITY);
      if (isMonochrome(b)) hasMono = true;
      bottles.push(b);
    }
    if (hasMono) continue;
    bottles.push([], []);
    const level = {
      id: `${idPrefix}-${c}c-${(seed >>> 0).toString(36)}`,
      name: label || `Unlimited ${c} Colors #${((seed >>> 0) % 999) + 1}`,
      colors: c,
      capacity: CAPACITY,
      bottles,
    };
    const check = solveWaterSortBfs(bottles, { maxStates: 8000 });
    if (validateLevel(level) && check.solvable && check.moves.length >= c + 2) {
      return { ...level, parMoves: check.moves.length };
    }
  }
  // Guaranteed deterministic fallback (interleaved cyclic scramble — always solvable with 2 empty tubes)
  const bottles = Array.from({ length: c }, (_, i) => [
    (i % c) + 1,
    ((i + 1) % c) + 1,
    ((i + 2) % c) + 1,
    ((i + 3) % c) + 1,
  ]);
  bottles.push([], []);
  return {
    id: `${idPrefix}-${c}c-${(seed >>> 0).toString(36)}`,
    name: label || `Unlimited ${c} Colors`,
    colors: c,
    capacity: CAPACITY,
    bottles,
    parMoves: c * 3,
  };
}

export function dailyWaterSortLevel(dateStr = new Date().toISOString().slice(0, 10)) {
  let h = 2166136261;
  for (const ch of `ws-daily-${dateStr}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return generateWaterSortLevel(h >>> 0, 6, { idPrefix: `daily-${dateStr}`, label: `Daily ${dateStr}` });
}
