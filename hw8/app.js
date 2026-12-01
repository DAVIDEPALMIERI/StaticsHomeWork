'use strict';
/* HW8 Statistics: correlation, least squares, two regression lines, independence. Vanilla JS + Canvas 2D. */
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
   core statistics
   ===================================================================== */
function bivar(pts) {
  const n = pts.length;
  let mx = 0, my = 0; for (const p of pts) { mx += p.x; my += p.y; } mx /= n; my /= n;
  let Sxx = 0, Syy = 0, Sxy = 0;
  for (const p of pts) { const dx = p.x - mx, dy = p.y - my; Sxx += dx * dx; Syy += dy * dy; Sxy += dx * dy; }
  const r = Sxy / Math.sqrt(Sxx * Syy), byx = Sxy / Sxx, bxy = Sxy / Syy;
  return { n, mx, my, Sxx, Syy, Sxy, r, byx, bxy, ayx: my - byx * mx, axy: mx - bxy * my,
    sx: Math.sqrt(Sxx / (n - 1)), sy: Math.sqrt(Syy / (n - 1)), sxy: Sxy / (n - 1) };
}
const corr = (xs, ys) => bivar(xs.map((x, i) => ({ x, y: ys[i] }))).r;
const sgnStr = v => (v < 0 ? '−' : '+');
const num = (v, d = 4) => { if (!isFinite(v)) return '–'; const a = Math.abs(v); if (a !== 0 && (a < 1e-3 || a >= 1e6)) return v.toExponential(2); return (+v.toFixed(d)).toString(); };

/* =====================================================================
   datasets
   ===================================================================== */
const ANS = {
  x123: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], x4: [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8],
  y1: [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68],
  y2: [9.14, 8.14, 8.74, 8.77, 9.26, 8.1, 6.13, 3.1, 9.13, 7.26, 4.74],
  y3: [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73],
  y4: [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.5, 5.56, 7.91, 6.89]
};
const SMALL = { x: [1, 2, 3, 4, 5, 6, 7, 8], y: [1.8, 3.1, 3.4, 4.9, 5.2, 6.6, 6.4, 8.3] };
const zip = (xs, ys) => xs.map((x, i) => ({ x, y: ys[i] }));
const anscombe = k => zip(k === 4 ? ANS.x4 : ANS.x123, ANS['y' + k]);
const lg = v => Math.log10(1 + v);
function kddPts(fx, fy, grp) {
  const out = [];
  for (let i = 0; i < KDD8.src.length; i++) {
    const att = KDD8.attack[i] === '1';
    if (grp === 'normal' && att) continue; if (grp === 'attack' && !att) continue;
    out.push({ x: fx(i), y: fy(i), g: att ? 1 : 0 });
  }
  return out;
}
function makeDataset(key, opt) {
  switch (key) {
    case 'galton': {
      const k = opt.unit === 'cm' ? 2.54 : 1, u = opt.unit === 'cm' ? 'cm' : 'in';
      return { pts: GALTON.father.map((f, i) => ({ x: f * k, y: GALTON.son[i] * k })), xl: `father (${u})`, yl: `son (${u})`, jit: 0.25 * k, name: 'Galton father → son' };
    }
    case 'bytes': {
      const f = opt.log === 'log' ? lg : v => v;
      return { pts: kddPts(i => f(KDD8.src[i]), i => f(KDD8.dst[i]), opt.grp), xl: opt.log === 'log' ? 'log₁₀(1+src_bytes)' : 'src_bytes', yl: opt.log === 'log' ? 'log₁₀(1+dst_bytes)' : 'dst_bytes', name: 'NSL-KDD bytes' + (opt.log === 'log' ? ' (log)' : ' (raw)'), groups: true };
    }
    case 'count': return { pts: kddPts(i => KDD8.count[i], i => KDD8.srv[i], opt.grp), xl: 'count (same host, 2 s)', yl: 'srv_count (same service, 2 s)', name: 'NSL-KDD count/srv_count', groups: true };
    case 'a1': case 'a2': case 'a3': case 'a4': return { pts: anscombe(+key[1]), xl: 'x', yl: 'y', name: 'Anscombe ' + ['I', 'II', 'III', 'IV'][+key[1] - 1] };
    case 'small': return { pts: zip(SMALL.x, SMALL.y), xl: 'x', yl: 'y', name: 'small example' };
    case 'custom': return { pts: LAB.custom.slice(), xl: LAB.customLabels[0], yl: LAB.customLabels[1], name: 'your data' };
  }
}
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

/* =====================================================================
   04 · LAB
   ===================================================================== */
const LAB = { key: 'galton', pts: [], ds: null, dom: null, show: { yx: true, xy: true, sd: false, res: false }, drag: -1, A: null,
  custom: parseCSV('1,2.1\n2,2.9\n3,4.2\n4,4.8\n5,6.3\n6,6.8').pts, customLabels: ['x', 'y'] };
const labOpt = () => ({ unit: $('#unitSel').value, log: $('#logSel').value, grp: $('#grpSel').value });
function jitter(i, amt) { const r = mulberry32(i * 2654435761 >>> 0); return (r() - 0.5) * 2 * amt; }
function computeDomain(pts) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const px = (x1 - x0) * 0.08 || 1, py = (y1 - y0) * 0.08 || 1;
  return { x: [x0 - px, x1 + px], y: [y0 - py, y1 + py] };
}
function loadDataset() {
  LAB.key = $('#dsSel').value;
  $('#unitLbl').hidden = LAB.key !== 'galton'; $('#logLbl').hidden = LAB.key !== 'bytes';
  $('#grpLbl').hidden = !(LAB.key === 'bytes' || LAB.key === 'count'); $('#customBox').hidden = LAB.key !== 'custom';
  LAB.ds = makeDataset(LAB.key, labOpt()); LAB.pts = LAB.ds.pts.map(p => ({ ...p }));
  LAB.dom = computeDomain(LAB.pts);
  renderLab();
}
function lineThroughBox(dom, f, inv) { // y = f(x) segment clipped by axes ranges; inv: x = g(y)
  return f ? [[dom.x[0], f(dom.x[0])], [dom.x[1], f(dom.x[1])]] : [[inv(dom.y[0]), dom.y[0]], [inv(dom.y[1]), dom.y[1]]];
}
function drawLab() {
  const { ctx, w, h } = cv('cvLab'), box = boxFor(w, h, 58, 14, 14, 40), dom = LAB.dom, S = bivar(LAB.pts);
  const A = axes(ctx, box, dom.x, dom.y, { xlabel: LAB.ds.xl, ylabel: LAB.ds.yl, ylabelOff: 50, fx: v => fmt(v), fy: v => fmt(v) });
  LAB.A = A;
  clip(ctx, box);
  const big = LAB.pts.length > 200, jit = LAB.ds.jit || 0;
  if (LAB.show.res && isFinite(S.byx)) {
    ctx.strokeStyle = 'rgba(29,79,145,.35)'; ctx.lineWidth = 1; ctx.beginPath();
    for (const p of LAB.pts) { ctx.moveTo(A.X(p.x), A.Y(p.y)); ctx.lineTo(A.X(p.x), A.Y(S.ayx + S.byx * p.x)); }
    ctx.stroke();
  }
  LAB.pts.forEach((p, i) => {
    const jx = jit ? jitter(i, jit) : 0, jy = jit ? jitter(i + 7919, jit) : 0;
    ctx.fillStyle = LAB.ds.groups ? (p.g ? 'rgba(192,57,43,.55)' : 'rgba(46,125,87,.55)') : (big ? 'rgba(22,32,42,.45)' : COL.ink);
    ctx.beginPath(); ctx.arc(A.X(p.x + jx), A.Y(p.y + jy), big ? 2.2 : 4, 0, 7); ctx.fill();
    if (p.added) { ctx.strokeStyle = COL.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(A.X(p.x), A.Y(p.y), 7, 0, 7); ctx.stroke(); }
  });
  const seg = (s, col, lw, dash) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(A.X(s[0][0]), A.Y(s[0][1])); ctx.lineTo(A.X(s[1][0]), A.Y(s[1][1])); ctx.stroke(); ctx.setLineDash([]); };
  if (isFinite(S.r)) {
    if (LAB.show.sd) { const k = Math.sign(S.r) * S.sy / S.sx; seg(lineThroughBox(dom, x => S.my + k * (x - S.mx)), COL.soft, 1.5, [3, 4]); }
    if (LAB.show.yx) seg(lineThroughBox(dom, x => S.ayx + S.byx * x), COL.blue, 2.6);
    if (LAB.show.xy) seg(lineThroughBox(dom, null, y => S.axy + S.bxy * y), COL.red, 2.6, [8, 5]);
  }
  ctx.fillStyle = COL.gold; ctx.strokeStyle = COL.ink; ctx.lineWidth = 1.5;
  ctx.beginPath(); const cx = A.X(S.mx), cy = A.Y(S.my); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx + 7, cy); ctx.lineTo(cx, cy + 7); ctx.lineTo(cx - 7, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  const items = [{ col: COL.blue, label: 'y|x line' }, { col: COL.red, dash: [8, 5], label: 'x|y line' }];
  if (LAB.show.sd) items.push({ col: COL.soft, dash: [3, 4], lw: 1.5, label: 'SD line' });
  items.push({ col: COL.gold, dot: true, label: '(x̄, ȳ)' });
  if (LAB.ds.groups) items.push({ col: COL.green, dot: true, label: 'normal' }, { col: COL.red, dot: true, label: 'attack' });
  legend(ctx, box.x + 10, box.y + 14, items);
  return S;
}
function identityRows(current) {
  const keys = [['galton', 'Galton father → son'], ['bytes', 'NSL-KDD bytes raw'], ['bytesL', 'NSL-KDD bytes log'], ['count', 'NSL-KDD count/srv'], ['a1', 'Anscombe I'], ['a2', 'Anscombe II'], ['a3', 'Anscombe III'], ['a4', 'Anscombe IV'], ['small', 'small example']];
  const rows = keys.map(([k, name]) => {
    const pts = k === 'bytesL' ? makeDataset('bytes', { log: 'log', grp: 'all' }).pts : makeDataset(k, { unit: 'in', log: 'raw', grp: 'all' }).pts;
    return { name, S: bivar(pts), cur: false };
  });
  rows.unshift({ name: '▶ current lab data', S: current, cur: true });
  return rows;
}
function renderLab() {
  const S = drawLab();
  const ok = S.n >= 2 && S.Sxx > 0 && S.Syy > 0;
  $('#labKpi').innerHTML = [['n', S.n], ['x̄', num(S.mx)], ['ȳ', num(S.my)], ['s<sub>x</sub>', num(S.sx)], ['s<sub>y</sub>', num(S.sy)], ['s<sub>xy</sub>', num(S.sxy)], ['r', ok ? num(S.r) : 'undefined'], ['R² = r²', ok ? num(S.r * S.r) : '–']]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  if (!ok) {
    $('#eqYX').innerHTML = 'A variance is zero (all x or all y equal): r and at least one slope are undefined.'; $('#eqXY').innerHTML = '';
  } else {
    $('#eqYX').innerHTML = `<b class="yx">y|x</b> &nbsp;ŷ = ${num(S.ayx)} ${sgnStr(S.byx)} ${num(Math.abs(S.byx))}·x &nbsp;&nbsp;<span class="note">b = S<sub>xy</sub>/S<sub>xx</sub> = ${num(S.Sxy)} / ${num(S.Sxx)}</span>`;
    $('#eqXY').innerHTML = `<b class="xy">x|y</b> &nbsp;x̂ = ${num(S.axy)} ${sgnStr(S.bxy)} ${num(Math.abs(S.bxy))}·y &nbsp;&nbsp;<span class="note">b′ = S<sub>xy</sub>/S<sub>yy</sub> = ${num(S.Sxy)} / ${num(S.Syy)}</span>`;
  }
  const rows = identityRows(S).map(({ name, S: T, cur }) => {
    const g = Math.sign(T.Sxy) * Math.sqrt(T.byx * T.bxy), d = Math.abs(g - T.r);
    return `<tr${cur ? ' class="hl"' : ''}><td>${name}</td><td>${T.n}</td><td>${num(T.byx)}</td><td>${num(T.bxy)}</td><td>${num(g, 6)}</td><td>${num(T.r, 6)}</td><td class="${d < 1e-12 ? 'good' : 'bad'}">${isFinite(d) ? d.toExponential(1) : '–'}</td></tr>`;
  });
  $('#idTable').innerHTML = `<thead><tr><th>dataset</th><th>n</th><th>b<sub>y|x</sub></th><th>b<sub>x|y</sub></th><th>sign·√(b·b′)</th><th>r</th><th>|diff|</th></tr></thead><tbody>${rows.join('')}</tbody>`;
  const small = S.n <= 30 && ok;
  $('#rowBox').hidden = !small;
  if (small) {
    let t = { dx2: 0, dy2: 0, dxy: 0, e: 0, ex: 0 };
    const body = LAB.pts.map((p, i) => {
      const dx = p.x - S.mx, dy = p.y - S.my, yh = S.ayx + S.byx * p.x, e = p.y - yh;
      t.dx2 += dx * dx; t.dy2 += dy * dy; t.dxy += dx * dy; t.e += e; t.ex += e * dx;
      return `<tr><td>${i + 1}</td><td>${num(p.x)}</td><td>${num(p.y)}</td><td>${num(dx)}</td><td>${num(dy)}</td><td>${num(dx * dx)}</td><td>${num(dy * dy)}</td><td>${num(dx * dy)}</td><td>${num(yh)}</td><td>${num(e)}</td></tr>`;
    }).join('');
    const z = v => (Math.abs(v) < 1e-9 ? '0 ✓' : num(v));
    $('#rowTable').innerHTML = `<thead><tr><th>i</th><th>x</th><th>y</th><th>x̃</th><th>ỹ</th><th>x̃²</th><th>ỹ²</th><th>x̃ỹ</th><th>ŷ</th><th>e = y − ŷ</th></tr></thead><tbody>${body}
      <tr><td><b>Σ</b></td><td></td><td></td><td>0</td><td>0</td><td><b>${num(t.dx2)}</b> = S<sub>xx</sub></td><td><b>${num(t.dy2)}</b> = S<sub>yy</sub></td><td><b>${num(t.dxy)}</b> = S<sub>xy</sub></td><td></td><td>Σe = ${z(t.e)}; Σe·x̃ = ${z(t.ex)}</td></tr></tbody>`;
  }
  const extra = { galton: 'Points are jittered by ±¼ inch for display only (heights are recorded to the half inch). Switch to centimetres: the slopes are unchanged here because both axes change together, while s_x, s_y, s_xy and the intercepts change; r never changes.',
    bytes: 'Byte counts are extremely heavy-tailed: in raw scale a handful of huge transfers decide the lines. Switch to log₁₀(1 + bytes), the transform used in the AnomalyGuard project.',
    count: 'count = connections to the same host in the last 2 seconds, srv_count = to the same service. Filter by traffic type and compare r.' }[LAB.key] || 'Click to add a point, drag to move one.';
  $('#labCap').textContent = extra + (LAB.pts.some(p => p.added) ? ` · ${LAB.pts.filter(p => p.added).length} point(s) added by you.` : '');
  drawAngle(S);
}
function labPointer() {
  const c = $('#cvLab');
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
  c.addEventListener('pointermove', e => { if (LAB.drag < 0) return; const [px, py] = pos(e), b = LAB.A.box; const q = inv(Math.min(Math.max(px, b.x), b.x + b.w), Math.min(Math.max(py, b.y), b.y + b.h)); Object.assign(LAB.pts[LAB.drag], q, { added: true }); renderLab(); });
  const end = () => { LAB.drag = -1; };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
}

/* =====================================================================
   01 · r as a cosine + gallery
   ===================================================================== */
function drawAngle(S) {
  const { ctx, w, h } = cv('cvAngle');
  const r = isFinite(S.r) ? S.r : 0, th = Math.acos(Math.max(-1, Math.min(1, r)));
  const L = Math.min(w * 0.42, h * 0.7), ox = r < 0 ? w * 0.62 : w * 0.18, oy = h * 0.84;
  ctx.fillStyle = COL.card; ctx.fillRect(0, 0, w, h);
  const arrow = (x1, y1, col, lab, lw = 2.5) => {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(x1, y1); ctx.stroke();
    const a = Math.atan2(y1 - oy, x1 - ox); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - 10 * Math.cos(a - 0.35), y1 - 10 * Math.sin(a - 0.35)); ctx.lineTo(x1 - 10 * Math.cos(a + 0.35), y1 - 10 * Math.sin(a + 0.35)); ctx.fill();
    ctx.font = '600 13px "IBM Plex Mono", monospace'; ctx.fillText(lab, x1 + 6, y1 - 6);
  };
  ctx.strokeStyle = COL.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(20, oy); ctx.lineTo(w - 20, oy); ctx.stroke();
  const yx = ox + L * Math.cos(th), yy = oy - L * Math.sin(th), px = ox + L * r;
  ctx.strokeStyle = COL.soft; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(yx, yy); ctx.lineTo(px, oy); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = COL.green; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, oy); ctx.stroke();
  arrow(ox + L, oy, COL.blue, 'x̃ / ‖x̃‖');
  arrow(yx, yy, COL.red, 'ỹ / ‖ỹ‖');
  ctx.strokeStyle = COL.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(ox, oy, 30, -th, 0); ctx.stroke();
  ctx.fillStyle = COL.ink; ctx.font = '12px "IBM Plex Mono", monospace';
  ctx.fillText('θ', ox + 36 * Math.cos(th / 2) + 2, oy - 36 * Math.sin(th / 2) + 4);
  ctx.fillStyle = COL.green; ctx.fillText('projection = cos θ = r', Math.min(ox, px) + 4, oy + 18);
  ctx.fillStyle = COL.soft; ctx.fillText('residual ⟂ x̃', (yx + px) / 2 + 6, (yy + oy) / 2);
  $('#angleCap').textContent = isFinite(S.r) ? `${LAB.ds.name}: r = ${num(S.r)} → θ = arccos r = ${(th * 180 / Math.PI).toFixed(1)}° · r² = ${num(S.r * S.r)} of the variance of y is explained by the line` : 'undefined (zero variance)';
}
function drawGallery() {
  const { ctx, w, h } = cv('cvGallery'), rs = [0.2, 0.5, 0.8, 0.95], gap = 8, pw = (w - gap * 5) / 4, ph = Math.min(pw, h - 30);
  const rnd = mulberry32(hash('hw8-gallery')), g = normalGen(rnd);
  const z = Array.from({ length: 300 }, () => [g(), g()]);
  rs.forEach((r, k) => {
    const x0 = gap + k * (pw + gap), y0 = (h - ph) / 2 - 6, box = { x: x0, y: y0, w: pw, h: ph };
    const A = axes(ctx, box, [-3.2, 3.2], [-3.2, 3.2], { noX: true, noY: true, xticks: [0], yticks: [0] });
    clip(ctx, box); ctx.fillStyle = 'rgba(29,79,145,.55)';
    for (const [a, b] of z) { const y = r * a + Math.sqrt(1 - r * r) * b; ctx.fillRect(A.X(a) - 1.2, A.Y(y) - 1.2, 2.4, 2.4); }
    ctx.restore();
    ctx.fillStyle = COL.ink; ctx.font = '600 12px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
    ctx.fillText(`r = ${r}`, x0 + pw / 2, y0 + ph + 16);
  });
}

/* =====================================================================
   02 · hand fit and the Q landscape (small example)
   ===================================================================== */
const HF = { pts: zip(SMALL.x, SMALL.y), a: [-3, 4], b: [0, 2] };
const hfVal = () => ({ a: HF.a[0] + (HF.a[1] - HF.a[0]) * $('#aSl').value / 1000, b: HF.b[0] + (HF.b[1] - HF.b[0]) * $('#bSl').value / 1000 });
const Qf = (a, b) => HF.pts.reduce((s, p) => s + (p.y - a - b * p.x) ** 2, 0);
function renderHand() {
  const { a, b } = hfVal(), S = bivar(HF.pts), Q = Qf(a, b), Qm = Qf(S.ayx, S.byx);
  $('#aOut').textContent = a.toFixed(2); $('#bOut').textContent = b.toFixed(3);
  {
    const { ctx, w, h } = cv('cvHand'), box = boxFor(w, h, 40);
    const A = axes(ctx, box, [0, 9], [-1, 11], { xlabel: 'x', ylabel: 'y', ylabelOff: 30 });
    clip(ctx, box);
    const k = box.h / 12 / (box.w / 9); // pixel ratio y-unit vs x-unit
    for (const p of HF.pts) {
      const yh = a + b * p.x, e = p.y - yh, side = Math.abs(A.Y(p.y) - A.Y(yh));
      ctx.fillStyle = 'rgba(192,57,43,.13)'; ctx.strokeStyle = 'rgba(192,57,43,.6)'; ctx.lineWidth = 1;
      const top = Math.min(A.Y(p.y), A.Y(yh));
      ctx.fillRect(A.X(p.x), top, side, side); ctx.strokeRect(A.X(p.x), top, side, side);
      void e; void k;
    }
    ctx.strokeStyle = COL.blue; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(A.X(0), A.Y(a)); ctx.lineTo(A.X(9), A.Y(a + 9 * b)); ctx.stroke();
    ctx.strokeStyle = COL.ink; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(A.X(0), A.Y(S.ayx)); ctx.lineTo(A.X(9), A.Y(S.ayx + 9 * S.byx)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = COL.ink; for (const p of HF.pts) { ctx.beginPath(); ctx.arc(A.X(p.x), A.Y(p.y), 4, 0, 7); ctx.fill(); }
    ctx.restore();
    legend(ctx, box.x + 10, box.y + 14, [{ col: COL.blue, label: 'your line' }, { col: COL.ink, dash: [4, 4], lw: 1.2, label: 'least squares' }, { col: 'rgba(192,57,43,.5)', box: true, label: 'squared errors' }]);
  }
  {
    const { ctx, w, h } = cv('cvQ'), box = boxFor(w, h, 44);
    const A = axes(ctx, box, HF.a, HF.b, { xlabel: 'a (intercept)', ylabel: 'b (slope)', ylabelOff: 36 });
    const NX = 90, NY = 70, vals = [];
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const aa = HF.a[0] + (i + 0.5) / NX * (HF.a[1] - HF.a[0]), bb = HF.b[0] + (j + 0.5) / NY * (HF.b[1] - HF.b[0]); const v = Math.log10(Qf(aa, bb)); vals.push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const cw = box.w / NX, ch = box.h / NY;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const t = (vals[j * NX + i] - lo) / (hi - lo), band = Math.floor(t * 12) % 2;
      const c1 = [29, 79, 145], c2 = [251, 248, 241], m = Math.min(1, t * 1.1);
      const col = c1.map((c, q) => Math.round(c + (c2[q] - c) * m - band * 10));
      ctx.fillStyle = `rgb(${col})`; ctx.fillRect(box.x + i * cw, box.y + box.h - (j + 1) * ch, cw + 0.6, ch + 0.6);
    }
    ctx.strokeStyle = COL.ink; ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w, box.h);
    ctx.strokeStyle = COL.gold; ctx.lineWidth = 2.5; const mx = A.X(S.ayx), my = A.Y(S.byx);
    ctx.beginPath(); ctx.moveTo(mx - 8, my - 8); ctx.lineTo(mx + 8, my + 8); ctx.moveTo(mx + 8, my - 8); ctx.lineTo(mx - 8, my + 8); ctx.stroke();
    ctx.strokeStyle = COL.red; ctx.fillStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(A.X(a), A.Y(b), 6, 0, 7); ctx.fill(); ctx.stroke();
    legend(ctx, box.x + box.w - 170, box.y + 14, [{ col: COL.red, dot: true, label: 'your (a, b)' }, { col: COL.gold, label: '✕ minimum' }]);
  }
  $('#qCap').textContent = `your Q(a, b) = ${Q.toFixed(3)} · minimum Q = ${Qm.toFixed(3)} at a = ${S.ayx.toFixed(4)}, b = ${S.byx.toFixed(4)} · you are ${(Q / Qm).toFixed(2)}× the minimum. The valley is a tilted ellipse: a and b trade off because every good line must pass near (x̄, ȳ) = (${S.mx}, ${num(S.my)}).`;
}

/* =====================================================================
   03 · scissors
   ===================================================================== */
const SCZ = (() => { const g = normalGen(mulberry32(hash('hw8-scissors'))); return Array.from({ length: 400 }, () => [g(), g()]); })();
function drawScissors() {
  const r = +$('#rSl').value; $('#rOut').textContent = r.toFixed(2);
  const { ctx, w, h } = cv('cvScissors'), box = boxFor(w, h, 44);
  const asp = box.w / box.h, ylim = 3.4, xlim = ylim * asp;
  const A = axes(ctx, box, [-xlim, xlim], [-ylim, ylim], { xlabel: 'z_x', ylabel: 'z_y', ylabelOff: 32 });
  clip(ctx, box);
  ctx.fillStyle = 'rgba(22,32,42,.35)';
  for (const [a, b] of SCZ) { const y = r * a + Math.sqrt(1 - r * r) * b; ctx.fillRect(A.X(a) - 1.3, A.Y(y) - 1.3, 2.6, 2.6); }
  const L = (k, col, lw, dash) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(A.X(-xlim), A.Y(-xlim * k)); ctx.lineTo(A.X(xlim), A.Y(xlim * k)); ctx.stroke(); ctx.setLineDash([]); };
  L(Math.sign(r || 1), COL.soft, 1.5, [3, 4]); L(r, COL.blue, 2.8);
  ctx.strokeStyle = COL.red; ctx.lineWidth = 2.8; ctx.setLineDash([8, 5]); ctx.beginPath();
  if (Math.abs(r) < 1e-9) { ctx.moveTo(A.X(0), box.y); ctx.lineTo(A.X(0), box.y + box.h); } else { ctx.moveTo(A.X(-ylim * r), A.Y(-ylim)); ctx.lineTo(A.X(ylim * r), A.Y(ylim)); }
  ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  const ang = Math.abs(Math.atan(1 / r) - Math.atan(r)) * 180 / Math.PI;
  legend(ctx, box.x + 10, box.y + 14, [{ col: COL.blue, label: `y|x: slope r = ${r.toFixed(2)}` }, { col: COL.red, dash: [8, 5], label: `x|y: slope 1/r = ${r === 0 ? '∞' : (1 / r).toFixed(2)}` }, { col: COL.soft, dash: [3, 4], lw: 1.5, label: 'SD line: slope ±1' }, { col: COL.ink, label: `angle between lines: ${(r === 0 ? 90 : ang).toFixed(1)}°` }]);
}

/* =====================================================================
   05 · Galton
   ===================================================================== */
function renderGalton() {
  const th = +$('#thSl').value; $('#thOut').textContent = th.toFixed(1);
  const P = zip(GALTON.father, GALTON.son), S = bivar(P);
  const dom = { x: [61, 80], y: [59, 81] };
  const { ctx, w, h } = cv('cvGalton'), box = boxFor(w, h, 48);
  const A = axes(ctx, box, dom.x, dom.y, { xlabel: 'father height (in)', ylabel: 'son height (in)', ylabelOff: 38 });
  clip(ctx, box);
  ctx.fillStyle = 'rgba(29,79,145,.10)'; ctx.fillRect(A.X(th), box.y, box.x + box.w - A.X(th), box.h);
  ctx.fillStyle = 'rgba(192,57,43,.10)'; ctx.fillRect(box.x, box.y, box.w, A.Y(th) - box.y);
  P.forEach((p, i) => { ctx.fillStyle = 'rgba(22,32,42,.5)'; ctx.beginPath(); ctx.arc(A.X(p.x + jitter(i, 0.25)), A.Y(p.y + jitter(i + 7919, 0.25)), 2.2, 0, 7); ctx.fill(); });
  ctx.strokeStyle = COL.soft; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(A.X(59), A.Y(59)); ctx.lineTo(A.X(81), A.Y(81)); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = COL.blue; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(A.X(dom.x[0]), A.Y(S.ayx + S.byx * dom.x[0])); ctx.lineTo(A.X(dom.x[1]), A.Y(S.ayx + S.byx * dom.x[1])); ctx.stroke();
  ctx.strokeStyle = COL.red; ctx.setLineDash([8, 5]); ctx.beginPath(); ctx.moveTo(A.X(S.axy + S.bxy * dom.y[0]), A.Y(dom.y[0])); ctx.lineTo(A.X(S.axy + S.bxy * dom.y[1]), A.Y(dom.y[1])); ctx.stroke(); ctx.setLineDash([]);
  const g1 = P.filter(p => p.x >= th), g2 = P.filter(p => p.y >= th);
  const mean = (a, f) => a.reduce((s, p) => s + f(p), 0) / a.length;
  const f1 = mean(g1, p => p.x), s1 = mean(g1, p => p.y), f2 = mean(g2, p => p.x), s2 = mean(g2, p => p.y);
  const mark = (x, y, col) => { ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(A.X(x), A.Y(y), 7, 0, 7); ctx.fill(); ctx.stroke(); };
  if (g1.length) mark(f1, s1, COL.blue); if (g2.length) mark(f2, s2, COL.red);
  ctx.restore();
  legend(ctx, box.x + 10, box.y + 14, [{ col: COL.blue, label: 'son on father (y|x)' }, { col: COL.red, dash: [8, 5], label: 'father on son (x|y)' }, { col: COL.soft, dash: [2, 3], lw: 1, label: 'son = father' }, { col: COL.blue, dot: true, label: 'mean of tall-father group' }, { col: COL.red, dot: true, label: 'mean of tall-son group' }]);
  const row = (lab, g, f, s, pred) => `<tr><td>${lab}</td><td>${g.length}</td><td>${g.length ? f.toFixed(2) : '–'}</td><td>${g.length ? s.toFixed(2) : '–'}</td><td>${pred}</td></tr>`;
  $('#galTable').innerHTML = `<thead><tr><th>group</th><th>n</th><th>mean father</th><th>mean son</th><th>line predicts</th></tr></thead><tbody>
    <tr><td>everybody</td><td>${S.n}</td><td>${S.mx.toFixed(2)}</td><td>${S.my.toFixed(2)}</td><td>r = ${S.r.toFixed(3)}</td></tr>
    ${row(`fathers ≥ ${th}`, g1, f1, s1, g1.length ? `son ≈ ${(S.ayx + S.byx * f1).toFixed(2)}` : '–')}
    ${row(`sons ≥ ${th}`, g2, f2, s2, g2.length ? `father ≈ ${(S.axy + S.bxy * s2).toFixed(2)}` : '–')}</tbody>`;
  $('#galNote').textContent = g1.length && g2.length ? `Tall fathers (mean ${f1.toFixed(1)}) have sons averaging ${s1.toFixed(1)}: ${(f1 - s1).toFixed(1)} in closer to the mean. Tall sons (mean ${s2.toFixed(1)}) have fathers averaging ${f2.toFixed(1)}: ${(s2 - f2).toFixed(1)} in closer to the mean. Slopes: son on father ${S.byx.toFixed(3)}, father on son ${S.bxy.toFixed(3)}; their product ${(S.byx * S.bxy).toFixed(4)} = r² = ${(S.r * S.r).toFixed(4)}.` : 'No one above this threshold.';
}

/* =====================================================================
   06 · Anscombe panels, bytes, count texts
   ===================================================================== */
function drawAnscombe() {
  for (let k = 1; k <= 4; k++) {
    const P = anscombe(k), S = bivar(P), { ctx, w, h } = cv('cvA' + k), box = boxFor(w, h, 30, 8, 8, 24);
    const A = axes(ctx, box, [2, 20], [2, 14], { xticks: [5, 10, 15, 20], yticks: [4, 8, 12] });
    clip(ctx, box);
    ctx.strokeStyle = COL.blue; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A.X(2), A.Y(S.ayx + 2 * S.byx)); ctx.lineTo(A.X(20), A.Y(S.ayx + 20 * S.byx)); ctx.stroke();
    ctx.strokeStyle = COL.red; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(A.X(S.axy + 2 * S.bxy), A.Y(2)); ctx.lineTo(A.X(S.axy + 14 * S.bxy), A.Y(14)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = COL.ink; for (const p of P) { ctx.beginPath(); ctx.arc(A.X(p.x), A.Y(p.y), 3.4, 0, 7); ctx.fill(); }
    ctx.restore();
    $('#capA' + k).textContent = `r = ${S.r.toFixed(3)} · ŷ = ${S.ayx.toFixed(2)} + ${S.byx.toFixed(3)}x · x̂ = ${S.axy.toFixed(2)} + ${S.bxy.toFixed(3)}y`;
  }
}
function limitTexts() {
  const att = [...KDD8.attack].map(c => c === '1');
  const rRaw = corr(KDD8.src, KDD8.dst), rLog = corr(KDD8.src.map(lg), KDD8.dst.map(lg));
  const mx = KDD8.src.reduce((t, v) => t + v, 0) / KDD8.src.length, dev = KDD8.src.map(v => (v - mx) ** 2), tot = dev.reduce((t, v) => t + v, 0);
  const top = [...dev].sort((p, q) => q - p).slice(0, 15).reduce((t, v) => t + v, 0) / tot;
  const zeros = KDD8.src.filter((v, i) => v === 0 && KDD8.dst[i] === 0).length;
  $('#bytesTxt').innerHTML = `In the 1,500 sampled connections, raw <code>src_bytes</code> and <code>dst_bytes</code> have
    r = <b>${rRaw.toFixed(3)}</b>, "no linear relation". But S<sub>xx</sub> is a sum of squares, and the 15 largest uploads
    (1% of the rows) contribute ${pct(top, 2)} of it: the coefficient is decided by a handful of giant transfers and ignores
    the other 1,485 connections (the "Bill Gates" effect of the AnomalyGuard lecture). After
    log₁₀(1 + bytes) the same pairs give r = <b>${rLog.toFixed(3)}</b>: bigger requests do get bigger responses, but the
    trend lives on a multiplicative scale. On all 22,544 test connections: r = 0.054 raw, 0.546 after log1p. Note also that
    ${nfmt(zeros)} connections (${pct(zeros / KDD8.src.length)}) exchanged no bytes at all: a big cluster at (0, 0) that a single
    line summarizes poorly.`;
  const C = KDD8.count, V = KDD8.srv, sel = f => [C.filter((_, i) => f(i)), V.filter((_, i) => f(i))];
  const [cn, vn] = sel(i => !att[i]), [ca, va] = sel(i => att[i]);
  $('#countTxt').innerHTML = `For normal traffic the two counters move together almost perfectly: r = <b>${corr(cn, vn).toFixed(3)}</b>
    (a client talking to one host mostly uses one service). Among attacks r = <b>${corr(ca, va).toFixed(3)}</b>: a SYN flood
    such as <i>neptune</i> hits one host on many different ports, so <code>count</code> is high while <code>srv_count</code>
    stays low. Pooling the two populations gives r = <b>${corr(C, V).toFixed(3)}</b>, a number that describes neither group
    (on the full test set: 0.981 normal, 0.417 attacks, 0.578 pooled). Select "count vs srv_count" in the lab and switch the
    traffic filter to see the two lines rotate. A single r over a mixture of mechanisms is a warning sign, and for an IDS the
    <em>change</em> in the relationship is itself a feature.`;
}

/* =====================================================================
   07 · independence vs uncorrelation
   ===================================================================== */
function samplePair(kind, n, rnd) {
  const g = normalGen(rnd), xs = new Float64Array(n), ys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (kind === 'indep') { xs[i] = g(); ys[i] = g(); }
    else if (kind === 'sign') { const x = g(); xs[i] = x; ys[i] = rnd() < 0.5 ? x : -x; }
    else if (kind === 'circle') { const u = 2 * Math.PI * rnd(); xs[i] = Math.cos(u); ys[i] = Math.sin(u); }
    else { const x = g(); xs[i] = x; ys[i] = x * x + 0.5 * g(); }
  }
  return [xs, ys];
}
function rFast(xs, ys) {
  const n = xs.length; let mx = 0, my = 0; for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; } mx /= n; my /= n;
  let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; a += dx * dx; b += dy * dy; c += dx * dy; }
  return c / Math.sqrt(a * b);
}
const sq = a => a.map(v => v * v);
function renderIndep() {
  const kind = $('#pairSel').value, n = Math.round(Math.pow(10, +$('#nSl').value)); $('#nOut').textContent = nfmt(n);
  const [xs, ys] = samplePair(kind, n, mulberry32(hash(`hw8-pair-${kind}-${n}`)));
  const r1 = rFast(xs, ys), r2 = rFast(sq(xs), sq(ys));
  {
    const { ctx, w, h } = cv('cvPair'), box = boxFor(w, h, 40);
    const lim = kind === 'circle' ? 1.4 : 3.6, ylo = kind === 'parab' ? -2 : -lim, yhi = kind === 'parab' ? 10 : lim;
    const A = axes(ctx, box, [-lim, lim], [ylo, yhi], { xlabel: 'X', ylabel: 'Y', ylabelOff: 30 });
    clip(ctx, box); ctx.fillStyle = n > 2000 ? 'rgba(29,79,145,.25)' : 'rgba(29,79,145,.6)';
    const m = Math.min(n, 5000); for (let i = 0; i < m; i++) ctx.fillRect(A.X(xs[i]) - 1.4, A.Y(ys[i]) - 1.4, 2.8, 2.8);
    ctx.restore();
    const desc = { indep: 'independent: the joint law factorizes', sign: 'dependent: |Y| = |X|, points on two diagonals', circle: 'dependent: X² + Y² = 1', parab: 'dependent: Y ≈ X², a perfect U shape' }[kind];
    $('#pairCap').textContent = `n = ${nfmt(n)} · r(X, Y) = ${r1.toFixed(3)} · r(X², Y²) = ${r2.toFixed(3)} · ${desc}`;
  }
  const reps = Math.max(100, Math.min(2000, Math.floor(3e6 / n))), rnd = mulberry32(hash(`hw8-rep-${kind}-${n}`));
  const R1 = new Float64Array(reps), R2 = new Float64Array(reps);
  for (let k = 0; k < reps; k++) { const [a, b] = samplePair(kind, n, rnd); R1[k] = rFast(a, b); R2[k] = rFast(sq(a), sq(b)); }
  {
    const { ctx, w, h } = cv('cvRdist'), box = boxFor(w, h, 44), B = 200;
    const hist = arr => { const c = new Float64Array(B); for (const v of arr) { if (!isFinite(v)) continue; const j = Math.min(B - 1, Math.max(0, Math.floor((v + 1) / 2 * B))); c[j]++; } return c.map(x => x / (arr.length * 2 / B)); };
    const h1 = hist(R1), h2 = hist(R2), sd = 1 / Math.sqrt(n), peak = 1 / (sd * Math.sqrt(2 * Math.PI));
    const ymax = Math.max(...h1, peak) * 1.2, clipped = Math.max(...h2) > ymax;
    const A = axes(ctx, box, [-1, 1], [0, ymax], { xlabel: 'sample correlation', ylabel: 'density', ylabelOff: 34 });
    clip(ctx, box);
    const bars = (c, col) => { ctx.fillStyle = col; for (let j = 0; j < B; j++) if (c[j] > 0) { const x0 = A.X(-1 + 2 * j / B), x1 = A.X(-1 + 2 * (j + 1) / B); ctx.fillRect(x0, A.Y(c[j]), x1 - x0, A.Y(0) - A.Y(c[j])); } };
    bars(h2, 'rgba(192,57,43,.55)'); bars(h1, 'rgba(29,79,145,.6)');
    const xs2 = Array.from({ length: 401 }, (_, i) => -1 + 2 * i / 400);
    polyline(ctx, xs2, xs2.map(x => Math.exp(-0.5 * (x / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI))), A.X, A.Y, COL.ink, 1.5, [5, 4]);
    ctx.strokeStyle = COL.green; ctx.lineWidth = 1.2; [-1.96 * sd, 1.96 * sd].forEach(v => { ctx.beginPath(); ctx.moveTo(A.X(v), box.y); ctx.lineTo(A.X(v), box.y + box.h); ctx.stroke(); });
    ctx.restore();
    legend(ctx, box.x + 10, box.y + 14, [{ col: 'rgba(29,79,145,.8)', box: true, label: 'r(X, Y)' }, { col: 'rgba(192,57,43,.7)', box: true, label: clipped ? 'r(X², Y²) (bar off-scale)' : 'r(X², Y²)' }, { col: COL.ink, dash: [5, 4], lw: 1.5, label: 'N(0, 1/n): independence' }, { col: COL.green, lw: 1.2, label: '±1.96/√n' }]);
    const m = a => a.reduce((s, v) => s + v, 0) / a.length, out = a => a.filter(v => Math.abs(v) > 1.96 * sd).length / a.length;
    const sdn = a => { const mu = m(a); return Math.sqrt(a.reduce((t, v) => t + (v - mu) ** 2, 0) / (a.length - 1) * n); };
    const why = { indep: ' · both behave as independence predicts: centred at 0, √n·sd ≈ 1, about 5% outside the band',
      sign: ' · r(X,Y) is centred at 0 (uncorrelated) but √n·sd ≈ √3, wider than independence allows, because E[X²Y²] = E[X⁴] = 3; r(X²,Y²) = 1 every time',
      circle: ' · r(X,Y) is centred at 0 but √n·sd ≈ 1/√2, narrower than independence allows; r(X²,Y²) = −1 every time, since Y² = 1 − X²',
      parab: ' · r(X,Y) is centred at 0 (E[X³] = 0), while r(X²,Y²) is far from 0: the dependence is invisible to a linear coefficient' }[kind];
    $('#rdistCap').textContent = `${nfmt(reps)} samples of size ${nfmt(n)} · r(X,Y): mean ${m(R1).toFixed(3)}, √n·sd ${sdn(R1).toFixed(2)}, outside ±1.96/√n in ${pct(out(R1))} · r(X²,Y²): mean ${m(R2).toFixed(3)}, outside in ${pct(out(R2))}${why}`;
  }
}

/* =====================================================================
   wiring
   ===================================================================== */
function init() {
  ['#dsSel', '#unitSel', '#logSel', '#grpSel'].forEach(s => $(s).addEventListener('change', loadDataset));
  $('#resetPts').addEventListener('click', loadDataset);
  $('#csvGo').addEventListener('click', () => {
    const P = parseCSV($('#csvIn').value);
    if (P.pts.length < 2) { $('#csvMsg').textContent = 'Need at least two numeric rows.'; return; }
    LAB.custom = P.pts; LAB.customLabels = P.labels;
    $('#csvMsg').textContent = `${P.pts.length} pairs read` + (P.skipped ? `, ${P.skipped} line(s) skipped` : '') + '.';
    loadDataset();
  });
  const tg = (id, k) => $(id).addEventListener('click', () => { LAB.show[k] = !LAB.show[k]; $(id).classList.toggle('on', LAB.show[k]); renderLab(); });
  tg('#tgYX', 'yx'); tg('#tgXY', 'xy'); tg('#tgSD', 'sd'); tg('#tgRes', 'res');
  labPointer();
  ['#aSl', '#bSl'].forEach(s => $(s).addEventListener('input', renderHand));
  $('#snapBtn').addEventListener('click', () => { const S = bivar(HF.pts); $('#aSl').value = Math.round((S.ayx - HF.a[0]) / (HF.a[1] - HF.a[0]) * 1000); $('#bSl').value = Math.round((S.byx - HF.b[0]) / (HF.b[1] - HF.b[0]) * 1000); renderHand(); });
  $('#rSl').addEventListener('input', drawScissors);
  $('#thSl').addEventListener('input', renderGalton);
  let it = null; const ind = () => { cancelAnimationFrame(it); it = requestAnimationFrame(renderIndep); };
  $('#pairSel').addEventListener('change', ind); $('#nSl').addEventListener('input', () => { $('#nOut').textContent = nfmt(Math.round(Math.pow(10, +$('#nSl').value))); ind(); });
  limitTexts();
  const all = () => { renderLab(); drawGallery(); renderHand(); drawScissors(); renderGalton(); drawAnscombe(); renderIndep(); };
  loadDataset(); all();
  let rt = null; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(all, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(all);
  const links = $$('#toc a');
  const obs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-40% 0px -55% 0px' });
  $$('section.sec').forEach(s => obs.observe(s));
}
document.addEventListener('DOMContentLoaded', init);
