// ryohaku-promo-video · recording library (imported by capture.mjs and render.mjs)
// Resolves puppeteer-core from the working folder (npm i puppeteer-core there), so the skill folder needs no node_modules.
import fs from 'fs'; import path from 'path'; import os from 'os';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';

export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function loadPuppeteer() {
  const req = createRequire(path.join(process.cwd(), 'package.json'));
  try { return req('puppeteer-core'); } catch {
    try { return req('puppeteer'); } catch {
      console.error('puppeteer-core is not installed in ' + process.cwd() + '\n  run: npm i puppeteer-core');
      process.exit(1);
    }
  }
}

// The headless shell is the reliable one. Full Chrome with headless:'new' has hung on screencast here.
export function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const home = os.homedir();
  const roots = [
    [path.join(home, 'Library/Caches/ms-playwright'), /^chromium_headless_shell-/, ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-mac/headless_shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell']],
    [path.join(home, '.cache/ms-playwright'), /^chromium_headless_shell-/, ['chrome-linux/headless_shell', 'chrome-headless-shell-linux64/chrome-headless-shell']],
    [path.join(home, '.cache/puppeteer/chrome-headless-shell'), /./, ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell']],
  ];
  for (const [root, re, rels] of roots) {
    if (!fs.existsSync(root)) continue;
    const dirs = fs.readdirSync(root).filter(d => re.test(d)).sort().reverse();
    for (const d of dirs) for (const r of rels) { const p = path.join(root, d, r); if (fs.existsSync(p)) return p; }
  }
  console.error('No headless Chromium found. Install one of:\n  npx playwright install chromium-headless-shell\n  npx @puppeteer/browsers install chrome-headless-shell@stable\nor set CHROME_PATH.');
  process.exit(1);
}

export async function launch(extra = []) {
  const puppeteer = loadPuppeteer();
  return puppeteer.launch({ executablePath: findChrome(), headless: true,
    args: ['--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', '--force-color-profile=srgb', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', ...extra] });
}

// Cursor helper handed to a clip's actions(page, m). Every move, click, drag and key is logged with its time
// since recording began, so the video can draw its own cursor, click ripple and key caps on top of the frames.
export function cursor() {
  const ev = []; let pos = { x: -50, y: -50 }, t0 = 0;
  const T = () => (Date.now() - t0) / 1000;
  const m = {
    ev, setT0: t => { t0 = t; },
    at: async sec => { const w = sec * 1000 - (Date.now() - t0); if (w > 0) await sleep(w); },
    async move(page, x, y, ms = 600) {
      const steps = Math.max(2, Math.round(ms / 16)), sx = pos.x < 0 ? x : pos.x, sy = pos.y < 0 ? y : pos.y;
      for (let i = 1; i <= steps; i++) {
        const k = i / steps, e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const nx = sx + (x - sx) * e, ny = sy + (y - sy) * e;
        await page.mouse.move(nx, ny); ev.push({ t: T(), type: 'move', x: nx, y: ny }); await sleep(ms / steps);
      }
      pos = { x, y };
    },
    async click(page, x, y, ms = 500) { await m.move(page, x, y, ms); ev.push({ t: T(), type: 'click', x, y }); await page.mouse.down(); await sleep(70); await page.mouse.up(); },
    // frame: pass the preview iframe (manager view) — its boxes are offset by the iframe's position
    async clickSel(page, sel, ms = 500, frame) {
      const h = await (frame || page).$(sel); if (!h) throw new Error('no element ' + sel);
      const b = await h.boundingBox(); await m.click(page, b.x + b.width / 2, b.y + b.height / 2, ms);
    },
    async hoverSel(page, sel, ms = 600, frame) { const h = await (frame || page).$(sel); const b = await h.boundingBox(); await m.move(page, b.x + b.width / 2, b.y + b.height / 2, ms); },
    async drag(page, x0, y0, path, ms = 1500) {
      await m.move(page, x0, y0, 400); ev.push({ t: T(), type: 'down', x: x0, y: y0 }); await page.mouse.down();
      const per = ms / path.length; for (const [x, y] of path) await m.move(page, x, y, per);
      await page.mouse.up(); ev.push({ t: T(), type: 'up', x: pos.x, y: pos.y });
    },
    key(page, k) { ev.push({ t: T(), type: 'key', k }); return page.keyboard.press(k); },
    async type(page, s, d = 70) { for (const ch of s) { await page.keyboard.type(ch); await sleep(d); } },
  };
  return m;
}

// Record one clip with CDP screencast → clips/<name>.mp4 (30 fps), clips/<name>.png (poster),
// clips/<name>.json (cursor events, when actions ran) and video/seq/<name>/NNNN.jpg (frames scaled to 1920 wide).
// c: { name, url, w, h, dpr, dur, settle, prep(page), actions(page, m) }
export async function record(browser, c, { seqDir = 'video/seq', clipDir = 'clips' } = {}) {
  const page = await browser.newPage(); const dpr = c.dpr || 1;
  await page.setViewport({ width: c.w, height: c.h, deviceScaleFactor: dpr });
  await page.goto(c.url, { waitUntil: 'load', timeout: 60000 });
  if (c.prep) await c.prep(page);
  await sleep(c.settle ?? 3500);
  const client = await page.createCDPSession(); const frames = [];
  client.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { frames.push({ data, t: metadata.timestamp, r: Date.now() / 1000 }); client.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: c.w * dpr, maxHeight: c.h * dpr, everyNthFrame: 1 });
  const m = c.actions ? cursor() : null; const t0 = Date.now(), tStart = t0 / 1000;
  if (m) m.setT0(t0);
  const act = c.actions ? c.actions(page, m).catch(e => console.log('  action error', c.name, e.message)) : null;
  await sleep(c.dur * 1000); await act;
  const tEnd = Date.now() / 1000;
  await client.send('Page.stopScreencast'); await sleep(200);
  fs.mkdirSync(clipDir, { recursive: true });
  const tmp = path.join(clipDir, `_f_${c.name}`); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  // Screencast only sends a frame when the page changes: hold each frame until the next one arrives.
  // Frame timestamps come from the compositor's clock, which can be seconds off Date.now(): keep their spacing,
  // but place them on our clock with the median receive delay, so frames line up with the cursor log.
  const lag = frames.map(f => f.r - f.t).sort((a, b) => a - b)[frames.length >> 1] || 0;
  const at = f => Math.min(tEnd, Math.max(tStart, f.t + lag));
  let list = '';
  frames.forEach((f, i) => {
    const fn = `${String(i).padStart(5, '0')}.jpg`; fs.writeFileSync(path.join(tmp, fn), Buffer.from(f.data, 'base64'));
    const cur = i === 0 ? tStart : at(f), next = frames[i + 1] ? at(frames[i + 1]) : tEnd;
    list += `file '${fn}'\nduration ${Math.max(0.001, next - cur).toFixed(4)}\n`;
  });
  if (!frames.length) { console.log(`  FAIL ${c.name}: no frames (page never painted?)`); await page.close(); return false; }
  list += `file '${String(frames.length - 1).padStart(5, '0')}.jpg'\n`;
  fs.writeFileSync(path.join(tmp, 'list.txt'), list);
  const mp4 = path.join(clipDir, `${c.name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'),
    // the last file is listed twice (older ffmpeg ignores the last duration otherwise); -t keeps newer ffmpeg from counting it twice
    '-vf', `fps=30,scale=${c.w * dpr}:${c.h * dpr}:flags=lanczos,format=yuv420p`, '-t', (tEnd - tStart).toFixed(3), '-c:v', 'libx264', '-crf', '14', '-preset', 'medium', mp4]);
  await page.screenshot({ path: path.join(clipDir, `${c.name}.png`) });
  if (m) fs.writeFileSync(path.join(clipDir, `${c.name}.json`), JSON.stringify({ w: c.w, h: c.h, dpr, events: m.ev }));
  fs.rmSync(tmp, { recursive: true, force: true }); await page.close();
  extractSeq(mp4, path.join(seqDir, c.name));
  const span = frames[frames.length - 1].t - frames[0].t;
  console.log(`  clip ${c.name}: ${frames.length} frames over ${span.toFixed(1)}s (${(frames.length / Math.max(span, .01)).toFixed(1)} fps captured)`);
  return true;
}

// frames for the time-driven page: 1920 wide (the Cursor maths assumes it), 1-based NNNN.jpg
export function extractSeq(mp4, dir) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, '-vf', 'scale=1920:-2:flags=lanczos', '-q:v', '3', path.join(dir, '%04d.jpg')]);
}

// Storybook URL helpers
export const iframe = (host, id) => `${host.replace(/\/$/, '')}/iframe.html?id=${id}&viewMode=story`;
export const manager = (host, id, view = 'story') => `${host.replace(/\/$/, '')}/?path=/${view}/${id}`;
export function storyId(url) {
  const u = new URL(url); const id = u.searchParams.get('id'); if (id) return id;
  const p = u.searchParams.get('path'); return p ? p.split('/').pop() : null;
}
