'use strict';
// Matrislabbet's puzzle model: figures, rule families, a generator with checks, an SVG renderer and
// Swedish explanations. Runs in the browser (window.Matris) and in node (require) – the bank
// (tools/make-bank.cjs) and the checks (tools/check.cjs) use the same file as the app.
(function (root) {
  // ---------------------------------------------------------------- the figure
  // A figure is { shape, fill, size, spokes, marks, lines, adir, ahead }, every value an integer:
  //   shape 0 square, 1 diamond, 2 circle, 3 triangle, 4 none
  //   fill 0 white, 1 grey, 2 black · size 0 small, 1 medium, 2 large
  //   spokes: bits 0–7 rays from the centre (0 = up, clockwise in 45° steps), bit 8 = a dot in the centre
  //   marks: bits 0–3 dots on the outline (0 top, 1 right, 2 bottom, 3 left)
  //   lines: number of parallel vertical lines (0–5)
  //   adir: arrow direction 0–7 (0 = up, clockwise in 45° steps), -1 = no arrow · ahead: 1 filled head, 0 open head
  const KEYS = ['shape', 'fill', 'size', 'spokes', 'marks', 'lines', 'adir', 'ahead'];
  const SHAPES = ['kvadrat', 'romb', 'cirkel', 'triangel', 'ingen form'];
  const ATTR = {
    shape: { kind: 'cat', name: 'formen', label: 'Form' },
    fill: { kind: 'ord', n: 3, name: 'färgen', label: 'Färg', vals: ['vit', 'grå', 'svart'] },
    size: { kind: 'ord', n: 3, name: 'storleken', label: 'Storlek', vals: ['liten', 'mellanstor', 'stor'] },
    spokes: { kind: 'set', ring: 8, name: 'strålarna', label: 'Strålar' },
    marks: { kind: 'set', ring: 4, name: 'prickarna på kanten', label: 'Kantprickar' },
    lines: { kind: 'count', min: 0, max: 5, name: 'linjerna', label: 'Linjer' },
    adir: { kind: 'dir', n: 8, name: 'pilen', label: 'Pil' },
    ahead: { kind: 'bit', name: 'pilspetsen', label: 'Pilspets' },
  };
  const DIRS = ['uppåt', 'snett upp åt höger', 'åt höger', 'snett ned åt höger', 'nedåt', 'snett ned åt vänster', 'åt vänster', 'snett upp åt vänster'];
  const SIDES = ['överst', 'till höger', 'nederst', 'till vänster'];
  const blank = () => ({ shape: 2, fill: 0, size: 2, spokes: 0, marks: 0, lines: 0, adir: -1, ahead: 0 });
  const pack = (f) => KEYS.map((k) => f[k]);
  const unpack = (a) => Object.fromEntries(KEYS.map((k, i) => [k, a[i]]));
  const bits = (v) => { let n = 0; for (; v; v &= v - 1) n++; return n; };
  const rotSet = (v, k, ring) => { const m = (1 << ring) - 1; const low = v & m; k = ((k % ring) + ring) % ring;
    return (v & ~m) | (((low << k) | (low >>> (ring - k))) & m); };
  // what can be seen: two figures with the same signature look the same
  function sig(f) {
    const s = [f.shape, f.shape === 4 ? '-' : f.fill, f.size, f.spokes, f.shape === 4 ? 0 : f.marks, f.lines, f.adir, f.adir < 0 ? '-' : f.ahead];
    return s.join(',');
  }

  // ---------------------------------------------------------------- random numbers (seeded)
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const shuf = (r, a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

  // ---------------------------------------------------------------- rules
  // A rule is { t, ax, k }: t const | latin | rot | prog | or | xor | and | sub | add | minus;
  // ax 'r' (along each row, left to right) or 'c' (along each column, top to bottom); k the step.
  const SETOPS = ['or', 'xor', 'and', 'sub'];
  function op(t, a, b) {
    switch (t) { case 'or': return a | b; case 'xor': return a ^ b; case 'and': return a & b; case 'sub': return a & ~b;
      case 'add': return a + b; case 'minus': return a - b; default: return NaN; }
  }
  function inDomain(attr, v) {
    const m = ATTR[attr];
    if (m.kind === 'ord') return v >= 0 && v < m.n;
    if (m.kind === 'count') return v >= m.min && v <= m.max;
    if (m.kind === 'popcount') return v >= 0 && v <= 9;
    if (m.kind === 'dir') return v >= 0 && v < 8;
    if (m.kind === 'bit') return v === 0 || v === 1;
    if (m.kind === 'cat') return v >= 0 && v < SHAPES.length;
    return v >= 0;
  }
  function stepVal(attr, rule, a, n) {
    const m = ATTR[attr];
    if (rule.t === 'rot') return m.kind === 'dir' ? (((a + rule.k * n) % 8) + 8) % 8 : rotSet(a, rule.k * n, m.ring);
    return a + rule.k * n; // prog
  }
  // every rule a solver might try for an attribute (the brute force of the uniqueness check)
  function candidates(attr) {
    const kind = ATTR[attr].kind; const out = [{ t: 'latin' }];
    for (const ax of ['r', 'c']) {
      out.push({ t: 'const', ax });
      if (kind === 'ord') for (const k of [1, -1]) out.push({ t: 'prog', ax, k });
      if (kind === 'count' || kind === 'popcount') { for (const k of [1, 2, 3, -1, -2, -3]) out.push({ t: 'prog', ax, k }); out.push({ t: 'add', ax }, { t: 'minus', ax }); }
      if (kind === 'dir') for (let k = 1; k < 8; k++) out.push({ t: 'rot', ax, k });
      if (kind === 'set') for (let k = 1; k < ATTR[attr].ring; k++) out.push({ t: 'rot', ax, k });
      if (kind === 'set' || kind === 'bit') for (const t of SETOPS) out.push({ t, ax });
    }
    return out;
  }
  // the three cells along a line: rows (ax r) or columns (ax c); the last line has two known cells
  function linesOf(g, ax) {
    if (ax === 'r') return { full: [g[0], g[1]], part: [g[2][0], g[2][1]], known3: [g[0][2], g[1][2]] };
    const col = (j) => [g[0][j], g[1][j], g[2][j]];
    return { full: [col(0), col(1)], part: [g[0][2], g[1][2]], known3: [g[2][0], g[2][1]] };
  }
  // the value the rule gives for the third cell of a line from its first two (no consistency asked)
  function lineNext(attr, rule, a, b) {
    switch (rule.t) {
      case 'const': return a === b ? a : null;
      case 'rot': case 'prog': { if (stepVal(attr, rule, a, 1) !== b) return null; const v = stepVal(attr, rule, a, 2); return inDomain(attr, v) ? v : null; }
      default: { const v = op(rule.t, a, b); return inDomain(attr, v) ? v : null; }
    }
  }
  // predict the missing cell (g[2][2] is ignored) – null when the rule does not fit the eight given cells
  function predict(attr, rule, g) {
    if (rule.t === 'latin') {
      const S = new Set(g[0]); if (S.size !== 3) return null;
      const same = (arr) => arr.length === 3 && new Set(arr).size === 3 && arr.every((v) => S.has(v));
      if (!same(g[1]) || !same([g[0][0], g[1][0], g[2][0]]) || !same([g[0][1], g[1][1], g[2][1]])) return null;
      const a = g[2][0]; const b = g[2][1]; if (a === b || g[0][2] === g[1][2]) return null;
      const x = [...S].find((v) => v !== a && v !== b);
      return x === g[0][2] || x === g[1][2] ? null : x;
    }
    const L = linesOf(g, rule.ax);
    for (const [a, b, c] of L.full) if (lineNext(attr, rule, a, b) !== c) return null;
    const v = lineNext(attr, rule, L.part[0], L.part[1]);
    return v === null || (rule.t !== 'const' && !inDomain(attr, v)) ? null : v;
  }
  // every reading of the eight cells: the distinct predicted values and the rules behind them
  function readings(attr, g) {
    const out = new Map();
    for (const r of candidates(attr)) { const v = predict(attr, r, g); if (v === null) continue; if (!out.has(v)) out.set(v, []); out.get(v).push(r); }
    return out;
  }
  const grid = (cells, attr) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => cells[i * 3 + j][attr]));
  // the answer is forced: every rule that fits the eight cells gives the answer's value (sets: also when only counted)
  function attrForced(attr, cells) {
    const g = grid(cells, attr); const ans = g[2][2];
    const rd = readings(attr, g);
    if (rd.size !== 1 || !rd.has(ans)) return false;
    if (ATTR[attr].kind === 'set') {
      const pg = g.map((row) => row.map(bits)); const prd = readingsPop(pg);
      if (prd.size && (prd.size !== 1 || !prd.has(bits(ans)))) return false;
    }
    return true;
  }
  ATTR.pop = { kind: 'popcount', name: 'antal' };
  function readingsPop(pg) {
    const out = new Map();
    for (const r of candidates('pop')) { const v = predict('pop', r, pg); if (v === null) continue; if (!out.has(v)) out.set(v, []); out.get(v).push(r); }
    return out;
  }

  // ---------------------------------------------------------------- what each level asks
  // tiers: easy (same in a row, a quarter turn, one step) · mid (one of each, any rotation, steps) · set · arith
  const R = (t, ax, k) => (k === undefined ? { t, ax } : { t, ax, k });
  function ruleFor(attr, tier, r, ctx, ax = 'r') {
    const diag = ctx.theme === 'L';
    if (tier === 'easy') {
      if (attr === 'adir') return R('rot', ax, pick(r, [2, 6]));
      if (attr === 'marks') return R('rot', ax, pick(r, [1, 3]));
      if (attr === 'spokes') return R('rot', ax, pick(r, [2, 6]));
      if (attr === 'lines') return R('prog', ax, 1);
      if (attr === 'size') return r() < 0.6 ? R('prog', ax, 1) : R('const', ax);
      return R('const', r() < 0.6 ? 'r' : 'c');
    }
    if (tier === 'mid') {
      if (attr === 'shape') return { t: 'latin' };
      if (attr === 'fill') return r() < 0.75 ? { t: 'latin' } : R('prog', ax, pick(r, [1, -1]));
      if (attr === 'size') return r() < 0.6 ? { t: 'latin' } : R('prog', ax, -1);
      if (attr === 'adir') return r() < 0.3 ? { t: 'latin' } : R('rot', ax, diag ? pick(r, [2, 6, 4]) : pick(r, [1, 3, 5, 7]));
      if (attr === 'marks') return r() < 0.3 ? { t: 'latin' } : R('rot', ax, pick(r, [1, 3, 2]));
      if (attr === 'lines') return r() < 0.3 ? { t: 'latin' } : R('prog', ax, pick(r, [1, 2, -1, -2]));
      if (attr === 'spokes') return r() < 0.25 ? { t: 'latin' } : R('rot', ax, pick(r, [1, 3, 7, 5]));
      return R('const', ax);
    }
    if (tier === 'set') return R(pick(r, SETOPS), ax);
    if (tier === 'arith') return R(pick(r, ['add', 'minus']), ax);
    return R('const', ax);
  }
  const TIERS_OF = { shape: ['easy', 'mid'], fill: ['easy', 'mid'], size: ['easy', 'mid'], adir: ['easy', 'mid'], ahead: ['easy'],
    marks: ['easy', 'mid', 'set'], spokes: ['easy', 'mid', 'set'], lines: ['easy', 'mid', 'arith'] };
  // a plan: which inner parts are in use (theme) and the rule of each attribute that changes
  function themeFor(attrs, r) {
    const has = (a) => attrs.includes(a);
    if (has('spokes') && (has('lines') || has('adir') || has('ahead'))) return null;
    if ((has('lines') || has('spokes')) && has('size')) return null;
    let theme;
    if (has('spokes')) theme = 'S'; else if (has('lines')) theme = 'L';
    else if (has('adir') || has('ahead')) theme = r() < 0.4 ? 'L' : 'A';
    else theme = pick(r, ['S', 'A', 'L', 'M', 'M']);
    if ((theme === 'L' || theme === 'S') && has('size')) theme = 'A';
    return theme;
  }
  function planFor(level, variant, r) {
    // [attr, tier, ax]
    const outer = ['shape', 'fill', 'size']; const all = ['shape', 'fill', 'size', 'adir', 'marks', 'lines', 'spokes'];
    const two = (a, b) => { const x = pick(r, a); let y; do y = pick(r, b); while (y === x); return [x, y]; };
    let spec;
    const v = variant;
    if (level === 1) spec = [[all[v % all.length], 'easy']];
    else if (level === 2) {
      if (v % 2 === 0) spec = [[all[(v / 2) % all.length], 'mid']];
      else { const [a, b] = two(all, all); spec = [[a, 'easy'], [b, 'easy']]; }
    } else if (level === 3) {
      const m = v % 4;
      if (m === 0 || m === 3) spec = [[pick(r, ['spokes', 'spokes', 'marks']), 'set']].concat(r() < 0.5 ? [[pick(r, outer), 'easy']] : []);
      else if (m === 1) { const [a, b] = two(all, all); spec = [[a, 'mid'], [b, 'mid']]; }
      else spec = [['lines', 'arith']].concat(r() < 0.5 ? [[pick(r, ['shape', 'fill']), 'easy']] : []);
    } else if (level === 4) {
      const m = v % 3;
      if (m === 0) { const [a, b] = two(all, all); let c; do c = pick(r, all); while (c === a || c === b); spec = [[a, 'mid'], [b, 'mid'], [c, 'easy']]; }
      else if (m === 1) spec = [[pick(r, ['spokes', 'marks']), 'set', 'c'], [pick(r, outer), pick(r, ['easy', 'mid'])]];
      else { const x = pick(r, ['lines', 'adir', 'marks', 'spokes']); spec = [[x, x === 'lines' ? 'arith' : 'mid', 'c'], [pick(r, outer), 'mid'], [pick(r, outer), 'easy']]; }
    } else {
      const m = v % 4; const hard = m === 3 ? ['lines', 'arith'] : [pick(r, ['spokes', 'spokes', 'marks']), 'set'];
      const ax = r() < 0.35 ? 'c' : 'r';
      spec = [[hard[0], hard[1], ax]];
      const rest = shuf(r, all.filter((a) => a !== hard[0]));
      const n = m === 1 || m === 2 ? 3 : 2;
      for (const a of rest) { if (spec.length > n) break; const tiers = TIERS_OF[a]; spec.push([a, tiers.includes('set') && hard[1] !== 'set' && r() < 0.5 ? 'set' : (r() < 0.7 ? 'mid' : 'easy')]); }
    }
    // no attribute twice
    const seen = new Set(); spec = spec.filter(([a]) => (seen.has(a) ? false : seen.add(a)));
    for (const [a, tier] of spec) if (!TIERS_OF[a].includes(tier)) return null;
    return planFrom(level, spec, r, (a, tier, ax, ctx) => ruleFor(a, tier, r, ctx, ax || 'r'));
  }
  // spec: [[attr, tier, ax]] with make(attr, tier, ax, ctx) -> rule; also used by "Bygg din egen" with fixed rules
  function planFrom(level, spec, r, make) {
    const theme = themeFor(spec.map((s) => s[0]), r); if (!theme) return null;
    const usesMarks = spec.some((s) => s[0] === 'marks') || (level >= 2 && r() < 0.15);
    const ctx = { theme, marks: usesMarks || theme === 'M', level };
    if (ctx.theme === 'M') ctx.marks = true;
    ctx.noneOK = !ctx.marks && !spec.some((s) => s[0] === 'fill') && theme !== 'M' && r() < 0.25;
    ctx.shapes = (ctx.noneOK ? [0, 1, 2, 3, 4] : [0, 1, 2, 3]).filter((x) => x !== 3 || (theme !== 'L' && theme !== 'S')); // lines and rays get too short in a triangle
    const rules = {};
    for (const [a, tier, ax] of spec) rules[a] = make(a, tier, ax, ctx);
    return { ctx, rules };
  }
  function activeAttrs(ctx) {
    const a = ['shape', 'fill', 'size'];
    if (ctx.theme === 'S') a.push('spokes');
    if (ctx.theme === 'L') a.push('lines', 'adir', 'ahead');
    if (ctx.theme === 'A') a.push('adir', 'ahead');
    if (ctx.marks) a.push('marks');
    return a;
  }

  // ---------------------------------------------------------------- building a matrix
  function subset(r, ring, lo, hi) { const n = lo + Math.floor(r() * (hi - lo + 1)); return shuf(r, [...Array(ring).keys()]).slice(0, n).reduce((v, i) => v | (1 << i), 0); }
  function sample(attr, purpose, r, ctx) {
    switch (attr) {
      case 'shape': return pick(r, ctx.shapes);
      case 'fill': return Math.floor(r() * 3);
      case 'size': return ctx.theme === 'L' || ctx.theme === 'S' ? 1 + Math.floor(r() * 2) : Math.floor(r() * 3);
      case 'spokes': {
        if (purpose === 'rot') return subset(r, 8, 1, 3) | (r() < 0.25 ? 256 : 0);
        if (purpose === 'set') return subset(r, 8, 2, 4) | (r() < 0.4 ? 256 : 0);
        return subset(r, 8, 2, 4) | (r() < 0.3 ? 256 : 0);
      }
      case 'marks': return purpose === 'rot' ? subset(r, 4, 1, r() < 0.75 ? 1 : 2) : purpose === 'set' ? subset(r, 4, 1, 3) : subset(r, 4, 1, 2);
      case 'lines': return 1 + Math.floor(r() * 4);
      case 'adir': return ctx.theme === 'L' ? pick(r, [1, 3, 5, 7]) : Math.floor(r() * 8);
      case 'ahead': return r() < 0.5 ? 1 : 0;
      default: return 0;
    }
  }
  function distinct(r, n, gen) { const out = []; for (let t = 0; t < 60 && out.length < n; t++) { const v = gen(); if (!out.includes(v)) out.push(v); } return out.length === n ? out : null; }
  // a 3×3 grid of values for one attribute that follows the rule
  function genVals(attr, rule, r, ctx) {
    const put = (fn) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => fn(i, j)));
    const T = (g) => (rule.ax === 'c' ? put((i, j) => g[j][i]) : g); // build along rows, then turn for columns
    switch (rule.t) {
      case 'const': { const v = distinct(r, attr === 'ahead' ? 2 : 3, () => sample(attr, 'const', r, ctx)); if (!v) return null;
        const rows = attr === 'ahead' ? shuf(r, [v[0], v[1], pick(r, v)]) : v; return T(put((i) => rows[i])); }
      case 'latin': {
        const v = distinct(r, 3, () => sample(attr, 'latin', r, ctx)); if (!v) return null;
        const sign = r() < 0.5 ? 1 : 2; const rp = shuf(r, [0, 1, 2]); const cp = shuf(r, [0, 1, 2]);
        return put((i, j) => v[(rp[i] + sign * cp[j]) % 3]);
      }
      case 'rot': case 'prog': {
        const starts = distinct(r, 3, () => {
          if (rule.t === 'prog') { const m = ATTR[attr]; const lo = attr === 'size' && ctx.theme === 'L' ? 1 : (m.min ?? 0); const hi = m.kind === 'ord' ? m.n - 1 : m.max;
            const ok = []; for (let s = lo; s <= hi; s++) if (s + 2 * rule.k >= lo && s + 2 * rule.k <= hi && s + rule.k >= lo && s + rule.k <= hi && (s > 0 || attr !== 'lines') && (s + 2 * rule.k > 0 || attr !== 'lines')) ok.push(s);
            return ok.length ? pick(r, ok) : -99; }
          return sample(attr, 'rot', r, ctx);
        });
        if (!starts && rule.t === 'prog') { // ord with three values: every row is the same climb
          const s = rule.k > 0 ? 0 : 2; if (attr === 'size' && ctx.theme === 'L') return null;
          return T(put((i, j) => s + rule.k * j));
        }
        if (!starts || starts.includes(-99)) return null;
        return T(put((i, j) => stepVal(attr, rule, starts[i], j)));
      }
      default: { // set operations and arithmetic: cell 3 = f(cell 1, cell 2)
        const rows = [];
        for (let i = 0; i < 3; i++) {
          let a; let b;
          if (attr === 'lines') {
            if (rule.t === 'add') { a = 1 + Math.floor(r() * 3); b = 1 + Math.floor(r() * (5 - a)); if (a + b > 5) b = 5 - a; }
            else { a = 2 + Math.floor(r() * 4); b = 1 + Math.floor(r() * (a - 1)); }
          } else if (attr === 'ahead') { a = r() < 0.5 ? 1 : 0; b = r() < 0.5 ? 1 : 0; }
          else { a = sample(attr, 'set', r, ctx); b = sample(attr, 'set', r, ctx); }
          rows.push([a, b, op(rule.t, a, b)]);
        }
        return T(rows);
      }
    }
  }
  // the rule really shows in the given rows (so the pupil can find it), and the answer is not trivial
  function showsRule(attr, rule, g) {
    const flat = g.flat();
    if (rule.t !== 'const' || true) { if (flat.every((v) => v === flat[0])) return false; }
    if (rule.t === 'rot' && stepVal(attr, rule, g[0][0], 1) === g[0][0]) return false;
    if (SETOPS.includes(rule.t) && ATTR[attr].kind === 'set') {
      const L = linesOf(g, rule.ax); const lines = [...L.full, [...L.part, null]];
      const ov = L.full.some(([a, b]) => a & b); const own = L.full.some(([a, b]) => (a & ~b) && (b & ~a));
      if (!ov || !own) return false;
      if (L.full.some(([a, b]) => a === b) || L.part[0] === L.part[1]) return false;
      const ans = g[2][2]; if (!ans) return false;
      if (rule.t === 'and' && L.full.some(([, , c]) => !c)) return false;
      if (bits(ans) < 1 || lines.length < 3) return false;
      if (attr === 'marks' && L.full.concat([[...L.part, ans]]).some((x) => !x[0] || !x[1])) return false;
    }
    if (rule.t === 'minus' && g.flat().some((v, i) => i % 3 === 2 && v === 0)) { /* zero lines can be an answer, but not a given cell */ const L = linesOf(g, rule.ax); if (L.full.some((x) => x[2] === 0)) return false; }
    return true;
  }
  function buildCells(plan, r) {
    const { ctx, rules } = plan; const act = activeAttrs(ctx);
    const vals = {};
    for (const a of KEYS) {
      if (rules[a]) { const g = genVals(a, rules[a], r, ctx); if (!g || !showsRule(a, rules[a], g)) return null; vals[a] = g; continue; }
      const base = blank()[a];
      let v = base;
      if (act.includes(a)) {
        if (a === 'fill' && ctx.noneOK) v = 0;
        else v = sample(a, 'const', r, ctx);
      }
      vals[a] = [[v, v, v], [v, v, v], [v, v, v]];
    }
    const cells = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const f = {}; for (const a of KEYS) f[a] = vals[a][i][j]; cells.push(f); }
    if (!cells.every(valid)) return null;
    return cells;
  }
  function valid(f) {
    if (f.shape === 4 && (f.marks || f.fill)) return false;
    if (f.lines && f.spokes) return false;
    if (f.spokes && f.adir >= 0) return false;
    if (f.lines && f.adir >= 0 && f.adir % 2 === 0) return false; // an upright arrow would hide behind a line
    if (f.lines && f.size === 0) return false;
    if (f.spokes && (f.size === 0 || f.shape === 3)) return false; // rays in a small figure or a triangle are too short to tell apart
    if (f.shape === 4 && !f.spokes && !f.lines && f.adir < 0) return false;
    return true;
  }

  // ---------------------------------------------------------------- the six options
  // wrong values a pupil could arrive at: the neighbours, and what every other rule would give
  function wrongValues(attr, cells, ctx) {
    const g = grid(cells, attr); const ans = g[2][2]; const out = new Set();
    for (const v of [g[2][0], g[2][1], g[0][2], g[1][2]]) out.add(v);
    for (const rule of candidates(attr)) {
      if (rule.t === 'latin') continue;
      const L = linesOf(g, rule.ax); const [a, b] = L.part;
      if (rule.t === 'rot' || rule.t === 'prog') { for (const n of [1, 2, 3]) { const v = stepVal(attr, rule, a, n); if (inDomain(attr, v)) out.add(v); } }
      else if (rule.t !== 'const') { const v = op(rule.t, a, b); if (inDomain(attr, v)) out.add(v); const w = op(rule.t, b, a); if (inDomain(attr, w)) out.add(w); }
    }
    const kind = ATTR[attr].kind;
    if (kind === 'set' && ans) { const ring = ATTR[attr].ring; for (let i = 0; i < ring; i++) out.add(ans ^ (1 << i)); if (attr === 'spokes') out.add(ans ^ 256); }
    if (kind === 'count') { out.add(ans + 1); out.add(ans - 1); }
    if (kind === 'dir') { out.add((ans + 4) % 8); out.add((ans + 2) % 8); out.add((ans + 6) % 8); }
    if (attr === 'shape') for (const s of ctx.shapes) out.add(s);
    if (kind === 'ord' || kind === 'bit') for (let v = 0; v < (ATTR[attr].n || 2); v++) out.add(v);
    out.delete(ans);
    return [...out].filter((v) => inDomain(attr, v) && (attr !== 'spokes' || v > 0 || ans > 0) && (attr !== 'marks' || v > 0) && (ctx.theme !== 'L' || attr !== 'adir' || v % 2 === 1) && (attr !== 'lines' || v > 0));
  }
  function makeOptions(plan, cells, r) {
    const { ctx, rules } = plan; const A = cells[8]; const act = activeAttrs(ctx); const level = ctx.level;
    const ruleAttrs = Object.keys(rules); const constAttrs = act.filter((a) => !rules[a]);
    const singles = (attrs) => shuf(r, attrs.flatMap((a) => shuf(r, wrongValues(a, cells, ctx)).slice(0, 4).map((v) => [[a, v]])));
    const near = singles(ruleAttrs); const far = singles(constAttrs);
    const doubles = [];
    for (let t = 0; t < 30; t++) { const x = pick(r, near.concat(far)); const y = pick(r, near.concat(far)); if (x && y && x[0][0] !== y[0][0]) doubles.push([x[0], y[0]]); }
    let order;
    if (level >= 5) order = interleave(near, r).concat(doubles.filter((d) => ruleAttrs.includes(d[0][0]) && ruleAttrs.includes(d[1][0])));
    else if (level >= 3) order = interleave(near, r).slice(0, 4).concat(far.slice(0, 1), doubles, near.slice(4), far.slice(1));
    else order = interleave(near, r).slice(0, 3).concat(far.slice(0, 1), doubles.slice(0, 1), far.slice(1), near.slice(3), doubles.slice(1));
    const chosen = []; const seen = new Set([sig(A)]);
    for (const ch of order) {
      if (chosen.length === 5) break;
      const D = { ...A }; for (const [a, v] of ch) D[a] = v;
      if (!valid(D) || seen.has(sig(D))) continue;
      // a distractor must break a rule: every changed attribute moves away from the only value that fits
      seen.add(sig(D)); chosen.push({ fig: D, diff: ch.map(([a]) => a) });
    }
    if (chosen.length < 5) return null;
    if (level >= 5 && chosen.some((c) => c.diff.length > 1 && !c.diff.every((a) => ruleAttrs.includes(a)))) return null;
    const pos = Math.floor(r() * 6);
    const options = chosen.map((c) => c.fig); options.splice(pos, 0, A);
    const diffs = chosen.map((c) => c.diff); diffs.splice(pos, 0, []);
    return { options, answer: pos, diffs };
  }
  // take one change per attribute in turn, so the near misses spread over the rules
  function interleave(list, r) {
    const by = {}; for (const ch of list) (by[ch[0][0]] = by[ch[0][0]] || []).push(ch);
    const keys = shuf(r, Object.keys(by)); const out = [];
    for (let i = 0; out.length < list.length; i++) for (const k of keys) if (by[k][i]) out.push(by[k][i]);
    return out;
  }

  // ---------------------------------------------------------------- one puzzle
  // custom: [[attr, rule]] – the rules are given ("Bygg din egen"), the values are drawn
  function makePuzzle(level, seed, variant = seed, custom = null) {
    const r = rng(seed * 7919 + level * 104729 + 17);
    for (let tries = 0; tries < 4000; tries++) {
      const plan = custom ? planFrom(level, custom.map(([a, rule]) => [a, rule]), r, (a, rule) => ({ ...rule })) : planFor(level, variant, r); if (!plan) continue;
      const cells = buildCells(plan, r); if (!cells) continue;
      if (!activeAttrs(plan.ctx).every((a) => attrForced(a, cells))) continue;
      if (KEYS.some((a) => !activeAttrs(plan.ctx).includes(a) && !cells.every((c) => c[a] === cells[0][a]))) continue;
      const o = makeOptions(plan, cells, r); if (!o) continue;
      const p = { level, seed, theme: plan.ctx.theme, rules: Object.entries(plan.rules), cells: cells.slice(0, 8), options: o.options, answer: o.answer, diffs: o.diffs };
      if (!verify(p).ok) continue;
      p.text = explain(p);
      return p;
    }
    return null;
  }
  // the checks every puzzle must pass (the bank, endless mode and tools/check.cjs use this)
  function verify(p) {
    const errs = [];
    const A = p.options[p.answer]; const full = p.cells.concat([A]);
    const act = KEYS.filter((a) => full.some((c) => c[a] !== full[0][a]) || p.rules.some(([x]) => x === a));
    for (const [a, rule] of p.rules) {
      const g = grid(full, a);
      if (predict(a, rule, g) !== A[a]) errs.push(`rule ${a} ${rule.t}${rule.ax || ''} does not fit the given cells`);
      if (rule.t !== 'latin') { // the rule holds in both given rows (or columns)
        const L = linesOf(g, rule.ax); for (const [x, y, z] of L.full) if (lineNext(a, rule, x, y) !== z) errs.push(`rule ${a} broken in a given line`);
      }
    }
    for (const a of KEYS) if (!attrForced(a, full)) errs.push(`${a}: another rule gives another answer`);
    const fits = p.options.map((o) => KEYS.every((a) => readings(a, grid(p.cells.concat([o]), a)).has(o[a])));
    if (fits.filter(Boolean).length !== 1 || !fits[p.answer]) errs.push(`options that fit every rule: ${fits.map((f, i) => (f ? i : '')).join('')}`);
    const sigs = new Set(p.options.map(sig)); if (sigs.size !== 6) errs.push('two options look the same');
    p.options.forEach((o, i) => { if (!valid(o)) errs.push(`option ${i} cannot be drawn`); });
    full.forEach((c, i) => { if (!valid(c)) errs.push(`cell ${i} cannot be drawn`); });
    p.options.forEach((o, i) => { if (i !== p.answer && !KEYS.some((a) => o[a] !== A[a] && sig({ ...A, [a]: o[a] }) !== sig(A))) errs.push(`option ${i} differs only invisibly`); });
    void act;
    return { ok: errs.length === 0, errs };
  }

  // ---------------------------------------------------------------- words
  const AXW = { r: { pre: 'Rad för rad', cells: ['ruta 1', 'ruta 2', 'ruta 3'], line: 'raden', step: 'för varje steg åt höger', last: 'rad 3' },
    c: { pre: 'Kolumn för kolumn', cells: ['den översta', 'den mittersta', 'den nedersta'], line: 'kolumnen', step: 'för varje steg nedåt', last: 'kolumn 3' } };
  function valName(attr, v) {
    switch (attr) {
      case 'shape': return SHAPES[v];
      case 'fill': return ATTR.fill.vals[v];
      case 'size': return ATTR.size.vals[v];
      case 'lines': return v === 1 ? '1 linje' : `${v} linjer`;
      case 'adir': return v < 0 ? 'ingen pil' : `pil ${DIRS[v]}`;
      case 'ahead': return v ? 'fylld spets' : 'öppen spets';
      case 'marks': { const s = [0, 1, 2, 3].filter((i) => v & (1 << i)).map((i) => SIDES[i]); return s.length ? `prick ${list(s)}` : 'inga kantprickar'; }
      case 'spokes': { const s = [...Array(8).keys()].filter((i) => v & (1 << i)).map((i) => DIRS[i]); const d = v & 256 ? ' och en prick i mitten' : '';
        return s.length ? `${s.length === 1 ? 'en stråle' : s.length + ' strålar'} (${list(s)})${d}` : d ? 'bara en prick i mitten' : 'inga strålar'; }
      default: return String(v);
    }
  }
  const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' och ' + a[a.length - 1]);
  const turn = (k, ring) => { const deg = 360 / ring * k; return deg <= 180 ? `${deg}° medurs` : `${360 - deg}° moturs`; };
  // the category a rule trains (the "Så funkar det" screens and the test's result)
  function category(attr, rule) {
    if (rule.t === 'const') return 'samma';
    if (rule.t === 'latin') return 'enavvarje';
    if (rule.t === 'rot') return attr === 'marks' ? 'flytt' : 'rotation';
    if (rule.t === 'prog') return attr === 'lines' ? 'rakna' : 'steg';
    if (rule.t === 'add' || rule.t === 'minus') return 'rakna';
    return { or: 'laggihop', xor: 'slack', and: 'gemensamt', sub: 'drafran' }[rule.t];
  }
  const CATEGORIES = { samma: 'Samma i raden', enavvarje: 'En av varje', rotation: 'Rotation', flytt: 'Förflyttning', steg: 'Steg för steg',
    rakna: 'Räkna', laggihop: 'Lägg ihop', slack: 'Släck dubbla', gemensamt: 'Gemensamt', drafran: 'Dra ifrån' };
  function phrase(attr, rule, vals) {
    const n = ATTR[attr].name; const w = AXW[rule.ax || 'r'];
    switch (rule.t) {
      case 'const': return `${n} är densamma i hela ${w.line}`;
      case 'latin': return ATTR[attr].kind === 'set' ? `${n} följer ”en av varje” (tre olika mönster, vart och ett en gång)` : `${n} följer ”en av varje” (${list(vals.map((v) => valName(attr, v)))})`;
      case 'rot':
        if (attr === 'marks') { const st = rule.k === 3 ? 'ett steg moturs' : rule.k === 2 ? 'två steg (ett halvt varv)' : 'ett steg medurs'; return `${n} flyttar ${st} ${w.step}`; }
        return `${n} vrids ${turn(rule.k, attr === 'adir' ? 8 : ATTR[attr].ring)} ${w.step}`;
      case 'prog':
        if (attr === 'lines') return `antalet linjer ${rule.k > 0 ? 'ökar' : 'minskar'} med ${Math.abs(rule.k)} ${w.step}`;
        if (attr === 'size') return `figuren ${rule.k > 0 ? 'växer' : 'krymper'} ett steg ${w.step}`;
        return `färgen blir ${rule.k > 0 ? 'mörkare' : 'ljusare'} ${w.step}`;
      case 'add': return `linjerna i ${w.cells[0]} + ${w.cells[1]} = ${w.cells[2]}`;
      case 'minus': return `linjerna i ${w.cells[0]} − ${w.cells[1]} = ${w.cells[2]}`;
      case 'or': return `${n} läggs ihop (${w.cells[2]} får allt som finns i ${w.cells[0]} eller ${w.cells[1]})`;
      case 'xor': return `${n} läggs ihop – det som finns i båda släcks`;
      case 'and': return `bara de ${attr === 'marks' ? 'kantprickar' : attr === 'spokes' ? 'strålar' : n} som finns i både ${w.cells[0]} och ${w.cells[1]} blir kvar`;
      case 'sub': return `${n} i ${w.cells[1]} dras ifrån ${w.cells[0]}`;
      default: return '';
    }
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function explain(p) {
    const full = p.cells.concat([p.options[p.answer]]);
    const groups = { r: [], c: [], latin: [] };
    for (const [a, rule] of p.rules) {
      if (rule.t === 'latin') groups.latin.push(phrase(a, rule, [...new Set(grid(full, a)[0])]));
      else groups[rule.ax].push(phrase(a, rule));
    }
    const out = [];
    if (groups.latin.length) out.push(`I varje rad och kolumn: ${list(groups.latin)}.`);
    if (groups.r.length) out.push(`${AXW.r.pre}: ${list(groups.r)}.`);
    if (groups.c.length) out.push(`${AXW.c.pre} (uppifrån och ned): ${list(groups.c)}.`);
    const same = KEYS.filter((a) => !p.rules.some(([x]) => x === a) && full[0][a] !== blank()[a] && sig(full[0]) !== sig({ ...full[0], [a]: blank()[a] }));
    if (same.length) out.push(`${cap(list(same.map((a) => ATTR[a].name)))} är lika i alla rutor.`);
    return out.join(' ');
  }
  // hints in three steps: where to look, which rule, the worked step for the missing cell
  const HARD = { or: 6, xor: 7, and: 6, sub: 6, add: 5, minus: 5, latin: 4, rot: 3, prog: 2, const: 1 };
  function keyRule(p) { return [...p.rules].sort((x, y) => (HARD[y[1].t] || 0) - (HARD[x[1].t] || 0))[0]; }
  function hints(p) {
    const full = p.cells.concat([p.options[p.answer]]); const [a, rule] = keyRule(p); const g = grid(full, a);
    const n = ATTR[a].name; const ax = rule.ax || 'r'; const w = AXW[ax];
    const others = p.rules.length > 1 ? ` (${p.rules.length} saker ändras – ta en i taget)` : '';
    const h1 = `Titta bara på ${n}${others}. Jämför först ${rule.t === 'latin' ? 'raderna och kolumnerna' : ax === 'r' ? 'rad 1 och rad 2, ruta för ruta' : 'kolumn 1 och kolumn 2, uppifrån och ned'}.`;
    let vals = []; if (rule.t === 'latin') vals = [...new Set(g[0])];
    const h2 = `${cap(rule.t === 'latin' ? 'i varje rad och kolumn: ' + phrase(a, rule, vals) : w.pre + ': ' + phrase(a, rule))}.`;
    const L = linesOf(g, ax); const [x, y] = L.part; const ans = g[2][2];
    let h3;
    if (rule.t === 'latin') h3 = `Rad 3 har redan ${valName(a, g[2][0])} och ${valName(a, g[2][1])}. Det som saknas är ${valName(a, ans)}.`;
    else if (rule.t === 'const') h3 = `I ${w.last} är det ${valName(a, x)} – alltså ${valName(a, ans)} igen.`;
    else if (rule.t === 'rot' || rule.t === 'prog') h3 = `I ${w.last}: ${valName(a, x)} → ${valName(a, y)} → ${valName(a, ans)}.`;
    else if (rule.t === 'add') h3 = `I ${w.last}: ${x} + ${y} = ${ans} linjer.`;
    else if (rule.t === 'minus') h3 = `I ${w.last}: ${x} − ${y} = ${ans} ${ans === 1 ? 'linje' : 'linjer'}.`;
    else h3 = `I ${w.last}: ${w.cells[0]} har ${valName(a, x)}, ${w.cells[1]} har ${valName(a, y)}. Svaret har ${valName(a, ans)}.`;
    return { attr: a, rule, steps: [h1, h2, h3], parts: [x, y, ans], axis: ax };
  }

  // ---------------------------------------------------------------- drawing
  const INK = '#1d2733'; const GREY = '#a9b3c1'; const SCALE = [0.66, 0.83, 1];
  const INR = [0.86, 0.82, 0.97, 0.61, 0.62]; // distance from the centre to the nearest point of the outline, in R
  // inner parts stop 7.5 units short of the outline, so a mark on the outline never sits on them
  function geom(f) { const R = 36 * SCALE[f.size]; return { R, cy: f.shape === 3 ? 0.305 * R : 0, room: f.shape === 4 ? 0.62 * R : INR[f.shape] * R - 7.5 }; }
  function outlinePts(f) {
    const { R, cy } = geom(f);
    if (f.shape === 0) { const h = 0.86 * R; return [[-h, -h], [h, -h], [h, h], [-h, h]]; }
    if (f.shape === 1) { const v = 1.16 * R; return [[0, -v], [v, 0], [0, v], [-v, 0]]; }
    if (f.shape === 3) { const t = 1.22 * R; return [-90, 30, 150].map((d) => [t * Math.cos(d * Math.PI / 180), cy + t * Math.sin(d * Math.PI / 180)]); }
    return null;
  }
  // distance from the centre to the outline in a direction
  function hit(f, deg) {
    const { R, cy } = geom(f); const ux = Math.cos(deg * Math.PI / 180); const uy = Math.sin(deg * Math.PI / 180);
    if (f.shape === 2) return [0.97 * R * ux, 0.97 * R * uy];
    const P = outlinePts(f); let best = Infinity;
    for (let i = 0; i < P.length; i++) {
      const [x1, y1] = P[i]; const [x2, y2] = P[(i + 1) % P.length]; const ex = x2 - x1; const ey = y2 - y1;
      const den = ux * ey - uy * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((x1) * ey - (y1 - cy) * ex) / den; const s = ((x1) * uy - (y1 - cy) * ux) / den;
      if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.min(best, t);
    }
    return [best * ux, cy + best * uy];
  }
  function vspan(f, x) {
    const { R } = geom(f);
    if (f.shape === 4) return [-0.62 * R, 0.62 * R];
    if (f.shape === 2) { const h = Math.sqrt(Math.max(0, (0.97 * R) ** 2 - x * x)); return [-h, h]; }
    const P = outlinePts(f); const ys = [];
    for (let i = 0; i < P.length; i++) { const [x1, y1] = P[i]; const [x2, y2] = P[(i + 1) % P.length]; if ((x1 - x) * (x2 - x) <= 0 && x1 !== x2) ys.push(y1 + (y2 - y1) * (x - x1) / (x2 - x1)); }
    return [Math.min(...ys), Math.max(...ys)];
  }
  // the figure as primitives: { t: 'line'|'poly'|'circle'|'open', … , part, idx }
  function prims(f, opt = {}) {
    const out = []; const { R, cy, room } = geom(f);
    const only = opt.only; const show = (part) => !only || only.includes(part);
    const faint = opt.faint;
    const ink = f.fill === 2 && !faint ? '#ffffff' : INK;
    const fillC = faint && !(only || []).includes('fill') ? '#ffffff' : ['#ffffff', GREY, INK][f.fill];
    const strokeC = faint && !(only || []).some((p) => p === 'shape' || p === 'fill' || p === 'size') ? '#b9c2ce' : INK;
    if (f.shape !== 4) {
      const P = outlinePts(f);
      if (P) out.push({ t: 'poly', pts: P, fill: fillC, stroke: strokeC, w: 2.6, part: 'shape', dash: faint && strokeC !== INK });
      else out.push({ t: 'circle', cx: 0, cy: 0, r: 0.97 * R, fill: fillC, stroke: strokeC, w: 2.6, part: 'shape', dash: faint && strokeC !== INK });
    } else if (faint) out.push({ t: 'circle', cx: 0, cy: 0, r: 0.97 * R, fill: 'none', stroke: '#c9d0da', w: 1.6, part: 'shape', dash: true });
    const st = (part, idx) => (opt.style ? opt.style(part, idx) || {} : {});
    if (show('spokes')) {
      const L = Math.min(0.56 * R, room);
      for (let i = 0; i < 8; i++) if (f.spokes & (1 << i)) {
        const d = (-90 + 45 * i) * Math.PI / 180; const s = st('spokes', i);
        out.push({ t: 'line', x1: 0, y1: cy, x2: L * Math.cos(d), y2: cy + L * Math.sin(d), stroke: s.stroke || ink, w: s.w || 3.1, dash: s.dash, part: 'spokes', idx: i });
      }
      if (f.spokes & 256) { const s = st('spokes', 8); out.push({ t: 'circle', cx: 0, cy, r: 5.6, fill: s.stroke || ink, stroke: 'none', w: 0, dash: s.dash, part: 'spokes', idx: 8 }); }
    }
    if (show('lines') && f.lines) {
      const gap = 0.26 * R;
      for (let i = 0; i < f.lines; i++) {
        const x = (i - (f.lines - 1) / 2) * gap; const [y0, y1] = vspan(f, x); const ins = f.shape === 4 ? 0 : Math.max(0.14 * R, 7.5);
        const s = st('lines', i);
        out.push({ t: 'line', x1: x, y1: y0 + ins, x2: x, y2: y1 - ins, stroke: s.stroke || ink, w: 2.6, dash: s.dash, part: 'lines', idx: i });
      }
    }
    if (show('adir') && f.adir >= 0) {
      const d = (-90 + 45 * f.adir) * Math.PI / 180; const ux = Math.cos(d); const uy = Math.sin(d);
      const half = Math.min(0.66 * R, room); const hl = Math.max(6.5, 0.28 * R); const hw = hl * 0.62;
      const tip = [half * ux, cy + half * uy]; const tail = [-half * ux, cy - half * uy]; const base = [tip[0] - hl * ux, tip[1] - hl * uy];
      const nx = -uy; const ny = ux; const s = st('adir', 0);
      const c = s.stroke || ink;
      if (f.ahead) {
        out.push({ t: 'line', x1: tail[0], y1: tail[1], x2: base[0], y2: base[1], stroke: c, w: 2.6, part: 'adir' });
        out.push({ t: 'poly', pts: [tip, [base[0] + hw * nx, base[1] + hw * ny], [base[0] - hw * nx, base[1] - hw * ny]], fill: c, stroke: c, w: 1.2, part: 'ahead' });
      } else {
        out.push({ t: 'line', x1: tail[0], y1: tail[1], x2: tip[0], y2: tip[1], stroke: c, w: 2.6, part: 'adir' });
        out.push({ t: 'open', pts: [[base[0] + hw * nx, base[1] + hw * ny], tip, [base[0] - hw * nx, base[1] - hw * ny]], stroke: c, w: 2.6, part: 'ahead' });
      }
    }
    if (show('marks') && f.shape !== 4) {
      for (let i = 0; i < 4; i++) if (f.marks & (1 << i)) { const [x, y] = hit(f, -90 + 90 * i); const s = st('marks', i);
        out.push({ t: 'circle', cx: x, cy: y, r: 5.2, fill: s.stroke || INK, stroke: '#ffffff', w: 1.6, part: 'marks', idx: i }); }
    }
    return out;
  }
  const n2 = (v) => Math.round(v * 100) / 100;
  function svg(f, opt = {}) {
    const body = prims(f, opt).map((p) => {
      const dash = p.dash ? ' stroke-dasharray="4 3"' : '';
      if (p.t === 'line') return `<line x1="${n2(p.x1)}" y1="${n2(p.y1)}" x2="${n2(p.x2)}" y2="${n2(p.y2)}" stroke="${p.stroke}" stroke-width="${p.w}" stroke-linecap="round"${dash}${p.dash ? ' opacity=".55"' : ''}/>`;
      if (p.t === 'circle') return `<circle cx="${n2(p.cx)}" cy="${n2(p.cy)}" r="${n2(p.r)}" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.w}"${dash}${p.dash && p.part !== 'shape' ? ' opacity=".55"' : ''}/>`;
      if (p.t === 'poly') return `<polygon points="${p.pts.map(([x, y]) => `${n2(x)},${n2(y)}`).join(' ')}" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.w}" stroke-linejoin="round"${dash}/>`;
      return `<polyline points="${p.pts.map(([x, y]) => `${n2(x)},${n2(y)}`).join(' ')}" fill="none" stroke="${p.stroke}" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }).join('');
    return `<svg viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">${body}</svg>`;
  }
  // a figure in words (for screen readers)
  function describe(f) {
    const parts = [];
    parts.push(f.shape === 4 ? 'ingen form' : `${ATTR.size.vals[f.size]} ${f.fill === 0 ? 'vit' : f.fill === 1 ? 'grå' : 'svart'} ${SHAPES[f.shape]}`);
    if (f.spokes) parts.push(valName('spokes', f.spokes));
    if (f.lines) parts.push(valName('lines', f.lines));
    if (f.adir >= 0) parts.push(`${valName('adir', f.adir)} med ${valName('ahead', f.ahead)}`);
    if (f.marks && f.shape !== 4) parts.push(valName('marks', f.marks));
    return parts.join(', ');
  }
  // the attribute alone, for hints and for showing what was wrong
  function partSvg(f, attr) {
    const only = attr === 'shape' ? ['shape'] : attr === 'fill' ? ['fill'] : attr === 'size' ? ['size'] : attr === 'ahead' ? ['adir'] : [attr];
    const g = { ...f };
    if (!['shape', 'fill', 'size'].includes(attr)) g.fill = 0;
    if (attr === 'fill' && g.shape === 4) g.shape = 0;
    return svg(g, { only: only.filter((x) => !['shape', 'fill', 'size'].includes(x)).concat(['shape', 'fill', 'size'].includes(attr) ? [attr] : []), faint: true });
  }

  const M = { KEYS, ATTR, SHAPES, DIRS, SIDES, CATEGORIES, blank, pack, unpack, bits, rotSet, sig, rng, op, candidates, predict, readings, grid,
    attrForced, makePuzzle, verify, explain, hints, keyRule, category, phrase, valName, svg, prims, partSvg, describe, valid, activeAttrs, stepVal };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.Matris = M;
})(this);
