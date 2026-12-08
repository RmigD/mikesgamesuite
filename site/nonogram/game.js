// Nonogram: runs entirely in the browser; no server calls.
(() => {

  let N = 5;
  let difficulty = 5;
  let sol = new Uint8Array(25);
  let state = new Uint8Array(25);    // 0 empty, 1 filled, 2 cross
  let cells = [];
  let solved = false;
  let revealed = false;
  let solvedSeconds = 0;
  let painting = null;
  let strokeStart = null;
  let undoStack = [], redoStack = [];

  let timeBase = 0, segStart = null, timerId = null;
  let seed = 0, rng = Math.random, enabled = false;

  const $ = id => document.getElementById(id);
  const boardEl = $('board');

  // ---------- puzzle generation ----------
// Logic-only solver: line solving with full enumeration of each line's placements.
function lineOptions(clue, known) {
  const n = known.length;
  const can1 = new Uint8Array(n), can0 = new Uint8Array(n), cur = new Uint8Array(n);
  let any = false;
  function rec(ci, pos) {
    if (ci === clue.length) {
      for (let i = pos; i < n; i++) { if (known[i] === 1) return; cur[i] = 0; }
      for (let i = 0; i < n; i++) { if (cur[i]) can1[i] = 1; else can0[i] = 1; }
      any = true;
      return;
    }
    const len = clue[ci];
    let rest = 0;
    for (let k = ci + 1; k < clue.length; k++) rest += clue[k] + 1;
    for (let start = pos; start + len + rest <= n; start++) {
      let prefixOk = true;
      for (let i = pos; i < start; i++) if (known[i] === 1) { prefixOk = false; break; }
      if (!prefixOk) break;
      let blockOk = true;
      for (let i = start; i < start + len; i++) if (known[i] === 0) { blockOk = false; break; }
      if (!blockOk) continue;
      const after = start + len;
      if (after < n && known[after] === 1) continue;
      for (let i = pos; i < start; i++) cur[i] = 0;
      for (let i = start; i < after; i++) cur[i] = 1;
      if (after < n) cur[after] = 0;
      rec(ci + 1, after < n ? after + 1 : n);
    }
  }
  rec(0, 0);
  return any ? { can1, can0 } : null;
}

// Returns the solved grid if lines alone determine every cell, otherwise null.
function solveByLogic(n, rowClues, colClues) {
  const g = new Int8Array(n * n).fill(-1);
  let changed = true;
  while (changed) {
    changed = false;
    for (let axis = 0; axis < 2; axis++) {
      for (let k = 0; k < n; k++) {
        const clue = (axis === 0 ? rowClues[k] : colClues[k]).filter(x => x > 0);
        const idx = i => (axis === 0 ? k * n + i : i * n + k);
        const known = new Int8Array(n);
        for (let i = 0; i < n; i++) known[i] = g[idx(i)];
        const opts = lineOptions(clue, known);
        if (!opts) return null;
        for (let i = 0; i < n; i++) {
          if (known[i] !== -1) continue;
          if (opts.can1[i] && !opts.can0[i]) { g[idx(i)] = 1; changed = true; }
          else if (opts.can0[i] && !opts.can1[i]) { g[idx(i)] = 0; changed = true; }
        }
      }
    }
  }
  for (let i = 0; i < n * n; i++) if (g[i] === -1) return null;
  return g;
}

function cluesFor(g, n) {
  const runs = line => {
    const out = []; let c = 0;
    for (const v of line) { if (v) c++; else if (c) { out.push(c); c = 0; } }
    if (c) out.push(c);
    return out.length ? out : [0];
  };
  const rows = [], cols = [];
  for (let r = 0; r < n; r++) rows.push(runs(Array.from({ length: n }, (_, c) => g[r * n + c])));
  for (let c = 0; c < n; c++) cols.push(runs(Array.from({ length: n }, (_, r) => g[r * n + c])));
  return { rows, cols };
}

function randomShape(n) {
  let g = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) g[i] = rng() < 0.4 ? 1 : 0;
  const next = new Uint8Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    let count = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) count += g[rr * n + cc];
    }
    const i = r * n + c;
    next[i] = count >= 6 ? 1 : count <= 1 ? 0 : g[i];
  }
  g = next;
  let total = 0; for (const v of g) total += v;
  if (total < n * n * 0.25 || total > n * n * 0.5) return null;
  for (let r = 0; r < n; r++) { let s = 0; for (let c = 0; c < n; c++) s += g[r * n + c]; if (s === 0 || s === n) return null; }
  for (let c = 0; c < n; c++) { let s = 0; for (let r = 0; r < n; r++) s += g[r * n + c]; if (s === 0 || s === n) return null; }
  return g;
}


  // Keep a random shape only if the player can finish it with line logic
  // alone. Such a puzzle has exactly one solution, so no guessing is needed.
  function generate(n) {
    for (let attempt = 0; attempt < 20000; attempt++) {
      const g = randomShape(n);
      if (!g) continue;
      const { rows, cols } = cluesFor(g, n);
      const s = solveByLogic(n, rows, cols);
      if (s && s.every((v, i) => v === g[i])) return g;
    }
    throw new Error('no logic-solvable puzzle found');
  }

  // ---------- clues ----------
  function runs(line) {
    const out = [];
    let n = 0;
    for (const v of line) {
      if (v) n++;
      else if (n) { out.push(n); n = 0; }
    }
    if (n) out.push(n);
    return out.length ? out : [0];
  }

  function buildClues() {
    const rowClues = [], colClues = [];
    for (let r = 0; r < N; r++) {
      const row = [];
      for (let c = 0; c < N; c++) row.push(sol[r * N + c]);
      rowClues.push(runs(row));
    }
    for (let c = 0; c < N; c++) {
      const col = [];
      for (let r = 0; r < N; r++) col.push(sol[r * N + c]);
      colClues.push(runs(col));
    }

    const colEl = $('colClues');
    colEl.innerHTML = '';
    colEl.style.gridTemplateColumns = `repeat(${N}, var(--cs))`;
    const maxCol = Math.max(...colClues.map(a => a.length));
    colClues.forEach(nums => {
      const d = document.createElement('div');
      d.className = 'cclue';
      nums.forEach(n => {
        const s = document.createElement('span');
        s.textContent = n;
        d.appendChild(s);
      });
      colEl.appendChild(d);
    });

    const rowEl = $('rowClues');
    rowEl.innerHTML = '';
    rowEl.style.gridTemplateRows = `repeat(${N}, var(--cs))`;
    const maxRow = Math.max(...rowClues.map(a => a.length));
    rowEl.style.width = (maxRow * 20 + 16) + 'px';
    rowClues.forEach(nums => {
      const d = document.createElement('div');
      d.className = 'rclue';
      d.textContent = nums.join(' ');
      rowEl.appendChild(d);
    });
  }

  // ---------- board ----------
  function buildBoard() {
    boardEl.innerHTML = '';
    boardEl.className = '';
    boardEl.style.gridTemplateColumns = `repeat(${N}, var(--cs))`;
    boardEl.style.gridTemplateRows = `repeat(${N}, var(--cs))`;
    cells = [];
    for (let i = 0; i < N * N; i++) {
      const r = Math.floor(i / N), c = i % N;
      const el = document.createElement('div');
      el.className = 'cell' +
        (c % 5 === 4 && c < N - 1 ? ' rb' : '') +
        (r % 5 === 4 && r < N - 1 ? ' bb' : '');
      el.dataset.i = i;
      boardEl.appendChild(el);
      cells.push(el);
    }
  }

  function paint(i) {
    const el = cells[i];
    el.classList.toggle('x', state[i] === 2);
    el.innerHTML = state[i] === 1 ? '<span class="blk"></span>' : '';
  }

  function isSolved() {
    for (let i = 0; i < N * N; i++) {
      if ((sol[i] === 1) !== (state[i] === 1)) return false;
    }
    return true;
  }

  // ---------- timer ----------
  function fmt(ms) {
    const s = Math.floor(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function elapsedMs() {
    return timeBase + (segStart !== null ? Date.now() - segStart : 0);
  }
  function updateTime() {
    $('time').textContent = fmt(elapsedMs());
  }
  function timerRun() {
    if (segStart !== null) return;
    segStart = Date.now();
    timerId = setInterval(updateTime, 250);
    updateTime();
  }
  function timerStop() {
    if (segStart !== null) {
      timeBase += Date.now() - segStart;
      segStart = null;
    }
    clearInterval(timerId);
    timerId = null;
    updateTime();
  }
  function timerReset() {
    timerStop();
    timeBase = 0;
    timerRun();
  }

  // Size cells to the space available, so the board is as large as the screen
  // allows. Bigger cells make the red crosses and filled squares easier to hit.
  function fitBoard() {
    const rowW = Number($('rowClues').style.width.replace('px', '')) || 0;
    const extra = 22 * 2 + 2 + 8 + 12; // frame padding and border, board border, margin
    const avail = Math.min(window.innerWidth - 24, 640) - rowW - extra;
    const cs = Math.max(20, Math.min(42, Math.floor(avail / N)));
    document.documentElement.style.setProperty('--cs', cs + 'px');
  }

  // ---------- state changes ----------
  function refresh() {
    for (let i = 0; i < N * N; i++) paint(i);
    const nowSolved = isSolved();

    if (nowSolved && !solved) {
      solved = true;
      revealed = false;
      timerStop();
      solvedSeconds = Math.round(elapsedMs() / 1000);
      boardEl.classList.add('solved');
      $('status').textContent = `Solved in ${fmt(solvedSeconds * 1000)}!`;
      if (enabled) offerSave();
    } else if (!nowSolved && solved) {
      solved = false;
      revealed = false;
      boardEl.classList.remove('solved', 'revealed');
      $('status').textContent = '';
      timerRun();
    }

    $('undo').disabled = revealed || undoStack.length === 0;
    $('redo').disabled = revealed || redoStack.length === 0;
    $('reset').disabled = revealed;
  }

  function pushUndo(prev) {
    undoStack.push(prev);
    redoStack = [];
  }

  function applyValue(i, val) {
    if (val === 0) {
      state[i] = 0;
      paint(i);
      return;
    }
    // While painting, only empty cells change, so a drag never wipes marks.
    if (state[i] === 0) {
      state[i] = val;
      paint(i);
    }
  }

  function cycle(v) { return (v + 1) % 3; }

  // ---------- pointer input ----------
  // Resolve the cell from any element inside it, so clicks on the filled square
  // (a child element) count the same as clicks on the cell itself.
  function cellIndex(target) {
    const el = target && target.closest ? target.closest('.cell') : null;
    return el ? Number(el.dataset.i) : -1;
  }

  boardEl.addEventListener('contextmenu', e => e.preventDefault());

  boardEl.addEventListener('pointerdown', e => {
    if (solved) return;
    const i = cellIndex(e.target);
    if (i < 0) return;
    e.preventDefault();
    strokeStart = state.slice();
    const cur = state[i];
    const next = e.button === 2 ? (cur === 2 ? 0 : 2) : cycle(cur);
    painting = { val: next };
    state[i] = next;
    paint(i);
    boardEl.setPointerCapture(e.pointerId);
  });

  boardEl.addEventListener('pointermove', e => {
    if (!painting) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const i = cellIndex(el);
    if (i < 0) return;
    applyValue(i, painting.val);
  });

  function endPaint() {
    if (!painting) return;
    painting = null;
    let changed = false;
    for (let i = 0; i < N * N; i++) {
      if (state[i] !== strokeStart[i]) { changed = true; break; }
    }
    if (changed) pushUndo(strokeStart);
    strokeStart = null;
    refresh();
  }
  boardEl.addEventListener('pointerup', endPaint);
  boardEl.addEventListener('pointercancel', endPaint);

  // ---------- actions ----------
  function newPuzzle(n, id) {
    N = n;
    difficulty = n;
    seed = id || Puzzle.newId();
    rng = Puzzle.mulberry32(seed);
    sol = generate(n);
    state = new Uint8Array(n * n);
    undoStack = [];
    redoStack = [];
    solved = false;
    revealed = false;
    solvedSeconds = 0;
    buildBoard();
    buildClues();
    fitBoard();
    $('meta').textContent = `${n}×${n} Nonogram · Puzzle ID: ${seed}`;
    $('save').hidden = true;
    setUrl();
    renderScores();
    $('status').textContent = '';
    document.querySelectorAll('#diff .btn').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.size) === n);
    });
    timerReset();
    refresh();
  }

  function undo() {
    if (revealed || !undoStack.length) return;
    redoStack.push(state.slice());
    state = undoStack.pop();
    refresh();
  }

  function redo() {
    if (revealed || !redoStack.length) return;
    undoStack.push(state.slice());
    state = redoStack.pop();
    refresh();
  }

  function startOver() {
    if (revealed || !cells.length) return;
    pushUndo(state.slice());
    state.fill(0);
    solved = false;
    revealed = false;
    boardEl.classList.remove('solved', 'revealed');
    $('status').textContent = '';
    $('reset').disabled = revealed;
    timerReset();
    refresh();
  }

  function reveal() {
    if (solved) return;
    pushUndo(state.slice());
    for (let i = 0; i < N * N; i++) state[i] = sol[i] ? 1 : 0;
    solved = true;
    revealed = true;
    timerStop();
    for (let i = 0; i < N * N; i++) paint(i);
    boardEl.classList.add('revealed');
    $('status').textContent = 'Solution revealed';
    $('save').hidden = true;
    $('undo').disabled = revealed || undoStack.length === 0;
    $('redo').disabled = revealed || redoStack.length === 0;
    $('reset').disabled = revealed;
  }

  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);
  $('reset').addEventListener('click', startOver);
  $('reveal').addEventListener('click', reveal);
  $('newPuzzle').addEventListener('click', () => newPuzzle(difficulty));
  document.querySelectorAll('#diff .btn').forEach(b => {
    b.addEventListener('click', () => newPuzzle(Number(b.dataset.size)));
  });

  // ---------- high scores and links ----------
  function linkParams(id, size) {
    const p = new URLSearchParams();
    p.set('size', String(size));
    p.set('id', String(id));
    return p;
  }
  function setUrl() {
    history.replaceState(null, '', location.pathname + '?' + linkParams(seed, N).toString());
  }
  function offerSave() {
    Scores.promptSave($('save'), { game: 'nonogram', level: String(N), seconds: solvedSeconds, id: seed, onSaved: renderScores });
  }
  function renderScores() {
    const section = $('scores');
    section.hidden = !enabled;
    if (!enabled) return;
    Scores.renderList($('score-list'), 'nonogram', String(N), e => location.pathname + '?' + linkParams(e.id, e.level));
  }

  // ---------- start ----------
  window.addEventListener('resize', fitBoard);
  const q = new URLSearchParams(location.search);
  const startSize = [5, 10, 15].includes(Number(q.get('size'))) ? Number(q.get('size')) : 5;
  // Settings load first, so a fast solve can't skip the score prompt
  Scores.ready
    .then(() => { enabled = Scores.enabled(); })
    .finally(() => newPuzzle(startSize, Puzzle.idFromUrl(q)));
})();
