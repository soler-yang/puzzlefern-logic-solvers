export const SIZE = 5;
export const HISTORY_LIMIT = 200;
export const SAVE_PREFIX = 'puzzle-games:lights-out:v1:';
export const LAST_PUZZLE_KEY = 'puzzle-games:lights-out:last';
const supportedSize = size => [3, 4, 5].includes(size);
const inBounds = (index, size) => Number.isInteger(index) && index >= 0 && index < size * size;
const validIndex = index => inBounds(index, SIZE);
const validCells = (cells, size = SIZE) => supportedSize(size) && Array.isArray(cells) && cells.length === size * size && Array.from(cells).every(value => value === 0 || value === 1);

export function affectedCells(index, size = SIZE) {
  if (!supportedSize(size) || !inBounds(index, size)) return [];
  const row = Math.floor(index / size), col = index % size;
  const neighbors = [index];
  if (row > 0) neighbors.push(index - size);
  if (col > 0) neighbors.push(index - 1);
  if (col < size - 1) neighbors.push(index + 1);
  if (row < size - 1) neighbors.push(index + size);
  return neighbors;
}

export function flipCells(cells, index, size = SIZE) {
  if (!validCells(cells, size) || !inBounds(index, size)) return null;
  const next = [...cells];
  affectedCells(index, size).forEach(cell => { next[cell] ^= 1; });
  return next;
}

export function isComplete(cells) { return validCells(cells) && cells.every(value => value === 0); }
export function validPuzzle(puzzle) { return !!puzzle && typeof puzzle.id === 'string' && puzzle.id.length > 0 && puzzle.size === SIZE && validCells(puzzle.start) && !isComplete(puzzle.start); }

// Each row holds the switches that affect one lamp plus its required parity (RHS).
function reduceSystem(cells, size) {
  const count = cells.length, rhs = 1 << count;
  const rows = cells.map((value, index) => affectedCells(index, size).reduce((mask, cell) => mask | (1 << cell), value ? rhs : 0));
  const pivots = [];
  for (let col = 0; col < count; col++) {
    const found = rows.findIndex((row, index) => index >= pivots.length && (row & (1 << col)));
    if (found < 0) continue;
    const pivot = pivots.length; [rows[pivot], rows[found]] = [rows[found], rows[pivot]];
    for (let row = 0; row < count; row++) {
      if (row !== pivot && (rows[row] & (1 << col))) rows[row] ^= rows[pivot];
    }
    pivots.push(col);
  }
  return { rows, pivots, rhs };
}

// Game saves and generation records use this particular solution, with all free switches off.
export function solveBoard(cells) {
  if (!validCells(cells)) return null;
  const { rows, pivots, rhs } = reduceSystem(cells, SIZE);
  return rows.includes(rhs) ? null : pivots.filter((_, row) => rows[row] & rhs);
}

function indicesInMask(mask, count) {
  const indices = [];
  for (let i = 0; i < count; i++) if (mask & (1 << i)) indices.push(i);
  return indices;
}

function quietBasis(pivots, rows, count) {
  const basis = [];
  for (let col = 0; col < count; col++) {
    if (pivots.includes(col)) continue;
    const freeBit = 1 << col;
    const quiet = pivots.reduce((mask, pivotCol, row) => (rows[row] & freeBit) ? mask | (1 << pivotCol) : mask, freeBit);
    basis.push(quiet);
  }
  return basis;
}

// The symmetric toggle matrix uses the same quiet patterns for switches and
// lamps. An odd number of lit lamps on any quiet pattern proves the board unreachable.
export function findParityConflict(cells, size) {
  const { pivots, rows } = reduceSystem(cells, size);
  for (const mask of quietBasis(pivots, rows, cells.length)) {
    const indices = indicesInMask(mask, cells.length);
    if (indices.reduce((parity, index) => parity ^ cells[index], 0)) return indices;
  }
  return [];
}

export function solveLightsOut(cells, size = SIZE) {
  if (!validCells(cells, size)) throw new RangeError('Expected a square board of 0s and 1s of size 3, 4, or 5.');
  const { rows, pivots, rhs } = reduceSystem(cells, size);
  if (rows.includes(rhs)) return { solvable: false, presses: null, totalSolutions: 0 };

  // Each free column yields one independent quiet pattern. Adding it to every
  // solution found so far doubles the affine set without counting any mask twice.
  const base = pivots.reduce((mask, col, row) => (rows[row] & rhs) ? mask | (1 << col) : mask, 0);
  const solutions = [base];
  for (const quiet of quietBasis(pivots, rows, cells.length)) {
    solutions.push(...solutions.map(mask => mask ^ quiet));
  }
  const routes = solutions.map(mask => indicesInMask(mask, cells.length));
  const presses = routes.reduce((best, route) => route.length < best.length ? route : best);

  // Row order is a light chase: after the opening row, each switch clears the lamp above it.
  let board = cells;
  const chaseSteps = presses.map(index => {
    board = flipCells(board, index, size);
    return { index, cells: board };
  });
  return { solvable: true, presses, minPresses: presses.length, totalSolutions: solutions.length, chaseSteps };
}

export function canonicalBoard(cells) {
  if (!validCells(cells)) return null;
  const variants = [];
  for (let mirror = 0; mirror < 2; mirror++) for (let turn = 0; turn < 4; turn++) {
    const transformed = Array(25).fill(0);
    cells.forEach((value, index) => {
      let row = Math.floor(index / SIZE), col = index % SIZE;
      if (mirror) col = SIZE - 1 - col;
      for (let rotate = 0; rotate < turn; rotate++) [row, col] = [col, SIZE - 1 - row];
      transformed[row * SIZE + col] = value;
    });
    variants.push(transformed.join(''));
  }
  return variants.sort()[0];
}

export function createState(puzzle) {
  if (!validPuzzle(puzzle) || solveBoard(puzzle.start) === null) throw new Error('Invalid Lights Out puzzle');
  return { version: 1, puzzleId: puzzle.id, cells: [...puzzle.start], selected: 0, previewTap: false, moves: 0, history: [], status: 'ready' };
}

export function toggle(puzzle, state, index) {
  if (!validIndex(index) || state.status === 'complete') return { changed: false, state };
  const cells = flipCells(state.cells, index);
  if (!cells) return { changed: false, state };
  const complete = isComplete(cells);
  return { changed: true, started: state.moves === 0, ended: complete, affected: affectedCells(index),
    state: { ...state, cells, selected: index, moves: state.moves + 1, history: [...state.history, index].slice(-HISTORY_LIMIT), status: complete ? 'complete' : 'playing' } };
}

export function undo(puzzle, state) {
  if (!state.history.length) return { changed: false, state };
  const index = state.history.at(-1), cells = flipCells(state.cells, index), moves = state.moves - 1;
  return { changed: true, state: { ...state, cells, selected: index, moves, history: state.history.slice(0, -1), status: moves ? 'playing' : 'ready' } };
}

export function validateState(puzzle, input) {
  if (!validPuzzle(puzzle) || !input || input.version !== 1 || input.puzzleId !== puzzle.id || !validCells(input.cells) || !validIndex(input.selected) || typeof input.previewTap !== 'boolean' || !Number.isSafeInteger(input.moves) || input.moves < 0 || !Array.isArray(input.history) || input.history.length > HISTORY_LIMIT || input.history.length > input.moves || !Array.from(input.history).every(validIndex) || !['ready', 'playing', 'complete'].includes(input.status) || solveBoard(input.cells) === null) return null;
  if ((input.status === 'complete') !== isComplete(input.cells) || (input.status === 'ready') !== (input.moves === 0)) return null;
  let backward = [...input.cells], remainingMoves = input.moves;
  for (const index of [...input.history].reverse()) {
    backward = flipCells(backward, index); remainingMoves--;
    if (isComplete(backward)) return null; // A completed board cannot have later moves.
  }
  if (!remainingMoves && backward.some((value, index) => value !== puzzle.start[index])) return null;
  return { version: 1, puzzleId: puzzle.id, cells: [...input.cells], selected: input.selected, previewTap: input.previewTap, moves: input.moves, history: [...input.history], status: input.status };
}

export function readSavedState(storage, puzzle) {
  try { const raw = storage?.getItem(SAVE_PREFIX + puzzle.id); return typeof raw === 'string' && raw.length <= 20000 ? validateState(puzzle, JSON.parse(raw)) : null; } catch { return null; }
}
export function saveState(storage, puzzle, state) {
  try { storage.setItem(SAVE_PREFIX + puzzle.id, JSON.stringify(state)); storage.setItem(LAST_PUZZLE_KEY, puzzle.id); return true; } catch { return false; }
}
