# puzzlefern-logic-solvers

Zero-dependency JavaScript (ESM) reference implementations of four exact logic-puzzle solvers powering [Puzzle Fern](https://puzzlefern.com/) (`100%` free, ad-free browser puzzles):

1. **Water Sort Canonical BFS & Best-First Solver** (`src/water-sort-bfs.mjs`) — Symmetry-pruned Breadth-First Search + solvable 4–10 color level generator. Live interactive solver & board: [Water Sort Online](https://puzzlefern.com/water-sort/) & [Water Sort BFS Solver Guide](https://puzzlefern.com/guides/water-sort-solver-strategy-guide/).
2. **Lights Out GF(2) Linear-Algebra Solver** (`src/lights-out-gf2.mjs`) — Exact Gaussian elimination over `GF(2)` for `3×3`, `4×4`, and `5×5` boards (including minimum-Hamming-weight solutions across nullspace cosets). Live solver: [Interactive Lights Out Solver](https://puzzlefern.com/guides/lights-out-puzzle-solver-chase-the-lights/).
3. **Nonogram `O(N·K)` DP Line-Logic Verifier** (`src/nonogram-line-solver.mjs`) — Dynamic-programming line propagator verifying pure zero-guess solvability for `10×10` and `15×15` Nonograms. Live step-by-step coach: [Nonogram Solver (5×5–15×15)](https://puzzlefern.com/nonogram-solver/).
4. **Killer Sudoku Distinct-Digit Partition Filter** (`src/killer-sudoku-partitions.mjs`) — Exhaustive `1..9` duplicate-free cage sum enumerator with Include/Exclude filtering. Live calculator: [Killer Sudoku Cheat Sheet & Calculator](https://puzzlefern.com/guides/killer-sudoku-cheat-sheet-combinations/).

## Interactive Browser Explorer (GitHub Pages)

- Live sandbox: [https://soler-yang.github.io/puzzlefern-logic-solvers/](https://soler-yang.github.io/puzzlefern-logic-solvers/)

## Quick Start

```bash
npm test
```

```js
import { solveWaterSortBfs, solveLightsOut, killerCombinations } from './src/index.mjs';

console.log(solveLightsOut(Array(25).fill(1), 5).minPresses); // 15
console.log(killerCombinations(3, 8)); // [[1, 2, 5], [1, 3, 4]]
```
