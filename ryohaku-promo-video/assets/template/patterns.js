// ryohaku-promo-video · patterns — the scene vocabulary of the style.
// Each function registers one scene (via S) and returns it. Times are seconds: author them with
// bar(i) / bt(i, j) so every cut and every reveal lands on the music.
// Common options on every pattern:
//   chapter  top-left overlay ("01　IDEA　想法")
//   path     bottom-right overlay; defaults to the clip's story label from shots.mjs
//   disc     bottom-left overlay; defaults to CFG.disclaimer when the scene shows captured screens
//   dark     true (or t => bool) when the scene is dark, so the overlay turns white
const PAPER = 'var(--paper)';
const beatLen = t => { const i = Math.max(0, lastIdx(BARS, t)); const a = bar(i), b = bar(i + 1); return b > a ? (b - a) / 4 : .45; };
const metaFor = (o, clip) => ({ tl: o.chapter, tr: o.tr, bl: o.disc ?? (clip ? CFG.disclaimer : ''), br: o.path ?? (clip ? label(clip) : ''), dark: o.dark });
const arr = x => x == null ? [] : Array.isArray(x) ? x : [x];
// camera keyframes [{t, cx, cy, z}] → {cx, cy, z} at time t (inOutCubic between keys, zoom in log space)
function camAt(keys, t) {
  if (t <= keys[0].t) return keys[0]; const n = keys.length - 1; if (t >= keys[n].t) return keys[n];
  const i = lastIdx(keys, t, 't'), a = keys[i], b = keys[i + 1], k = E.inOutCubic(P(t, a.t, b.t));
  return { cx: lerp(a.cx, b.cx, k), cy: lerp(a.cy, b.cy, k), z: lerpLog(a.z, b.z, k) };
}

/* Intro — one quiet line on paper while the music fades in. */
function Intro(o) {
  const { from, to, text, top = 505, size = 34, bg = PAPER } = o;
  const s = S(from, to, bg, metaFor(o));
  const a = lines(s.root, [text], 'tc', { left: 0, right: 0, top: top + 'px', textAlign: 'center', fontSize: size + 'px' });
  s.update = t => fadeE(a, t, from + .2, { dur: 1.1, dy: 0 });
  return s;
}

/* ProductShot — one component, small and centred on its own background, like a catalogue photo.
   clip: a captured clip (cx, cy = the component's centre in the 1920 frame, zoom → zoomTo over the scene)
   still: a cropped still instead (stillW px wide), which settles in with a slight turn. */
function ProductShot(o) {
  const { from, to, clip, still, stillW = 300, cx = 960, cy = 540, zoom = .6, zoomTo, oy = -50, offset = 0, caption, captionAt, captionTop = 860, bg } = o;
  const s = S(from, to, bg || (clip ? bgOf(clip) : 'var(--stage-paper)'), metaFor(o, clip || still));
  let v, im;
  if (clip) v = new View(s.root, 1920, 1080, { seq: clip, start: from, offset });
  else { im = el('img', 'abs', s.root); im.src = STILL(still); css(im, { width: stillW + 'px', left: '960px', top: 540 + oy + 'px' }); }
  const c = caption ? lines(s.root, arr(caption), 'tc', { left: 0, right: 0, top: captionTop + 'px', textAlign: 'center', fontSize: '30px', lineHeight: '1.8' }) : null;
  const ca = captionAt ?? from + beatLen(from);
  s.update = t => {
    if (v) v.update(t, cx, cy, tw(t, from, to, zoom, zoomTo ?? zoom * 1.06, E.lin), 0, oy);
    if (im) { const k = E.outExpo(P(t, from, from + .9)); im.style.opacity = k; im.style.transform = `translate(-50%,-50%) scale(${lerp(.92, 1, k) + (t - from) * .01}) rotate(${lerp(o.turn ?? -8, 0, k)}deg)`; }
    if (c) showL(c, t, [ca, ca + beatLen(from) / 2], { dur: .9 });
  };
  return s;
}

/* CapsDevice — stacked wide caps on the left, a tilted device bleeding off the bottom-right.
   One focal motion at a time: the device arrives first, the lines follow once it has settled.
   dev: { clip, w, h, offset, x, y, rot, enter: 'slide'|'swing', drift, cam: [cx, cy, z0, z1] or keys: [{t, cx, cy, z}], cursor, csize, light } */
function CapsDevice(o) {
  const { from, to, caps, capsAt, size = 148, top = 250, left = 150, lineHeight = 1.08, sub, subAt, subTop = 800, bg = PAPER } = o;
  const d = Object.assign({ w: 1180, h: 664, offset: 0, x: 1650, y: 780, rot: -14, enter: 'slide', drift: 10 }, o.dev);
  const s = S(from, to, bg, metaFor(o, d.clip));
  const dv = device(s.root, d.w, d.h, { seq: d.clip, start: from, offset: d.offset, cursor: d.cursor, csize: d.csize, light: d.light });
  const en = lines(s.root, caps, 'en', { left: left + 'px', top: top + 'px', fontSize: size + 'px', lineHeight: String(lineHeight) });
  const sb = sub ? lines(s.root, arr(sub), 'tc', { left: left + 6 + 'px', top: subTop + 'px', fontSize: '29px', lineHeight: '1.9' }) : null;
  const B = beatLen(from), at = capsAt ?? caps.map((_, i) => from + (d.enter === 'swing' ? i : 2 + i * .5) * B), sat = subAt ?? (at.length ? at[at.length - 1] + 2 * B : from + 2 * B);
  const z0 = d.w / 1920;
  s.update = t => {
    if (d.enter === 'swing') { const k = E.outExpo(P(t, from, from + 1)); place(dv, lerp(d.x + 370, d.x, k), d.y, d.rot, 1, `perspective(2400px) rotateY(${lerp(-26, -10, k)}deg)`); dv.d.style.opacity = k; }
    else { const k = E.outExpo(P(t, from - .05, from + 1.2)); const [fx, fy] = d.from || [d.x + 700, d.y + 520]; place(dv, lerp(fx, d.x, k) - (t - from) * d.drift, lerp(fy, d.y, k), d.rot); }
    if (d.keys) { const c = camAt(d.keys, t); dv.v.update(t, c.cx, c.cy, c.z); }
    else { const [cx, cy, a, b] = d.cam || [960, 540, z0, z0 * 1.05]; dv.v.update(t, cx, cy, tw(t, from, to, a, b, E.lin)); }
    showL(en, t, at); if (sb) showL(sb, t, [sat, sat + B / 2], { dur: .9 });
  };
  return s;
}

/* Numeral — a thin spec numeral with a tiny caption on the left, the evidence on the right.
   content: { type: 'chips', items: [[name, hex]] } | { type: 'cards', items: [[clip, cx, cy, zoom, label, offset]] }
          | { type: 'specimens', items: [[still, label]], cols } ; rings: [[cx, cy, r, stroke, color]] ; steps: color */
function Numeral(o) {
  const { from, to, num, cap, kicker, left = 150, top = 300, bg = PAPER, text, textTop = 640, content = {} } = o;
  const s = S(from, to, bg, metaFor(o, content.type === 'cards' ? 'x' : null));
  if (content.type !== 'cards' && o.path == null) s.meta.br = '';
  const B = beatLen(from);
  const rg = o.rings ? rings(s.root, o.rings) : null;
  const steps = o.steps ? el('div', 'fill', s.root) : null;
  if (steps) [[1560, 990], [1650, 900], [1740, 810], [1830, 720]].forEach(([x, y]) => css(el('i', 'abs', steps), { left: x + 'px', top: y + 'px', width: '90px', height: 1080 - y + 'px', background: o.steps }));
  const kk = kicker ? el('div', 'mono abs', s.root, kicker) : null; if (kk) css(kk, { left: left + 'px', top: top - 50 + 'px', fontSize: '15px', letterSpacing: '.3em' });
  const nm = numeral(s.root, num, cap, { left: left + 'px', top: top + 'px' });
  const tx = text ? lines(s.root, arr(text), 'tc', { left: left + 4 + 'px', top: textTop + 'px', fontSize: '30px', lineHeight: '1.8' }) : null;
  const items = [];
  const it = content.items || [];
  if (content.type === 'chips') {
    const { x = 690, y = 250, w = 138, gap = 22, h = 440 } = content;
    it.forEach(([n, hex], i) => { const d = el('div', 'chipc', s.root, `<div class="sw" style="height:${h}px;background:${hex}${content.outline && content.outline.includes(n) ? ';box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)' : ''}"></div><div class="nm">${n.replace(' ', '<br>')}</div><div class="hx">${hex}</div>`); css(d, { left: x + i * (w + gap) + 'px', top: y + 'px', width: w + 'px' }); items.push({ d, kind: 'chip' }); });
  } else if (content.type === 'cards') {
    const { x = 700, y = 230, w = 340, h = 192, cols = 3, gx = 34, gy = 74 } = content;
    it.forEach(([clip, cx, cy, z, lab, off], i) => {
      const X = x + (i % cols) * (w + gx), Y = y + Math.floor(i / cols) * (h + gy);
      const c = el('div', 'card', s.root); css(c, { left: X + 'px', top: Y + 'px', width: w + 'px', height: h + 'px' });
      const v = new View(c, w, h, { seq: clip, start: from, offset: off || 0 }); const l = el('div', 'clab', s.root, lab); css(l, { left: X + 'px', top: Y + h + 16 + 'px' });
      items.push({ d: c, l, v, cx, cy, z, kind: 'card' });
    });
  } else if (content.type === 'specimens') {
    const { x = 760, y = 210, cols = 4, cw = 250, rh = 300 } = content; const rows = Math.ceil(it.length / cols);
    it.forEach(([still, lab], i) => { const r = Math.floor(i / cols), inRow = r < rows - 1 ? cols : it.length - cols * (rows - 1), c = i % cols + (cols - inRow) / 2;
      const d = el('div', 'spec', s.root, `<div class="sp"><img src="${STILL(still)}"></div><span>${lab}</span>`); css(d, { left: x + c * cw + 'px', top: y + r * rh + 'px', width: '200px' }); items.push({ d, kind: 'spec' }); });
  }
  const every = content.every ?? (content.type === 'cards' ? .5 : .375), start = content.start ?? (content.type === 'cards' ? .5 : 1);
  s.update = t => {
    if (rg) drawRings(rg, t, from);
    if (steps) { steps.style.opacity = P(t, from, from + .4); [...steps.children].forEach((b, i) => { const t0 = from + i * .1; b.style.transform = `translateY(${(1 - E.outExpo(P(t, t0, t0 + .6))) * 140}px)`; }); }
    if (kk) kk.style.opacity = P(t, from, from + .3);
    showL(nm, t, [from], { dur: .8 }); nm.lastChild.style.opacity = P(t, from + B / 2, from + B);
    items.forEach((q, i) => {
      const t0 = from + (start + i * every) * B;
      if (q.kind === 'chip') { const k = E.outExpo(P(t, t0, t0 + .5)); q.d.firstChild.style.transform = `scaleY(${k})`; q.d.children[1].style.opacity = q.d.children[2].style.opacity = P(t, t0 + .15, t0 + .45); }
      if (q.kind === 'card') { const k = E.outCubic(P(t, t0, t0 + .45)); q.d.style.opacity = q.l.style.opacity = k; q.d.style.transform = `translateY(${(1 - k) * 12}px)`; if (t >= t0) q.v.update(t, q.cx, q.cy, q.z); }
      if (q.kind === 'spec') { const k = E.outExpo(P(t, t0, t0 + .4)); q.d.style.opacity = t >= t0 ? 1 : 0; q.d.firstChild.style.transform = `scale(${lerp(.86, 1, k)})`; }
    });
    if (tx) { const ta = o.textAt ?? from + 2 * B; showL(tx, t, [ta, ta + B / 2], { dur: .9 }); }
  };
  return s;
}

/* TokenSquares — a row of colour tokens as big swatches (pixel corners optional) and a spacing scale. */
function TokenSquares(o) {
  const { from, to, title, items, scale, scaleLabel, bg = '#fff', x = 330, top = 290, size = 220, gap = 40, pixel = true } = o;
  const s = S(from, to, bg, metaFor(o)); const B = beatLen(from);
  const sq = items.map(([n, hex], i) => { const d = el('div', 'chipc', s.root, `<div class="sw${pixel ? ' px' : ''}" style="height:${size}px;background:${hex}"></div><div class="nm">${n}</div><div class="hx">${hex}</div>`); css(d, { left: x + i * (size + gap) + 'px', top: top + 'px', width: size + 'px' }); return d; });
  let bars = [], lab = null;
  if (scale) {
    const row = el('div', 'abs', s.root); css(row, { left: x + 'px', top: top + size + 190 + 'px', height: Math.max(...scale) + 'px', display: 'flex', alignItems: 'flex-end', gap: '22px' });
    bars = scale.map(v => el('div', '', row, `<div style="width:${v}px;height:${v}px;background:#111"></div>`));
    lab = el('div', 'mono abs', s.root, scaleLabel || ''); css(lab, { left: x + 'px', top: top + size + 212 + Math.max(...scale) + 'px', fontSize: '14px', color: 'var(--mute)' });
  }
  const tt = title ? lines(s.root, [title], 'tc', { left: x + 'px', top: top - 120 + 'px', fontSize: '30px' }) : null;
  s.update = t => {
    sq.forEach((d, i) => { const t0 = from + i * B / 2; d.firstChild.style.opacity = t >= t0 ? 1 : 0; d.firstChild.style.transform = `scale(${t >= t0 ? lerp(.9, 1, E.outExpo(P(t, t0, t0 + .3))) : 0})`; d.children[1].style.opacity = d.children[2].style.opacity = P(t, t0 + .1, t0 + .35); });
    bars.forEach((b, i) => { b.style.opacity = t >= from + (2.5 + i * .17) * B ? 1 : 0; }); if (lab) lab.style.opacity = P(t, from + 3 * B, from + 3.4 * B);
    if (tt) showL(tt, t, [from + .05], { dur: .8 });
  };
  return s;
}

/* Closeups — extreme close-ups, cut one after another; a crop so tight the component becomes texture.
   shots: [{ clip | still, fw (still width), cx, cy, cy2, z, z2, oy, bg, offset, path }] share the scene evenly. */
function Closeups(o) {
  const { from, to, shots, text, textAt, textLeft = 154, textTop = 900 } = o;
  const n = shots.length, span = (to - from) / n, idx = t => clamp(Math.floor((t - from) / span), 0, n - 1);
  const s = S(from, to, shots[0].bg || PAPER, Object.assign(metaFor(o, 'x'), { br: o.path ?? (t => { const q = shots[idx(t)]; return q.path ?? label(q.clip || q.still); }), dark: o.dark ?? (t => !!shots[idx(t)].dark) }));
  const roots = shots.map((q, i) => { const r = el('div', 'fill', s.root); r.style.background = q.bg || (q.clip ? bgOf(q.clip) : PAPER); const v = new View(r, 1920, 1080, q.clip ? { seq: q.clip, start: from + i * span, offset: q.offset || 0 } : { still: q.still, fw: q.fw, bg: q.bg }); return { r, v }; });
  const tx = text ? lines(s.root, arr(text), 'tc', { left: textLeft + 'px', top: textTop + 'px', fontSize: '30px' }) : null;
  s.update = t => {
    const k = idx(t); roots.forEach((q, i) => q.r.style.display = i === k ? 'block' : 'none');
    const q = shots[k], a = from + k * span, b = a + span;
    roots[k].v.update(t, q.cx, tw(t, a, b, q.cy, q.cy2 ?? q.cy, E.lin), tw(t, a, b, q.z, q.z2 ?? q.z * 1.06, E.lin), 0, q.oy || 0);
    if (tx) showL(tx, t, [textAt ?? from + .1], { dur: .8 });
  };
  return s;
}

/* TitleCard — one wide-tracked word, a hairline, one line of Chinese, one tiny mono line. */
function TitleCard(o) {
  const { from, to, word, sub, small, size = 124, spacing = .34, bg = PAPER } = o;
  const s = S(from, to, bg, metaFor(o)); const B = beatLen(from);
  const en = lines(s.root, [word], 'en', { left: 0, right: 0, top: '420px', textAlign: 'center', fontSize: size + 'px', letterSpacing: spacing + 'em', paddingLeft: spacing + 'em' });
  const hr = el('div', 'hair', s.root); css(hr, { left: '880px', top: '600px', width: '160px' });
  const tc = sub ? lines(s.root, [sub], 'tc', { left: 0, right: 0, top: '640px', textAlign: 'center', fontSize: '30px', letterSpacing: '.3em', paddingLeft: '.3em' }) : null;
  const sm = small ? el('div', 'mono abs', s.root, small) : null; if (sm) css(sm, { left: 0, right: 0, top: '712px', textAlign: 'center', fontSize: '14px', color: 'var(--mute)' });
  s.update = t => { showL(en, t, [from], { dur: .9 }); hr.style.transform = `scaleX(${E.outExpo(P(t, from + B, from + 2 * B))})`; if (tc) showL(tc, t, [from + 1.5 * B], { dur: .8 }); if (sm) sm.style.opacity = P(t, from + 2.5 * B, from + 3 * B); };
  return s;
}

/* Pullback — start inside the component (full-bleed close-up), pull back to the device at `at`.
   close: { cx, cy, z } effective zoom of the close-up; open: { cx, cy, z } camera inside the device. */
function Pullback(o) {
  const { from, to, clip, offset = 0, at, close, open, caps, capsAt, size = 128, text, textAt, bg = '#fff' } = o;
  const d = Object.assign({ w: 1100, h: 619, x: 1290, y: 560, scale: 2.25 }, o.dev);
  const s = S(from, to, bg, Object.assign(metaFor(o, clip), { dark: o.dark ?? (t => t < at) }));
  const dv = device(s.root, d.w, d.h, { seq: clip, start: from, offset, cursor: o.cursor !== false, csize: o.csize || 1.8 });
  const en = caps ? lines(s.root, caps, 'en', { left: '130px', top: '300px', fontSize: size + 'px', lineHeight: '1.1' }) : null;
  const tx = text ? lines(s.root, arr(text), 'tc', { left: '136px', top: '640px', fontSize: '28px', lineHeight: '1.9' }) : null;
  const B = beatLen(at);
  s.update = t => {
    const k = E.inOutQuint(P(t, at - .2, at + .8));
    place(dv, lerp(960, d.x, k), lerp(540, d.y, k), 0, lerpLog(d.scale, 1, k));
    dv.v.update(t, lerp(close.cx, open.cx, k), lerp(close.cy, open.cy, k), lerpLog(close.z / d.scale, open.z, k));
    if (en) showL(en, t, capsAt ?? caps.map((_, i) => at + (.5 + i) * B));
    if (tx) { const ta = textAt ?? at + 2.5 * B; showL(tx, t, [ta, ta + B / 2], { dur: .9 }); }
  };
  return s;
}

/* FullBleed — the captured screen fills the frame; a slow push. Optional title / line / keycaps. */
function FullBleed(o) {
  const { from, to, clip, offset = 0, cx = 960, cy = 540, z0 = 1, z1 = 1.08, ease = 'lin', bg, cursor, csize = 1.4, light = true, keys, title, titleTop = 200, text, textTop = 820, ink = '#fff' } = o;
  const s = S(from, to, bg || bgOf(clip), metaFor(o, clip)); const B = beatLen(from);
  const v = new View(s.root, 1920, 1080, { seq: clip, start: from, offset, cursor, csize, light });
  const en = title ? lines(s.root, [title], 'en', { left: 0, right: 0, top: titleTop + 'px', textAlign: 'center', fontSize: '92px', letterSpacing: '.42em', paddingLeft: '.42em', color: ink }) : null;
  const tx = text ? lines(s.root, [text], 'tc', { left: 0, right: 0, top: textTop + 'px', textAlign: 'center', fontSize: '30px', color: ink }) : null;
  let key = null, kev = [];
  if (keys) { key = el('div', 'keycap', s.root); css(key, { right: '120px', bottom: '130px' }); kev = ((M.cur[clip] || {}).events || []).filter(e => e.type === 'key'); }
  s.update = t => {
    v.update(t, cx, cy, tw(t, from, to, z0, z1, E[ease]));
    if (en) showL(en, t, [from], { dur: .8 }); if (tx) showL(tx, t, [from + B], { dur: .9 });
    if (key) { const ct = v.seq.ct(t); const ks = kev.filter(e => e.t <= ct).pop(); if (ks && ct - ks.t < .5) { const k = (ct - ks.t) / .5; key.textContent = { ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', Enter: '⏎' }[ks.k] || ks.k; css(key, { opacity: k < .7 ? 1 : (1 - k) / .3, transform: `translateY(${k < .12 ? 5 : 0}px)` }); } else key.style.opacity = 0; }
  };
  return s;
}

/* Split — two (or more) panels on paper, each a framed live clip; each arrives on its own beat. */
function Split(o) {
  const { from, to, panels, text, textAt, textTop = 850, bg = PAPER } = o; const B = beatLen(from);
  const P2 = panels.map((p, i) => Object.assign({ at: from + i * B }, p));
  const s = S(from, to, bg, Object.assign(metaFor(o, panels[0].clip), { br: o.path ?? (t => { const q = P2.filter(p => p.at <= t).pop() || P2[0]; return q.path ?? label(q.clip); }) }));
  const roots = P2.map(p => { const c = el('div', 'card', s.root); css(c, { left: p.x + 'px', top: p.y + 'px', width: p.w + 'px', height: p.h + 'px' }); const v = new View(c, p.w, p.h, { seq: p.clip, start: from, offset: p.offset || 0, cursor: p.cursor, csize: p.csize || 1.5, light: p.light }); return { c, v }; });
  const tx = text ? lines(s.root, [text], 'tc', { left: 0, right: 0, top: textTop + 'px', textAlign: 'center', fontSize: '30px' }) : null;
  s.update = t => {
    P2.forEach((p, i) => { const k = E.outCubic(P(t, p.at, p.at + .45)); roots[i].c.style.opacity = k; roots[i].c.style.transform = `translateY(${(1 - k) * 18}px)`; roots[i].v.update(t, p.cx, p.cy, tw(t, from, to, p.z, p.z2 ?? p.z, E.lin)); });
    if (tx) showL(tx, t, [textAt ?? from + 1.5 * B], { dur: .9 });
  };
  return s;
}

/* Assemble — a page rebuilt from its parts. image: a 2x still of the page; boxes: [{x, y, w, h}] in 1920×1080
   page coordinates, panels first (o.panels of them), then the parts in the order they should land. */
function Assemble(o) {
  const { from, to, image, boxes, panels = 2, scale = .56, cy = 520, pageBg = '#1f1f1f', title, text, textTop = 880, bg = PAPER } = o;
  const s = S(from, to, bg, metaFor(o, o.clip || 'x')); const B = beatLen(from);
  const PX = 960 - 960 * scale, PY = cy - 540 * scale, IMG = STILL(image);
  const page = el('div', 'page', s.root); css(page, { background: pageBg, transform: `translate(${PX}px,${PY}px) scale(${scale})` });
  const r = rng(7), land = (to - from) * .7;
  const pieces = boxes.map((b, i) => {
    const d = el('div', 'piece', page); css(d, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', backgroundImage: `url(${IMG})`, backgroundPosition: `${-b.x}px ${-b.y}px` });
    const ang = r() * Math.PI * 2, dist = i < panels ? 60 : 140 + r() * 120;
    return { d, dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist, t0: from + (i < panels ? i * .12 : .3 + (i - panels) * ((land - .3) / Math.max(1, boxes.length - panels))) };
  });
  const en = title ? lines(s.root, [title], 'en', { left: PX + 'px', top: '120px', fontSize: '56px', letterSpacing: '.24em' }) : null;
  const tx = text ? lines(s.root, [text], 'tc', { left: 0, right: 0, top: textTop + 'px', textAlign: 'center', fontSize: '30px' }) : null;
  s.update = t => {
    page.style.opacity = E.outCubic(P(t, from, from + .3));
    pieces.forEach(p => { const k = E.outExpo(P(t, p.t0, p.t0 + .55)); p.d.style.opacity = P(t, p.t0, p.t0 + .15); p.d.style.transform = `translate(${(1 - k) * p.dx}px,${(1 - k) * p.dy}px) scale(${lerp(.9, 1, k)})`; });
    if (en) showL(en, t, [from], { dur: .7 }); if (tx) showL(tx, t, [from + B], { dur: .9 });
  };
  return s;
}

/* Pebbles — a collage of the most playful examples in soft egg-shaped masks, arriving one by one and drifting up.
   items: [{ clip, cx, cy, z, x, y, w, h, offset, round }] (keep white-on-white clips off a white background). */
function Pebbles(o) {
  const { from, to, items, bg = PAPER, every = .4 } = o; const B = beatLen(from);
  const R = ['50% 50% 46% 54% / 58% 56% 44% 42%', '46% 54% 52% 48% / 50% 44% 56% 50%', '54% 46% 50% 50% / 44% 52% 48% 56%'];
  const s = S(from, to, bg, metaFor(o, 'x'));
  const peb = items.map((q, i) => { const c = el('div', 'abs', s.root); css(c, { left: q.x + 'px', top: q.y + 'px', width: q.w + 'px', height: q.h + 'px', borderRadius: q.round ? '50%' : R[i % 3], overflow: 'hidden' }); const v = new View(c, q.w, q.h, { seq: q.clip, start: from, offset: q.offset || 0 }); return { c, v, q }; });
  s.update = t => peb.forEach((p, i) => {
    const t0 = from + i * every * B, k = E.outExpo(P(t, t0, t0 + .7));
    p.c.style.opacity = P(t, t0, t0 + .2); p.c.style.transform = `translateY(${(1 - k) * 30 - (t - from) * 12}px) scale(${lerp(.9, 1, k)})`;
    if (t >= t0) p.v.update(t, p.q.cx, p.q.cy, p.q.z);
  });
  return s;
}

/* Drop — the high-energy section: a cut every `every` beats, alternating component close-ups and
   full-colour word cards (a Storybook verb + one line of Chinese). shots: [{clip, cx, cy, z, offset, dark, path} | {word, sub, bg, fg}] */
function Drop(o) {
  const { fromBar, bars = 4, every = 2, shots } = o;
  const s = S(bar(fromBar), bar(fromBar + bars), '#fff', {});
  const words = shots.filter(q => q.word).length; let wi = 0;
  const D = shots.map((q, k) => {
    const t0 = bt(fromBar, k * every), t1 = bt(fromBar, (k + 1) * every), root = el('div', 'fill', s.root); root.style.display = 'none'; SUBS.push(root);
    if (!q.word) { const v = new View(root, 1920, 1080, { seq: q.clip, start: t0, offset: q.offset || 0 }); return { t0, root, dark: q.dark, br: q.path ?? label(q.clip), update: t => v.update(t, q.cx, q.cy, q.z * (1 + .05 * P(t, t0, t1))) }; }
    wi++; root.style.background = q.bg; const fg = q.fg || '#fff';
    css(el('div', 'mono abs', root, `${String(wi).padStart(2, '0')} / ${String(words).padStart(2, '0')}`), { left: '64px', top: '52px', fontSize: '15px', color: fg });
    const big = el('div', 'en abs', root, q.word); css(big, { left: 0, right: 0, top: '400px', textAlign: 'center', fontSize: (q.size || 200) + 'px', letterSpacing: '.18em', paddingLeft: '.18em', color: fg });
    const sub = el('div', 'tc abs', root, q.sub || ''); css(sub, { left: 0, right: 0, top: '660px', textAlign: 'center', fontSize: '30px', letterSpacing: '.36em', paddingLeft: '.36em', color: fg });
    return { t0, root, word: true, update: t => { big.style.transform = `scale(${lerp(1.06, 1, E.outExpo(P(t, t0, t0 + .45)))})`; sub.style.opacity = P(t, t0 + .08, t0 + .3); } };
  });
  const cur = t => D[clamp(lastIdx(D, t, 't0'), 0, D.length - 1)];
  s.meta = { dark: t => cur(t).dark, br: t => cur(t).word ? '' : cur(t).br, bl: t => cur(t).word ? '' : (o.disc ?? CFG.disclaimer) };
  s.update = t => { const c = cur(t); D.forEach(d => d.root.style.display = d === c ? 'block' : 'none'); c.update(t); };
  return s;
}

/* EndCard — caps + devices, then at `swapAt` the caps leave and the closing line, title and URLs arrive
   while the devices ease into their end position. devices: [{ clip, w, h, offset, from: [x, y], to: [x, y], end: [dx, dy], rot, delay }] */
function EndCard(o) {
  const { from, to, swapAt, caps, capsSub, closing, small, urls = [], bg = PAPER } = o; const B = beatLen(from);
  const s = S(from, to, bg, { bl: t => t < swapAt ? (o.disc ?? CFG.disclaimer) : '' });
  const devs = (o.devices || []).map(d => Object.assign({ w: 1100, h: 619, offset: 3, rot: -14, delay: 0, end: [40, -40], endScale: .94 }, d)).map(d => ({ d, dv: device(s.root, d.w, d.h, { seq: d.clip, start: from, offset: d.offset }) }));
  const en = caps ? lines(s.root, caps, 'en', { left: '140px', top: '230px', fontSize: '128px', lineHeight: '1.12' }) : null;
  const cs = capsSub ? lines(s.root, [capsSub], 'tc', { left: '146px', top: '760px', fontSize: '28px' }) : null;
  const sm = small ? el('div', 'mono abs', s.root, small) : null; if (sm) css(sm, { left: '146px', top: '200px', fontSize: '15px' });
  const cl = lines(s.root, arr(closing), 'tc', { left: '140px', top: '300px', fontSize: '66px', letterSpacing: '.1em', lineHeight: '1.5', fontWeight: 500 });
  const u = el('div', 'abs', s.root, urls.map(([txt, c], i) => `<div class="mono" style="font-size:22px;display:flex;align-items:center;gap:16px;margin-top:${i ? 20 : 0}px"><i style="width:14px;height:14px;background:${c};display:inline-block"></i>${txt}</div>`).join(''));
  css(u, { left: '146px', top: '620px' });
  s.update = t => {
    const ke = E.inOutCubic(P(t, swapAt - .3, swapAt + .9)), dr = (t - from) * 8;
    devs.forEach(({ d, dv }) => { const k = E.outExpo(P(t, from - .05 + d.delay, from + 1.2 + d.delay)); place(dv, lerp(d.from[0], d.to[0], k) + d.end[0] * ke - dr, lerp(d.from[1], d.to[1], k) + d.end[1] * ke, d.rot, lerp(1, d.endScale, ke)); dv.v.update(t, 960, 540, d.w / 1920); });
    if (en) showL(en, t, caps.map((_, i) => from + i * B), { out: swapAt - .45 }); if (cs) showL(cs, t, [from + 4 * B], { dur: .9, out: swapAt - .35 });
    if (sm) fadeE(sm, t, swapAt + .2, { dur: .8, dy: 0 }); showL(cl, t, [swapAt + .1, swapAt + B], { dur: 1 }); fadeE(u, t, swapAt + 2.5 * B, { dur: .9, dy: 8 });
  };
  return s;
}
