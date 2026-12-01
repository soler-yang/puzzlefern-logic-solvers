import test from 'node:test';
import assert from 'node:assert/strict';
import {
  solveWaterSortBfs, generateWaterSortLevel,
  solveLightsOut, isLineSolvable, generateNonogramPuzzle,
  killerCombinations,
} from '../src/index.mjs';

test('Water Sort BFS solves generated 6-color level', () => {
  const lvl = generateWaterSortLevel(42, 6);
  const res = solveWaterSortBfs(lvl.bottles);
  assert.equal(res.solvable, true);
  assert.ok(res.moves.length >= 6);
});

test('Lights Out GF(2) finds 15-press minimum for all-lit 5x5', () => {
  const res = solveLightsOut(Array(25).fill(1), 5);
  assert.equal(res.solvable, true);
  assert.equal(res.minPresses, 15);
});

test('Nonogram O(N*K) line solver verifies 10x10 and 15x15 boards', () => {
  assert.equal(isLineSolvable(generateNonogramPuzzle(101, 10)), true);
  assert.equal(isLineSolvable(generateNonogramPuzzle(202, 15)), true);
});

test('Killer Sudoku partition enumerator finds exact unique cages', () => {
  assert.deepEqual(killerCombinations(2, 17), [[8, 9]]);
  assert.deepEqual(killerCombinations(3, 8, [5]), [[1, 2, 5]]);
});
