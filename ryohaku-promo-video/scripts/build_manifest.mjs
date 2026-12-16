#!/usr/bin/env node
// ryohaku-promo-video · build the manifest the time-driven page reads
//   node build_manifest.mjs            (from the working folder)
// Reads  video/seq/*/ (frame counts) · clips/*.json (cursor events) · clips/*.boxes.json · clips/labels.json
//        video/clipinfo.json (page colour + component box) · music/beats.json (bars)
// Writes video/manifest.js  →  window.MANIFEST = { fps, seq, cur, bars, beatsPerBar, sections, duration, info, labels, boxes }
import fs from 'fs';

const read = (f, d) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d;
if (!fs.existsSync('music/beats.json')) { console.error('music/beats.json missing: run analyze_music.py first'); process.exit(1); }

const seq = {};
if (fs.existsSync('video/seq')) for (const d of fs.readdirSync('video/seq')) {
  const dir = `video/seq/${d}`; if (!fs.statSync(dir).isDirectory()) continue;
  seq[d] = fs.readdirSync(dir).filter(f => f.endsWith('.jpg')).length;
}
const cur = {}, boxes = {};
if (fs.existsSync('clips')) for (const f of fs.readdirSync('clips')) {
  if (f.endsWith('.boxes.json')) { boxes[f.replace('.boxes.json', '')] = read(`clips/${f}`); continue; }
  if (!f.endsWith('.json') || f === 'labels.json') continue;
  const j = read(`clips/${f}`); if (!j || !j.events) continue;
  const r = (v, n) => v == null ? undefined : +v.toFixed(n);
  j.events = j.events.map(e => ({ ...e, t: r(e.t, 3), x: r(e.x, 1), y: r(e.y, 1) }));
  cur[f.replace('.json', '')] = j;
}
const music = read('music/beats.json');
const info = read('video/clipinfo.json', {});
const labels = read('clips/labels.json', {});
const M = { fps: 30, seq, cur, bars: music.bars, beatsPerBar: music.beatsPerBar || 4, sections: music.sections || [], duration: music.duration, bpm: music.bpm, info, labels, boxes };
fs.writeFileSync('video/manifest.js', 'window.MANIFEST=' + JSON.stringify(M) + ';\n');

const noInfo = Object.keys(seq).filter(k => !info[k]);
console.log(`video/manifest.js: ${Object.keys(seq).length} clips, ${Object.keys(cur).length} with cursor, ${Object.keys(boxes).length} box sets, ${M.bars.length} bars (${music.bpm} BPM), ${Object.keys(labels).length} labels`);
console.log('sections:', (M.sections || []).map(s => `bar ${s.bar} @ ${(+s.start).toFixed(2)}s`).join(' · ') || '(none)');
if (noInfo.length) console.log('no clip info yet (run clip_info.py):', noInfo.join(', '));
