'use strict';
/* HW10 Statistics: GBM and OU processes, multinomial to Poisson, Markov and Chebyshev. Vanilla JS + Canvas 2D. */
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

const logFact = (() => { const a = [0]; for (let i = 1; i < 4000; i++) a[i] = a[i - 1] + Math.log(i); return n => a[n]; })();
const poisPmf = (j, mu) => (j < 0 ? 0 : mu === 0 ? (j === 0 ? 1 : 0) : Math.exp(-mu + j * Math.log(mu) - logFact(j)));
const curve = (lo, hi, f, n = 300) => { const xs = [], ys = []; for (let i = 0; i <= n; i++) { const x = lo + (hi - lo) * i / n; xs.push(x); ys.push(f(x)); } return [xs, ys]; };
function invPhi(p) { let lo = -10, hi = 10; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (Phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
function histo(a, lo, hi, B) {
  const c = new Float64Array(B), w = (hi - lo) / B; let n = 0;
  for (const v of a) { n++; if (v < lo || v >= hi) continue; c[Math.floor((v - lo) / w)]++; }
  return { c: c.map(x => x / (n * w)), w, lo };
}
function drawHist(ctx, A, H, col) {
  ctx.fillStyle = col;
  H.c.forEach((v, j) => { if (v > 0) { const x0 = A.X(H.lo + j * H.w), x1 = A.X(H.lo + (j + 1) * H.w); ctx.fillRect(x0 + 0.5, A.Y(v), Math.max(1, x1 - x0 - 1), A.Y(0) - A.Y(v)); } });
}
function hline(ctx, A, box, y, col, dash, lw = 1.2) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(box.x, A.Y(y)); ctx.lineTo(box.x + box.w, A.Y(y)); ctx.stroke(); ctx.restore(); }
function vline(ctx, A, box, x, col, dash, lw = 1.2) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(A.X(x), box.y); ctx.lineTo(A.X(x), box.y + box.h); ctx.stroke(); ctx.restore(); }

/* =====================================================================
   PART I · GBM and OU
   ===================================================================== */
const T = 10, STEPS = 500, DT = T / STEPS, S0 = 100, MOU = 100, T0 = 3, SHOCK = 30;
const opts = () => ({ noise: $('#noise').value, lam: Math.round(Math.pow(10, +$('#lam').value)), M: +$('#mSel').value, seed: +$('#seed').value || 0,
  mu: +$('#mu').value, sig: +$('#sig').value, th: +$('#th').value, eta: +$('#eta').value });
function poisDraw(mu, rnd) { const L = Math.exp(-mu); let k = 0, p = rnd(); while (p > L) { k++; p *= rnd(); } return k; }
function simulate(o) {
  const rnd = mulberry32(hash(`hw10-${o.noise}-${o.lam}-${o.M}-${o.seed}`)), g = normalGen(rnd);
  const W = STEPS + 1, S = new Float32Array(o.M * W), X = new Float32Array(o.M * W), noise = [];
  const eTh = Math.exp(-o.th * DT), sdOU = o.eta * Math.sqrt((1 - Math.exp(-2 * o.th * DT)) / (2 * o.th));
  const gDrift = (o.mu - o.sig * o.sig / 2) * DT, gVol = o.sig * Math.sqrt(DT);
  const sl = Math.sqrt(o.lam), pDecay = Math.exp((o.mu - o.sig * sl) * DT), jumpMul = 1 + o.sig / sl, comp = o.eta * sl * (1 - eTh) / o.th;
  for (let m = 0; m < o.M; m++) {
    let s = S0, x = MOU, L = 0; const nz = m < 6 ? new Float32Array(W) : null;
    S[m * W] = s; X[m * W] = x;
    for (let k = 1; k < W; k++) {
      if (o.noise === 'bm') {
        const z = g(); s *= Math.exp(gDrift + gVol * z); x = MOU + (x - MOU) * eTh + sdOU * z; L += Math.sqrt(DT) * z;
      } else {
        const n = poisDraw(o.lam * DT, rnd); let jsum = 0;
        for (let i = 0; i < n; i++) jsum += Math.exp(-o.th * DT * (1 - rnd()));
        s *= pDecay * Math.pow(jumpMul, n); x = MOU + (x - MOU) * eTh + o.eta / sl * jsum - comp; L += (n - o.lam * DT) / sl;
      }
      S[m * W + k] = s; X[m * W + k] = x; if (nz) nz[k] = L;
    }
    if (nz) noise.push(nz);
  }
  // per-time aggregates
  const mS = new Float64Array(W), vS = new Float64Array(W), mX = new Float64Array(W), vX = new Float64Array(W);
  for (let k = 0; k < W; k++) {
    let a = 0, b = 0, c = 0, d = 0;
    for (let m = 0; m < o.M; m++) { const s = S[m * W + k], x = X[m * W + k]; a += s; b += s * s; c += x; d += x * x; }
    mS[k] = a / o.M; vS[k] = Math.max(0, (b - a * a / o.M) / (o.M - 1)); mX[k] = c / o.M; vX[k] = Math.max(0, (d - c * c / o.M) / (o.M - 1));
  }
  return { o, S, X, noise, mS, vS, mX, vX, W };
}
const th = {
  mS: (o, t) => S0 * Math.exp(o.mu * t), sdS: (o, t) => S0 * Math.exp(o.mu * t) * Math.sqrt(Math.exp(o.sig * o.sig * t) - 1),
  qS: (o, t, z) => S0 * Math.exp((o.mu - o.sig * o.sig / 2) * t + z * o.sig * Math.sqrt(t)),
  mX: (o, t) => MOU, sdX: (o, t) => o.eta * Math.sqrt((1 - Math.exp(-2 * o.th * t)) / (2 * o.th))
};
let SIM = null, LOGS = false;
function runSim() {
  const o = opts();
  $('#lamOut').textContent = o.lam; $('#muOut').textContent = o.mu.toFixed(2); $('#sigOut').textContent = o.sig.toFixed(2);
  $('#thOut').textContent = o.th.toFixed(2); $('#etaOut').textContent = o.eta; $('#lamLbl').hidden = o.noise !== 'poi';
  SIM = simulate(o);
  drawPart1();
}
const tGrid = () => Array.from({ length: STEPS + 1 }, (_, k) => k * DT);
function drawPaths(id, R, key, o) {
  const isS = key === 'S', arr = R[key], W = R.W, ts = tGrid(), n = Math.min(40, o.M);
  let lo = Infinity, hi = -Infinity;
  for (let m = 0; m < n; m++) for (let k = 0; k < W; k += 5) { const v = arr[m * W + k]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  if (isS) { lo = Math.min(lo, th.qS(o, T, -1.96)); hi = Math.max(hi, th.qS(o, T, 1.96)); } else { const sd = th.sdX(o, T); lo = Math.min(lo, MOU - 2.2 * sd); hi = Math.max(hi, MOU + 2.2 * sd); }
  const log = isS && LOGS; if (log) lo = Math.max(lo, 1e-3);
  const pad = (hi - lo) * 0.05;
  const { ctx, w, h } = cv(id), box = boxFor(w, h, 50);
  const yd = log ? [lo * 0.9, hi * 1.1] : [lo - pad, hi + pad];
  const A = axes(ctx, box, [0, T], yd, { logy: log, yticks: log ? undefined : undefined, xlabel: 't', ylabel: isS ? 'S(t)' : 'X(t)', ylabelOff: 42, fy: v => fmt(v) });
  clip(ctx, box);
  for (let m = 0; m < n; m++) {
    ctx.strokeStyle = PAL[m % PAL.length]; ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.beginPath();
    for (let k = 0; k < W; k++) { const px = A.X(ts[k]), py = A.Y(Math.max(yd[0], arr[m * W + k])); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (isS) {
    polyline(ctx, ts, ts.map(t => th.qS(o, t, 1.96)), A.X, A.Y, COL.ink, 1.3, [3, 3]); polyline(ctx, ts, ts.map(t => th.qS(o, t, -1.96)), A.X, A.Y, COL.ink, 1.3, [3, 3]);
    polyline(ctx, ts, ts.map(t => th.qS(o, t, 0)), A.X, A.Y, COL.green, 2, [6, 4]); polyline(ctx, ts, ts.map(t => th.mS(o, t)), A.X, A.Y, COL.red, 2.4);
  } else {
    const sdS = o.eta / Math.sqrt(2 * o.th);
    ctx.fillStyle = 'rgba(46,125,87,.08)'; ctx.fillRect(box.x, A.Y(MOU + 1.96 * sdS), box.w, A.Y(MOU - 1.96 * sdS) - A.Y(MOU + 1.96 * sdS));
    polyline(ctx, ts, ts.map(t => MOU + 1.96 * th.sdX(o, t)), A.X, A.Y, COL.ink, 1.3, [3, 3]); polyline(ctx, ts, ts.map(t => MOU - 1.96 * th.sdX(o, t)), A.X, A.Y, COL.ink, 1.3, [3, 3]);
    polyline(ctx, ts, ts.map(() => MOU), A.X, A.Y, COL.blue, 2.4);
  }
  ctx.restore();
  legend(ctx, box.x + 10, box.y + 14, isS ? [{ col: COL.red, label: 'mean S₀e^{μt}' }, { col: COL.green, dash: [6, 4], label: 'median S₀e^{(μ−σ²/2)t}' }, { col: COL.ink, dash: [3, 3], lw: 1.3, label: '2.5% / 97.5% (lognormal)' }]
    : [{ col: COL.blue, label: 'mean = m' }, { col: COL.ink, dash: [3, 3], lw: 1.3, label: 'mean ± 1.96 sd(t)' }, { col: 'rgba(46,125,87,.5)', box: true, label: 'stationary 95% band' }]);
}
function moments(a) { const n = a.length; let s = 0; for (const v of a) s += v; const mu = s / n; let q2 = 0, q3 = 0; for (const v of a) { const d = v - mu; q2 += d * d; q3 += d * d * d; } const v = q2 / (n - 1); return { mu, sd: Math.sqrt(v), skew: (q3 / n) / Math.pow(q2 / n, 1.5) }; }
function drawPart1() {
  const R = SIM, o = R.o, ts = tGrid(), W = R.W;
  { // noise
    const { ctx, w, h } = cv('cvNoise'), box = boxFor(w, h, 44);
    let lo = -1, hi = 1; R.noise.forEach(a => a.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
    const A = axes(ctx, box, [0, T], [Math.min(lo, -2 * Math.sqrt(T)) * 1.05, Math.max(hi, 2 * Math.sqrt(T)) * 1.05], { xlabel: 't', ylabel: o.noise === 'bm' ? 'W(t)' : 'L_λ(t)', ylabelOff: 34 });
    clip(ctx, box);
    R.noise.forEach((a, i) => { ctx.strokeStyle = PAL[i]; ctx.lineWidth = 1.3; ctx.beginPath(); a.forEach((v, k) => { const px = A.X(ts[k]), py = A.Y(v); if (!k) ctx.moveTo(px, py); else if (o.noise === 'poi') { ctx.lineTo(px, A.Y(a[k - 1] - o.lam * DT / Math.sqrt(o.lam))); ctx.lineTo(px, py); } else ctx.lineTo(px, py); }); ctx.stroke(); });
    polyline(ctx, ts, ts.map(t => 1.96 * Math.sqrt(t)), A.X, A.Y, COL.ink, 1.2, [4, 3]); polyline(ctx, ts, ts.map(t => -1.96 * Math.sqrt(t)), A.X, A.Y, COL.ink, 1.2, [4, 3]);
    ctx.restore();
    legend(ctx, box.x + 10, box.y + 14, [{ col: COL.ink, dash: [4, 3], lw: 1.2, label: '±1.96√t' }].concat(o.noise === 'poi' ? [{ col: COL.soft, lw: 1, label: `jumps of 1/√λ = ${fmt(1 / Math.sqrt(o.lam))}` }] : []));
  }
  { // sd
    const { ctx, w, h } = cv('cvSd'), box = boxFor(w, h, 52);
    const k0 = 5, sdS = Array.from(R.vS, Math.sqrt), sdX = Array.from(R.vX, Math.sqrt), all = [...sdS.slice(k0), ...sdX.slice(k0)].filter(v => v > 0);
    const lo = Math.pow(10, Math.floor(Math.log10(Math.min(...all)))), hi = Math.pow(10, Math.ceil(Math.log10(Math.max(...all))));
    const A = axes(ctx, box, [0, T], [lo, hi], { logy: true, yticks: logTicks(lo, hi), fy: supE, xlabel: 't', ylabel: 'sd', ylabelOff: 44 });
    clip(ctx, box);
    polyline(ctx, ts.slice(k0), sdS.slice(k0), A.X, A.Y, 'rgba(192,57,43,.55)', 3); polyline(ctx, ts.slice(1), ts.slice(1).map(t => th.sdS(o, t)), A.X, A.Y, COL.red, 1.5, [5, 4]);
    polyline(ctx, ts.slice(k0), sdX.slice(k0), A.X, A.Y, 'rgba(29,79,145,.55)', 3); polyline(ctx, ts.slice(1), ts.slice(1).map(t => th.sdX(o, t)), A.X, A.Y, COL.blue, 1.5, [5, 4]);
    hline(ctx, A, box, o.eta / Math.sqrt(2 * o.th), COL.blue, [2, 3], 1);
    ctx.restore();
    legend(ctx, box.x + box.w - 220, box.y + box.h - 60, [{ col: 'rgba(192,57,43,.7)', lw: 3, label: 'GBM simulated' }, { col: 'rgba(29,79,145,.7)', lw: 3, label: 'OU simulated' }, { col: COL.ink, dash: [5, 4], lw: 1.5, label: 'theory (both noises)' }]);
  }
  drawPaths('cvGBM', R, 'S', o); drawPaths('cvOU', R, 'X', o);
  const last = key => Float64Array.from({ length: o.M }, (_, m) => R[key][m * W + STEPS]);
  const sT = last('S'), xT = last('X'), mS = moments(sT), mX = moments(xT);
  { // hist GBM
    const srt = Float64Array.from(sT).sort(), lo = srt[Math.floor(o.M * 0.005)], hi = srt[Math.floor(o.M * 0.99)] * 1.05;
    const { ctx, w, h } = cv('cvHG'), box = boxFor(w, h, 52), H = histo(sT, Math.max(0, lo * 0.9), hi, 40);
    const s2 = o.sig * o.sig * T, mlog = Math.log(S0) + (o.mu - o.sig * o.sig / 2) * T;
    const [xs, ys] = curve(Math.max(1e-6, lo * 0.9), hi, x => Math.exp(-((Math.log(x) - mlog) ** 2) / (2 * s2)) / (x * Math.sqrt(2 * Math.PI * s2)));
    const A = axes(ctx, box, [Math.max(0, lo * 0.9), hi], [0, Math.max(...H.c, ...ys) * 1.12], { xlabel: 'S(10)', ylabel: 'density', ylabelOff: 46, fy: v => v.toExponential(0) });
    clip(ctx, box); drawHist(ctx, A, H, 'rgba(192,57,43,.45)'); polyline(ctx, xs, ys, A.X, A.Y, COL.ink, 2); ctx.restore();
  }
  { // hist OU
    const sd = th.sdX(o, T), lo = MOU - 4.2 * sd, hi = MOU + 4.2 * sd;
    const { ctx, w, h } = cv('cvHO'), box = boxFor(w, h, 52), H = histo(xT, lo, hi, 40);
    const [xs, ys] = curve(lo, hi, x => Math.exp(-((x - MOU) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI)));
    const A = axes(ctx, box, [lo, hi], [0, Math.max(...H.c, ...ys) * 1.12], { xlabel: 'X(10)', ylabel: 'density', ylabelOff: 46, fy: v => v.toFixed(3) });
    clip(ctx, box); drawHist(ctx, A, H, 'rgba(29,79,145,.45)'); polyline(ctx, xs, ys, A.X, A.Y, COL.ink, 2); ctx.restore();
  }
  const e = Math.exp(o.sig * o.sig * T), skG = (e + 2) * Math.sqrt(e - 1);
  const sdT = th.sdX(o, T), k3 = o.noise === 'poi' ? Math.pow(o.eta, 3) * (1 - Math.exp(-3 * o.th * T)) / (3 * o.th * Math.sqrt(o.lam)) : 0, skO = k3 / Math.pow(sdT, 3);
  $('#simTable').innerHTML = `<thead><tr><th>process</th><th>mean sim</th><th>mean theory</th><th>sd sim</th><th>sd theory</th><th>skewness sim</th><th>skewness theory</th></tr></thead><tbody>
    <tr><td><b>GBM</b> S(10)</td><td>${mS.mu.toFixed(2)}</td><td>${th.mS(o, T).toFixed(2)}</td><td>${mS.sd.toFixed(2)}</td><td>${th.sdS(o, T).toFixed(2)}</td><td>${mS.skew.toFixed(3)}</td><td>${o.noise === 'bm' ? skG.toFixed(3) + ' (lognormal)' : '— (not lognormal)'}</td></tr>
    <tr><td><b>OU</b> X(10)</td><td>${mX.mu.toFixed(2)}</td><td>${MOU.toFixed(2)}</td><td>${mX.sd.toFixed(2)}</td><td>${sdT.toFixed(2)}</td><td>${mX.skew.toFixed(3)}</td><td>${skO.toFixed(3)}${o.noise === 'poi' ? ' = κ₃/σ³' : ' (normal)'}</td></tr></tbody>`;
  $('#simCap').innerHTML = (o.noise === 'bm' ? 'Brownian noise: GBM is lognormal (right-skewed) and OU is exactly normal.' :
    `Poisson noise with λ = ${o.lam}: the means and standard deviations match the Brownian theory exactly, as section 01 predicts, but the shapes do not. OU's skewness is the third cumulant of the jump noise, η³(1 − e^{−3θt})/(3θ√λ) divided by sd³, and it vanishes like 1/√λ. Raise λ to watch both laws become Gaussian/lognormal.`) +
    ` GBM sample moments come from a strongly right-skewed sample: its standard deviation and especially its skewness are dominated by a few large paths and converge slowly (they usually come out below the theoretical value), while the OU estimates are stable.`;
  drawCompare();
}
function drawCompare() {
  const R = SIM; if (!R) return; const o = R.o, W = R.W, ts = tGrid(), K = +$('#kSl').value; $('#kOut').textContent = K;
  const k0 = Math.round(T0 / DT);
  { // impulse
    const effG = new Float64Array(W), q10 = new Float64Array(W), q90 = new Float64Array(W), tmp = new Float64Array(o.M);
    for (let k = k0; k < W; k++) {
      let s = 0; for (let m = 0; m < o.M; m++) { const v = SHOCK * R.S[m * W + k] / R.S[m * W + k0]; tmp[m] = v; s += v; }
      effG[k] = s / o.M; const srt = Float64Array.from(tmp).sort(); q10[k] = srt[Math.floor(o.M * 0.1)]; q90[k] = srt[Math.floor(o.M * 0.9)];
    }
    const tt = ts.slice(k0), hi = Math.max(SHOCK * 1.3, ...q90.slice(k0)) * 1.05;
    const { ctx, w, h } = cv('cvImp'), box = boxFor(w, h, 44);
    const A = axes(ctx, box, [0, T], [0, hi], { xlabel: 't', ylabel: 'shifted by the shock', ylabelOff: 34 });
    clip(ctx, box);
    ctx.fillStyle = 'rgba(192,57,43,.12)'; ctx.beginPath(); tt.forEach((t, i) => (i ? ctx.lineTo(A.X(t), A.Y(q90[k0 + i])) : ctx.moveTo(A.X(t), A.Y(q90[k0 + i])))); for (let i = tt.length - 1; i >= 0; i--) ctx.lineTo(A.X(tt[i]), A.Y(q10[k0 + i])); ctx.fill();
    polyline(ctx, tt, Array.from(effG.slice(k0)), A.X, A.Y, COL.red, 3);
    polyline(ctx, tt, tt.map(t => SHOCK * Math.exp(o.mu * (t - T0))), A.X, A.Y, COL.ink, 1.5, [5, 4]);
    polyline(ctx, tt, tt.map(t => SHOCK * Math.exp(-o.th * (t - T0))), A.X, A.Y, COL.blue, 3);
    vline(ctx, A, box, T0, COL.soft, [2, 3]);
    const hl = Math.log(2) / o.th; if (T0 + hl < T) { ctx.fillStyle = COL.blue; ctx.font = '11px "IBM Plex Mono", monospace'; ctx.fillText(`half-life ln2/θ = ${hl.toFixed(2)}`, A.X(T0 + hl) + 4, A.Y(SHOCK / 2) - 4); ctx.beginPath(); ctx.arc(A.X(T0 + hl), A.Y(SHOCK / 2), 3.5, 0, 7); ctx.fill(); }
    ctx.restore();
    legend(ctx, box.x + 10, box.y + 14, [{ col: COL.red, lw: 3, label: 'GBM: mean effect (sim)' }, { col: 'rgba(192,57,43,.4)', box: true, label: 'GBM: 10–90% of paths' }, { col: COL.ink, dash: [5, 4], lw: 1.5, label: '30·e^{μ(t−t₀)}' }, { col: COL.blue, lw: 3, label: 'OU: 30·e^{−θ(t−t₀)}, every path' }]);
  }
  { // thresholds
    const above = (arr, k) => { let c = 0; for (let m = 0; m < o.M; m++) if (arr[m * W + k] > K) c++; return c / o.M; };
    const ever = arr => { const hit = new Uint8Array(o.M), out = new Float64Array(W); let c = 0; for (let k = 0; k < W; k++) { for (let m = 0; m < o.M; m++) if (!hit[m] && arr[m * W + k] > K) { hit[m] = 1; c++; } out[k] = c / o.M; } return out; };
    const aS = ts.map((_, k) => above(R.S, k)), aX = ts.map((_, k) => above(R.X, k)), eS = ever(R.S), eX = ever(R.X);
    const tS = ts.map(t => t === 0 ? (S0 > K ? 1 : 0) : 1 - Phi((Math.log(K / S0) - (o.mu - o.sig * o.sig / 2) * t) / (o.sig * Math.sqrt(t))));
    const tX = ts.map(t => t === 0 ? 0 : 1 - Phi((K - MOU) / th.sdX(o, t)));
    const { ctx, w, h } = cv('cvThr'), box = boxFor(w, h, 44);
    const A = axes(ctx, box, [0, T], [0, 1], { xlabel: 't', ylabel: 'probability', ylabelOff: 34 });
    clip(ctx, box);
    polyline(ctx, ts, Array.from(eS), A.X, A.Y, 'rgba(192,57,43,.45)', 2, [2, 3]); polyline(ctx, ts, Array.from(eX), A.X, A.Y, 'rgba(29,79,145,.45)', 2, [2, 3]);
    polyline(ctx, ts, aS, A.X, A.Y, 'rgba(192,57,43,.5)', 3); polyline(ctx, ts, tS, A.X, A.Y, COL.red, 1.4, [5, 4]);
    polyline(ctx, ts, aX, A.X, A.Y, 'rgba(29,79,145,.5)', 3); polyline(ctx, ts, tX, A.X, A.Y, COL.blue, 1.4, [5, 4]);
    ctx.restore();
    legend(ctx, box.x + 10, box.y + 14, [{ col: 'rgba(192,57,43,.7)', lw: 3, label: 'GBM above K (sim / theory)' }, { col: 'rgba(29,79,145,.7)', lw: 3, label: 'OU above K (sim / theory)' }, { col: COL.soft, dash: [2, 3], label: 'crossed K at least once' }]);
    const stat = 1 - Phi((K - MOU) * Math.sqrt(2 * o.th) / o.eta);
    $('#thrCap').textContent = `K = ${K}: OU settles at P(X > K) = ${pct(stat, 2)} (stationary), reached after a few half-lives; GBM goes from ${pct(tS[Math.round(1 / DT)], 1)} at t = 1 to ${pct(tS[STEPS], 1)} at t = 10. By t = 10, ${pct(eX[STEPS])} of OU paths and ${pct(eS[STEPS])} of GBM paths have crossed K at least once.` + (o.noise === 'poi' ? ' Theory curves are the Brownian ones.' : '');
  }
}

/* =====================================================================
   PART II · Multinomial → Poisson
   ===================================================================== */
function lnRho(s, n, L) { if (s > n) return -Infinity; let a = 0; for (let i = 1; i < s; i++) a += Math.log1p(-i / n); return a + (n - s) * Math.log1p(-L / n) + L; }
const binPmf = (j, n, lam) => (j > n ? 0 : poisPmf(j, lam) * Math.exp(lnRho(j, n, lam)));
function tvBinPois(n, L) {
  const smax = Math.ceil(L + 14 * Math.sqrt(L) + 25); let tv = 0, pm = 0;
  for (let s = 0; s <= smax; s++) { const p = poisPmf(s, L); pm += p; tv += Math.abs(binPmf(s, n, L) - p); }
  return 0.5 * (tv + Math.max(0, 1 - pm));
}
const tvConst = L => { let c = 0; for (let s = 0; s < L + 14 * Math.sqrt(L) + 25; s++) c += poisPmf(s, L) * Math.abs(s - (s - L) ** 2); return c / 4; };
function renderMulti() {
  const l1 = +$('#l1').value, l2 = +$('#l2').value, l3 = +$('#l3').value, L = l1 + l2 + l3;
  let n = Math.round(Math.pow(10, +$('#nSl').value)); n = Math.max(n, Math.ceil(L) + 1);
  $('#l1Out').textContent = l1.toFixed(1); $('#l2Out').textContent = l2.toFixed(1); $('#l3Out').textContent = l3.toFixed(1); $('#nOut').textContent = nfmt(n);
  { // marginal
    const jm = Math.ceil(l1 + 5 * Math.sqrt(l1) + 3), js = [...Array(jm + 1).keys()], b = js.map(j => binPmf(j, n, l1)), p = js.map(j => poisPmf(j, l1));
    const { ctx, w, h } = cv('cvMarg'), box = boxFor(w, h, 48);
    const A = axes(ctx, box, [-0.7, jm + 0.7], [0, Math.max(...b, ...p) * 1.15], { xticks: niceTicks(0, jm, 8).filter(v => Number.isInteger(v)), fx: v => v, xlabel: 'k₁', ylabel: 'probability', ylabelOff: 40 });
    const bw = (A.X(1) - A.X(0)) * 0.6;
    js.forEach(j => { ctx.fillStyle = 'rgba(29,79,145,.6)'; ctx.fillRect(A.X(j) - bw / 2, A.Y(b[j]), bw, A.Y(0) - A.Y(b[j])); ctx.fillStyle = COL.red; ctx.beginPath(); ctx.arc(A.X(j), A.Y(p[j]), 3.4, 0, 7); ctx.fill(); });
    legend(ctx, box.x + box.w - 220, box.y + 14, [{ col: 'rgba(29,79,145,.8)', box: true, label: `Bin(${nfmt(n)}, ${fmt(l1 / n)})` }, { col: COL.red, dot: true, label: `Poisson(${l1.toFixed(1)})` }]);
  }
  { // conditional means
    const ns = [...new Set([Math.ceil(L) + 2, 10, 30, 100, 1000, n])].filter(v => v > l1 + 1 && v > 10 - 1).sort((a, b) => a - b), J = 10;
    const { ctx, w, h } = cv('cvCond'), box = boxFor(w, h, 48);
    const curves = ns.map(nn => [...Array(J + 1).keys()].map(j => (j <= nn ? (nn - j) * l2 / (nn - l1) : NaN)));
    const vals = curves.flat().filter(isFinite);
    const A = axes(ctx, box, [0, J], [0, Math.max(l2 * 1.2, ...vals) * 1.05], { xticks: [0, 2, 4, 6, 8, 10], fx: v => v, xlabel: 'observed k₁', ylabel: 'E[K₂ | K₁ = k₁]', ylabelOff: 40 });
    clip(ctx, box);
    hline(ctx, A, box, l2, COL.ink, [6, 4], 2);
    curves.forEach((c, i) => polyline(ctx, [...Array(J + 1).keys()], c, A.X, A.Y, ns[i] === n ? COL.red : PAL[i % PAL.length], ns[i] === n ? 3 : 1.6));
    ctx.restore();
    legend(ctx, box.x + 10, box.y + box.h - 18 - ns.length * 16, ns.map((nn, i) => ({ col: nn === n ? COL.red : PAL[i % PAL.length], lw: nn === n ? 3 : 1.6, label: `n = ${nfmt(nn)}${nn === n ? ' (current)' : ''}` })).concat([{ col: COL.ink, dash: [6, 4], label: 'n = ∞: λ₂, flat = independent' }]));
  }
  { // TV
    const ns = []; for (let v = 0.6; v <= 5.001; v += 0.08) ns.push(Math.max(Math.ceil(L) + 1, Math.round(Math.pow(10, v))));
    const tv = ns.map(nn => tvBinPois(nn, L)), C = tvConst(L);
    const { ctx, w, h } = cv('cvTV'), box = boxFor(w, h, 52);
    const lo = Math.min(...tv.filter(v => v > 0), C / 1e5) / 2, hi = 1;
    const A = axes(ctx, box, [ns[0], 1e5], [lo, hi], { logx: true, logy: true, xticks: logTicks(ns[0], 1e5), yticks: logTicks(lo, hi), fx: v => v >= 1000 ? (v / 1000) + 'k' : v, fy: supE, xlabel: 'n', ylabel: 'd_TV', ylabelOff: 44 });
    clip(ctx, box);
    polyline(ctx, ns, ns.map(nn => C / nn), A.X, A.Y, COL.ink, 1.4, [6, 4]);
    polyline(ctx, ns, tv, A.X, A.Y, COL.blue, 2.6);
    const cur = tvBinPois(n, L); ctx.fillStyle = COL.red; ctx.beginPath(); ctx.arc(A.X(n), A.Y(cur), 5, 0, 7); ctx.fill();
    ctx.restore();
    legend(ctx, box.x + box.w - 250, box.y + 14, [{ col: COL.blue, lw: 2.6, label: 'exact TV, joint = Bin vs Poisson' }, { col: COL.ink, dash: [6, 4], label: `C/n, C = ¼E|S−(S−Λ)²| = ${C.toFixed(3)}` }, { col: COL.red, dot: true, label: 'current n' }]);
    $('#tvCap').textContent = `Λ = ${L.toFixed(1)}, n = ${nfmt(n)}: d_TV = ${cur.toExponential(3)}, n·d_TV = ${(n * cur).toFixed(4)} → C = ${C.toFixed(4)}. Halving the error needs twice the requests.`;
  }
  { // ratio
    const smax = Math.ceil(L + 5 * Math.sqrt(L) + 4), ss = [...Array(smax + 1).keys()];
    const ex = ss.map(s => Math.exp(lnRho(s, n, L))), ap = ss.map(s => Math.exp((s - (s - L) ** 2) / (2 * n)));
    const all = [...ex, ...ap].filter(v => v > 0 && isFinite(v)), lo = Math.min(...all, 0.98), hi = Math.max(...all, 1.02);
    const { ctx, w, h } = cv('cvRatio'), box = boxFor(w, h, 52);
    const A = axes(ctx, box, [0, smax], [Math.max(0, lo - 0.05 * (hi - lo)), hi + 0.08 * (hi - lo)], { fx: v => v, xlabel: 'total s = k₁ + k₂ + k₃', ylabel: 'P_mult / P_Pois', ylabelOff: 46, fy: v => v.toFixed(hi - lo < 0.1 ? 3 : 2) });
    clip(ctx, box);
    hline(ctx, A, box, 1, COL.soft, [2, 3]);
    ctx.fillStyle = 'rgba(46,125,87,.15)'; const pm = ss.map(s => poisPmf(s, L)), pmax = Math.max(...pm);
    ss.forEach(s => { const y0 = box.y + box.h, hh = pm[s] / pmax * box.h * 0.35; ctx.fillRect(A.X(s) - 4, y0 - hh, 8, hh); });
    polyline(ctx, ss, ex, A.X, A.Y, COL.blue, 2.6); polyline(ctx, ss, ap, A.X, A.Y, COL.red, 1.8, [6, 4]);
    vline(ctx, A, box, L, COL.ink, [3, 3], 1);
    ctx.restore();
    legend(ctx, box.x + box.w - 240, A.Y(Math.max(lo, 0) + 0.62 * (hi - Math.max(lo, 0))), [{ col: COL.blue, lw: 2.6, label: 'exact ρₙ(s)' }, { col: COL.red, dash: [6, 4], label: 'exp[(s − (s−Λ)²)/2n]' }, { col: 'rgba(46,125,87,.4)', box: true, label: 'Poisson(Λ) weight of s' }]);
  }
  { // joint table
    const rows = [[0, 0, 0], [1, 1, 0], [2, 1, 1], [2, 2, 0], [4, 2, 1], [6, 4, 2]];
    $('#jointTable').innerHTML = `<thead><tr><th>(k₁, k₂, k₃)</th><th>s</th><th>multinomial, n = ${nfmt(n)}</th><th>product of Poissons</th><th>exact ratio</th><th>first order: exp[(s − (s−Λ)²)/2n]</th></tr></thead><tbody>` +
      rows.map(k => { const s = k[0] + k[1] + k[2], pp = poisPmf(k[0], l1) * poisPmf(k[1], l2) * poisPmf(k[2], l3), r = Math.exp(lnRho(s, n, L));
        return `<tr><td>(${k.join(', ')})</td><td>${s}</td><td>${(pp * r).toExponential(5)}</td><td>${pp.toExponential(5)}</td><td>${r.toFixed(6)}</td><td>${Math.exp((s - (s - L) ** 2) / (2 * n)).toFixed(6)}</td></tr>`; }).join('') + '</tbody>';
  }
}

/* =====================================================================
   PART III · Markov & Chebyshev
   ===================================================================== */
const KN = KDDH.count.normal, KNtot = KN.reduce((a, b) => a + b, 0);
function discDist(pmfArr, name, xmax) {
  const n = pmfArr.length, cum = new Float64Array(n + 1); for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + pmfArr[i];
  let mu = 0, m2 = 0; pmfArr.forEach((p, i) => { mu += i * p; m2 += i * i * p; });
  const le = x => (x < 0 ? 0 : cum[Math.min(n, Math.floor(x) + 1)]);
  return { name, discrete: true, pmf: pmfArr, mean: mu, var: m2 - mu * mu, xmax, surv: t => 1 - le(t), geq: a => 1 - le(Math.ceil(a) - 1), le };
}
const DISTS = {
  exp: { name: 'Exponential(1)', mean: 1, var: 1, xmax: 6, pdf: x => (x < 0 ? 0 : Math.exp(-x)), surv: t => (t < 0 ? 1 : Math.exp(-t)) },
  unif: { name: 'Uniform(0, 2)', mean: 1, var: 1 / 3, xmax: 2.6, pdf: x => (x >= 0 && x <= 2 ? 0.5 : 0), surv: t => Math.min(1, Math.max(0, 1 - t / 2)) },
  lnorm: { name: 'Lognormal(0, 1)', mean: Math.exp(0.5), var: (Math.E - 1) * Math.E, xmax: 12, pdf: x => (x <= 0 ? 0 : Math.exp(-(Math.log(x) ** 2) / 2) / (x * Math.sqrt(2 * Math.PI))), surv: t => (t <= 0 ? 1 : 1 - Phi(Math.log(t))) },
  pareto: { name: 'Pareto(1, 3)', mean: 1.5, var: 0.75, xmax: 6, pdf: x => (x < 1 ? 0 : 3 * Math.pow(x, -4)), surv: t => (t < 1 ? 1 : Math.pow(t, -3)) },
  pois: discDist(Array.from({ length: 40 }, (_, j) => poisPmf(j, 4)), 'Poisson(4)', 14),
  two: discDist([0.75, 0, 0, 0, 0.25], 'two-point {0, 4}', 6),
  kdd: discDist(KN.map(c => c / KNtot), 'NSL-KDD count (normal)', 520)
};
Object.values(DISTS).forEach(d => { if (!d.discrete) { d.geq = a => d.surv(a); d.le = x => 1 - d.surv(x); } });
function ineqA(d) { const v = +$('#aSl').value / 1000; return d.discrete ? Math.max(1, Math.round(v * d.xmax)) : Math.max(d.xmax * 0.004, v * d.xmax); }
function renderIneq() {
  const d = DISTS[$('#distSel').value], a = ineqA(d), mu = d.mean, sd = Math.sqrt(d.var), P = d.geq(a);
  $('#aOut').textContent = fmt(a, 3);
  const eps = a - mu, two = eps > 0 ? d.geq(mu + eps) + (mu - eps >= 0 ? d.le(mu - eps) : 0) : 1;
  const bnd = v => (v > 1 ? fmt(v, 3) + ' (> 1: empty)' : fmt(v, 4));
  const markov = mu / a, cheb = eps > 0 ? d.var / (eps * eps) : Infinity, cant = eps > 0 ? d.var / (d.var + eps * eps) : 1;
  $('#distKpi').innerHTML = [['μ = E[X]', fmt(mu, 4)], ['σ', fmt(sd, 4)], ['P(X ≥ a)', P.toExponential(3)], ['Markov μ/a', bnd(markov)], ['Cantelli', eps > 0 ? bnd(cant) : 'needs a > μ'], ['Chebyshev σ²/ε²', eps > 0 ? bnd(cheb) : 'needs a > μ']]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const xm = d.xmax;
  { // layer cake
    const { ctx, w, h } = cv('cvLayer'), box = boxFor(w, h, 44);
    const A = axes(ctx, box, [0, xm], [0, 1.05], { xlabel: 't', ylabel: 'P(X > t)', ylabelOff: 34 });
    clip(ctx, box);
    const [xs, ys] = curve(0, xm, d.surv, d.discrete ? 1200 : 400);
    ctx.fillStyle = 'rgba(29,79,145,.18)'; ctx.beginPath(); ctx.moveTo(A.X(0), A.Y(0)); xs.forEach((x, i) => ctx.lineTo(A.X(x), A.Y(ys[i]))); ctx.lineTo(A.X(xm), A.Y(0)); ctx.fill();
    polyline(ctx, xs, ys, A.X, A.Y, COL.blue, 2.2);
    ctx.fillStyle = 'rgba(192,57,43,.35)'; ctx.strokeStyle = COL.red; ctx.lineWidth = 2;
    ctx.fillRect(A.X(0), A.Y(P), A.X(a) - A.X(0), A.Y(0) - A.Y(P)); ctx.strokeRect(A.X(0), A.Y(P), A.X(a) - A.X(0), A.Y(0) - A.Y(P));
    vline(ctx, A, box, a, COL.red, [3, 3]);
    ctx.restore();
    legend(ctx, box.x + box.w - 240, box.y + 14, [{ col: 'rgba(29,79,145,.5)', box: true, label: `area = E[X] = ${fmt(mu, 3)}` }, { col: 'rgba(192,57,43,.6)', box: true, label: `a·P(X≥a) = ${fmt(a * P, 3)}` }]);
    $('#layerCap').textContent = `The red rectangle (${fmt(a * P, 4)}) fits inside the blue area (${fmt(mu, 4)}), so P(X ≥ a) ≤ μ/a = ${fmt(markov, 4)}. Exact: ${fmt(P, 4)}.` + (d.name.startsWith('two') && a === 4 ? ' At a = 4 the rectangle fills the whole area: Markov is an equality.' : '');
  }
  { // majorants
    const { ctx, w, h } = cv('cvMaj'), box = boxFor(w, h, 44);
    const A = axes(ctx, box, [0, xm], [0, 2.2], { xlabel: 'x', ylabel: 'g(x)', ylabelOff: 34 });
    clip(ctx, box);
    // density / pmf, scaled
    if (d.discrete) { const mx = Math.max(...d.pmf); ctx.fillStyle = 'rgba(91,102,112,.35)'; const bw = Math.max(1.5, (A.X(1) - A.X(0)) * 0.7); d.pmf.forEach((p, i) => { if (i <= xm) ctx.fillRect(A.X(i) - bw / 2, A.Y(p / mx), bw, A.Y(0) - A.Y(p / mx)); }); }
    else { const [xs, ys] = curve(0, xm, d.pdf, 400), mx = Math.max(...ys.filter(isFinite)); ctx.fillStyle = 'rgba(91,102,112,.25)'; ctx.beginPath(); ctx.moveTo(A.X(0), A.Y(0)); xs.forEach((x, i) => ctx.lineTo(A.X(x), A.Y(Math.min(1, ys[i] / mx)))); ctx.lineTo(A.X(xm), A.Y(0)); ctx.fill(); }
    ctx.strokeStyle = COL.red; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(A.X(0), A.Y(0)); ctx.lineTo(A.X(a), A.Y(0)); ctx.lineTo(A.X(a), A.Y(1)); ctx.lineTo(A.X(xm), A.Y(1)); ctx.stroke();
    polyline(ctx, [0, xm], [0, xm / a], A.X, A.Y, COL.blue, 2.2);
    if (eps > 0) { const [xs, ys] = curve(0, xm, x => ((x - mu) / eps) ** 2); polyline(ctx, xs, ys, A.X, A.Y, COL.violet, 2.2, [6, 4]); }
    ctx.restore();
    legend(ctx, box.x + 10, box.y + 14, [{ col: COL.red, lw: 2.6, label: '1{x ≥ a}' }, { col: COL.blue, label: 'Markov: x/a' }, { col: COL.violet, dash: [6, 4], label: 'Chebyshev: (x−μ)²/ε²' }, { col: 'rgba(91,102,112,.5)', box: true, label: 'distribution (scaled)' }]);
    $('#majCap').textContent = `E[1{X≥a}] = ${fmt(P, 4)} ≤ E[X/a] = ${fmt(markov, 4)}` + (eps > 0 ? ` · with ε = a − μ = ${fmt(eps, 3)}: P(|X−μ| ≥ ε) = ${fmt(two, 4)} ≤ E[(X−μ)²/ε²] = ${fmt(cheb, 4)}` : ' · Chebyshev needs a > μ');
  }
  { // tails
    const { ctx, w, h } = cv('cvTail'), box = boxFor(w, h, 52);
    const as = curve(xm * 0.004, xm, x => x, 400)[0], ex = as.map(d.geq), lo = Math.max(1e-6, Math.min(...ex.filter(v => v > 0)) / 3);
    const A = axes(ctx, box, [0, xm], [lo, 1.5], { logy: true, yticks: logTicks(lo, 1), fy: supE, xlabel: 'a', ylabel: 'probability', ylabelOff: 44 });
    clip(ctx, box);
    const cl = v => Math.max(lo, Math.min(1.5, v));
    polyline(ctx, as, as.map(x => cl(mu / x)), A.X, A.Y, COL.blue, 2);
    polyline(ctx, as, as.map(x => (x > mu ? cl(d.var / (x - mu) ** 2) : NaN)), A.X, A.Y, COL.violet, 2, [6, 4]);
    polyline(ctx, as, as.map(x => (x > mu ? cl(d.var / (d.var + (x - mu) ** 2)) : NaN)), A.X, A.Y, COL.green, 2, [2, 3]);
    polyline(ctx, as, ex.map(v => (v > 0 ? cl(v) : NaN)), A.X, A.Y, COL.red, 2.8);
    vline(ctx, A, box, a, COL.ink, [2, 3], 1);
    ctx.restore();
    legend(ctx, box.x + box.w - 220, box.y + 14, [{ col: COL.red, lw: 2.8, label: 'exact P(X ≥ a)' }, { col: COL.blue, label: 'Markov μ/a' }, { col: COL.violet, dash: [6, 4], label: 'Chebyshev σ²/(a−μ)²' }, { col: COL.green, dash: [2, 3], label: 'Cantelli' }]);
    const best = Math.min(markov, eps > 0 ? cant : Infinity);
    $('#tailCap').textContent = P > 0 ? `${d.name}, a = ${fmt(a, 3)}: the best of the bounds (${fmt(best, 4)}) is ${fmt(best / P, 3)}× the exact tail (${fmt(P, 4)}). The bounds are guaranteed for every distribution with this mean and variance, which is exactly why they are loose for any particular one: Markov decays like 1/a, Chebyshev like 1/a², while light tails decay exponentially. For Pareto(1, 3) the true tail a⁻³ is only one power faster than Chebyshev.` : `${d.name}: P(X ≥ a) = 0 here; the bounds are ${fmt(best, 4)}.`;
  }
}

/* =====================================================================
   08 · alarms on NSL-KDD
   ===================================================================== */
function renderAlarm() {
  const f = $('#featSel').value, al = Math.pow(10, +$('#alSl').value); $('#alOut').textContent = pct(al, al < 0.01 ? 2 : 1);
  const Hn = KDDH[f].normal, Ha = KDDH[f].attack, Nn = Hn.reduce((a, b) => a + b, 0), Na = Ha.reduce((a, b) => a + b, 0);
  let mu = 0, m2 = 0; Hn.forEach((c, i) => { mu += i * c; m2 += i * i * c; }); mu /= Nn; const sd = Math.sqrt(m2 / Nn - mu * mu);
  const tailN = new Float64Array(513), tailA = new Float64Array(513); for (let i = 511; i >= 0; i--) { tailN[i] = tailN[i + 1] + Hn[i] / Nn; tailA[i] = tailA[i + 1] + Ha[i] / Na; }
  const geq = (tail, t) => (t > 511 ? 0 : tail[Math.max(0, Math.ceil(t))]);
  const rules = [
    { name: 'Gaussian z₁₋α', col: COL.red, thr: a => mu + invPhi(1 - a) * sd, k: a => invPhi(1 - a), guar: false },
    { name: 'Cantelli √(1/α − 1)', col: COL.green, thr: a => mu + Math.sqrt(1 / a - 1) * sd, k: a => Math.sqrt(1 / a - 1), guar: true },
    { name: 'Chebyshev 1/√α', col: COL.violet, thr: a => mu + sd / Math.sqrt(a), k: a => 1 / Math.sqrt(a), guar: true },
    { name: 'Markov μ/α', col: COL.blue, thr: a => mu / a, k: a => (mu / a - mu) / sd, guar: true }
  ];
  $('#alarmTable').innerHTML = `<thead><tr><th>rule</th><th>k (σ above μ)</th><th>threshold</th><th>false alarms on normal</th><th>promise ≤ ${pct(al, 2)}</th><th>attacks detected</th></tr></thead><tbody>` +
    rules.map(r => { const t = r.thr(al), fpr = geq(tailN, t), det = geq(tailA, t); return `<tr><td style="color:${r.col}"><b>${r.name}</b></td><td>${r.k(al).toFixed(2)}</td><td>${t.toFixed(1)}</td><td>${pct(fpr, 2)}</td><td class="${fpr <= al ? 'good' : 'bad'}">${fpr <= al ? '✓ kept' : '✗ broken'}${r.guar ? ' (guaranteed)' : ''}</td><td>${pct(det, 1)}</td></tr>`; }).join('') + '</tbody>';
  const t = rules[0].thr(al), f0 = geq(tailN, t);
  $('#alarmNote').textContent = `${f} on normal traffic: μ = ${mu.toFixed(2)}, σ = ${sd.toFixed(2)}, maximum 511. The distribution is far from normal: most connections have small counts and a minority sits near the 511 cap, so the Gaussian rule ${f0 > al ? `flags ${pct(f0, 2)} of normal traffic, ${(f0 / al).toFixed(1)}× the promised rate` : 'happens to keep its promise at this α'}. The inequalities only use μ and σ, so they keep the promise for any distribution; the price is a higher threshold and fewer detected attacks.` + (rules[2].thr(al) > 511 ? ` At this α the guaranteed thresholds lie above 511, the largest value the feature can take: knowing only μ and σ, no alarm on this feature can be certified. Raise α to about 10% to see them become usable.` : '');
  { // chart
    const { ctx, w, h } = cv('cvFPR'), box = boxFor(w, h, 52, 14, 14, 150), lo = 1e-4;
    const as = []; for (let v = -3; v <= -0.7001; v += 0.02) as.push(Math.pow(10, v));
    const A = axes(ctx, box, [1e-3, Math.pow(10, -0.7)], [lo, 0.5], { logx: true, logy: true, xticks: [1e-3, 1e-2, 1e-1], yticks: logTicks(lo, 0.5), fx: v => pct(v, v < 0.01 ? 1 : 0), fy: v => (v === lo ? '0' : pct(v, v < 0.01 ? 2 : 0)), xlabel: 'promised α', ylabel: 'observed false-alarm rate', ylabelOff: 44 });
    clip(ctx, box);
    ctx.fillStyle = 'rgba(192,57,43,.07)'; ctx.beginPath(); ctx.moveTo(A.X(1e-3), A.Y(1e-3)); ctx.lineTo(A.X(Math.pow(10, -0.7)), A.Y(Math.pow(10, -0.7))); ctx.lineTo(A.X(Math.pow(10, -0.7)), A.Y(0.5)); ctx.lineTo(A.X(1e-3), A.Y(0.5)); ctx.fill();
    polyline(ctx, [1e-3, Math.pow(10, -0.7)], [1e-3, Math.pow(10, -0.7)], A.X, A.Y, COL.ink, 1.5, [6, 4]);
    rules.forEach(r => polyline(ctx, as, as.map(a => Math.max(lo, geq(tailN, r.thr(a)))), A.X, A.Y, r.col, 2.4));
    vline(ctx, A, box, al, COL.ink, [2, 3], 1);
    ctx.restore();
    legend(ctx, box.x + 6, box.y + box.h + 44, rules.map(r => ({ col: r.col, label: r.name })).concat([{ col: COL.ink, dash: [6, 4], label: 'observed = promised' }, { col: 'rgba(192,57,43,.3)', box: true, label: 'promise broken' }]));
  }
}

/* =====================================================================
   wiring
   ===================================================================== */
function init() {
  let st = null; const sim = () => { clearTimeout(st); st = setTimeout(runSim, 80); };
  ['#noise', '#mSel', '#seed'].forEach(s => $(s).addEventListener('change', sim));
  ['#lam', '#mu', '#sig', '#th', '#eta'].forEach(s => $(s).addEventListener('input', sim));
  $('#kSl').addEventListener('input', drawCompare);
  $('#logBtn').addEventListener('click', () => { LOGS = !LOGS; $('#logBtn').classList.toggle('on', LOGS); if (SIM) drawPaths('cvGBM', SIM, 'S', SIM.o); });
  ['#l1', '#l2', '#l3', '#nSl'].forEach(s => $(s).addEventListener('input', renderMulti));
  $('#distSel').addEventListener('change', renderIneq); $('#aSl').addEventListener('input', renderIneq);
  $('#featSel').addEventListener('change', renderAlarm); $('#alSl').addEventListener('input', renderAlarm);
  const all = () => { if (SIM) drawPart1(); else runSim(); renderMulti(); renderIneq(); renderAlarm(); };
  runSim(); renderMulti(); renderIneq(); renderAlarm();
  let rt = null; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(all, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(all);
  const links = $$('#toc a');
  const obs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-40% 0px -55% 0px' });
  $$('section.sec').forEach(s => obs.observe(s));
}
document.addEventListener('DOMContentLoaded', init);
