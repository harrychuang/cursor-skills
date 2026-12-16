// ryohaku-promo-video · engine
// Every visual is a pure function of time t. window.renderFrame(t) draws one frame and resolves
// when every image it needs has decoded, so a headless browser can screenshot frame by frame.
// Needs window.MANIFEST (video/manifest.js, written by scripts/build_manifest.mjs).
const M = window.MANIFEST;
const FPS = M.fps || 30;
const CFG = Object.assign({ disclaimer: '', endFade: null }, window.CFG || {});

// ---------- time ----------
// bars come from music/beats.json (scripts/analyze_music.py). bt(i, j) = beat j (fractional ok) of bar i.
const BARS = M.bars;
const bar = i => BARS[Math.max(0, Math.min(BARS.length - 1, i))];
const bt = (i, j = 0) => { const k = i + Math.floor(j / 4), f = j / 4 - Math.floor(j / 4); const a = bar(k), b = k + 1 < BARS.length ? bar(k + 1) : a + (a - bar(k - 1)); return a + f * (b - a); };

// ---------- math ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const lerpLog = (a, b, k) => Math.exp(lerp(Math.log(a), Math.log(b), k));
const P = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  lin: x => x, outCubic: x => 1 - Math.pow(1 - x, 3), inCubic: x => x * x * x,
  inOutCubic: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  outQuart: x => 1 - Math.pow(1 - x, 4), outExpo: x => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x),
  inOutQuint: x => x < .5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2,
};
const tw = (t, a, b, f, to, e = E.outCubic) => lerp(f, to, e(P(t, a, b)));
const rng = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const lastIdx = (arr, t, key) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if ((key ? arr[m][key] : arr[m]) <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };

// ---------- dom ----------
const pending = [];
const setSrc = (img, src) => { if (img._s === src) return; img._s = src; img.src = src; pending.push(img.decode().catch(() => {})); };
const el = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
const css = (e, o) => { for (const k in o) e.style[k] = o[k]; };
const stage = document.getElementById('stage');
const STILL = n => `../stills/${n}.png`;
const label = n => (M.labels && M.labels[n]) || '';
const bgOf = n => (M.info && M.info[n] && M.info[n].bg) || '#fff';

// ---------- text ----------
// lines(): one masked line per entry. showL(): reveal each line at its own time (mask slide-up).
function lines(parent, arr, cls, style) {
  const d = el('div', cls + ' abs', parent);
  arr.forEach(s => { const l = el('div', 'ln', d); el('span', '', l, s); });
  if (style) css(d, style); d.sp = [...d.querySelectorAll('.ln>span')]; return d;
}
function showL(d, t, times, o = {}) {
  const dur = o.dur ?? .6;
  d.sp.forEach((s, i) => {
    const t0 = Array.isArray(times) ? (times[i] ?? times[times.length - 1]) : times + i * (o.st ?? .14);
    const k = E.outExpo(P(t, t0, t0 + dur)); const ko = o.out != null ? E.inCubic(P(t, o.out + i * .04, o.out + i * .04 + (o.odur ?? .35))) : 0;
    s.style.transform = `translateY(${(1 - k + ko) * 110}%)`; s.style.visibility = t >= t0 && ko < 1 ? 'visible' : 'hidden';
  });
}
function fadeE(e, t, t0, o = {}) {
  const dur = o.dur ?? .8, dy = o.dy ?? 12; const k = E.outCubic(P(t, t0, t0 + dur)); const ko = o.out != null ? P(t, o.out, o.out + (o.odur ?? .3)) : 0;
  e.style.opacity = k * (1 - ko); e.style.transform = `${o.base || ''} translateY(${(1 - k) * dy}px)`;
}
// a spec numeral (thin, huge) with a tiny letter-spaced caption
function numeral(parent, num, cap, style) { const d = el('div', 'abs', parent, `<div class="ln"><span class="num">${num}</span></div><div class="numcap">${cap}</div>`); css(d, style); d.sp = [d.querySelector('.num')]; return d; }
// pale rings that draw in — take them from the content (a record's groove, a stamp's outline)
function rings(parent, list) {
  const w = el('div', 'fill', parent);
  w.innerHTML = `<svg width="1920" height="1080" viewBox="0 0 1920 1080">${list.map(([cx, cy, r, sw, c]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c}" stroke-width="${sw}" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" transform="rotate(-90 ${cx} ${cy})"/>`).join('')}</svg>`;
  w.cs = [...w.querySelectorAll('circle')]; return w;
}
function drawRings(r, t, t0, dur = 1.4) { r.cs.forEach((c, i) => c.setAttribute('stroke-dashoffset', 1 - E.outQuart(P(t, t0 + i * .12, t0 + i * .12 + dur)))); }

// ---------- captured frames ----------
class Seq {
  constructor(parent, name, o = {}) { this.img = el('img', 'seq', parent); this.name = name; this.n = M.seq[name] || 1; this.start = o.start || 0; this.offset = o.offset || 0; this.rate = o.rate || 1; if (!M.seq[name]) console.error('missing clip', name); }
  ct(t) { return this.offset + (t - this.start) * this.rate; }
  update(t) { const i = Math.min(this.n, Math.max(1, Math.floor(this.ct(t) * FPS) + 1)); setSrc(this.img, `seq/${this.name}/${String(i).padStart(4, '0')}.jpg`); }
}
const CURSOR_SVG = s => `<svg viewBox="0 0 24 24" width="${34 * s}" height="${34 * s}"><path d="M4 2.5 L4 19.5 L8.4 15.6 L11.3 22 L14.2 20.7 L11.4 14.4 L17.6 14.4 Z" fill="#161616" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
class Cursor { // lives inside a .cam, in captured-frame coordinates (frames are 1920 wide)
  constructor(parent, name, o = {}) {
    this.c = M.cur[name]; this.s = this.c ? 1920 / this.c.w : 1; this.size = o.size || 1.6;
    this.el = el('div', 'cursor', parent, CURSOR_SVG(this.size)); this.rip = el('div', 'ripple', parent);
    if (o.light) this.rip.style.borderColor = '#fff';
  }
  update(ct) {
    if (!this.c) return; const ev = this.c.events, s = this.s, z = this.size;
    const mv = ev.filter(e => e.x != null); const i = lastIdx(mv, ct, 't');
    if (i < 0) { this.el.style.opacity = 0; this.rip.style.opacity = 0; return; }
    let x = mv[i].x, y = mv[i].y; const n = mv[i + 1]; if (n && n.t - mv[i].t < .1) { const k = clamp((ct - mv[i].t) / (n.t - mv[i].t)); x = lerp(x, n.x, k); y = lerp(y, n.y, k); }
    this.el.style.opacity = clamp((ct - mv[0].t) / .2); this.el.style.transform = `translate(${x * s - 6 * z}px,${y * s - 4 * z}px)`;
    const c = ev.filter(e => (e.type === 'click' || e.type === 'down') && e.t <= ct).pop();
    const down = ev.filter(e => (e.type === 'down' || e.type === 'up') && e.t <= ct).pop();
    if (c && ct - c.t < .6) { const k = (ct - c.t) / .6; css(this.rip, { opacity: (1 - k) * .8, transform: `translate(${c.x * s}px,${c.y * s}px) scale(${lerp(.3, 1.3, E.outCubic(k)) * z * .8})` }); }
    else if (down && down.type === 'down') css(this.rip, { opacity: .6, transform: `translate(${x * s}px,${y * s}px) scale(${.45 * z})` });
    else this.rip.style.opacity = 0;
  }
}
// View: a w×h window onto a 1920-wide captured frame (clip or still) with a camera.
// set(cx, cy, z, ox, oy) puts frame point (cx, cy) at the window centre (+ox, +oy) at zoom z.
class View {
  constructor(parent, w, h, o = {}) {
    this.w = w; this.h = h; this.box = el('div', 'view', parent); css(this.box, { width: w + 'px', height: h + 'px', background: o.bg || (o.seq ? bgOf(o.seq) : 'transparent') });
    this.cam = el('div', 'cam', this.box);
    if (o.seq) this.seq = new Seq(this.cam, o.seq, o);
    if (o.still) { this.img = el('img', '', this.cam); this.img.src = STILL(o.still); if (o.fw) this.img.style.width = o.fw + 'px'; }
    if (o.cursor) this.cursor = new Cursor(this.cam, o.seq, { size: o.csize, light: o.light });
  }
  set(cx, cy, z, ox = 0, oy = 0) { this.cam.style.transform = `translate(${this.w / 2 + ox - cx * z}px,${this.h / 2 + oy - cy * z}px) scale(${z})`; }
  update(t, cx, cy, z, ox, oy) { if (this.seq) { this.seq.update(t); if (this.cursor) this.cursor.update(this.seq.ct(t)); } this.set(cx, cy, z, ox, oy); }
}
// device: a quiet bezel around a View, placed by its centre
function device(parent, w, h, o) { const d = el('div', 'dev', parent); const v = new View(d, w, h, o); return { d, v, W: w + 32, H: h + 32 }; }
function place(dv, cx, cy, rot = 0, sc = 1, pre = '') { dv.d.style.transform = `translate(${cx - dv.W / 2}px,${cy - dv.H / 2}px) ${pre} rotate(${rot}deg) scale(${sc})`; }

// ---------- scenes, overlay, fades ----------
const scenes = [];
// S(start, end, bg, meta): meta.tl / tr / bl / br are overlay texts (string or t => string), meta.dark flips them to white
function S(start, end, bg, meta = {}) { const root = el('div', 'scene', stage); if (bg) root.style.background = bg; const s = { start, end, root, meta, update: () => {} }; scenes.push(s); stage.insertBefore(root, document.getElementById('ovl')); return s; }
const FADES = [];
// FADE(a, b, cut): fade to paper over [a, b], hold until the cut at `cut` (the next scene's start)
const FADE = (a, b, cut) => FADES.push([a, b, cut]);
const ovl = { tl: document.querySelector('#ovl .tl'), tr: document.querySelector('#ovl .tr'), bl: document.querySelector('#ovl .bl'), br: document.querySelector('#ovl .br') };
const fadeEl = document.getElementById('fade');
const val = (v, t) => typeof v === 'function' ? v(t) : v;
const SUBS = []; // extra roots toggled by patterns (drop shots) that must be laid out once for font loading

function update(t) {
  let cur = null;
  for (const s of scenes) { const on = t >= s.start && t < s.end; s.root.style.display = on ? 'block' : 'none'; if (on) { s.update(t); cur = s; } }
  const m = cur ? cur.meta : {}; const dark = !!val(m.dark, t);
  for (const k in ovl) { const v = val(m[k], t) || ''; if (ovl[k].textContent !== v) ovl[k].textContent = v; ovl[k].style.color = dark ? 'rgba(255,255,255,.82)' : 'rgba(22,22,22,.72)'; }
  let f = 0; for (const [a, b, c] of FADES) if (t >= a && t < c) f = E.inCubic(P(t, a, b));
  if (CFG.endFade) f = Math.max(f, P(t, CFG.endFade[0], CFG.endFade[1]));
  fadeEl.style.opacity = f;
}

window.renderFrame = async t => { pending.length = 0; update(t); await Promise.all(pending); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return true; };
// boot(): called by index.html after scenes.js has registered every scene
async function boot() {
  scenes.forEach(s => { s.root.style.display = 'block'; s.root.style.visibility = 'hidden'; }); SUBS.forEach(d => d.style.display = 'block');
  await document.fonts.ready; await new Promise(r => setTimeout(r, 1500)); await document.fonts.ready;
  await Promise.all([...document.querySelectorAll('img')].filter(i => i.src).map(i => i.decode().catch(() => {})));
  scenes.forEach(s => { s.root.style.visibility = ''; s.root.style.display = 'none'; }); SUBS.forEach(d => d.style.display = 'none');
  const end = scenes.reduce((m, s) => Math.max(m, s.end), 0);
  return { fonts: [...document.fonts].filter(f => f.status === 'loaded').length, scenes: scenes.length, bars: BARS.length, end };
}
