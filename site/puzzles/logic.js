/* Pure puzzle logic for Binairo, Akari and Shikaku.
   No DOM. Each solver only makes deductions that are forced by the rules,
   so a puzzle it solves completely has exactly one solution and needs no guessing.
   Generators keep only puzzles the solver can finish. */
const Logic = (() => {

  // ---------- shared helpers ----------
  function shuffle(a, rng) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------- Binairo (Takuzu) ----------
  // Values: 0 empty, 1 or 2. Each row and column holds n/2 of each value,
  // no three equal values in a row or column, all rows distinct, all columns distinct.
  function lineIdx(n, o, k) {
    const out = [];
    for (let j = 0; j < n; j++) out.push(o === 0 ? k * n + j : j * n + k);
    return out;
  }

  function lineOk(vals, n) {
    // full line: counts and no three in a row
    const c1 = vals.filter(v => v === 1).length;
    if (c1 !== n / 2 || vals.length - c1 !== n / 2) return false;
    for (let j = 0; j + 2 < n; j++) if (vals[j] && vals[j] === vals[j + 1] && vals[j] === vals[j + 2]) return false;
    return true;
  }

  function binairoSolve(n, givens) {
    const N = n * n, g = givens.slice();
    let changed = true;
    while (changed) {
      changed = false;
      for (let o = 0; o < 2; o++) {
        // complete lines of this orientation, for the uniqueness rule
        const complete = [];
        for (let k = 0; k < n; k++) {
          const idx = lineIdx(n, o, k);
          if (idx.every(i => g[i])) complete.push(idx.map(i => g[i]).join(','));
        }
        for (let k = 0; k < n; k++) {
          const idx = lineIdx(n, o, k);
          const empties = idx.filter(i => !g[i]);
          if (!empties.length) continue;
          const allowed = []; // for each empty position: set of values seen in valid completions
          const seen = empties.map(() => new Set());
          let any = false;
          for (let mask = 0; mask < (1 << empties.length); mask++) {
            const vals = idx.map(i => g[i]);
            empties.forEach((i, e) => { vals[idx.indexOf(i)] = (mask >> e & 1) ? 2 : 1; });
            if (!lineOk(vals, n)) continue;
            if (complete.includes(vals.join(','))) continue; // would duplicate a finished line
            any = true;
            empties.forEach((i, e) => seen[e].add(vals[idx.indexOf(i)]));
          }
          if (!any) return { grid: g, solved: false, contradiction: true };
          empties.forEach((i, e) => {
            if (seen[e].size === 1) { g[i] = [...seen[e]][0]; changed = true; }
          });
        }
      }
    }
    const solved = g.every(v => v) && (() => {
      for (let k = 0; k < n; k++) {
        if (!lineOk(lineIdx(n, 0, k).map(i => g[i]), n)) return false;
        if (!lineOk(lineIdx(n, 1, k).map(i => g[i]), n)) return false;
      }
      return true;
    })();
    return { grid: g, solved };
  }

  function binairoRandomFull(n, rng) {
    for (let attempt = 0; attempt < 400; attempt++) {
      const g = Array(n * n).fill(0);
      let steps = 0;
      const okPartial = (r, c) => {
        for (const v of [1, 2]) {
          let rowCount = 0, colCount = 0;
          for (let j = 0; j < n; j++) { if (g[r * n + j] === v) rowCount++; if (g[j * n + c] === v) colCount++; }
          if (rowCount > n / 2 || colCount > n / 2) return false;
        }
        if (c >= 2 && g[r * n + c] === g[r * n + c - 1] && g[r * n + c] === g[r * n + c - 2]) return false;
        if (r >= 2 && g[r * n + c] === g[(r - 1) * n + c] && g[r * n + c] === g[(r - 2) * n + c]) return false;
        if (c === n - 1 && r > 0) {
          const row = lineIdx(n, 0, r).map(i => g[i]).join(',');
          for (let k = 0; k < r; k++) if (lineIdx(n, 0, k).map(i => g[i]).join(',') === row) return false;
        }
        return true;
      };
      const rec = pos => {
        if (++steps > 20000) return false;
        if (pos === n * n) {
          for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
            if (lineIdx(n, 1, a).map(i => g[i]).join(',') === lineIdx(n, 1, b).map(i => g[i]).join(',')) return false;
          }
          return true;
        }
        const r = Math.floor(pos / n), c = pos % n;
        for (const v of shuffle([1, 2], rng)) {
          g[pos] = v;
          if (okPartial(r, c) && rec(pos + 1)) return true;
        }
        g[pos] = 0;
        return false;
      };
      if (rec(0)) return g;
    }
    return null;
  }

  function generateBinairo(n, rng, hard = true) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const full = binairoRandomFull(n, rng);
      if (!full) continue;
      let givens = full.slice();
      for (const i of shuffle([...full.keys()], rng)) {
        if (!hard && givens.filter(v => v).length <= 22) break; // Easy: keep more clues
        const test = givens.slice();
        test[i] = 0;
        if (binairoSolve(n, test).solved) givens = test;
      }
      return { n, givens, solution: full };
    }
    return null;
  }

  // ---------- Akari (Light Up) ----------
  // isBlack[i]: boolean. num[i]: null or 0..4 for numbered black cells.
  // A lamp lights its row and column up to the next black cell. Lamps may not see each other.
  // Each numbered black cell touches exactly that many lamps. Every white cell must be lit.
  function akariSolve(n, isBlack, num) {
    const N = n * n;
    const st = Array(N).fill(0); // 0 unknown, 1 lamp, 2 no lamp (white only)
    for (let i = 0; i < N; i++) if (isBlack[i]) st[i] = 3;
    const r = i => Math.floor(i / n), c = i => i % n;
    const nb = i => {
      const out = [], R = r(i), C = c(i);
      if (R > 0) out.push(i - n); if (R < n - 1) out.push(i + n);
      if (C > 0) out.push(i - 1); if (C < n - 1) out.push(i + 1);
      return out.filter(j => !isBlack[j]);
    };
    const rays = i => { // cells in the row and column of white cell i, up to black cells
      const out = [i];
      const walk = (dr, dc) => {
        let R = r(i) + dr, C = c(i) + dc;
        while (R >= 0 && R < n && C >= 0 && C < n && !isBlack[R * n + C]) { out.push(R * n + C); R += dr; C += dc; }
      };
      walk(-1, 0); walk(1, 0); walk(0, -1); walk(0, 1);
      return out;
    };
    const rowCol = i => { // row and column segments, including i (for the "lit" rule)
      return rays(i);
    };
    let fail = false;
    const setLamp = i => {
      if (st[i] === 1) return false;
      if (st[i] === 2) return false;
      // lamp must not see another lamp
      if (rays(i).some(j => j !== i && st[j] === 1)) return false;
      st[i] = 1;
      for (const j of rays(i)) if (j !== i && st[j] === 0) st[j] = 2;
      return true;
    };
    let changed = true;
    while (changed && !fail) {
      changed = false;
      for (let i = 0; i < N && !fail; i++) {
        if (num[i] === null || num[i] === undefined) continue;
        const k = num[i];
        const ws = nb(i);
        const L = ws.filter(j => st[j] === 1).length;
        const C = ws.filter(j => st[j] === 0).length;
        if (L > k || L + C < k) { fail = true; break; }
        if (C > 0 && L === k) { ws.forEach(j => { if (st[j] === 0) { st[j] = 2; changed = true; } }); }
        else if (C > 0 && L + C === k) {
          for (const j of ws) if (st[j] === 0) { if (!setLamp(j)) { fail = true; break; } changed = true; }
        }
      }
      for (let i = 0; i < N && !fail; i++) {
        if (isBlack[i]) continue;
        const seg = rowCol(i);
        if (seg.some(j => st[j] === 1)) continue; // already lit
        const cand = seg.filter(j => st[j] === 0);
        if (cand.length === 0) { fail = true; break; }
        if (cand.length === 1) { if (!setLamp(cand[0])) { fail = true; break; } changed = true; }
      }
    }
    if (fail) return { st, solved: false };
    const solved = [...Array(N).keys()].every(i => isBlack[i] || st[i] !== 0);
    return { st, solved };
  }

  function generateAkari(n, rng) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const isBlack = Array.from({ length: n * n }, () => rng() < 0.22);
      // greedy lamps: every white cell ends up lit
      const probe = { n, isBlack };
      const lamp = Array(n * n).fill(false);
      const rays = i => {
        const out = [i], R0 = Math.floor(i / n), C0 = i % n;
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          let R = R0 + dr, C = C0 + dc;
          while (R >= 0 && R < n && C >= 0 && C < n && !isBlack[R * n + C]) { out.push(R * n + C); R += dr; C += dc; }
        }
        return out;
      };
      for (const i of shuffle([...Array(n * n).keys()], rng)) {
        if (isBlack[i]) continue;
        if (rays(i).some(j => lamp[j])) continue;
        lamp[i] = true;
      }
      // numbers: count of adjacent lamps, for each black with white neighbours
      const num = Array(n * n).fill(null);
      for (let i = 0; i < n * n; i++) {
        if (!isBlack[i]) continue;
        const R = Math.floor(i / n), C = i % n;
        const nbs = [[R - 1, C], [R + 1, C], [R, C - 1], [R, C + 1]]
          .filter(([a, b]) => a >= 0 && a < n && b >= 0 && b < n && !isBlack[a * n + b]);
        if (nbs.length === 0) continue;
        num[i] = nbs.filter(([a, b]) => lamp[a * n + b]).length;
      }
      if (!akariSolve(n, isBlack, num).solved) continue;
      for (const i of shuffle([...Array(n * n).keys()], rng)) {
        if (num[i] === null) continue;
        const test = num.slice();
        test[i] = null;
        if (akariSolve(n, isBlack, test).solved) num[i] = null;
      }
      return { n, isBlack, num, solution: lamp.map((v, i) => (v ? 1 : 0)) };
    }
    return null;
  }

  // ---------- Shikaku ----------
  // Split the grid into rectangles; each rectangle holds exactly one number equal to its area.
  function shikakuCandidates(n, nums) {
    // nums: array of {i, k} for each number cell
    return nums.map(({ i, k }) => {
      const r = Math.floor(i / n), c = i % n, out = [];
      for (let h = 1; h <= k; h++) {
        if (k % h) continue;
        const w = k / h;
        if (h > n || w > n) continue;
        for (let r0 = Math.max(0, r - h + 1); r0 <= r && r0 + h <= n; r0++) {
          for (let c0 = Math.max(0, c - w + 1); c0 <= c && c0 + w <= n; c0++) {
            let others = 0;
            const cells = [];
            for (let a = r0; a < r0 + h; a++) for (let b = c0; b < c0 + w; b++) {
              cells.push(a * n + b);
              if (nums.some(p => p.i === a * n + b && p.i !== i)) others++;
            }
            if (others === 0) out.push({ r0, c0, h, w, cells });
          }
        }
      }
      return out;
    });
  }

  function shikakuSolve(n, nums) {
    const N = n * n;
    let cands = shikakuCandidates(n, nums);
    const covered = Array(N).fill(-1);
    const placed = Array(nums.length).fill(null);
    let changed = true;
    const place = (p, rect) => {
      placed[p] = rect;
      rect.cells.forEach(i => covered[i] = p);
      cands[p] = [rect];
    };
    while (changed) {
      changed = false;
      for (let p = 0; p < nums.length; p++) {
        if (placed[p]) continue;
        cands[p] = cands[p].filter(rc => rc.cells.every(i => covered[i] === -1));
        if (cands[p].length === 0) return { solved: false, rects: null, contradiction: true };
        if (cands[p].length === 1) { place(p, cands[p][0]); changed = true; }
      }
      for (let i = 0; i < N; i++) {
        if (covered[i] !== -1) continue;
        let only = null, count = 0;
        for (let p = 0; p < nums.length; p++) {
          if (placed[p]) continue;
          for (const rc of cands[p]) if (rc.cells.includes(i)) { count++; only = { p, rc }; }
        }
        if (count === 0) return { solved: false, rects: null, contradiction: true };
        if (count === 1) { place(only.p, only.rc); changed = true; }
      }
    }
    const solved = covered.every(v => v !== -1);
    return { solved, rects: solved ? placed.map(rc => ({ r0: rc.r0, c0: rc.c0, h: rc.h, w: rc.w })) : null };
  }

  function generateShikaku(n, rng) {
    for (let attempt = 0; attempt < 400; attempt++) {
      const taken = Array(n * n).fill(false);
      const rects = [];
      let ok = true;
      for (let i = 0; i < n * n && ok; i++) {
        if (taken[i]) continue;
        const r = Math.floor(i / n), c = i % n;
        const options = [];
        for (let h = 1; r + h <= n; h++) for (let w = 1; c + w <= n; w++) {
          let free = true;
          for (let a = r; a < r + h && free; a++) for (let b = c; b < c + w; b++) if (taken[a * n + b]) { free = false; break; }
          if (free && h * w <= 12) options.push({ h, w });
        }
        if (!options.length) { ok = false; break; }
        const pick = options[Math.floor(rng() * options.length)];
        for (let a = r; a < r + pick.h; a++) for (let b = c; b < c + pick.w; b++) taken[a * n + b] = true;
        rects.push({ r0: r, c0: c, h: pick.h, w: pick.w });
      }
      if (!ok) continue;
      const nums = rects.map(rc => {
        const a = rc.r0 + Math.floor(rng() * rc.h), b = rc.c0 + Math.floor(rng() * rc.w);
        return { i: a * n + b, k: rc.h * rc.w };
      });
      if (shikakuSolve(n, nums).solved) return { n, nums, solution: rects };
    }
    return null;
  }

  // ---------- Kakuro, swap version ----------
  // Digits 1..9 each used once in a 3x3 grid. Clues are the row and column sums only.
  // The player swaps tiles; the only thing to find is the arrangement that matches every sum.
  const KK_TRIPLES = [];
  for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) for (let c = 1; c <= 9; c++)
    if (a !== b && b !== c && a !== c) KK_TRIPLES.push([a, b, c]);

  function kakuroSolve(rowSums, colSums) {
    const cand = Array.from({ length: 9 }, () => new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]));
    const runs = [];
    for (let r = 0; r < 3; r++) runs.push({ cells: [r * 3, r * 3 + 1, r * 3 + 2], sum: rowSums[r] });
    for (let c = 0; c < 3; c++) runs.push({ cells: [c, c + 3, c + 6], sum: colSums[c] });
    let changed = true;
    while (changed) {
      changed = false;
      for (const run of runs) {
        const ok = [new Set(), new Set(), new Set()];
        for (const t of KK_TRIPLES) {
          if (t[0] + t[1] + t[2] !== run.sum) continue;
          if (t.every((v, j) => cand[run.cells[j]].has(v))) t.forEach((v, j) => ok[j].add(v));
        }
        if (ok.some(s => s.size === 0)) return { solved: false, grid: null };
        run.cells.forEach((cell, j) => {
          for (const v of [...cand[cell]]) if (!ok[j].has(v)) { cand[cell].delete(v); changed = true; }
        });
      }
      for (let i = 0; i < 9; i++) if (cand[i].size === 1) {
        const v = [...cand[i]][0];
        for (let j = 0; j < 9; j++) if (j !== i && cand[j].has(v)) { cand[j].delete(v); changed = true; }
      }
      for (let v = 1; v <= 9; v++) {
        const where = [];
        for (let i = 0; i < 9; i++) if (cand[i].has(v)) where.push(i);
        if (where.length === 0) return { solved: false, grid: null };
        if (where.length === 1 && cand[where[0]].size > 1) { cand[where[0]] = new Set([v]); changed = true; }
      }
    }
    const solved = cand.every(s => s.size === 1);
    return { solved, grid: solved ? cand.map(s => [...s][0]) : null };
  }

  // Map from sum-key to the one arrangement that has it (only keys with exactly one arrangement).
  let kkUnique = null;
  function kakuroKey(p) {
    const rs = [0, 1, 2].map(r => p[r * 3] + p[r * 3 + 1] + p[r * 3 + 2]);
    const cs = [0, 1, 2].map(c => p[c] + p[c + 3] + p[c + 6]);
    return ((rs[0] * 25 + rs[1]) * 25 + rs[2]) * 15625 + (cs[0] * 25 + cs[1]) * 25 + cs[2];
  }
  function buildKakuroUnique() {
    const count = new Map(), perm = new Map();
    const a = [1, 2, 3, 4, 5, 6, 7, 8, 9], c = Array(9).fill(0);
    const visit = () => {
      const k = kakuroKey(a);
      const n = (count.get(k) || 0) + 1;
      count.set(k, n);
      if (n === 1) perm.set(k, a.slice());
      else perm.delete(k);
    };
    visit();
    let i = 0;
    while (i < 9) {
      if (c[i] < i) {
        if (i % 2 === 0) [a[0], a[i]] = [a[i], a[0]];
        else [a[c[i]], a[i]] = [a[i], a[c[i]]];
        visit();
        c[i]++;
        i = 0;
      } else { c[i] = 0; i++; }
    }
    return [...perm.values()];
  }

  function generateKakuro(rng, unique = true) {
    if (!unique) {
      // Easy: any arrangement of 1..9; several arrangements may match the sums.
      const sol = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
      const rowSums = [0, 1, 2].map(r => sol[r * 3] + sol[r * 3 + 1] + sol[r * 3 + 2]);
      const colSums = [0, 1, 2].map(c => sol[c] + sol[c + 3] + sol[c + 6]);
      let start;
      do { start = shuffle(sol, rng); } while (start.every((v, i) => v === sol[i]));
      return { rowSums, colSums, solution: sol, start };
    }
    if (!kkUnique) kkUnique = buildKakuroUnique();
    for (let attempt = 0; attempt < 300; attempt++) {
      const sol = kkUnique[Math.floor(rng() * kkUnique.length)];
      const rowSums = [0, 1, 2].map(r => sol[r * 3] + sol[r * 3 + 1] + sol[r * 3 + 2]);
      const colSums = [0, 1, 2].map(c => sol[c] + sol[c + 3] + sol[c + 6]);
      const res = kakuroSolve(rowSums, colSums);
      if (!res.solved || res.grid.some((v, i) => v !== sol[i])) continue;
      let start;
      do { start = shuffle(sol, rng); } while (start.every((v, i) => v === sol[i]));
      return { rowSums, colSums, solution: sol, start };
    }
    return null;
  }

  // ---------- Nurikabe (standard rules) ----------
  // Each clue is an island of k cells containing clue cell i. Sea (black) cells must be connected,
  // must contain no 2x2 block, and islands must not touch. Every cell is island or sea.
  // State: -1 unknown, -2 sea, -3 white but island not yet known, >=0 island id.
  function nkNeighbours(n, i) {
    const r = Math.floor(i / n), c = i % n, out = [];
    if (r > 0) out.push(i - n); if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1); if (c < n - 1) out.push(i + 1);
    return out;
  }
  function nurikabeCheck(n, st, clues) {
    // full assignment: sizes, separation, sea connected, no 2x2 sea
    const N = n * n;
    if (st.some(v => v < 0 && v !== -2)) return false;
    for (let id = 0; id < clues.length; id++) {
      const cells = [...Array(N).keys()].filter(i => st[i] === id);
      if (cells.length !== clues[id].k) return false;
      // connected island
      const seen = new Set([cells[0]]), todo = [cells[0]];
      while (todo.length) { const x = todo.pop(); for (const y of nkNeighbours(n, x)) if (st[y] === id && !seen.has(y)) { seen.add(y); todo.push(y); } }
      if (seen.size !== cells.length) return false;
    }
    const sea = [...Array(N).keys()].filter(i => st[i] === -2);
    if (sea.length === 0) return false;
    const seen = new Set([sea[0]]), todo = [sea[0]];
    while (todo.length) { const x = todo.pop(); for (const y of nkNeighbours(n, x)) if (st[y] === -2 && !seen.has(y)) { seen.add(y); todo.push(y); } }
    if (seen.size !== sea.length) return false;
    for (let r = 0; r + 1 < n; r++) for (let c = 0; c + 1 < n; c++) {
      const q = [r * n + c, r * n + c + 1, (r + 1) * n + c, (r + 1) * n + c + 1];
      if (q.every(i => st[i] === -2)) return false;
    }
    return true;
  }

  function nurikabeSolve(n, clues) {
    const N = n * n;
    const st = Array(N).fill(-1);
    clues.forEach((c, id) => { st[c.i] = id; });
    let fail = false, changed = true;
    const setTo = (i, v) => {
      if (st[i] === v) return;
      if (st[i] !== -1 && st[i] !== -3) { fail = true; return; }
      if (v === -2 && st[i] >= 0) { fail = true; return; }
      st[i] = v; changed = true;
    };
    while (changed && !fail) {
      changed = false;
      // R1: an unknown or white-unknown cell touching two different islands is sea
      for (let i = 0; i < N && !fail; i++) {
        if (st[i] !== -1 && st[i] !== -3) continue;
        const ids = new Set(nkNeighbours(n, i).map(j => st[j]).filter(v => v >= 0));
        if (ids.size >= 2) { setTo(i, -2); }
      }
      // R2: a white-unknown cell touching an island cell joins that island
      for (let i = 0; i < N && !fail; i++) {
        if (st[i] !== -3) continue;
        const ids = new Set(nkNeighbours(n, i).map(j => st[j]).filter(v => v >= 0));
        if (ids.size === 1) { setTo(i, [...ids][0]); }
        else if (ids.size === 0 && false) { /* handled by reach */ }
      }
      // R3: no 2x2 sea: if three are sea and one is unknown, that one is white
      for (let r = 0; r + 1 < n && !fail; r++) for (let c = 0; c + 1 < n && !fail; c++) {
        const q = [r * n + c, r * n + c + 1, (r + 1) * n + c, (r + 1) * n + c + 1];
        const sea = q.filter(i => st[i] === -2), open = q.filter(i => st[i] === -1 || st[i] === -3);
        if (sea.length === 3 && open.length === 1) { if (st[open[0]] === -1) { setTo(open[0], -3); } }
      }
      // R4: reachability. Each island can only use cells within size-1 steps through non-sea cells.
      const reach = clues.map(() => new Set());
      clues.forEach((cl, id) => {
        const dist = new Map();
        let frontier = [];
        for (let i = 0; i < N; i++) if (st[i] === id) { dist.set(i, 0); frontier.push(i); }
        while (frontier.length) {
          const next = [];
          for (const x of frontier) {
            const d = dist.get(x);
            if (d >= cl.k - 1) continue;
            for (const y of nkNeighbours(n, x)) {
              if (dist.has(y)) continue;
              if (st[y] === -2 || (st[y] >= 0 && st[y] !== id)) continue;
              dist.set(y, d + 1); next.push(y);
            }
          }
          frontier = next;
        }
        for (const i of dist.keys()) reach[id].add(i);
      });
      for (let i = 0; i < N && !fail; i++) {
        if (st[i] !== -1 && st[i] !== -3) continue;
        const who = reach.map((s, id) => s.has(i) ? id : -1).filter(v => v >= 0);
        if (who.length === 0) setTo(i, -2);
      }
      // R5: a complete island pushes its neighbours to sea; an island with one open exit must take it
      clues.forEach((cl, id) => {
        const cells = [...Array(N).keys()].filter(i => st[i] === id);
        const known = cells.length;
        const open = new Set();
        for (const x of cells) for (const y of nkNeighbours(n, x)) if (st[y] === -1 || st[y] === -3) open.add(y);
        if (known === cl.k) { for (const y of open) setTo(y, -2); }
        else if (known < cl.k) {
          if (open.size === 0) { fail = true; return; }
          if (open.size === 1 && cl.k - known >= 1) { const y = [...open][0]; if (st[y] === -1) { setTo(y, id); } }
        }
      });
    }
    if (fail) return { solved: false, grid: null };
    const solved = nurikabeCheck(n, st, clues);
    return { solved, grid: solved ? st.slice() : null };
  }

  function generateNurikabe(n, rng) {
    const N = n * n;
    for (let attempt = 0; attempt < 20000; attempt++) {
      const k = 3 + Math.floor(rng() * 3); // 3..5 islands
      const islands = [];
      const owner = Array(N).fill(-1);
      let ok = true;
      for (let id = 0; id < k && ok; id++) {
        const free = shuffle([...Array(N).keys()].filter(i => owner[i] === -1 && nkNeighbours(n, i).every(j => owner[j] === -1)), rng);
        if (!free.length) { ok = false; break; }
        const seed = free[0];
        owner[seed] = id;
        islands.push({ cells: [seed], k: 2 + Math.floor(rng() * 3) });
      }
      if (!ok) continue;
      // grow each island to its size, never touching another island
      let growing = true, guard = 0;
      while (growing && guard++ < 1000) {
        growing = false;
        for (let id = 0; id < islands.length; id++) {
          const isl = islands[id];
          if (isl.cells.length >= isl.k) continue;
          const opts = [];
          for (const x of isl.cells) for (const y of nkNeighbours(n, x)) {
            if (owner[y] !== -1) continue;
            if (nkNeighbours(n, y).some(z => owner[z] !== -1 && owner[z] !== id)) continue;
            opts.push(y);
          }
          if (!opts.length) { ok = false; break; }
          const y = opts[Math.floor(rng() * opts.length)];
          owner[y] = id; isl.cells.push(y); growing = true;
        }
        if (!ok) break;
      }
      if (!ok || islands.some(isl => isl.cells.length < isl.k)) continue;
      const st = owner.map(v => (v >= 0 ? v : -2));
      if (!nurikabeCheck(n, st, islands.map(isl => ({ i: 0, k: isl.k })))) continue;
      const clues = islands.map(isl => ({ i: isl.cells[Math.floor(rng() * isl.cells.length)], k: isl.k }));
      const res = nurikabeSolve(n, clues);
      if (res.solved) return { n, clues, solution: st, _sol: res.grid };
    }
    return null;
  }

  return { shuffle, nurikabeSolve, generateNurikabe, kakuroSolve, generateKakuro, binairoSolve, generateBinairo, akariSolve, generateAkari, shikakuSolve, generateShikaku };
})();
if (typeof module !== 'undefined') module.exports = Logic;
