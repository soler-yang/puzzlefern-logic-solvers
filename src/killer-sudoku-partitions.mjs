export function killerCombinations(size, sum, include = [], exclude = []) {
  const inc = new Set(include), exc = new Set(exclude);
  const out = [];
  function dfs(start, picked, total) {
    if (picked.length === size) {
      if (total === sum && [...inc].every(d => picked.includes(d))) out.push([...picked]);
      return;
    }
    const need = size - picked.length;
    for (let d = start; d <= 9 - need + 1; d++) {
      if (exc.has(d)) continue;
      if (total + d > sum) break;
      picked.push(d);
      dfs(d + 1, picked, total + d);
      picked.pop();
    }
  }
  if (size >= 2 && size <= 9 && sum >= 3 && sum <= 45) dfs(1, [], 0);
  return out;
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('killer-sudoku-calc');
  if (root) {
    const sizeEl = root.querySelector('[data-ksc-size]');
    const sumEl = root.querySelector('[data-ksc-sum]');
    const summaryEl = root.querySelector('[data-ksc-summary]');
    const forcedEl = root.querySelector('[data-ksc-forced]');
    const listEl = root.querySelector('[data-ksc-combos]');
    const states = new Map([1,2,3,4,5,6,7,8,9].map(d => [d, 'any']));

    const render = () => {
      const size = Number(sizeEl.value);
      const sum = Number(sumEl.value);
      const inc = [...states.entries()].filter(([, s]) => s === 'include').map(([d]) => d);
      const exc = [...states.entries()].filter(([, s]) => s === 'exclude').map(([d]) => d);
      const combos = killerCombinations(size, sum, inc, exc);
      root.querySelectorAll('[data-ksc-digit]').forEach(btn => {
        const d = Number(btn.dataset.kscDigit);
        const st = states.get(d);
        btn.dataset.state = st;
        btn.setAttribute('aria-label', `Digit ${d}, ${st}`);
      });
      summaryEl.textContent = combos.length
        ? `${combos.length} valid ${size}-cell ${combos.length === 1 ? 'combination' : 'combinations'} summing to ${sum}.`
        : `No valid ${size}-cell combination sums to ${sum} with the current filters.`;
      if (combos.length) {
        const forced = [1,2,3,4,5,6,7,8,9].filter(d => combos.every(c => c.includes(d)));
        const impossible = [1,2,3,4,5,6,7,8,9].filter(d => !combos.some(c => c.includes(d)));
        forcedEl.innerHTML = `<span><strong>Must contain:</strong> ${forced.length ? forced.join(', ') : 'none'}</span> · <span><strong>Eliminated:</strong> ${impossible.length ? impossible.join(', ') : 'none'}</span>`;
        listEl.innerHTML = combos.map(c => `<li>${c.join(' + ')} = ${sum}</li>`).join('');
      } else {
        forcedEl.textContent = '';
        listEl.innerHTML = '';
      }
    };

    sizeEl.addEventListener('change', render);
    sumEl.addEventListener('input', render);
    root.querySelector('[data-ksc-clear]').addEventListener('click', () => {
      for (let d = 1; d <= 9; d++) states.set(d, 'any');
      render();
    });
    root.addEventListener('click', e => {
      const btn = e.target.closest('[data-ksc-digit]');
      if (!btn) return;
      const d = Number(btn.dataset.kscDigit);
      const next = states.get(d) === 'any' ? 'include' : states.get(d) === 'include' ? 'exclude' : 'any';
      states.set(d, next);
      render();
    });
    render();
  }
}
