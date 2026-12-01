export const SAVE_PREFIX = 'puzzle-games:nonogram:v1:';
export const LAST_PUZZLE_KEY = 'puzzle-games:nonogram:last';
export const HISTORY_LIMIT = 200;
const CELL_VALUES = [-1, 0, 1];

export function lineClues(cells) {
  const groups = []; let length = 0;
  for (const cell of [...cells, 0]) {
    if (cell === 1) length++;
    else if (length) { groups.push(length); length = 0; }
  }
  return groups;
}
const same = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);
export function checkBoard(puzzle, cells) {
  if (!Array.isArray(cells) || cells.length !== puzzle.rows * puzzle.cols || cells.some(n => !CELL_VALUES.includes(n))) return { complete: false, rows: [], cols: [] };
  const rows = puzzle.rowClues.map((clues, row) => same(clues, lineClues(cells.slice(row * puzzle.cols, (row + 1) * puzzle.cols))));
  const cols = puzzle.colClues.map((clues, col) => same(clues, lineClues(Array.from({ length: puzzle.rows }, (_, row) => cells[row * puzzle.cols + col]))));
  return { complete: rows.every(Boolean) && cols.every(Boolean), rows, cols };
}
export function createState(puzzle) {
  return { version: 1, puzzleId: puzzle.id, cells: Array(puzzle.rows * puzzle.cols).fill(0), history: [], selected: 0, mode: 'fill', moves: 0, status: 'ready' };
}
export function setCell(puzzle, state, index, value) {
  if (state.status === 'complete' || !Number.isInteger(index) || index < 0 || index >= state.cells.length || !CELL_VALUES.includes(value) || state.cells[index] === value) return { changed: false, state };
  const cells = [...state.cells]; cells[index] = value;
  const complete = checkBoard(puzzle, cells).complete;
  const next = { ...state, cells, selected: index, history: [...state.history, { index, before: state.cells[index], after: value }].slice(-HISTORY_LIMIT), moves: state.moves + 1, status: complete ? 'complete' : 'playing' };
  return { changed: true, state: next, started: state.moves === 0, ended: complete };
}
export function paintCell(puzzle, state, index, mode = state.mode) {
  if (!['fill', 'cross', 'erase'].includes(mode)) return { changed: false, state };
  const value = mode === 'fill' ? 1 : mode === 'cross' ? -1 : 0;
  return setCell(puzzle, state, index, state.cells[index] === value ? 0 : value);
}
export function undo(puzzle, state) {
  if (!state.history.length) return { changed: false, state };
  const history = state.history.slice(0, -1), last = state.history.at(-1), cells = [...state.cells];
  cells[last.index] = last.before;
  return { changed: true, state: { ...state, cells, history, selected: last.index, moves: state.moves + 1, status: checkBoard(puzzle, cells).complete ? 'complete' : 'playing' } };
}
export function validateState(puzzle, input) {
  const count = puzzle.rows * puzzle.cols;
  if (!input || input.version !== 1 || input.puzzleId !== puzzle.id || !Array.isArray(input.cells) || input.cells.length !== count || input.cells.some(n => !CELL_VALUES.includes(n)) || !Number.isInteger(input.selected) || input.selected < 0 || input.selected >= count || !['fill', 'cross', 'erase'].includes(input.mode) || !Number.isSafeInteger(input.moves) || input.moves < 0 || !['ready', 'playing', 'complete'].includes(input.status) || !Array.isArray(input.history) || input.history.length > HISTORY_LIMIT || input.history.length > input.moves) return null;
  const backward = [...input.cells];
  for (const step of [...input.history].reverse()) {
    if (!step || !Number.isInteger(step.index) || step.index < 0 || step.index >= count || !CELL_VALUES.includes(step.before) || !CELL_VALUES.includes(step.after) || step.before === step.after || backward[step.index] !== step.after) return null;
    backward[step.index] = step.before;
  }
  if ((input.status === 'complete') !== checkBoard(puzzle, input.cells).complete || (input.status === 'ready' && (input.moves !== 0 || input.cells.some(Boolean) || input.history.length)) || (input.status !== 'ready' && input.moves === 0)) return null;
  return { version: 1, puzzleId: puzzle.id, cells: [...input.cells], history: input.history.map(({ index, before, after }) => ({ index, before, after })), selected: input.selected, mode: input.mode, moves: input.moves, status: input.status };
}
export function readSavedState(storage, puzzle) {
  try { return validateState(puzzle, JSON.parse(storage.getItem(SAVE_PREFIX + puzzle.id))); } catch { return null; }
}
export function saveState(storage, puzzle, state) {
  try { storage.setItem(SAVE_PREFIX + puzzle.id, JSON.stringify(state)); storage.setItem(LAST_PUZZLE_KEY, puzzle.id); return true; } catch { return false; }
}
