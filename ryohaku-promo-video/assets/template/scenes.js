// scenes.js — the storyboard. This file is the worked example: the 60-second film made for two Storybook
// design systems (80sjp-ds, harryds) on a ≈133 BPM track with four 8-bar sections. Rewrite it for each new
// film; keep the shape: one scene per bar or two, every time written as bar(i) / bt(i, j).
//
// Clip names refer to video/seq/<name>/ (recorded by scripts/capture.mjs from shots.mjs); stills to stills/<name>.png.
// cx, cy = the subject's centre inside the 1920-wide captured frame (video/clipinfo.json gives bg and bbox).

Object.assign(CFG, {
  disclaimer: '※ 畫面皆為兩套設計系統的實際 Storybook 畫面',
  endFade: [M.duration - .75, M.duration - .05], // fade to paper at the very end (the audio fades in render.mjs)
});
const CH1 = '01　IDEA　想法', CH2 = '02　POLISH　打磨', CH3 = '03　COMPOSE　組裝';

/* ── 0 · intro (before the first downbeat) ── */
Intro({ from: 0, to: bar(0), text: '一個想法，' });

/* ── section A · IDEA (bars 0–7): where a system's character comes from ── */
ProductShot({ from: bar(0), to: bar(1), clip: 'jp-vinyl', cx: 966, cy: 542, zoom: .6, zoomTo: .64, offset: .6, caption: '一顆元件，', chapter: CH1 });
ProductShot({ from: bar(1), to: bar(2), clip: 'h-anim', cx: 932, cy: 820, zoom: .5, zoomTo: .52, oy: -90, offset: 1.2, caption: '一種個性。', captionTop: 880, chapter: CH1 });
CapsDevice({ from: bar(2), to: bar(4), caps: ['START', 'WITH', 'AN IDEA'], sub: '把喜歡的東西，變成設計語言。', chapter: CH1,
  dev: { clip: 'jp-welcome', offset: .4, cam: [960, 540, .615, .645] } });
Numeral({ from: bar(4), to: bar(5), num: '157', cap: 'TOKENS　·　80sjp-ds', text: ['從昭和印刷廣告，', '取出顏色。'], chapter: CH1, path: label('jp-tokens') || '80sjp-ds　Foundations / Tokens — Overview',
  rings: [[230, 1260, 330, 64, '#d9eaed'], [230, 1260, 470, 26, '#f3e7bf']],
  content: { type: 'chips', outline: ['PAPER'], items: [['COMMAND RED', '#E14248'], ['PROCESS BLUE', '#027BB6'], ['MAGENTA', '#EB41A1'], ['MUSTARD', '#EDC937'], ['TEAL', '#1F9CB0'], ['PAPER', '#E8E4DF'], ['INK', '#1F1F1F']] } });
TokenSquares({ from: bar(5), to: bar(6), title: '從 8-bit 像素，取出規則。', chapter: CH1, path: 'harryds　src/styles/tokens.scss',
  items: [['GREEN', '#1ADE99'], ['PINK', '#F03FA6'], ['YELLOW', '#E1AA2B'], ['BLUE', '#4F72FD'], ['BRAND', '#111111']], scale: [5, 10, 15, 20, 30, 40, 60, 80, 120], scaleLabel: 'SPACE　5 → 120' });
Closeups({ from: bar(6), to: bar(7), text: '顏色、字體、間距，', chapter: CH1, shots: [
  { still: 'crop-jp-ink-typographicverticalheadline', fw: 558, cx: 279, cy: 700, cy2: 900, z: .8, z2: .8, bg: 'var(--stage-paper)', path: '80sjp-ds　Components / Data Display / TypographicVerticalHeadline — Ink' },
  { clip: 'h-logo', cx: 964, cy: 530, z: 2.1, z2: 2.25, oy: -40, offset: 2.2 }] });
ProductShot({ from: bar(7), to: bar(8), still: 'crop-jp-coin-retrostampbadge', stillW: 300, caption: '長成一顆一顆的元件。', captionTop: 800, captionAt: bt(7, .5), chapter: CH1, path: '80sjp-ds　Components / Feedback / RetroStampBadge — Coin' });
FADE(bt(7, 3.4), bar(8) - .03, bar(8));

/* ── section B · POLISH (bars 8–15): what Storybook gives you ── */
TitleCard({ from: bar(8), to: bar(9), word: 'STORYBOOK', sub: '元件的工作室。', small: 'A WORKSHOP FOR UI COMPONENTS', chapter: CH2 });
Numeral({ from: bar(9), to: bar(10), num: '97', cap: 'STORIES　·　harryds', kicker: 'ISOLATE', text: ['每一顆元件，', '都有自己的舞台。'], steps: '#d6f5e8', chapter: CH2, path: '',
  content: { type: 'cards', items: [['jp-vinyl', 966, 542, .34, 'VinylRecord — Playing', .6], ['h-console-anim', 960, 534, .33, 'PocketConsole — Animated', 1], ['jp-visualizer', 960, 542, .42, 'AudioVisualizer — Playing', 1],
    ['h-logo', 964, 530, .44, 'Logo — Default', 2.6], ['jp-photoalbum', 960, 408, .225, 'Photo Album — Default', 2], ['h-pixelimg', 960, 540, .28, 'PixelationImg — Default', 2]] } });
CapsDevice({ from: bar(10), to: bar(12), caps: ['TWEAK', 'EVERY', 'PROP'], size: 128, top: 250, left: 140, lineHeight: 1.1, sub: '改一個參數，立刻看見結果。', subTop: 760, subAt: bt(11, 0), chapter: CH2,
  dev: { clip: 'm-jp-vinyl', w: 1040, h: 585, x: 1330, y: 540, rot: 0, enter: 'swing', offset: 2.6, cursor: true, csize: 1.9,
    keys: [{ t: bt(10, 2), cx: 960, cy: 540, z: 1040 / 1920 }, { t: bt(10, 3.6), cx: 1120, cy: 610, z: .8 }] } });
Pullback({ from: bar(12), to: bar(14), at: bar(13), clip: 'm-h-pixel', offset: 2.2, close: { cx: 970, cy: 396, z: 4.7 }, open: { cx: 1000, cy: 560, z: .95 },
  caps: ['LIVE', 'DOCS'], text: ['文件會動，', '規格永遠是最新的。'], chapter: CH2 });
Numeral({ from: bar(14), to: bar(15), num: '7', cap: 'STATES　·　RetroStampBadge', left: 262, bg: 'var(--stage-paper)', text: '每一種狀態，都被好好照顧。', textTop: 860, chapter: CH2,
  path: '80sjp-ds　Components / Feedback / RetroStampBadge — 7 stories', rings: [[330, 470, 250, 34, '#f4d0d1']],
  content: { type: 'specimens', cols: 4, items: ['coin', 'highlight', 'inverse-sticker', 'primary-circle', 'scallop-seal', 'tilted', 'outline-new'].map((f, i) => [`crop-jp-${f}-retrostampbadge`, ['COIN', 'HIGHLIGHT', 'STICKER', 'CIRCLE', 'SCALLOP', 'TILTED', 'NEW'][i]]) } });
FullBleed({ from: bar(15), to: bar(16), clip: 'h-console-colors', offset: 1, cx: 956, cy: 540, z0: 1.5, z1: 1.58, title: 'POLISH', text: '一點一點，打磨到剛剛好。', dark: true, chapter: CH2 });
FADE(bt(15, 3.3), bar(16) - .03, bar(16));

/* ── section C · COMPOSE (bars 16–23): from components to a product ── */
Assemble({ from: bar(16), to: bar(17), image: 'assemble-music2x', clip: 'jp-music', title: 'COMPOSE', text: '把元件，組成介面。', chapter: CH3,
  boxes: (() => { const B = (M.boxes || {})['assemble-music2x'] || [], f = c => B.find(b => b.c === c); return [...['stage', 'playlist', 'brand', 'stage-tag', 'sleeve', 'platter', 'deck-stamp', 'now', 'wave', 'console', 'playlist-head'].map(c => f('md-music-player__' + c)), ...B.filter(b => b.c === 'md-music-player__row')].filter(Boolean); })() });
CapsDevice({ from: bar(17), to: bar(18), caps: [], sub: ['組起來，', '就是一個會動的產品。'], subTop: 170, subAt: bt(17, .5), left: 144, chapter: CH3,
  dev: { clip: 'jp-music', w: 1440, h: 810, x: 1260, y: 650, rot: -10, from: [1260, 650], drift: 22, offset: 1.5, cursor: true, csize: 1.6, light: true, cam: [960, 540, .75, .78] } });
FullBleed({ from: bar(18), to: bar(19), clip: 'jp-weather', offset: 1, cx: 957, cy: 540, z0: 1, z1: 1.2, ease: 'outCubic', dark: true, chapter: CH3 });
FullBleed({ from: bar(19), to: bar(20), clip: 'h-welcome', offset: 1.9, cx: 960, cy: 560, z0: 1, z1: 1.08, cursor: true, keys: true, dark: true, chapter: CH3 });
Split({ from: bar(20), to: bar(21), text: '連互動細節，也一起打磨。', chapter: CH3, panels: [
  { clip: 'h-popup', x: 120, y: 170, w: 820, h: 600, cx: 958, cy: 540, z: .8, offset: 2.5, cursor: true, light: true },
  { clip: 'jp-modal', x: 980, y: 170, w: 820, h: 600, cx: 700, cy: 470, z: .62, offset: 1, cursor: true }] });
Pebbles({ from: bar(21), to: bar(22), chapter: CH3, path: '80sjp-ds　×　harryds', items: [
  { clip: 'jp-photoalbum', cx: 960, cy: 330, z: .52, x: 190, y: 150, w: 290, h: 380, offset: 2 }, { clip: 'jp-weather', cx: 957, cy: 520, z: .62, x: 560, y: 90, w: 420, h: 300, offset: 2 },
  { clip: 'h-pixelimg', cx: 960, cy: 540, z: .56, x: 1050, y: 120, w: 300, h: 300, offset: 3, round: true }, { clip: 'h-console-anim', cx: 960, cy: 534, z: .62, x: 1430, y: 90, w: 270, h: 360, offset: 1 },
  { clip: 'h-anim-particles', cx: 982, cy: 800, z: .78, x: 320, y: 600, w: 380, h: 320, offset: 1 }, { clip: 'jp-vinyl-tones', cx: 1108, cy: 544, z: .62, x: 780, y: 470, w: 440, h: 250, offset: 1 },
  { clip: 'jp-slidecover', cx: 1580, cy: 300, z: .62, x: 1300, y: 520, w: 420, h: 330, offset: 1 }, { clip: 'h-logo', cx: 964, cy: 530, z: .62, x: 820, y: 800, w: 460, h: 150, offset: 3 }] });
CapsDevice({ from: bar(22), to: bar(24), caps: ['FROM PARTS', 'TO PRODUCT'], size: 96, top: 250, left: 140, lineHeight: 1.14, sub: '設計，變成一套系統。', subTop: 560, subAt: bt(22, 3), capsAt: [bt(22, 0), bt(22, 1)], chapter: CH3,
  dev: { clip: 'jp-slidecover', w: 960, h: 540, x: 1470, y: 650, rot: -8, drift: 8, offset: .5, cam: [960, 540, .5, .52] } });
FADE(bt(23, 3.3), bar(24) - .02, bar(24));

/* ── section D · the drop (bars 24–27): a cut every two beats ── */
Drop({ fromBar: 24, bars: 4, every: 2, shots: [
  { clip: 'jp-vinyl-tones', cx: 1108, cy: 544, z: 1.75, offset: 1 }, { word: 'ISOLATE', sub: '獨立開發', bg: '#e14248' },
  { clip: 'h-console-anim', cx: 960, cy: 534, z: 1.5, offset: 1, dark: true }, { word: 'TWEAK', sub: '即時調整', bg: '#1ade99', fg: '#111' },
  { clip: 'm-h-pixel', cx: 970, cy: 396, z: 4.8, offset: 2.6 }, { word: 'DOCUMENT', sub: '文件自動長出來', bg: '#4f72fd' },
  { clip: 'jp-visualizer', cx: 960, cy: 542, z: 1.9, offset: 1 }, { word: 'TEST', sub: '互動測試', bg: '#edc937', fg: '#1f1f1f' },
  { clip: 'h-logo', cx: 964, cy: 530, z: 2.2, offset: 3 }, { word: 'COMPOSE', sub: '組裝頁面', bg: '#1f9cb0' },
  { clip: 'jp-weather', cx: 957, cy: 535, z: 1.9, offset: 2, dark: true }, { word: 'POLISH', sub: '細節打磨', bg: '#f03fa6' },
  { clip: 'h-pixelimg-multi', cx: 960, cy: 540, z: 1.25, offset: 3 }, { word: 'SHARE', sub: '和團隊共享', bg: '#111', fg: '#1ade99' },
  { clip: 'jp-photoalbum', cx: 960, cy: 300, z: 1.6, offset: 3 }, { word: 'PLAY', sub: '玩出你的個性', bg: '#f3f2ef', fg: '#e14248' }] });

/* ── section D · end (bars 28 → end) ── */
EndCard({ from: bar(28), to: M.duration, swapAt: bar(30), caps: ['BUILD', 'YOUR OWN', 'SYSTEM'], capsSub: 'AI 時代，更需要只屬於你的設計語言。',
  small: 'STORYBOOK × DESIGN SYSTEM', closing: ['用 Storybook，', '打造你的元件庫。'], urls: [['80sjp-ds.vercel.app', '#e14248'], ['harryds.vercel.app', '#1ade99']],
  devices: [{ clip: 'h-welcome', from: [2300, -200], to: [1580, 470], end: [40, -40] }, { clip: 'jp-music', from: [2400, 1400], to: [1420, 800], end: [60, -20], delay: .15 }] });
