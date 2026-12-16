#!/usr/bin/env node
// ryohaku-promo-video · render the time-driven page frame by frame
//   node render.mjs frames 3.2,9.9,17.5          preview stills → shots/preview/f_<t>.jpg
//   node render.mjs check                         load the page, print ready info and every page error, render nothing
//   node render.mjs video --music music.mp3 [--from 0] [--to <duration>] [--out out/video.mp4] [--afade 1] [--fps 30]
// Run from the working folder (it serves this folder itself, so video/index.html can reach ../stills/).
import http from 'http'; import fs from 'fs'; import path from 'path'; import { spawn, execFileSync } from 'child_process';
import { launch } from './rec.mjs';

const argv = process.argv.slice(2); const mode = argv[0];
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
if (!['frames', 'check', 'video'].includes(mode)) { console.error('usage: render.mjs frames t1,t2,… | check | video --music file [--from s] [--to s] [--out file]'); process.exit(1); }
const ROOT = process.cwd(), PAGE = opt('page', 'video/index.html');
if (!fs.existsSync(PAGE)) { console.error(`${PAGE} not found: run from the working folder`); process.exit(1); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.stat(p, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'max-age=3600' });
    fs.createReadStream(p).pipe(res);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/${PAGE}`;

const fps = +opt('fps', 30);
const browser = await launch(['--font-render-hinting=none']);
const page = await browser.newPage(); const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('PAGE ERROR', e.message); });
page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE', m.text()); } });
page.on('requestfailed', r => console.log('MISSING', r.url().replace(url.replace(PAGE, ''), '')));
page.on('response', r => { if (r.status() >= 400) console.log('MISSING', r.status(), r.url().replace(url.replace(PAGE, ''), '')); });
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'load', timeout: 180000 });
const info = await page.evaluate(() => window.ready);
console.log('ready', JSON.stringify(info));
const probe = f => { try { return +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim(); } catch { return Infinity; } };
// default end: the page's last scene, but never past the music
const end = +(opt('to') || Math.min((info && info.end) || 60, opt('music') ? probe(opt('music')) : Infinity));
const t0 = Date.now();

if (mode === 'check') {
  console.log(errors.length ? `${errors.length} error(s)` : 'no page errors');
} else if (mode === 'frames') {
  const dir = opt('dir', 'shots/preview'); fs.mkdirSync(dir, { recursive: true });
  for (const t of argv[1].split(',').map(Number)) {
    await page.evaluate(t => window.renderFrame(t), t);
    await page.screenshot({ path: `${dir}/f_${t.toFixed(2)}.jpg`, type: 'jpeg', quality: 85 });
  }
  console.log(`frames → ${dir}/`);
} else {
  const music = opt('music'); if (!music || !fs.existsSync(music)) { console.error('--music <file> is required (and must exist)'); process.exit(1); }
  const from = +opt('from', 0), out = opt('out', 'out/video.mp4'), afade = +opt('afade', 1);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const len = end - from;
  const af = afade > 0 ? ['-af', `afade=t=out:st=${Math.max(0, len - afade).toFixed(3)}:d=${afade}`] : [];
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-ss', String(from), '-i', music, ...af, '-map', '0:v', '-map', '1:a:0',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '256k', '-t', len.toFixed(3), out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const N = Math.round(len * fps);
  for (let i = 0; i < N; i++) {
    const t = from + i / fps;
    await page.evaluate(t => window.renderFrame(t), t);
    const buf = await page.screenshot({ type: 'jpeg', quality: 93, optimizeForSpeed: true });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`frame ${i}/${N}  t=${t.toFixed(2)}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end(); const code = await new Promise(r => ff.on('close', r));
  console.log(code === 0 ? `video → ${out}  (${((Date.now() - t0) / 1000).toFixed(0)}s)` : `ffmpeg exited ${code}`);
  if (errors.length) console.log(`${errors.length} page error(s) during render — check them`);
}
await browser.close(); server.close();
