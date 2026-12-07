'use strict';
/* HW9 Statistics: Poisson process simulation and parabolic regression. Vanilla JS + Canvas 2D. */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const COL = { ink: '#16202a', soft: '#5b6670', grid: '#e6dfcf', rule: '#cfc4ad', card: '#fbf8f1',
  red: '#c0392b', blue: '#1d4f91', green: '#2e7d57', gold: '#b8860b', violet: '#7d3c98' };
const PAL = ['#1d4f91', '#c0392b', '#2e7d57', '#b8860b', '#7d3c98', '#16202a', '#d35400', '#117a8b'];

/* ======================= small helpers ======================= */
const nfmt = n => Math.round(n).toLocaleString('en-US');
const pct = (v, d = 1) => (100 * v).toFixed(d) + '%';
function fmt(v, d = 3) {
  if (!isFinite(v)) return '–';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e5) return v.toExponential(1);
  if (a >= 100) return (+v.toFixed(0)).toString();
  if (a < 1e-3) return v.toExponential(1);
  return (+v.toFixed(d)).toString();
}
function hash(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function normalGen(rnd) {
  let spare = null;
  return () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u = rnd(); while (u <= 1e-300) u = rnd();
    const r = Math.sqrt(-2 * Math.log(u)), t = 2 * Math.PI * rnd();
    spare = r * Math.sin(t); return r * Math.cos(t);
  };
}
function erf(x) { // Abramowitz–Stegun 7.1.26 (|error| < 1.5e-7)
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
const Phi = x => 0.5 * (1 + erf(x / Math.SQRT2));

/* ======================= canvas helpers ======================= */
function cv(id) {
  const el = typeof id === 'string' ? document.getElementById(id) : id;
  const dpr = window.devicePixelRatio || 1, r = el.getBoundingClientRect();
  const w = Math.max(10, r.width), h = Math.max(10, r.height);
  el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
  const ctx = el.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}
function scale(d0, d1, r0, r1, log) {
  if (log) { const a = Math.log10(d0), b = Math.log10(d1); return v => r0 + (Math.log10(v) - a) / (b - a) * (r1 - r0); }
  return v => r0 + (v - d0) / (d1 - d0) * (r1 - r0);
}
function niceTicks(a, b, k = 5) {
  if (!(b > a)) return [a];
  const raw = (b - a) / k, mag = Math.pow(10, Math.floor(Math.log10(raw))), e = raw / mag;
  const st = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag, t = [];
  for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-9; v += st) t.push(Math.abs(v) < st * 1e-9 ? 0 : +v.toPrecision(12));
  return t;
}
function logTicks(a, b) {
  const t = [];
  for (let e = Math.floor(Math.log10(a)); e <= Math.ceil(Math.log10(b)); e++) { const v = Math.pow(10, e); if (v >= a * 0.999 && v <= b * 1.001) t.push(v); }
  if (t.length > 7) return t.filter((_, i) => i % 2 === 0);
  return t;
}
const supE = v => { if (v >= 1e-2 && v <= 1e4) return fmt(v); const e = Math.round(Math.log10(v)); return '1e' + e; };
function axes(ctx, box, xd, yd, o = {}) {
  const X = scale(xd[0], xd[1], box.x, box.x + box.w, o.logx), Y = scale(yd[0], yd[1], box.y + box.h, box.y, o.logy);
  const xt = o.xticks || niceTicks(xd[0], xd[1], o.nx || 6), yt = o.yticks || niceTicks(yd[0], yd[1], o.ny || 5);
  ctx.save();
  ctx.fillStyle = COL.card; ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.lineWidth = 1; ctx.strokeStyle = COL.grid; ctx.beginPath();
  for (const x of xt) { const px = Math.round(X(x)) + 0.5; ctx.moveTo(px, box.y); ctx.lineTo(px, box.y + box.h); }
  for (const y of yt) { const py = Math.round(Y(y)) + 0.5; ctx.moveTo(box.x, py); ctx.lineTo(box.x + box.w, py); }
  ctx.stroke();
  ctx.strokeStyle = COL.ink; ctx.strokeRect(Math.round(box.x) + 0.5, Math.round(box.y) + 0.5, Math.round(box.w), Math.round(box.h));
  ctx.font = '10.5px "IBM Plex Mono", monospace'; ctx.fillStyle = COL.soft;
  if (!o.noX) { ctx.textAlign = 'center'; ctx.textBaseline = 'top'; for (const x of xt) ctx.fillText((o.fx || fmt)(x), X(x), box.y + box.h + 4); }
  if (!o.noY) { ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; for (const y of yt) ctx.fillText((o.fy || fmt)(y), box.x - 5, Y(y)); }
  ctx.fillStyle = COL.ink; ctx.font = '11px "IBM Plex Mono", monospace';
  if (o.xlabel) { ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText(o.xlabel, box.x + box.w, box.y + box.h + 18); }
  if (o.ylabel) { ctx.save(); ctx.translate(box.x - (o.ylabelOff || 44), box.y + box.h / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(o.ylabel, 0, 0); ctx.restore(); }
  ctx.restore();
  return { X, Y, box };
}
function clip(ctx, box) { ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip(); }
function legend(ctx, x, y, items) {
  ctx.save();
  const cw = ctx.canvas.width / (window.devicePixelRatio || 1);
  ctx.font = (cw < 480 ? '10px' : '11px') + ' "IBM Plex Mono", monospace'; ctx.textBaseline = 'middle';
  const wmax = Math.max(...items.map(it => ctx.measureText(it.label).width)) + 32;
  x = Math.max(8, Math.min(x, cw - wmax - 6));
  ctx.fillStyle = 'rgba(251,248,241,.94)'; ctx.strokeStyle = COL.rule;
  ctx.fillRect(x - 6, y - 10, wmax + 8, items.length * 16 + 4); ctx.strokeRect(x - 6.5, y - 10.5, wmax + 8, items.length * 16 + 4);
  let yy = y;
  for (const it of items) {
    ctx.strokeStyle = it.col; ctx.fillStyle = it.col; ctx.lineWidth = it.lw || 2; ctx.setLineDash(it.dash || []);
    if (it.box) { ctx.fillRect(x, yy - 5, 16, 10); } else if (it.dot) { ctx.beginPath(); ctx.arc(x + 8, yy, 4, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + 16, yy); ctx.stroke(); }
    ctx.setLineDash([]); ctx.fillStyle = COL.ink; ctx.textAlign = 'left'; ctx.fillText(it.label, x + 22, yy); yy += 16;
  }
  ctx.restore();
}
function polyline(ctx, xs, ys, X, Y, col, lw = 2, dash) {
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash || []); ctx.beginPath();
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i]; if (!isFinite(y)) { pen = false; continue; }
    const px = X(xs[i]), py = Y(y);
    if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
  }
  ctx.stroke(); ctx.restore();
}
const boxFor = (w, h, l = 52, r = 14, t = 14, b = 38) => ({ x: l, y: t, w: Math.max(40, w - l - r), h: Math.max(40, h - t - b) });

/* =====================================================================
   EXERCISE 1 · POISSON PROCESS
   ===================================================================== */
const KMAX = 20, NGAP = 10;
function poissonDraw(mu, rnd, g) {
  if (mu > 600) return Math.max(0, Math.round(mu + Math.sqrt(mu) * g()));
  const L = Math.exp(-mu); let k = 0, p = rnd();
  while (p > L) { k++; p *= rnd(); }
  return k;
}
function arrivalStream(ctor, lam, p, T, rnd, g) {
  if (ctor === 'gaps') { let t = 0; return () => (t += -Math.log(1 - rnd()) / lam); }
  if (ctor === 'slots') {
    // slot width D = p/lam; the number of flips until the first success is Geometric(p):
    // drawn in one step from its own law, identical in distribution to flipping slot by slot
    const D = p / lam, lq = Math.log(1 - p); let t = 0;
    return () => { const k = Math.max(1, Math.ceil(Math.log(1 - rnd()) / lq)); t += k * D; return t; };
  }
  // count, then scatter, block by block
  let b = 0, buf = [], i = 0;
  return () => {
    while (i >= buf.length) {
      const n = poissonDraw(lam * T, rnd, g); buf = new Array(n);
      for (let j = 0; j < n; j++) buf[j] = b + T * rnd();
      buf.sort((u, v) => u - v); i = 0; b += T;
    }
    return buf[i++];
  };
}
function simulate(o) {
  const rnd = mulberry32(hash(`hw9-${o.ctor}-${o.p}-${o.lam}-${o.T}-${o.M}-${o.seed}`)), g = normalGen(rnd);
  const s = o.T / 2;
  const gaps = new Float64Array(o.M * NGAP), Tk = Array.from({ length: KMAX }, () => new Float64Array(o.M)), N = new Int32Array(o.M);
  const cover = [], wait = [], age = []; let noPrior = 0; const paths = [];
  for (let m = 0; m < o.M; m++) {
    const next = arrivalStream(o.ctor, o.lam, o.p, o.T, rnd, g);
    let prev = 0, k = 0, cnt = 0, lastBeforeS = -1, firstAfterS = -1; const path = m < 30 ? [] : null;
    while (true) {
      const t = next(); k++;
      if (k <= NGAP) gaps[m * NGAP + k - 1] = t - prev;
      if (k <= KMAX) Tk[k - 1][m] = t;
      if (t <= o.T) { cnt++; if (path) path.push(t); }
      if (t <= s) lastBeforeS = t; else if (firstAfterS < 0) firstAfterS = t;
      prev = t;
      if (k >= KMAX && t > o.T) break;
    }
    N[m] = cnt; if (path) paths.push(path);
    if (lastBeforeS < 0) noPrior++; else { cover.push(firstAfterS - lastBeforeS); wait.push(firstAfterS - s); age.push(s - lastBeforeS); }
  }
  return { gaps, Tk, N, cover, wait, age, noPrior, paths, s };
}
const logFact = (() => { const a = [0]; for (let i = 1; i < 2000; i++) a[i] = a[i - 1] + Math.log(i); return n => a[n]; })();
const poisPmf = (j, mu) => (mu === 0 ? (j === 0 ? 1 : 0) : Math.exp(-mu + j * Math.log(mu) - logFact(j)));
const erlPdf = (t, k, lam) => (t <= 0 ? 0 : Math.exp(k * Math.log(lam) + (k - 1) * Math.log(t) - lam * t - logFact(k - 1)));
const erlCdf = (t, k, lam) => { if (t <= 0) return 0; let s = 0; for (let j = 0; j < k; j++) s += poisPmf(j, lam * t); return Math.max(0, 1 - s); };
const expCdf = (t, lam) => (t <= 0 ? 0 : 1 - Math.exp(-lam * t));
function ks(sample, F) {
  const a = Float64Array.from(sample).sort(), m = a.length; let D = 0;
  for (let i = 0; i < m; i++) { const f = F(a[i]); D = Math.max(D, (i + 1) / m - f, f - i / m); }
  return D;
}
const meanVar = a => { let s = 0; for (const v of a) s += v; const mu = s / a.length; let q = 0; for (const v of a) q += (v - mu) ** 2; return [mu, q / (a.length - 1)]; };
function histo(a, lo, hi, B) {
  const c = new Float64Array(B), w = (hi - lo) / B; let n = 0;
  for (const v of a) { n++; if (v < lo || v >= hi) continue; c[Math.floor((v - lo) / w)]++; }
  return { c: c.map(x => x / (n * w)), w, lo };
}
function drawHist(ctx, A, H, col) {
  ctx.fillStyle = col;
  H.c.forEach((v, j) => { if (v > 0) { const x0 = A.X(H.lo + j * H.w), x1 = A.X(H.lo + (j + 1) * H.w); ctx.fillRect(x0 + 0.5, A.Y(v), Math.max(1, x1 - x0 - 1), A.Y(0) - A.Y(v)); } });
}
const curve = (lo, hi, f, n = 300) => { const xs = [], ys = []; for (let i = 0; i <= n; i++) { const x = lo + (hi - lo) * i / n; xs.push(x); ys.push(f(x)); } return [xs, ys]; };

let SIM = null;
const simOpts = () => ({ ctor: $('#ctor').value, p: +$('#pSel').value, lam: +$('#lam').value, T: +$('#Tsl').value, M: +$('#mSel').value, seed: +$('#seed').value || 0 });
function runSim() {
  const o = simOpts();
  $('#lamOut').textContent = o.lam.toFixed(1); $('#TOut').textContent = o.T; $('#pLbl').hidden = o.ctor !== 'slots';
  SIM = { o, R: simulate(o) };
  drawSim(); drawK(); drawInsp();
}
function drawSim() {
  const { o, R } = SIM, lam = o.lam, mu = lam * o.T;
  { // paths
    const { ctx, w, h } = cv('cvPaths'), box = boxFor(w, h, 44);
    const ymax = Math.ceil(mu + 4 * Math.sqrt(mu) + 2);
    const A = axes(ctx, box, [0, o.T], [0, ymax], { xlabel: 't (minutes)', ylabel: 'N(t)', ylabelOff: 34 });
    clip(ctx, box);
    const [bx, bu] = curve(0, o.T, t => lam * t + 2 * Math.sqrt(lam * t)), [, bl] = curve(0, o.T, t => Math.max(0, lam * t - 2 * Math.sqrt(lam * t)));
    ctx.fillStyle = 'rgba(46,125,87,.12)'; ctx.beginPath(); bx.forEach((x, i) => (i ? ctx.lineTo(A.X(x), A.Y(bu[i])) : ctx.moveTo(A.X(x), A.Y(bu[i])))); for (let i = bx.length - 1; i >= 0; i--) ctx.lineTo(A.X(bx[i]), A.Y(bl[i])); ctx.fill();
    R.paths.forEach((pth, i) => {
      ctx.strokeStyle = PAL[i % PAL.length]; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(A.X(0), A.Y(0));
      pth.forEach((t, j) => { ctx.lineTo(A.X(t), A.Y(j)); ctx.lineTo(A.X(t), A.Y(j + 1)); }); ctx.lineTo(A.X(o.T), A.Y(pth.length)); ctx.stroke();
    });
    ctx.globalAlpha = 1; polyline(ctx, [0, o.T], [0, mu], A.X, A.Y, COL.ink, 2, [6, 4]);
    ctx.restore();
    legend(ctx, box.x + 10, box.y + 14, [{ col: COL.ink, dash: [6, 4], label: 'E N(t) = λt' }, { col: 'rgba(46,125,87,.5)', box: true, label: 'λt ± 2√(λt)' }]);
  }
  { // counts
    const { ctx, w, h } = cv('cvCount'), box = boxFor(w, h, 48);
    const sd = Math.sqrt(mu), j0 = Math.max(0, Math.floor(mu - 4.5 * sd)), j1 = Math.ceil(mu + 4.5 * sd) + 1;
    const freq = new Float64Array(j1 - j0 + 1); for (const v of R.N) if (v >= j0 && v <= j1) freq[v - j0] += 1 / o.M;
    const pm = Array.from({ length: j1 - j0 + 1 }, (_, i) => poisPmf(j0 + i, mu));
    const A = axes(ctx, box, [j0 - 0.7, j1 + 0.7], [0, Math.max(...freq, ...pm) * 1.15], { xlabel: 'N(T)', ylabel: 'probability', ylabelOff: 40, fx: v => Math.round(v) === v ? v : '' });
    const bw = Math.max(1, (A.X(1) - A.X(0)) * 0.7);
    freq.forEach((f, i) => { ctx.fillStyle = 'rgba(29,79,145,.65)'; ctx.fillRect(A.X(j0 + i) - bw / 2, A.Y(f), bw, A.Y(0) - A.Y(f)); });
    ctx.fillStyle = COL.red; pm.forEach((q, i) => { ctx.beginPath(); ctx.arc(A.X(j0 + i), A.Y(q), 3, 0, 7); ctx.fill(); });
    legend(ctx, box.x + box.w - 190, box.y + 14, [{ col: 'rgba(29,79,145,.8)', box: true, label: 'simulated' }, { col: COL.red, dot: true, label: `Poisson(λT = ${fmt(mu)})` }]);
  }
  { // gaps
    const { ctx, w, h } = cv('cvGap'), box = boxFor(w, h, 44), hi = 5 / lam;
    const H = histo(R.gaps, 0, hi, 50), [xs, ys] = curve(0, hi, t => lam * Math.exp(-lam * t));
    const A = axes(ctx, box, [0, hi], [0, Math.max(lam, ...H.c) * 1.1], { xlabel: 'W (minutes)', ylabel: 'density', ylabelOff: 34 });
    clip(ctx, box); drawHist(ctx, A, H, 'rgba(29,79,145,.55)'); polyline(ctx, xs, ys, A.X, A.Y, COL.red, 2.4); ctx.restore();
    legend(ctx, box.x + box.w - 220, box.y + 14, [{ col: 'rgba(29,79,145,.8)', box: true, label: `${nfmt(R.gaps.length)} gaps W₁…W₁₀` }, { col: COL.red, label: 'Exp(λ) density' }]);
  }
  { // survival
    const { ctx, w, h } = cv('cvSurv'), box = boxFor(w, h, 52), hi = 8 / lam;
    const a = Float64Array.from(R.gaps).sort(), m = a.length, lo = Math.max(1e-6, 0.3 / m);
    const A = axes(ctx, box, [0, hi], [lo, 1], { logy: true, yticks: logTicks(lo, 1), fy: supE, xlabel: 'w (minutes)', ylabel: 'P(W > w)', ylabelOff: 44 });
    clip(ctx, box);
    ctx.strokeStyle = COL.blue; ctx.lineWidth = 2; ctx.beginPath(); let first = true;
    for (let i = 0; i < m; i += Math.max(1, Math.floor(m / 3000))) { const S = 1 - (i + 1) / m; if (S <= 0) break; const px = A.X(a[i]), py = A.Y(S); first ? ctx.moveTo(px, py) : ctx.lineTo(px, py); first = false; }
    ctx.stroke();
    polyline(ctx, [0, hi], [1, Math.exp(-lam * hi)], A.X, A.Y, COL.red, 1.8, [6, 4]);
    ctx.restore();
    legend(ctx, box.x + box.w - 230, box.y + 14, [{ col: COL.blue, label: 'empirical survival' }, { col: COL.red, dash: [6, 4], label: `e^(−λw), slope −λ = −${fmt(lam)}` }]);
  }
  // table
  const [gm, gv] = meanVar(R.gaps), Dg = ks(R.gaps, t => expCdf(t, lam));
  const [t1m, t1v] = meanVar(R.Tk[0]), D1 = ks(R.Tk[0], t => expCdf(t, lam));
  const [nm, nv] = meanVar(R.N);
  let tv = 0; { const cnt = new Map(); for (const v of R.N) cnt.set(v, (cnt.get(v) || 0) + 1); const top = Math.max(...R.N) + 10; for (let j = 0; j <= top; j++) tv += Math.abs((cnt.get(j) || 0) / o.M - poisPmf(j, mu)); tv /= 2; }
  SIM.base = { gm, gv, Dg, t1m, t1v, D1, nm, nv, tv };
}
function drawK() {
  if (!SIM) return;
  const { o, R } = SIM, lam = o.lam, k = +$('#kSl').value; $('#kOut').textContent = k;
  const sample = R.Tk[k - 1];
  { // Erlang hist
    const { ctx, w, h } = cv('cvErl'), box = boxFor(w, h, 44), hi = (k + 5 * Math.sqrt(k) + 1) / lam;
    const H = histo(sample, 0, hi, 50), [xs, ys] = curve(0, hi, t => erlPdf(t, k, lam));
    const A = axes(ctx, box, [0, hi], [0, Math.max(...ys, ...H.c) * 1.12], { xlabel: `T${k <= 9 ? '₀₁₂₃₄₅₆₇₈₉'[k] : '_' + k} (minutes)`, ylabel: 'density', ylabelOff: 34 });
    clip(ctx, box); drawHist(ctx, A, H, 'rgba(46,125,87,.5)'); polyline(ctx, xs, ys, A.X, A.Y, COL.red, 2.4); ctx.restore();
    legend(ctx, box.x + box.w - 220, box.y + 14, [{ col: 'rgba(46,125,87,.8)', box: true, label: `${nfmt(o.M)} simulated T_k` }, { col: COL.red, label: `Erlang(${k}, ${fmt(lam)}) density` }]);
  }
  { // fan of CDFs
    const { ctx, w, h } = cv('cvFan'), box = boxFor(w, h, 44), hi = (KMAX + 4 * Math.sqrt(KMAX)) / lam;
    const A = axes(ctx, box, [0, hi], [0, 1], { xlabel: 't (minutes)', ylabel: 'P(T_k ≤ t)', ylabelOff: 34 });
    clip(ctx, box);
    for (let j = 1; j <= KMAX; j++) {
      const a = Float64Array.from(R.Tk[j - 1]).sort(), m = a.length, step = Math.max(1, Math.floor(m / 400));
      ctx.strokeStyle = j === k ? COL.blue : 'rgba(29,79,145,.35)'; ctx.lineWidth = j === k ? 2.6 : 1; ctx.beginPath(); ctx.moveTo(A.X(0), A.Y(0));
      for (let i = 0; i < m; i += step) ctx.lineTo(A.X(a[i]), A.Y((i + 1) / m)); ctx.lineTo(A.X(hi), A.Y(1)); ctx.stroke();
      const [xs, ys] = curve(0, hi, t => erlCdf(t, j, lam), 120);
      polyline(ctx, xs, ys, A.X, A.Y, j === k ? COL.red : 'rgba(192,57,43,.5)', j === k ? 2 : 1, [4, 3]);
    }
    ctx.restore();
    legend(ctx, box.x + box.w - 200, box.y + box.h - 44, [{ col: COL.blue, lw: 2.6, label: `empirical, k = ${k}` }, { col: COL.red, dash: [4, 3], label: 'Erlang CDF' }]);
  }
  const [km, kv] = meanVar(sample), Dk = ks(sample, t => erlCdf(t, k, lam)), B = SIM.base;
  const cg = 1.36 / Math.sqrt(R.gaps.length), c1 = 1.36 / Math.sqrt(o.M);
  const ok = (D, c) => `<td class="${D < c ? 'good' : 'bad'}">${D.toFixed(4)} ${D < c ? '✓' : '✗'}</td>`;
  $('#simTable').innerHTML = `<thead><tr><th>quantity</th><th>law</th><th>mean (sim)</th><th>mean (theory)</th><th>variance (sim)</th><th>variance (theory)</th><th>distance</th><th>5% critical</th></tr></thead><tbody>
    <tr><td>interarrival W (W₁…W₁₀ pooled)</td><td>Exp(λ)</td><td>${B.gm.toFixed(4)}</td><td>1/λ = ${(1 / o.lam).toFixed(4)}</td><td>${B.gv.toFixed(4)}</td><td>1/λ² = ${(1 / o.lam ** 2).toFixed(4)}</td>${ok(B.Dg, cg)}<td>KS ${cg.toFixed(4)}</td></tr>
    <tr><td>first arrival T₁</td><td>Exp(λ)</td><td>${B.t1m.toFixed(4)}</td><td>${(1 / o.lam).toFixed(4)}</td><td>${B.t1v.toFixed(4)}</td><td>${(1 / o.lam ** 2).toFixed(4)}</td>${ok(B.D1, c1)}<td>KS ${c1.toFixed(4)}</td></tr>
    <tr class="hl"><td>arrival time T<sub>${k}</sub></td><td>Erlang(${k}, λ)</td><td>${km.toFixed(4)}</td><td>k/λ = ${(k / o.lam).toFixed(4)}</td><td>${kv.toFixed(4)}</td><td>k/λ² = ${(k / o.lam ** 2).toFixed(4)}</td>${ok(Dk, c1)}<td>KS ${c1.toFixed(4)}</td></tr>
    <tr><td>count N(T)</td><td>Poisson(λT)</td><td>${B.nm.toFixed(3)}</td><td>${(o.lam * o.T).toFixed(3)}</td><td>${B.nv.toFixed(3)}</td><td>${(o.lam * o.T).toFixed(3)}</td><td>TV ${B.tv.toFixed(4)}</td><td>—</td></tr></tbody>`;
  const bad = [B.Dg >= cg, B.D1 >= c1, Dk >= c1].filter(Boolean).length;
  let msg = `Construction: ${{ slots: `Bernoulli slots, p = ${o.p} (slot width ${fmt(o.p / o.lam)} min)`, gaps: 'exponential gaps', scatter: 'count, then scatter' }[o.ctor]}. `;
  msg += bad === 0 ? 'Every Kolmogorov–Smirnov distance is below its 5% critical value: the simulated laws are compatible with the theory.' : `${bad} KS test(s) reject at 5%.`;
  if (o.ctor === 'slots' && o.p >= 0.05) msg += ` With coarse slots the gaps are geometric multiples of the slot width, not exponential: the mean is still exactly 1/λ, but the variance is (1 − p)/λ² = ${((1 - o.p) / o.lam ** 2).toFixed(4)}, and N(T) is Binomial with variance λT(1 − p) = ${(o.lam * o.T * (1 - o.p)).toFixed(3)}. Lower p to watch the convergence.`;
  else if (o.ctor === 'slots' && bad > 0) msg += ` The slot model differs from the limit by an error of order p = ${o.p} in the CDF; the KS test detects it as soon as its critical value 1.36/√m falls below that. Lower p or use fewer paths.`;
  else if (bad > 0) msg += ' With many paths a test will occasionally reject by chance (5% of the time per test); change the seed to check.';
  $('#simCap').textContent = msg;
}
function drawInsp() {
  const { o, R } = SIM, lam = o.lam, hi = 6 / lam;
  const { ctx, w, h } = cv('cvInsp'), box = boxFor(w, h, 44);
  const Hc = histo(R.cover, 0, hi, 45), Hw = histo(R.wait, 0, hi, 45);
  const [xs, ye] = curve(0, hi, t => lam * Math.exp(-lam * t)), [, yg] = curve(0, hi, t => lam * lam * t * Math.exp(-lam * t));
  const A = axes(ctx, box, [0, hi], [0, Math.max(lam, ...Hw.c, ...Hc.c) * 1.1], { xlabel: 'minutes', ylabel: 'density', ylabelOff: 34 });
  clip(ctx, box); drawHist(ctx, A, Hw, 'rgba(29,79,145,.45)'); drawHist(ctx, A, Hc, 'rgba(192,57,43,.4)');
  polyline(ctx, xs, ye, A.X, A.Y, COL.blue, 2.2); polyline(ctx, xs, yg, A.X, A.Y, COL.red, 2.2); ctx.restore();
  legend(ctx, box.x + box.w - 250, box.y + 14, [{ col: 'rgba(29,79,145,.7)', box: true, label: 'wait after s' }, { col: COL.blue, label: 'Exp(λ): mean 1/λ' }, { col: 'rgba(192,57,43,.6)', box: true, label: 'gap containing s' }, { col: COL.red, label: 'λ²u e^(−λu): mean 2/λ' }]);
  const m = a => a.reduce((x, y) => x + y, 0) / a.length, q = Math.exp(-lam * R.s);
  const ageTh = (1 - q * (1 + lam * R.s)) / (lam * (1 - q)); // E[age | at least one arrival before s]
  $('#inspCap').textContent = `s = ${fmt(R.s)} min · mean gap ${fmt(1 / lam)} (1/λ) · mean wait after s: ${m(R.wait).toFixed(3)} (theory ${(1 / lam).toFixed(3)}) · mean age at s: ${m(R.age).toFixed(3)} (theory ${ageTh.toFixed(3)}) · mean covering gap: ${m(R.cover).toFixed(3)} (theory ${(ageTh + 1 / lam).toFixed(3)}, → 2/λ = ${(2 / lam).toFixed(3)} for large s)` + (R.noPrior ? ` · ${R.noPrior} path(s) with no arrival before s excluded` : '');
}

/* =====================================================================
   EXERCISE 2 · PARABOLIC REGRESSION
   ===================================================================== */
const CARS = { x: [4, 4, 7, 7, 8, 9, 10, 10, 10, 11, 11, 12, 12, 12, 12, 13, 13, 13, 13, 14, 14, 14, 14, 15, 15, 15, 16, 16, 17, 17, 17, 18, 18, 18, 18, 19, 19, 19, 20, 20, 20, 20, 20, 22, 23, 24, 24, 24, 24, 25],
  y: [2, 10, 4, 22, 16, 10, 18, 26, 34, 17, 28, 14, 20, 24, 28, 26, 34, 34, 46, 26, 36, 60, 80, 20, 26, 54, 32, 40, 32, 40, 50, 42, 56, 76, 84, 36, 46, 68, 32, 48, 52, 56, 64, 66, 54, 70, 92, 93, 120, 85] };
const ANS2 = { x: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], y: [9.14, 8.14, 8.74, 8.77, 9.26, 8.1, 6.13, 3.1, 9.13, 7.26, 4.74] };
const zip = (xs, ys) => xs.map((x, i) => ({ x, y: ys[i] }));
const GEN_EPS = (() => { const g = normalGen(mulberry32(hash('hw9-gen-noise'))); return Array.from({ length: 40 }, () => g()); })();
const genOpt = () => ({ g: +$('#gSl').value, b: +$('#bSl').value, s: +$('#sSl').value, c: +$('#cSl').value });
function genPts(o, c = o.c) { return GEN_EPS.map((e, i) => { const x = c - 3 + 6 * i / 39; return { x, y: 2 + o.b * x + o.g * x * x + o.s * e }; }); }
function parseCSV(txt) {
  const pts = []; let labels = ['x', 'y'], skipped = 0;
  txt.split(/\r?\n/).forEach((line, li) => {
    const t = line.trim(); if (!t) return;
    const parts = t.split(/[,;\t ]+/).filter(Boolean);
    if (parts.length < 2) { skipped++; return; }
    const a = Number(parts[0]), b = Number(parts[1]);
    if (!isFinite(a) || !isFinite(b)) { if (li === 0 && pts.length === 0) labels = parts.slice(0, 2); else skipped++; return; }
    pts.push({ x: a, y: b });
  });
  return { pts, labels, skipped };
}
function fitPar(pts) {
  const n = pts.length; let mx = 0, my = 0, mq = 0;
  for (const p of pts) { mx += p.x; my += p.y; mq += p.x * p.x; } mx /= n; my /= n; mq /= n;
  let Sxx = 0, Sxy = 0, Syy = 0, Sxq = 0;
  for (const p of pts) { const dx = p.x - mx, dy = p.y - my; Sxx += dx * dx; Sxy += dx * dy; Syy += dy * dy; Sxq += dx * (p.x * p.x - mq); }
  const b1 = Sxy / Sxx, beta = Sxq / Sxx, alpha = mq - beta * mx;
  const z = pts.map(p => p.x * p.x - alpha - beta * p.x);
  let Szz = 0, Szy = 0; pts.forEach((p, i) => { Szz += z[i] ** 2; Szy += z[i] * (p.y - my); });
  const distinct = new Set(pts.map(p => p.x)).size, okPar = distinct >= 3 && Szz > 1e-12 * Math.max(1, mq * mq * n);
  const c = okPar ? Szy / Szz : NaN, b = b1 - c * beta, a = my - b1 * mx - c * alpha;
  const al = my - b1 * mx;
  let SSEl = 0, SSEp = 0, hl = [], hp = [], PRl = 0, PRp = 0, cyy = 0, cyh = 0, chh = 0;
  pts.forEach((p, i) => {
    const yl = al + b1 * p.x, yp = a + b * p.x + c * p.x * p.x, el = p.y - yl, ep = p.y - yp;
    SSEl += el * el; SSEp += ep * ep;
    const dx = p.x - mx, h1 = 1 / n + dx * dx / Sxx, h2 = h1 + (okPar ? z[i] ** 2 / Szz : 0);
    hl.push(h1); hp.push(h2); PRl += (el / (1 - h1)) ** 2; PRp += (ep / (1 - h2)) ** 2;
    cyh += (p.y - my) * (yp - my); chh += (yp - my) ** 2;
  });
  const r = Sxy / Math.sqrt(Sxx * Syy), ryz2 = okPar ? Szy * Szy / (Szz * Syy) : NaN;
  return { n, mx, my, Sxx, Syy, Sxy, r, b1, al, a, b, c, alpha, beta, Szz, Szy, ryz2, okPar, SSEl, SSEp, SST: Syy,
    R2l: 1 - SSEl / Syy, R2p: 1 - SSEp / Syy, ryyh2: cyh * cyh / (Syy * chh), PRl, PRp,
    adjl: 1 - (SSEl / Syy) * (n - 1) / (n - 2), adjp: 1 - (SSEp / Syy) * (n - 1) / (n - 3), corrXQ: Sxq / Math.sqrt(Sxx * (Szz + beta * beta * Sxx)) };
}
// general polynomial fit by modified Gram–Schmidt on scaled powers: train R² and leave-one-out R²
function polyR2(pts, d) {
  const n = pts.length; if (n < d + 3) return null;
  const xs = pts.map(p => p.x), lo = Math.min(...xs), hi = Math.max(...xs), mid = (lo + hi) / 2, half = (hi - lo) / 2 || 1;
  const u = xs.map(x => (x - mid) / half), y = pts.map(p => p.y), my = y.reduce((s, v) => s + v, 0) / n;
  const Q = [];
  for (let j = 0; j <= d; j++) {
    let v = u.map(t => Math.pow(t, j));
    for (const q of Q) { const dot = v.reduce((s, vi, i) => s + vi * q[i], 0); v = v.map((vi, i) => vi - dot * q[i]); }
    const nr = Math.sqrt(v.reduce((s, vi) => s + vi * vi, 0)); if (nr < 1e-10) return null;
    Q.push(v.map(vi => vi / nr));
  }
  const yh = new Array(n).fill(0), hdiag = new Array(n).fill(0);
  for (const q of Q) { const dot = q.reduce((s, qi, i) => s + qi * y[i], 0); q.forEach((qi, i) => { yh[i] += dot * qi; hdiag[i] += qi * qi; }); }
  let SSE = 0, PRESS = 0, SST = 0;
  for (let i = 0; i < n; i++) { const e = y[i] - yh[i]; SSE += e * e; SST += (y[i] - my) ** 2; PRESS += (e / Math.max(1e-12, 1 - hdiag[i])) ** 2; }
  return { train: 1 - SSE / SST, loo: 1 - PRESS / SST };
}

const LAB = { key: 'gen', pts: [], dom: null, show: { lin: true, par: true, res: false }, drag: -1, A: null, labels: ['x', 'y'],
  custom: [], customLabels: ['x', 'y'] };
function computeDomain(pts) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const px = (x1 - x0) * 0.08 || 1, py = (y1 - y0) * 0.1 || 1;
  return { x: [x0 - px, x1 + px], y: [y0 - py, y1 + py] };
}
function loadData() {
  LAB.key = $('#dsSel').value;
  $('#genBox').hidden = LAB.key !== 'gen'; $('#customBox').hidden = LAB.key !== 'custom';
  const o = genOpt(); $('#gOut').textContent = o.g.toFixed(2); $('#bOut').textContent = o.b.toFixed(1); $('#sOut').textContent = o.s.toFixed(1); $('#cOut').textContent = o.c.toFixed(2);
  if (LAB.key === 'cars') { LAB.pts = zip(CARS.x, CARS.y); LAB.labels = ['speed (mph)', 'stopping distance (ft)']; }
  else if (LAB.key === 'ans2') { LAB.pts = zip(ANS2.x, ANS2.y); LAB.labels = ['x', 'y']; }
  else if (LAB.key === 'gen') { LAB.pts = genPts(o); LAB.labels = ['x', 'y']; }
  else { if (!LAB.custom.length) LAB.custom = parseCSV($('#csvIn').value).pts; LAB.pts = LAB.custom.map(p => ({ ...p })); LAB.labels = LAB.customLabels; }
  LAB.dom = computeDomain(LAB.pts);
  renderLab(); drawWin();
}
const sg = v => (v < 0 ? '− ' : '+ ');
const nm = (v, d = 4) => { if (!isFinite(v)) return '–'; const a = Math.abs(v); if (a !== 0 && (a < 1e-3 || a >= 1e6)) return v.toExponential(2); return (+v.toFixed(d)).toString(); };
function renderLab() {
  const F = fitPar(LAB.pts), dom = LAB.dom;
  { // plot
    const { ctx, w, h } = cv('cvFit'), box = boxFor(w, h, 56, 14, 14, 40);
    const A = axes(ctx, box, dom.x, dom.y, { xlabel: LAB.labels[0], ylabel: LAB.labels[1], ylabelOff: 48 }); LAB.A = A;
    clip(ctx, box);
    if (LAB.show.res && F.okPar) { ctx.strokeStyle = 'rgba(192,57,43,.45)'; ctx.lineWidth = 1; ctx.beginPath(); for (const p of LAB.pts) { ctx.moveTo(A.X(p.x), A.Y(p.y)); ctx.lineTo(A.X(p.x), A.Y(F.a + F.b * p.x + F.c * p.x * p.x)); } ctx.stroke(); }
    if (LAB.show.lin && isFinite(F.b1)) polyline(ctx, dom.x, dom.x.map(x => F.al + F.b1 * x), A.X, A.Y, COL.blue, 2.4, [8, 5]);
    if (LAB.show.par && F.okPar) { const [xs, ys] = curve(dom.x[0], dom.x[1], x => F.a + F.b * x + F.c * x * x); polyline(ctx, xs, ys, A.X, A.Y, COL.red, 2.6); }
    LAB.pts.forEach(p => { ctx.fillStyle = COL.ink; ctx.beginPath(); ctx.arc(A.X(p.x), A.Y(p.y), 3.8, 0, 7); ctx.fill(); if (p.added) { ctx.strokeStyle = COL.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(A.X(p.x), A.Y(p.y), 7, 0, 7); ctx.stroke(); } });
    ctx.restore();
    legend(ctx, box.x + 10, box.y + 14, [{ col: COL.blue, dash: [8, 5], label: `line: R² = ${F.R2l.toFixed(4)}` }, { col: COL.red, label: `parabola: R² = ${F.okPar ? F.R2p.toFixed(4) : '–'}` }]);
  }
  $('#eqLin').innerHTML = `<b class="yx">line</b> &nbsp;ŷ = ${nm(F.al)} ${sg(F.b1)}${nm(Math.abs(F.b1))}·x`;
  $('#eqPar').innerHTML = F.okPar ? `<b class="xy">parabola</b> &nbsp;ŷ = ${nm(F.a)} ${sg(F.b)}${nm(Math.abs(F.b))}·x ${sg(F.c)}${nm(Math.abs(F.c))}·x²` : '<b class="xy">parabola</b> &nbsp;needs at least three distinct x values';
  $('#fitKpi').innerHTML = [['n', F.n], ['r (Pearson)', nm(F.r)], ['r²', nm(F.r * F.r)], ['R² parabola', F.okPar ? nm(F.R2p) : '–'], ['gain R² − r²', F.okPar ? nm(F.R2p - F.r * F.r) : '–'], ['corr(x, x²)', nm(F.corrXQ)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  { // split bar
    const { ctx, w, h } = cv('cvSplit'), x0 = 14, x1 = w - 14, y0 = 30, bh = 46, W = x1 - x0;
    ctx.fillStyle = COL.card; ctx.fillRect(0, 0, w, h);
    const r2 = F.r * F.r, e2 = F.okPar ? Math.max(0, F.ryz2) : 0, rest = Math.max(0, 1 - r2 - e2);
    const segs = [[r2, COL.blue, 'r² (line)'], [e2, COL.red, 'r²_yz (curvature)'], [rest, '#c9c1b0', 'unexplained']];
    let x = x0; ctx.font = '11px "IBM Plex Mono", monospace'; ctx.textBaseline = 'middle';
    segs.forEach(([v, col, lab], i) => {
      ctx.fillStyle = col; ctx.fillRect(x, y0, v * W, bh);
      ctx.fillStyle = i === 2 ? COL.ink : '#fff'; ctx.textAlign = 'center';
      if (v * W > 46) ctx.fillText(pct(v), x + v * W / 2, y0 + bh / 2);
      x += v * W;
    });
    ctx.strokeStyle = COL.ink; ctx.lineWidth = 1.5; ctx.strokeRect(x0 + 0.5, y0 + 0.5, W, bh);
    ctx.textAlign = 'left'; ctx.fillStyle = COL.ink; ctx.fillText('SST = 100%', x0, 14);
    let lx = x0, ly = y0 + bh + 18; segs.forEach(([, col, lab]) => { const lw = ctx.measureText(lab).width + 34; if (lx + lw > w - 8 && lx > x0) { lx = x0; ly += 18; } ctx.fillStyle = col; ctx.fillRect(lx, ly, 12, 10); ctx.fillStyle = COL.ink; ctx.fillText(lab, lx + 16, ly + 5); lx += lw; });
    $('#splitCap').textContent = F.okPar ? `R²_par = r² + r²_yz = ${nm(r2)} + ${nm(e2)} = ${nm(r2 + e2)} (direct 1 − SSE/SST: ${nm(F.R2p)}, difference ${Math.abs(r2 + e2 - F.R2p).toExponential(1)})` : '';
  }
  const row = (q, l, p, note = '') => `<tr><td>${q}</td><td>${l}</td><td>${p}</td><td>${note}</td></tr>`;
  $('#r2Table').innerHTML = `<thead><tr><th>quantity</th><th>line</th><th>parabola</th><th>comment</th></tr></thead><tbody>
    ${row('SST = Σ(y − ȳ)²', nm(F.SST), nm(F.SST), 'same data, same total')}
    ${row('SSE = Σ(y − ŷ)²', nm(F.SSEl), F.okPar ? nm(F.SSEp) : '–', 'can only go down when a regressor is added')}
    ${row('R² = 1 − SSE/SST', nm(F.R2l), F.okPar ? nm(F.R2p) : '–', '')}
    ${row('r(x, y)²', nm(F.r * F.r), nm(F.r * F.r), 'equals the line\'s R², not the parabola\'s')}
    ${row('r(y, ŷ)²', nm(F.R2l), F.okPar ? nm(F.ryyh2) : '–', 'always equals R²: R² is a squared correlation with the fitted values')}
    ${row('adjusted R̄²', nm(F.adjl), F.okPar && F.n > 3 ? nm(F.adjp) : '–', 'penalizes the extra parameter')}
    ${row('leave-one-out R² (PRESS)', nm(1 - F.PRl / F.SST), F.okPar ? nm(1 - F.PRp / F.SST) : '–', 'prediction of points not used in the fit')}
    ${row('fitted curvature c', '0 (by construction)', F.okPar ? nm(F.c) : '–', 'R²_par = r² exactly when c = 0')}</tbody>`;
  const cap = { cars: 'Physics says d = (reaction time)·v + (braking constant)·v², a parabola through the origin. The fitted curvature is positive, but because v and v² are 98% correlated over 4–25 mph the gain in R² is small.',
    ans2: 'Anscombe built set II from an exact parabola: the line has r² = 0.666 while the parabola has R² ≈ 1. Same data as in HW8, where the four sets shared r.',
    gen: 'Move γ to 0 and the parabola and the line coincide (R² = r²). With γ ≠ 0, move the window centre away from 0: the same curve looks almost straight and the gap closes.' }[LAB.key] || '';
  $('#fitCap').textContent = cap + (LAB.pts.some(p => p.added) ? ` · ${LAB.pts.filter(p => p.added).length} point(s) added or moved by you.` : '');
  drawDeg();
}
function drawWin() {
  const o = genOpt(), cs = [], r2 = [], R2 = [];
  for (let c = -6; c <= 6.001; c += 0.1) { const F = fitPar(genPts(o, c)); cs.push(c); r2.push(F.r * F.r); R2.push(F.R2p); }
  const { ctx, w, h } = cv('cvWin'), box = boxFor(w, h, 44);
  const A = axes(ctx, box, [-6, 6], [0, 1], { xlabel: 'window centre (x from centre − 3 to centre + 3)', ylabel: 'share of SST', ylabelOff: 34 });
  clip(ctx, box);
  ctx.fillStyle = 'rgba(192,57,43,.12)'; ctx.beginPath(); cs.forEach((c, i) => (i ? ctx.lineTo(A.X(c), A.Y(R2[i])) : ctx.moveTo(A.X(c), A.Y(R2[i])))); for (let i = cs.length - 1; i >= 0; i--) ctx.lineTo(A.X(cs[i]), A.Y(r2[i])); ctx.fill();
  polyline(ctx, cs, R2, A.X, A.Y, COL.red, 2.4); polyline(ctx, cs, r2, A.X, A.Y, COL.blue, 2.4, [8, 5]);
  ctx.strokeStyle = COL.ink; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(A.X(o.c), box.y); ctx.lineTo(A.X(o.c), box.y + box.h); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  legend(ctx, box.x + 10, box.y + box.h - 52, [{ col: COL.red, label: 'R² parabola' }, { col: COL.blue, dash: [8, 5], label: 'r² = R² line' }, { col: 'rgba(192,57,43,.4)', box: true, label: 'gap r²_yz' }]);
  $('#winCap').textContent = `Generator settings γ = ${o.g}, β = ${o.b}, σ = ${o.s}, 40 points on a window of width 6. Near the vertex of the curve the line explains almost nothing and the whole R² comes from curvature; far from it the curve is nearly straight, x and x² are almost collinear and r² approaches R². The data-generating curve is the same everywhere: r² depends on where you look.`;
}
function drawDeg() {
  const ds = [1, 2, 3, 4, 5, 6], res = ds.map(d => polyR2(LAB.pts, d));
  const { ctx, w, h } = cv('cvDeg'), box = boxFor(w, h, 44);
  const vals = res.filter(Boolean).flatMap(r => [r.train, r.loo]).filter(isFinite);
  const lo = Math.max(-0.5, Math.min(0, ...vals) - 0.05);
  const A = axes(ctx, box, [0.5, 6.5], [lo, 1], { xticks: ds, fx: v => v, xlabel: 'polynomial degree', ylabel: 'R²', ylabelOff: 34 });
  clip(ctx, box);
  const pts = (key, col, dash) => { const xs = [], ys = []; res.forEach((r, i) => { if (r) { xs.push(ds[i]); ys.push(Math.max(lo, r[key])); } }); polyline(ctx, xs, ys, A.X, A.Y, col, 2.4, dash); ctx.fillStyle = col; xs.forEach((x, i) => { ctx.beginPath(); ctx.arc(A.X(x), A.Y(ys[i]), 3.5, 0, 7); ctx.fill(); }); };
  pts('train', COL.red); pts('loo', COL.green, [6, 4]);
  ctx.restore();
  legend(ctx, box.x + box.w - 200, box.y + box.h - 40, [{ col: COL.red, label: 'training R²' }, { col: COL.green, dash: [6, 4], label: 'leave-one-out R²' }]);
  const best = res.reduce((b, r, i) => (r && (!b || r.loo > b.r.loo) ? { r, d: ds[i] } : b), null);
  $('#degCap').textContent = best ? `On the current lab dataset training R² rises with every degree, while the leave-one-out R² peaks at degree ${best.d} (${best.r.loo.toFixed(3)}). Training R² rewards flexibility; prediction does not.` : 'Not enough points for this chart.';
}
function labPointer() {
  const c = $('#cvFit');
  const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const inv = (px, py) => { const b = LAB.A.box, d = LAB.dom; return { x: d.x[0] + (px - b.x) / b.w * (d.x[1] - d.x[0]), y: d.y[0] + (b.y + b.h - py) / b.h * (d.y[1] - d.y[0]) }; };
  c.addEventListener('pointerdown', e => {
    if (!LAB.A) return; const [px, py] = pos(e), b = LAB.A.box;
    if (px < b.x || px > b.x + b.w || py < b.y || py > b.y + b.h) return;
    let best = -1, bd = 10;
    LAB.pts.forEach((p, i) => { const d = Math.hypot(LAB.A.X(p.x) - px, LAB.A.Y(p.y) - py); if (d < bd) { bd = d; best = i; } });
    if (best < 0) { LAB.pts.push({ ...inv(px, py), added: true }); best = LAB.pts.length - 1; }
    LAB.drag = best; c.setPointerCapture(e.pointerId); renderLab(); e.preventDefault();
  });
  c.addEventListener('pointermove', e => { if (LAB.drag < 0) return; const [px, py] = pos(e), b = LAB.A.box; Object.assign(LAB.pts[LAB.drag], inv(Math.min(Math.max(px, b.x), b.x + b.w), Math.min(Math.max(py, b.y), b.y + b.h)), { added: true }); renderLab(); });
  const end = () => { LAB.drag = -1; }; c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
}

/* =====================================================================
   wiring
   ===================================================================== */
function init() {
  let st = null; const sim = () => { clearTimeout(st); st = setTimeout(runSim, 60); };
  ['#ctor', '#pSel', '#mSel', '#seed'].forEach(s => $(s).addEventListener('change', sim));
  $('#lam').addEventListener('input', () => { $('#lamOut').textContent = (+$('#lam').value).toFixed(1); sim(); });
  $('#Tsl').addEventListener('input', () => { $('#TOut').textContent = $('#Tsl').value; sim(); });
  $('#kSl').addEventListener('input', drawK);
  $('#dsSel').addEventListener('change', loadData); $('#resetPts').addEventListener('click', loadData);
  ['#gSl', '#bSl', '#sSl', '#cSl'].forEach(s => $(s).addEventListener('input', loadData));
  $('#csvGo').addEventListener('click', () => {
    const P = parseCSV($('#csvIn').value);
    if (P.pts.length < 3) { $('#csvMsg').textContent = 'Need at least three numeric rows.'; return; }
    LAB.custom = P.pts; LAB.customLabels = P.labels;
    $('#csvMsg').textContent = `${P.pts.length} pairs read` + (P.skipped ? `, ${P.skipped} line(s) skipped` : '') + '.';
    loadData();
  });
  const tg = (id, k) => $(id).addEventListener('click', () => { LAB.show[k] = !LAB.show[k]; $(id).classList.toggle('on', LAB.show[k]); renderLab(); });
  tg('#tgLin', 'lin'); tg('#tgPar', 'par'); tg('#tgRes', 'res');
  labPointer();
  runSim(); loadData();
  const redraw = () => { if (SIM) { drawSim(); drawK(); drawInsp(); } renderLab(); drawWin(); };
  let rt = null; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(redraw, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
  const links = $$('#toc a');
  const obs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-40% 0px -55% 0px' });
  $$('section.sec').forEach(s => obs.observe(s));
}
document.addEventListener('DOMContentLoaded', init);
