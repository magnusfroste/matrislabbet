'use strict';
// Matrislabbet's screens. core.js (stations, stars, sound, result) stays as it is; puzzles.js makes and checks
// the matrices, bank.js holds the 100 fixed ones.
const X = window.Matris;
const LEVELS = [1, 2, 3, 4, 5];
const PUZ = BANK.map((b) => ({ ...b, cells: b.cells.map(X.unpack), options: b.options.map(X.unpack) }));
const ofLevel = (l) => PUZ.filter((p) => p.level === l);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LETTERS = 'ABCDEF';

const LGR = [
  ['MA.7-9.2.4', 'Mönster i talföljder och geometriska mönster samt hur de konstrueras, beskrivs och uttrycks generellt.'],
  ['MA.7-9.6.1', 'Strategier för att lösa matematiska problem i olika situationer och inom olika ämnesområden samt värdering av valda strategier och metoder.'],
  ['MA.7-9.3.1', 'Geometriska objekt samt deras egenskaper och inbördes relationer. Konstruktion av geometriska objekt, såväl med som utan digitala verktyg.'],
];
const NOW = {
  learn: 'Det här kan du nu: känna igen åtta sorters regler i ett geometriskt mönster och säga vilken det är (MA.7-9.2.4).',
  n12: 'Det här kan du nu: hitta en regel i taget – samma i raden, ett steg i taget, en av varje – och använda den för att förutsäga rutan som saknas (MA.7-9.2.4).',
  n3: 'Det här kan du nu: läsa regler där ruta 3 räknas fram ur ruta 1 och 2 – lägg ihop, släck dubbla, gemensamt, dra ifrån och räkna (MA.7-9.2.4).',
  n4: 'Det här kan du nu: hålla isär tre regler samtidigt och se när regeln går uppifrån och ned i stället för åt höger (MA.7-9.6.1).',
  n5: 'Det här kan du nu: lösa en matris med flera regler steg för steg och utesluta svar som nästan stämmer (MA.7-9.6.1).',
  test: 'Det här kan du nu: använda en strategi under tid och se vilka regeltyper du behöver öva mer på (MA.7-9.6.1).',
  endless: 'Det här kan du nu: lösa nya matriser du aldrig sett – reglerna är desamma (MA.7-9.2.4).',
};

const G = game({ id: 'matrislabbet', stations: [
  { id: 'learn', max: 6, start: startLearn },
  { id: 'n12', max: 6, start: () => startLevel('n12') },
  { id: 'n3', max: 6, start: () => startLevel('n3') },
  { id: 'n4', max: 6, start: () => startLevel('n4') },
  { id: 'n5', max: 6, start: () => startLevel('n5') },
  { id: 'test', max: 20, start: startTest },
  { id: 'endless', max: 8, start: startEndless },
] });
const { finish } = G;

// ---------------------------------------------------------------- drawing helpers
function matrixHtml(p, { lens = null, solved = false, small = false } = {}) {
  const ans = p.options[p.answer];
  const cells = p.cells.map((c, i) => `<div class="cell" role="img" aria-label="Rad ${Math.floor(i / 3) + 1}, ruta ${i % 3 + 1}: ${esc(X.describe(c))}">${lens ? X.partSvg(c, lens) : X.svg(c)}</div>`).join('');
  const last = solved ? `<div class="cell solved" role="img" aria-label="Svaret: ${esc(X.describe(ans))}">${lens ? X.partSvg(ans, lens) : X.svg(ans)}</div>`
    : '<div class="cell missing" role="img" aria-label="Rutan som saknas"><span>?</span></div>';
  return `<div class="mx${lens ? ' lens' : ''}${small ? ' small' : ''}" role="group" aria-label="Matrisen, tre gånger tre rutor">${cells}${last}</div>`;
}
const partHtml = (f, attr) => `<span class="pt" role="img" aria-label="${esc(X.valName(attr, f[attr]))}">${X.partSvg(f, attr)}</span>`;
// arrow keys move between the six options (Tab and Enter work as always)
function arrowKeys(box) {
  box.addEventListener('keydown', (e) => {
    const bs = [...box.querySelectorAll('button')]; const i = bs.indexOf(document.activeElement); if (i < 0) return;
    const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[e.key]; if (!d) return;
    e.preventDefault(); bs[(i + d + bs.length) % bs.length].focus();
  });
}
const attrLabel = (a) => X.ATTR[a].label.toLowerCase();

// ---------------------------------------------------------------- one puzzle, practice style
// Calls done(firstTry) when the right option is chosen. Wrong choices show what broke a rule and the explanation.
function practice(box, p, { title, count, progress, streak, done }) {
  const H = X.hints(p); let hintStep = 0; let missed = false; let lens = null;
  window.matrisNow = p; // the puzzle on screen (read by the automated checks in tools/)
  box.innerHTML = `${title ? `<h2>${esc(title)} <span class="count">${count}</span></h2>` : ''}
    <div class="progress" aria-label="Omgången">${progress}</div>
    <div class="puzzle"><div class="mxwrap"></div>
      <div class="side"><p class="ask">Vilken figur saknas?</p>
        <div class="opts" role="group" aria-label="Sex svar att välja mellan"></div>
        <div class="tools"><button class="back" type="button" data-hint>Ledtråd 1/3</button><button class="back" type="button" data-lens hidden></button><span class="streak">${streak}</span></div>
        <div class="hintbox" hidden></div>
        <p class="fb" aria-live="assertive"></p>
        <button class="primary" type="button" data-next hidden>Nästa</button>
      </div></div>`;
  const mxw = box.querySelector('.mxwrap'); const opts = box.querySelector('.opts'); const fb = box.querySelector('.fb');
  const hb = box.querySelector('.hintbox'); const hintB = box.querySelector('[data-hint]'); const lensB = box.querySelector('[data-lens]');
  let solved = false;
  const drawMx = () => { mxw.innerHTML = matrixHtml(p, { lens, solved }); };
  drawMx();
  p.options.forEach((o, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'opt';
    b.setAttribute('aria-label', `Svar ${LETTERS[i]}: ${X.describe(o)}`);
    b.innerHTML = `<span class="lt" aria-hidden="true">${LETTERS[i]}</span>${X.svg(o)}`;
    b.onclick = () => {
      if (solved || b.classList.contains('wrong')) return;
      if (i === p.answer) {
        solved = true; b.classList.add('right'); G.right(); drawMx();
        fb.className = 'fb ok'; fb.innerHTML = `✓ Rätt${missed ? ' – nu satt den' : ''}! <span class="why">${esc(p.text)}</span>`;
        hintB.hidden = true; lensB.hidden = true;
        const nx = box.querySelector('[data-next]'); nx.hidden = false; nx.focus({ preventScroll: true });
        nx.onclick = () => done(!missed);
        return;
      }
      missed = true; b.classList.add('wrong'); G.wrong(); sk('hint');
      const bad = p.diffs[i] && p.diffs[i].length ? p.diffs[i] : X.KEYS.filter((k) => o[k] !== p.options[p.answer][k]);
      b.insertAdjacentHTML('beforeend', `<span class="tag">fel: ${esc(bad.map(attrLabel).join(' + '))}</span>`);
      fb.className = 'fb no';
      fb.innerHTML = `✗ Inte den. I ditt val följer <b>${esc(bad.map((a) => X.ATTR[a].name).join(' och '))}</b> inte regeln: <span class="parts">${bad.map((a) => partHtml(o, a)).join('')}</span>
        <span class="why">Så här hänger matrisen ihop: ${esc(p.text)} Välj igen.</span>`;
    };
    opts.append(b);
  });
  arrowKeys(opts);
  hintB.onclick = () => {
    if (hintStep >= 3) return; hintStep++; sk('hint'); hb.hidden = false;
    const s = H.steps.slice(0, hintStep).map((t, k) => `<p><b>${k + 1}.</b> ${esc(t)}</p>`).join('');
    const [x, y, ans] = H.parts; const f = (v) => ({ ...p.options[p.answer], [H.attr]: v });
    const worked = hintStep >= 3 && !['latin', 'const'].includes(H.rule.t)
      ? `<div class="parts">${partHtml(f(x), H.attr)}<span class="op">${H.rule.t === 'minus' || H.rule.t === 'sub' ? '−' : H.rule.t === 'and' ? '&amp;' : H.rule.t.match(/rot|prog/) ? '→' : '+'}</span>${partHtml(f(y), H.attr)}<span class="op">${H.rule.t.match(/rot|prog/) ? '→' : '='}</span>${partHtml(f(ans), H.attr)}</div>` : '';
    hb.innerHTML = s + worked;
    hintB.textContent = hintStep < 3 ? `Ledtråd ${hintStep + 1}/3` : 'Inga fler ledtrådar'; hintB.disabled = hintStep >= 3;
    if (hintStep === 1) { lens = H.attr; drawMx(); lensB.hidden = false; lensB.textContent = 'Visa hela figurerna'; }
  };
  lensB.onclick = () => { lens = lens ? null : H.attr; drawMx(); lensB.textContent = lens ? 'Visa hela figurerna' : `Visa bara ${attrLabel(H.attr)}`; };
}

// ---------------------------------------------------------------- a round: six puzzles, missed ones come back, adapts down
function round(box, { sid, title, draw, easier, n = 6, onEnd }) {
  const queue = []; for (let i = 0; i < n; i++) queue.push({ slot: i, p: draw(i) });
  const marks = Array(n).fill(''); let got = 0; let missRow = 0; let streak = 0; let pos = 0; let note = '';
  const used = new Set(queue.map((q) => q.p.id || q.p.seed));
  const prog = (cur) => marks.map((m, i) => `<i class="${m}${i === cur ? ' now' : ''}" aria-label="Uppgift ${i + 1}${m === 'y' ? ': rätt' : m === 'n' ? ': missad' : ''}">${m === 'y' ? '✓' : m === 'n' ? '✗' : i + 1}</i>`).join('')
    + queue.slice(pos).filter((q) => q.again).map(() => '<i class="again" aria-label="Kommer tillbaka">↺</i>').join('');
  const next = () => {
    if (pos >= queue.length) return onEnd(got, marks);
    const q = queue[pos];
    const streakTxt = streak >= 2 ? `🔥 ${streak} i rad` : note;
    practice(box, q.p, { title, count: q.again ? 'igen' : `${q.slot + 1}/${n}`, progress: prog(q.again ? -1 : q.slot), streak: streakTxt, done: (first) => {
      note = '';
      if (!q.again) {
        marks[q.slot] = first ? 'y' : 'n'; if (first) { got++; streak++; missRow = 0; } else { streak = 0; missRow++; queue.push({ slot: q.slot, p: q.p, again: true }); }
        if (missRow >= 2 && easier) { // two misses in a row: the next new puzzle is a step easier
          const nextNew = queue.findIndex((x, i) => i > pos && !x.again);
          if (nextNew > 0) { const e = easier(used); if (e) { queue[nextNew].p = e; used.add(e.id || e.seed); note = 'Nästa är lite lättare.'; } }
          missRow = 0;
        }
      }
      pos++; next();
    } });
  };
  next();
}
function pickFrom(list, used) { const free = list.filter((p) => !used.has(p.id)); return free.length ? free[Math.floor(Math.random() * free.length)] : list[Math.floor(Math.random() * list.length)]; }

// ---------------------------------------------------------------- stations 2–5: levels from the bank
const LEVEL_STATIONS = { n12: { title: 'Nivå 1–2', levels: [1, 2], down: 1 }, n3: { title: 'Nivå 3', levels: [3], down: 2 }, n4: { title: 'Nivå 4', levels: [4], down: 3 }, n5: { title: 'Nivå 5 – Kluring', levels: [5], down: 4 } };
function startLevel(sid) {
  const S = LEVEL_STATIONS[sid]; const box = $(sid); const used = new Set();
  const plan = sid === 'n12' ? [1, 1, 2, 1, 2, 2] : [S.levels[0], S.levels[0], S.levels[0], S.levels[0], S.levels[0], S.levels[0]];
  const draws = plan.map((l) => { const p = pickFrom(ofLevel(l), used); used.add(p.id); return p; });
  round(box, { sid, title: S.title, draw: (i) => draws[i], easier: (u) => pickFrom(ofLevel(S.down), u), onEnd: (got, marks) => endRound(sid, box, got, marks, draws) });
}
function endRound(sid, box, got, marks, list) {
  box.innerHTML = `<h2>${esc((LEVEL_STATIONS[sid] || { title: 'Oändligt läge' }).title)}</h2><div class="progress">${marks.map((m) => `<i class="${m}">${m === 'y' ? '✓' : '✗'}</i>`).join('')}</div><div class="res"></div>`;
  const hard = {}; list.forEach((p, i) => { if (marks[i] === 'n') for (const [a, r] of p.rules) { const c = X.category(a, r); if (c !== 'samma') hard[c] = (hard[c] || 0) + 1; } });
  const top = Object.entries(hard).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c);
  const hardTxt = top.length ? ` Öva mer på: <b>${top.map((c) => X.CATEGORIES[c]).join(', ')}</b>.` : '';
  const msg = got === marks.length ? 'rätt på första försöket – alla!' : got >= marks.length - 1 ? 'rätt på första försöket. Starkt.' : 'rätt på första försöket. Kör en gång till – matriserna byts.';
  finish(sid, got, marks.length, box.querySelector('.res'), `${msg}${hardTxt}<span class="now">${esc(NOW[sid])}</span>`);
}

// ---------------------------------------------------------------- station 7: endless
let endlessLevel = 2;
function startEndless() {
  $('endless-intro').hidden = false; $('endless-play').hidden = true; $('endless-count').textContent = ''; $('endless').querySelector('h2').hidden = false;
  const lv = $('endless-levels'); lv.innerHTML = '';
  for (const l of LEVELS) {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.textContent = l === 5 ? 'Nivå 5 – Kluring' : `Nivå ${l}`;
    b.setAttribute('aria-checked', String(l === endlessLevel)); b.onclick = () => { endlessLevel = l; [...lv.children].forEach((c, i) => c.setAttribute('aria-checked', String(i + 1 === l))); };
    lv.append(b);
  }
  $('endless-go').onclick = () => {
    $('endless-intro').hidden = true; const box = $('endless-play'); box.hidden = false; $('endless').querySelector('h2').hidden = true;
    const gen = (l) => { for (;;) { const p = X.makePuzzle(l, Math.floor(Math.random() * 2 ** 30), Math.floor(Math.random() * 12)); if (p) { p.id = 'g' + p.seed; return p; } } };
    const list = Array.from({ length: 8 }, () => gen(endlessLevel));
    round(box, { sid: 'endless', title: `Oändligt läge · nivå ${endlessLevel}`, n: 8, draw: (i) => list[i], easier: () => (endlessLevel > 1 ? gen(endlessLevel - 1) : null),
      onEnd: (got, marks) => endRound('endless', box, got, marks, list) });
  };
}

// ---------------------------------------------------------------- station 6: the test
function startTest() {
  $('test-intro').hidden = false; $('test-play').hidden = true; $('test-result').innerHTML = ''; $('test-count').textContent = '';
  $('test-go').onclick = () => runTest($('test-timer').checked);
}
function runTest(timed) {
  $('test-intro').hidden = true; const box = $('test-play'); box.hidden = false;
  const used = new Set(); const list = [];
  for (const l of LEVELS) for (let k = 0; k < 4; k++) { const p = pickFrom(ofLevel(l), used); used.add(p.id); list.push(p); }
  const answers = []; let i = 0; let timer = 0; const t0 = performance.now();
  G.cleanups.push(() => clearInterval(timer));
  const show = () => {
    clearInterval(timer);
    const p = list[i]; let picked = -1; $('test-count').textContent = `${i + 1}/20`; window.matrisNow = p;
    box.innerHTML = `<div class="puzzle"><div>${matrixHtml(p)}</div><div class="side"><p class="ask">Vilken figur saknas? <span class="count">nivå ${p.level}</span></p>
      <div class="opts" role="group" aria-label="Sex svar att välja mellan"></div>
      ${timed ? '<div class="timerbar" aria-hidden="true"><b style="width:100%"></b></div><p class="timetext" aria-live="off"></p>' : ''}
      <div class="row"><button class="primary" type="button" data-next disabled>${i < 19 ? 'Nästa' : 'Se resultatet'}</button></div></div></div>`;
    const opts = box.querySelector('.opts'); const nx = box.querySelector('[data-next]');
    p.options.forEach((o, k) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', `Svar ${LETTERS[k]}: ${X.describe(o)}`); b.innerHTML = `<span class="lt" aria-hidden="true">${LETTERS[k]}</span>${X.svg(o)}`;
      b.onclick = () => { picked = k; opts.querySelectorAll('.opt').forEach((x, j) => { x.classList.toggle('picked', j === k); x.setAttribute('aria-pressed', String(j === k)); }); nx.disabled = false; };
      opts.append(b);
    });
    arrowKeys(opts);
    if (timed) {
      const s0 = performance.now(); const bar = box.querySelector('.timerbar b'); const tt = box.querySelector('.timetext');
      const tick = () => { const left = Math.max(0, 40 - (performance.now() - s0) / 1000); bar.style.width = `${left / 40 * 100}%`;
        tt.textContent = left > 0 ? `${Math.ceil(left)} s kvar` : 'Tiden är ute – välj ändå när du är klar. Inget dras av.'; };
      tick(); timer = setInterval(tick, 250);
    }
    nx.onclick = () => { answers.push(picked); i++; if (i < 20) show(); else end(); };
  };
  const end = () => {
    clearInterval(timer); $('test-count').textContent = '';
    const secs = Math.round((performance.now() - t0) / 1000);
    const ok = list.map((p, k) => answers[k] === p.answer); const got = ok.filter(Boolean).length;
    const per = LEVELS.map((l) => [l, list.filter((p, k) => p.level === l && ok[k]).length]);
    const hard = {}; list.forEach((p, k) => { if (!ok[k]) for (const [a, r] of p.rules) { const c = X.category(a, r); hard[c] = (hard[c] || 0) + 1; } });
    if (Object.keys(hard).length > 1) delete hard.samma;
    const hardList = Object.entries(hard).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => X.CATEGORIES[c]);
    box.innerHTML = ''; box.hidden = true;
    const res = $('test-result');
    const table = `<table class="res"><tr><th>Nivå</th><th>Rätt</th></tr>${per.map(([l, n]) => `<tr><td>${l === 5 ? '5 – Kluring' : l}</td><td>${n} av 4</td></tr>`).join('')}</table>`;
    finish('test', got, 20, res, `rätt på ${Math.floor(secs / 60)} min ${secs % 60} s.<br>${table}${hardList.length ? `Svårast för dig: <b>${hardList.join(', ')}</b> – öva på dem under ”Så funkar det” och nivåerna.` : 'Inga missar alls!'}<span class="now">${esc(NOW.test)}</span>`);
    const missed = list.map((p, k) => [p, k]).filter(([, k]) => !ok[k]);
    if (missed.length) {
      res.insertAdjacentHTML('beforeend', `<h3>De du missade</h3><div class="review">${missed.map(([p, k]) => `<div class="card">${matrixHtml(p, { solved: true, small: true })}
        <div class="txt"><b>Uppgift ${k + 1} (nivå ${p.level}).</b> ${answers[k] < 0 ? 'Inget svar.' : `Du valde ${LETTERS[answers[k]]}, rätt var ${LETTERS[p.answer]}.`}<br>${esc(p.text)}</div></div>`).join('')}</div>`);
    }
  };
  show();
}

// ---------------------------------------------------------------- station 1: the rules, one per screen
const C1 = getComputedStyle(document.documentElement).getPropertyValue('--c1').trim() || '#2f5fd0';
const C2 = getComputedStyle(document.documentElement).getPropertyValue('--c2').trim() || '#c46a12';
const GONE = '#8d96a7';
const base = (o) => ({ ...X.blank(), shape: 2, size: 2, ...o });
const rnd = (n) => Math.floor(Math.random() * n);
function randSet(ring, lo, hi) { let v = 0; const n = lo + rnd(hi - lo + 1); while (X.bits(v) < n) v |= 1 << rnd(ring); return v; }
function setPair(ring) { // a and b that overlap and both have something of their own
  for (;;) { const a = randSet(ring, 2, ring === 8 ? 4 : 2); const b = randSet(ring, 2, ring === 8 ? 4 : 2); if ((a & b) && (a & ~b) && (b & ~a)) return [a, b]; }
}
const OPS = { or: (a, b) => a | b, xor: (a, b) => a ^ b, and: (a, b) => a & b, sub: (a, b) => a & ~b };
// colours in the result: blue from cell 1, orange from cell 2, dark where both meet; dashed grey = put out
function opStyle(t, a, b) {
  return (part, i) => {
    if (part !== 'spokes') return {};
    const inA = a & (1 << i); const inB = b & (1 << i);
    if (inA && inB) return t === 'xor' || t === 'sub' ? { stroke: GONE, dash: true } : { stroke: '#1d2733', w: 3.6 };
    if (inA) return t === 'and' ? { stroke: GONE, dash: true } : { stroke: C1 };
    if (inB) return t === 'and' || t === 'sub' ? { stroke: GONE, dash: true } : { stroke: C2 };
    return {};
  };
}
const LESSONS = [
  { id: 'rotation', title: 'Rotation', rule: 'Något vrids lika mycket för varje steg – medurs eller moturs.', kind: 'rot' },
  { id: 'flytt', title: 'Förflyttning', rule: 'En prick går runt kanten, lika många steg varje gång.', kind: 'move' },
  { id: 'enavvarje', title: 'En av varje', rule: 'Tre värden. Varje rad och varje kolumn har alla tre – en gång var.', kind: 'latin' },
  { id: 'laggihop', title: 'Lägg ihop', rule: 'Ruta 3 har allt som finns i ruta 1 eller ruta 2.', kind: 'op', op: 'or' },
  { id: 'slack', title: 'Släck dubbla', rule: 'Lägg ihop – men det som finns i båda rutorna släcks.', kind: 'op', op: 'xor' },
  { id: 'gemensamt', title: 'Gemensamt', rule: 'Bara det som finns i både ruta 1 och ruta 2 blir kvar.', kind: 'op', op: 'and' },
  { id: 'drafran', title: 'Dra ifrån', rule: 'Ruta 1 minus det som finns i ruta 2.', kind: 'op', op: 'sub' },
  { id: 'rakna', title: 'Räkna', rule: 'Antalet ökar lika mycket varje steg – eller räknas ihop: ruta 1 + ruta 2 = ruta 3 (eller minus).', kind: 'count' },
  { id: 'strategi', title: 'Strategi', rule: 'Fyra steg som fungerar på alla matriser.', kind: 'strategy' },
];
let lessonAt = 0;
function startLearn() {
  $('learn-pages').hidden = false; $('learn-play').hidden = true; $('learn-result').innerHTML = ''; $('learn-count').textContent = '';
  const dots = $('learn-dots'); dots.innerHTML = '';
  LESSONS.forEach((l, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = i < 8 ? String(i + 1) : 'S';
    b.setAttribute('aria-label', l.title); b.onclick = () => showLesson(i); dots.append(b); });
  $('learn-prev').onclick = () => showLesson(Math.max(0, lessonAt - 1));
  $('learn-next').onclick = () => (lessonAt < LESSONS.length - 1 ? showLesson(lessonAt + 1) : startWhich());
  $('learn-go').onclick = startWhich;
  showLesson(lessonAt);
}
function showLesson(i) {
  lessonAt = i; const L = LESSONS[i]; const page = $('learn-page');
  [...$('learn-dots').children].forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
  $('learn-count').textContent = `${i + 1}/${LESSONS.length}`; $('learn-prev').disabled = i === 0;
  $('learn-next').textContent = i < LESSONS.length - 1 ? 'Nästa ›' : 'Prova ›';
  page.innerHTML = `<h3>${esc(L.title)}</h3><p class="rule">${esc(L.rule)}</p><div class="model"></div>`;
  const m = page.querySelector('.model');
  ({ rot: lessonRot, move: lessonMove, latin: lessonLatin, op: lessonOp, count: lessonCount, strategy: lessonStrategy })[L.kind](m, L);
}
// a row of three cells; the third shows "?" until it is tapped – guess first
function trio(m, figs, opt = {}) {
  const [a, b, c] = figs; const shown = opt.shown;
  m.querySelector('.trio')?.remove();
  const t = document.createElement('div'); t.className = 'trio';
  t.innerHTML = `<div class="cell" ${opt.clickable ? 'data-c="0"' : ''} role="img" aria-label="Ruta 1: ${esc(X.describe(a))}">${X.svg(a, opt.s1 || {})}</div><span class="arrow" aria-hidden="true">${opt.sym1 || '→'}</span>
    <div class="cell" ${opt.clickable ? 'data-c="1"' : ''} role="img" aria-label="Ruta 2: ${esc(X.describe(b))}">${X.svg(b, opt.s2 || {})}</div><span class="arrow" aria-hidden="true">${opt.sym2 || '→'}</span>
    <button type="button" class="cell${shown ? ' solved' : ' missing'}" aria-label="${shown ? 'Ruta 3: ' + esc(X.describe(c)) : 'Ruta 3 – gissa först, tryck sedan för att se'}">${shown ? X.svg(c, opt.s3 || {}) : '<span>?</span>'}</button>`;
  m.prepend(t);
  t.querySelector('button.cell').onclick = () => opt.reveal && opt.reveal();
  return t;
}
function seg(m, label, items, cur, on) {
  const row = document.createElement('div'); row.className = 'formrow';
  row.innerHTML = `<b>${esc(label)}</b><div class="seg" role="group" aria-label="${esc(label)}"></div>`;
  const s = row.querySelector('.seg');
  items.forEach(([v, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(v === cur)); b.onclick = () => { [...s.children].forEach((x) => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); on(v); }; s.append(b); });
  m.append(row); return row;
}
function sayRow(m, text) { const p = document.createElement('p'); p.className = 'say'; p.setAttribute('aria-live', 'polite'); p.textContent = text; m.append(p); return p; }
function lessonRot(m) {
  let start = rnd(8); let k = 2; let shown = false;
  const draw = () => { const f = (d) => base({ shape: 2, adir: d, ahead: 1 }); trio(m, [f(start), f((start + k) % 8), f((start + 2 * k) % 8)], { shown, reveal: () => { shown = true; draw(); say.textContent = `Två steg på ${k * 45 > 180 ? 360 - k * 45 : k * 45}° var: pilen pekar nu ${X.DIRS[(start + 2 * k) % 8]}.`; } }); };
  seg(m, 'Hur mycket per steg?', [[1, '45° medurs'], [2, '90° medurs'], [3, '135° medurs'], [7, '45° moturs'], [6, '90° moturs']], k, (v) => { k = v; shown = false; draw(); say.textContent = 'Gissa åt vilket håll pilen pekar i ruta 3 – tryck sedan på frågetecknet.'; });
  const row = document.createElement('div'); row.className = 'row'; row.innerHTML = '<button class="back" type="button">Ny startriktning</button>';
  row.firstChild.onclick = () => { start = rnd(8); shown = false; draw(); }; m.append(row);
  const say = sayRow(m, 'Gissa åt vilket håll pilen pekar i ruta 3 – tryck sedan på frågetecknet.');
  draw();
}
function lessonMove(m) {
  let start = rnd(4); let k = 1; let shape = 0; let shown = false;
  const draw = () => { const f = (v) => base({ shape, size: 2, fill: 1, marks: X.rotSet(1 << start, v * k, 4) }); trio(m, [f(0), f(1), f(2)], { shown, reveal: () => { shown = true; draw(); say.textContent = `Pricken har flyttat ${k === 2 ? 'två steg' : 'ett steg'} ${k === 3 ? 'moturs' : 'medurs'} två gånger: den sitter nu ${X.SIDES[(start + 2 * k) % 4]}.`; } }); };
  seg(m, 'Steg', [[1, '1 steg medurs'], [3, '1 steg moturs'], [2, '2 steg']], k, (v) => { k = v; shown = false; draw(); });
  seg(m, 'Form', [[0, 'kvadrat'], [1, 'romb'], [2, 'cirkel'], [3, 'triangel']], shape, (v) => { shape = v; shown = false; draw(); });
  const say = sayRow(m, 'Var sitter pricken i ruta 3? Gissa – tryck sedan på frågetecknet.');
  draw();
}
function lessonLatin(m) {
  let shown = false; let sq; let vals;
  const make = () => { vals = [0, 1, 2, 3].sort(() => Math.random() - 0.5).slice(0, 3); const rp = [0, 1, 2].sort(() => Math.random() - 0.5); const cp = [0, 1, 2].sort(() => Math.random() - 0.5); sq = [0, 1, 2].map((i) => [0, 1, 2].map((j) => vals[(rp[i] + cp[j]) % 3])); };
  const wrap = document.createElement('div'); wrap.className = 'mini3'; m.append(wrap);
  const draw = () => {
    wrap.innerHTML = sq.flat().map((s, i) => (i < 8 || shown ? `<div class="cell${i === 8 ? ' solved' : ''}" role="img" aria-label="${X.SHAPES[s]}">${X.svg(base({ shape: s, fill: 0, size: 1 }))}</div>`
      : '<button type="button" class="cell missing" aria-label="Rutan som saknas – gissa först, tryck sedan"><span>?</span></button>')).join('');
    wrap.querySelector('button')?.addEventListener('click', () => { shown = true; draw(); say.textContent = `Rad 3 har redan ${X.SHAPES[sq[2][0]]} och ${X.SHAPES[sq[2][1]]} – det som saknas är ${X.SHAPES[sq[2][2]]}. Kolla kolumnen också: den har inte ${X.SHAPES[sq[2][2]]} än.`; });
  };
  const row = document.createElement('div'); row.className = 'row'; row.innerHTML = '<button class="back" type="button">Ny matris</button>';
  row.firstChild.onclick = () => { make(); shown = false; draw(); say.textContent = 'Vilken form saknas? Gissa – tryck sedan på frågetecknet.'; }; m.append(row);
  const say = sayRow(m, 'Vilken form saknas? Gissa – tryck sedan på frågetecknet. Samma regel kan gälla färg, storlek, antal eller riktning.');
  make(); draw();
}
function lessonOp(m, L) {
  let [a, b] = setPair(8); let shown = false;
  const draw = () => {
    const t = trio(m, [base({ shape: 0, spokes: a }), base({ shape: 0, spokes: b }), base({ shape: 0, spokes: (OPS[L.op](a, b)) | (a | b) })], {
      shown, clickable: true, sym1: L.op === 'sub' ? '−' : L.op === 'and' ? '&' : '+', sym2: '=',
      s1: { style: (p) => (p === 'spokes' ? { stroke: C1 } : {}) }, s2: { style: (p) => (p === 'spokes' ? { stroke: C2 } : {}) }, s3: { style: opStyle(L.op, a, b) },
      reveal: () => { shown = true; draw(); say.textContent = explainOp(L.op, a, b); },
    });
    // tap a cell to switch a ray on or off – the result follows
    t.querySelectorAll('[data-c]').forEach((cell) => { cell.style.cursor = 'pointer'; cell.addEventListener('click', (e) => {
      const r = cell.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * 100 - 50; const y = (e.clientY - r.top) / r.height * 100 - 50;
      if (Math.hypot(x, y) < 6) return; const i = (Math.round((Math.atan2(y, x) * 180 / Math.PI + 90) / 45) + 8) % 8;
      if (cell.dataset.c === '0') a ^= 1 << i; else b ^= 1 << i; draw(); if (shown) say.textContent = explainOp(L.op, a, b);
    }); });
  };
  m.insertAdjacentHTML('beforeend', `<div class="legend" aria-hidden="true"><span class="l1">från ruta 1</span><span class="l2">från ruta 2</span><span class="l3">i båda</span>${L.op !== 'or' ? '<span class="l4">streckad = borta</span>' : ''}</div>`);
  const row = document.createElement('div'); row.className = 'row'; row.innerHTML = '<button class="back" type="button">Nytt exempel</button>';
  row.firstChild.onclick = () => { [a, b] = setPair(8); shown = false; draw(); }; m.append(row);
  const say = sayRow(m, 'Gissa hur ruta 3 ser ut och tryck på frågetecknet. Tryck i ruta 1 eller 2 för att tända och släcka strålar.');
  draw();
}
function explainOp(op, a, b) {
  const n = (v) => X.bits(v & 255);
  if (op === 'or') return `Allt kommer med: ${n(a & ~b)} bara från ruta 1, ${n(b & ~a)} bara från ruta 2 och ${n(a & b)} från båda – ${n(a | b)} strålar.`;
  if (op === 'xor') return `${n(a & b)} stråle${n(a & b) === 1 ? '' : 'r'} fanns i båda och släcktes. Kvar: ${n(a ^ b)}.`;
  if (op === 'and') return `Bara ${n(a & b)} stråle${n(a & b) === 1 ? '' : 'r'} fanns i båda – de blir kvar, resten försvinner.`;
  return `Ruta 1 hade ${n(a)}. ${n(a & b)} av dem fanns i ruta 2 och dras bort. Det som bara finns i ruta 2 spelar ingen roll. Kvar: ${n(a & ~b)}.`;
}
function lessonCount(m) {
  let a = 2; let b = 1; let mode = 'plus'; let shown = false;
  const c = () => (mode === 'plus' ? a + b : mode === 'minus' ? a - b : b + (b - a));
  const f = (n) => base({ shape: 2, size: 2, lines: Math.max(0, n), fill: 0 });
  const draw = () => trio(m, [f(a), f(b), f(c())], { shown, sym1: mode === 'minus' ? '−' : mode === 'plus' ? '+' : '→', sym2: mode === 'step' ? '→' : '=', reveal: () => { shown = true; draw(); say.textContent = mode === 'step' ? `${a}, ${b}, ${c()} – ökar med ${b - a} varje steg.` : `${a} ${mode === 'plus' ? '+' : '−'} ${b} = ${c()}`; } });
  const fix = () => { if (mode === 'plus' && a + b > 5) b = 5 - a; if (mode === 'minus' && b > a) b = a; if (mode === 'step') { b = Math.min(5, a + 1); if (b + (b - a) > 5) { a = 1; b = 2; } } shown = false; draw(); };
  seg(m, 'Regel', [['plus', 'ruta 1 + ruta 2'], ['minus', 'ruta 1 − ruta 2'], ['step', 'ett steg i taget']], mode, (v) => { mode = v; fix(); });
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = '<button class="back" type="button" aria-label="Färre linjer i ruta 1">Ruta 1 −</button><button class="back" type="button" aria-label="Fler linjer i ruta 1">Ruta 1 +</button><button class="back" type="button" aria-label="Färre linjer i ruta 2">Ruta 2 −</button><button class="back" type="button" aria-label="Fler linjer i ruta 2">Ruta 2 +</button>';
  const bs = row.querySelectorAll('button');
  bs[0].onclick = () => { a = Math.max(1, a - 1); fix(); }; bs[1].onclick = () => { a = Math.min(5, a + 1); fix(); };
  bs[2].onclick = () => { b = Math.max(mode === 'minus' ? 0 : 1, b - 1); fix(); }; bs[3].onclick = () => { b = Math.min(5, b + 1); fix(); };
  m.append(row);
  const say = sayRow(m, 'Ändra antalet linjer, gissa ruta 3 och tryck på frågetecknet.');
  draw();
}
function lessonStrategy(m) {
  const p = PUZ.find((x) => x.id === '3-02') || ofLevel(3)[0]; const H = X.hints(p); let step = 0;
  const steps = ['Titta på en sak i taget: form, färg, storlek, strålar, prickar, linjer, pil.', 'Kolla både rader och kolumner – regeln kan gå åt höger eller nedåt.',
    'Förutsäg svaret i huvudet innan du tittar på alternativen.', 'Uteslut: stryk varje alternativ som bryter en regel. Kvar blir ett.'];
  m.innerHTML = `<ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol><div class="puzzle"><div class="mxw"></div><div class="side"><div class="opts" aria-label="Alternativen"></div></div></div>
    <p class="say" aria-live="polite"></p><div class="row"><button class="secondary" type="button">Visa steg 1</button></div>`;
  const say = m.querySelector('.say'); const btn = m.querySelector('.row button');
  const draw = () => {
    m.querySelectorAll('.steps li').forEach((li, k) => li.classList.toggle('on', k === step - 1));
    m.querySelector('.mxw').innerHTML = matrixHtml(p, { lens: step === 1 || step === 2 ? H.attr : null, solved: step >= 4 });
    m.querySelector('.opts').innerHTML = p.options.map((o, k) => `<div class="opt${step >= 4 && k !== p.answer ? ' out' : ''}${step >= 4 && k === p.answer ? ' right' : ''}" role="img" aria-label="Svar ${LETTERS[k]}">${X.svg(o)}</div>`).join('');
    say.textContent = ['Ett exempel från nivå 3. Tryck dig igenom stegen.', `1. Här tittar vi bara på ${X.ATTR[H.attr].name} – allt annat är dolt.`, `2. ${H.steps[1]}`, `3. ${H.steps[2]}`, `4. ${p.text} Bara ${LETTERS[p.answer]} följer alla regler.`][step];
    btn.textContent = step < 4 ? `Visa steg ${step + 1}` : 'Börja om';
  };
  btn.onclick = () => { step = step < 4 ? step + 1 : 0; draw(); };
  draw();
}
// the round: which rule is it?
function ruleRow(cat) {
  const A = (o) => base(o);
  switch (cat) {
    case 'rotation': { const s = rnd(8); const k = [1, 2, 3, 6, 7][rnd(5)]; return [A({ adir: s, ahead: 1 }), A({ adir: (s + k) % 8, ahead: 1 }), A({ adir: (s + 2 * k) % 8, ahead: 1 })]; }
    case 'flytt': { const s = rnd(4); const sh = rnd(4); return [0, 1, 2].map((v) => A({ shape: sh, fill: 1, marks: X.rotSet(1 << s, v, 4) })); }
    case 'rakna': { const a = 1 + rnd(2); const b = 1 + rnd(2); return [A({ lines: a }), A({ lines: b }), A({ lines: a + b })]; }
    default: { const [a, b] = setPair(8); const t = { laggihop: 'or', slack: 'xor', gemensamt: 'and', drafran: 'sub' }[cat]; return [A({ shape: 0, spokes: a }), A({ shape: 0, spokes: b }), A({ shape: 0, spokes: OPS[t](a, b) })]; }
  }
}
function startWhich() {
  $('learn-pages').hidden = true; const box = $('learn-play'); box.hidden = false;
  const cats = ['rotation', 'flytt', 'rakna', 'laggihop', 'slack', 'gemensamt', 'drafran'].sort(() => Math.random() - 0.5).slice(0, 5).concat(['enavvarje']).sort(() => Math.random() - 0.5);
  let i = 0; let got = 0;
  const show = () => {
    const cat = cats[i]; $('learn-count').textContent = `${i + 1}/6`;
    let pic;
    if (cat === 'enavvarje') { const v = [0, 1, 2, 3].sort(() => Math.random() - 0.5).slice(0, 3); const sh = rnd(3); pic = `<div class="mini3">${[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => `<div class="cell">${X.svg(base({ shape: v[(r + c + sh) % 3], size: 1 }))}</div>`)).join('')}</div>`; }
    else { const f = ruleRow(cat); pic = `<div class="trio">${f.map((x, k) => `<div class="cell" role="img" aria-label="Ruta ${k + 1}: ${esc(X.describe(x))}">${X.svg(x)}</div>`).join('<span class="arrow" aria-hidden="true">→</span>')}</div>`; }
    const others = Object.keys(X.CATEGORIES).filter((c) => !['samma', 'steg', cat].includes(c)).sort(() => Math.random() - 0.5).slice(0, 3);
    box.innerHTML = `<p class="question">Vilken regel följer ${cat === 'enavvarje' ? 'matrisen' : 'raden'}?</p>${pic}<div class="choices" id="which-choices"></div><p class="feedback" id="which-fb" aria-live="assertive"></p><button class="primary" type="button" id="which-next" hidden>${i < 5 ? 'Nästa' : 'Se resultatet'}</button>`;
    const lesson = (c) => LESSONS.find((l) => l.id === c);
    G.choices($('which-choices'), [lesson(cat).title, ...others.map((c) => lesson(c).title)], (first) => {
      if (first) got++; G.feedback($('which-fb'), true, `Rätt! ${esc(lesson(cat).rule)}`);
      const nx = $('which-next'); nx.hidden = false; nx.focus({ preventScroll: true });
      nx.onclick = () => { i++; if (i < 6) show(); else { box.innerHTML = ''; box.hidden = true; $('learn-count').textContent = ''; finish('learn', got, 6, $('learn-result'), `rätt på första försöket.<span class="now">${esc(NOW.learn)}</span>`); } };
    }, () => G.feedback($('which-fb'), false, 'Inte den – titta på vad som ändras från ruta 1 till ruta 3. Prova igen.'));
  };
  show();
}

// ---------------------------------------------------------------- build your own
const BUILD = {
  shape: [['', 'ingen regel'], ['const', 'samma i raden'], ['latin', 'en av varje']],
  fill: [['', 'ingen regel'], ['constc', 'samma i kolumnen'], ['latin', 'en av varje'], ['prog', 'mörkare för varje steg']],
  inner: [['', 'ingen regel'], ['spokes:rot', 'strålar vrids 90°'], ['spokes:or', 'strålar: lägg ihop'], ['spokes:xor', 'strålar: släck dubbla'], ['spokes:and', 'strålar: gemensamt'], ['spokes:sub', 'strålar: dra ifrån'],
    ['lines:prog', 'linjer: +1 per steg'], ['lines:add', 'linjer: ruta 1 + ruta 2'], ['lines:minus', 'linjer: ruta 1 − ruta 2'], ['adir:rot', 'pilen vrids 45°'], ['marks:rot', 'kantprick flyttar']],
  axis: [['r', 'åt höger (rad för rad)'], ['c', 'nedåt (kolumn för kolumn)']],
};
const buildChoice = { shape: 'latin', fill: '', inner: 'spokes:xor', axis: 'r' };
function buildForm() {
  const form = $('build-form'); form.innerHTML = '';
  seg(form, 'Formen', BUILD.shape, buildChoice.shape, (v) => { buildChoice.shape = v; });
  seg(form, 'Färgen', BUILD.fill, buildChoice.fill, (v) => { buildChoice.fill = v; });
  seg(form, 'Inuti figuren', BUILD.inner, buildChoice.inner, (v) => { buildChoice.inner = v; });
  seg(form, 'Inuti-regeln går', BUILD.axis, buildChoice.axis, (v) => { buildChoice.axis = v; });
}
function buildIt() {
  const spec = []; const ax = buildChoice.axis;
  if (buildChoice.shape === 'const') spec.push(['shape', { t: 'const', ax: 'r' }]);
  if (buildChoice.shape === 'latin') spec.push(['shape', { t: 'latin' }]);
  if (buildChoice.fill === 'constc') spec.push(['fill', { t: 'const', ax: 'c' }]);
  if (buildChoice.fill === 'latin') spec.push(['fill', { t: 'latin' }]);
  if (buildChoice.fill === 'prog') spec.push(['fill', { t: 'prog', ax: 'r', k: 1 }]);
  if (buildChoice.inner) {
    const [a, t] = buildChoice.inner.split(':');
    const rule = { t, ax }; if (t === 'rot') rule.k = a === 'adir' ? 1 : a === 'marks' ? 1 : 2; if (t === 'prog') rule.k = 1;
    spec.push([a, rule]);
  }
  const say = $('build-say'); const out = $('build-out');
  if (!spec.length) { say.textContent = 'Välj minst en regel.'; out.innerHTML = ''; $('build-show').hidden = true; return; }
  if (buildChoice.fill === 'prog' && buildChoice.shape === 'const') { /* fine */ }
  let p = null; for (let t = 0; t < 6 && !p; t++) p = X.makePuzzle(4, Math.floor(Math.random() * 2 ** 30), 0, spec);
  if (!p) { say.textContent = 'De här reglerna gick inte att få entydiga tillsammans. Byt en regel och prova igen.'; out.innerHTML = ''; $('build-show').hidden = true; return; }
  say.textContent = 'Klar! Ge skärmen till en kompis: vilken figur saknas – och vilka regler är det?';
  const draw = (solved) => { out.innerHTML = `<div class="puzzle"><div>${matrixHtml(p, { solved })}</div><div class="side"><div class="opts">${p.options.map((o, k) => `<div class="opt${solved && k === p.answer ? ' right' : ''}" role="img" aria-label="Svar ${LETTERS[k]}: ${esc(X.describe(o))}"><span class="lt" aria-hidden="true">${LETTERS[k]}</span>${X.svg(o)}</div>`).join('')}</div>${solved ? `<p class="fb ok">Svaret är ${LETTERS[p.answer]}. ${esc(p.text)}</p>` : ''}</div></div>`; };
  draw(false); const show = $('build-show'); show.hidden = false; show.textContent = 'Visa svaret';
  show.onclick = () => { draw(true); show.hidden = true; };
}

// ---------------------------------------------------------------- start screen and info
(function home() {
  const g = (id, f) => { const el = $(id); if (el) el.innerHTML = X.svg(f); };
  g('glyph-learn', base({ shape: 2, adir: 1, ahead: 1, size: 2 }));
  g('glyph-n12', base({ shape: 0, marks: 1, size: 2, fill: 1 }));
  g('glyph-n3', base({ shape: 0, spokes: 0b10010101, size: 2 }));
  g('glyph-n4', base({ shape: 1, spokes: 0b1000100 | 256, size: 2, fill: 1 }));
  g('glyph-n5', base({ shape: 2, lines: 3, adir: 3, ahead: 1, fill: 2, size: 2 }));
  g('glyph-test', base({ shape: 3, marks: 4, fill: 0, size: 2, spokes: 0 }));
  g('glyph-endless', base({ shape: 2, spokes: 0b11111111 | 256, size: 2 }));
  g('glyph-build', base({ shape: 0, lines: 2, size: 2, fill: 0 }));
  $('lgr').innerHTML = LGR.map(([id, t]) => `<li><b>${id}</b> – ${esc(t)}</li>`).join('');
  buildForm();
  $('build-go').onclick = buildIt;
})();
