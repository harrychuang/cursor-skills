#!/usr/bin/env node
// ryohaku-promo-video · capture
//   node capture.mjs shots.mjs                 record every clip, still and box set in shots.mjs
//   node capture.mjs shots.mjs --clips jp-     only clips whose name starts with "jp-"  (--stills, --boxes likewise)
//   node capture.mjs --index https://host      print every story id with its title (to plan what to film)
// Run from the working folder. Writes clips/, stills/, video/seq/ and clips/labels.json (real story paths for the corner text).
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
import { launch, record, sleep, iframe, manager, storyId } from './rec.mjs';

const argv = process.argv.slice(2);
const indexCache = {};
async function storyIndex(origin) {
  if (origin in indexCache) return indexCache[origin];
  for (const f of ['index.json', 'stories.json']) {
    try { const r = await fetch(`${origin}/${f}`); if (r.ok) { const j = await r.json(); return (indexCache[origin] = j.entries || j.stories || {}); } } catch {}
  }
  return (indexCache[origin] = {});
}
async function labelFor(entry) {
  if (entry.label) return entry.label;
  if (!entry.url) return '';
  const id = storyId(entry.url); if (!id) return '';
  const e = (await storyIndex(new URL(entry.url).origin))[id];
  return e ? `${e.title.split('/').map(s => s.trim()).join(' / ')} — ${e.name}` : id;
}

if (argv[0] === '--index') {
  const host = argv[1].replace(/\/$/, ''); const ents = Object.values(await storyIndex(host));
  if (!ents.length) { console.error('no index.json / stories.json at ' + host); process.exit(1); }
  for (const e of ents) console.log(`${(e.type || 'story').padEnd(5)} ${e.id.padEnd(70)} ${e.title} — ${e.name}`);
  console.error(`${ents.length} entries (${ents.filter(e => e.type !== 'docs').length} stories)`);
  process.exit(0);
}

const cfgPath = argv.find(a => !a.startsWith('--'));
if (!cfgPath) { console.error('usage: node capture.mjs shots.mjs [--clips|--stills|--boxes] [name-prefix ...]'); process.exit(1); }
const mod = await import(pathToFileURL(path.resolve(cfgPath)).href);
const cfg = typeof mod.default === 'function' ? mod.default({ iframe, manager, sleep }) : mod.default;
const kinds = ['clips', 'stills', 'boxes'].filter(k => argv.includes('--' + k)); const want = kinds.length ? kinds : ['clips', 'stills', 'boxes'];
const prefixes = argv.filter(a => !a.startsWith('--') && a !== cfgPath);
const pick = list => (list || []).filter(c => !prefixes.length || prefixes.some(p => c.name.startsWith(p)));

for (const d of ['clips', 'stills', 'video/seq']) fs.mkdirSync(d, { recursive: true });
const labelsFile = 'clips/labels.json';
const labels = fs.existsSync(labelsFile) ? JSON.parse(fs.readFileSync(labelsFile)) : {};
const browser = await launch();
const failed = [];

if (want.includes('clips')) for (const c of pick(cfg.clips)) {
  try { if (await record(browser, c)) labels[c.name] = await labelFor(c); else failed.push(c.name); }
  catch (e) { console.log('  FAIL', c.name, e.message); failed.push(c.name); }
}

// stills: a clean picture of one story. crop: true also writes stills/crop-<name>.png cut to the component itself.
async function still(s) {
  const p = await browser.newPage(); const dpr = s.dpr ?? 2;
  await p.setViewport({ width: s.w || 1280, height: s.h || 720, deviceScaleFactor: dpr });
  await p.goto(s.url, { waitUntil: 'load', timeout: 60000 }); if (s.prep) await s.prep(p); await sleep(s.settle ?? 2500);
  await p.screenshot({ path: `stills/${s.name}.png`, fullPage: !!s.full });
  if (s.crop !== false && !s.full) {
    // union of visible boxes inside the story root; wrappers ≥ 90% of the viewport width are layout, not component
    const box = await p.evaluate(() => {
      const root = document.querySelector('#storybook-root') || document.querySelector('#root') || document.body;
      const W = innerWidth, H = innerHeight; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const e of root.querySelectorAll('*')) {
        const st = getComputedStyle(e); if (st.visibility === 'hidden' || st.display === 'none' || +st.opacity === 0) continue;
        const visible = e.tagName === 'CANVAS' || e.tagName === 'IMG' || e.tagName === 'svg' || st.backgroundColor !== 'rgba(0, 0, 0, 0)' || st.borderTopWidth !== '0px' || [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
        if (!visible) continue;
        const b = e.getBoundingClientRect(); if (b.width < 2 || b.height < 2) continue;
        if (b.width >= W * .9 && e.children.length) continue;
        x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom);
      }
      if (x1 <= x0) return null; const pad = 20;
      const x = Math.max(0, x0 - pad), y = Math.max(0, y0 - pad);
      return { x, y, width: Math.min(W, x1 + pad) - x, height: Math.min(Math.max(H, document.documentElement.scrollHeight), y1 + pad) - y };
    });
    if (box && box.width > 10 && box.height > 10) await p.screenshot({ path: `stills/crop-${s.name}.png`, clip: box });
    else console.log('  (no crop for', s.name + ')');
  }
  await p.close();
}
if (want.includes('stills')) for (const s of pick(cfg.stills)) {
  try { await still(s); labels[s.name] = labels['crop-' + s.name] = await labelFor(s); console.log('  still', s.name); }
  catch (e) { console.log('  FAIL', s.name, e.message); failed.push(s.name); }
}

// boxes: a high-res still of a composed page plus the boxes of its parts (elements whose class starts with prefix),
// for the Assemble pattern that flies the parts in. Writes stills/<name>.png and clips/<name>.boxes.json.
if (want.includes('boxes')) for (const b of pick(cfg.boxes)) {
  try {
    const p = await browser.newPage(); await p.setViewport({ width: 1920, height: 1080, deviceScaleFactor: b.dpr ?? 2 });
    await p.goto(b.url, { waitUntil: 'load', timeout: 60000 }); if (b.prep) await b.prep(p); await sleep(b.settle ?? 3500);
    await p.screenshot({ path: `stills/${b.name}.png` });
    const boxes = await p.evaluate(prefix => {
      const out = []; const depth = e => { let d = 0; while (e.parentElement) { d++; e = e.parentElement; } return d; };
      for (const e of document.querySelectorAll(`[class*="${prefix}"]`)) {
        const c = [...e.classList].find(k => k.startsWith(prefix)); if (!c) continue; const r = e.getBoundingClientRect();
        if (r.width < 4 || r.height < 4 || r.right < 0 || r.bottom < 0 || r.x > innerWidth || r.y > innerHeight) continue;
        out.push({ c, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), depth: depth(e) });
      }
      return out;
    }, b.prefix);
    fs.writeFileSync(`clips/${b.name}.boxes.json`, JSON.stringify(boxes, null, 1)); labels[b.name] = await labelFor(b);
    console.log(`  boxes ${b.name}: ${boxes.length} parts (${[...new Set(boxes.map(x => x.c))].slice(0, 12).join(', ')}…)`);
    await p.close();
  } catch (e) { console.log('  FAIL', b.name, e.message); failed.push(b.name); }
}

fs.writeFileSync(labelsFile, JSON.stringify(labels, null, 1));
await browser.close();
if (failed.length) { console.log('failed:', failed.join(', ')); process.exitCode = 1; }
else console.log('done. next: python3 <skill>/scripts/clip_info.py  then  node <skill>/scripts/build_manifest.mjs');
