import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { clusterValues, colorShares, contentBands, cropImage, decodePng, measure, resolveScale, rgbToLch } from "./reference-measure.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "reference-measure.mjs");

// ---------- A small PNG writer for fixtures ----------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, "latin1");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, tail]);
}
// samples: one Uint8Array of width * height * channels. filter: 0-4, applied to every row.
function encodePng(width, height, samples, { colorType = 2, filter = 0, palette = null, interlace = 0, bitDepth = 8 } = {}) {
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  const stride = width * channels;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = filter;
    for (let i = 0; i < stride; i++) {
      const value = samples[y * stride + i];
      const a = i >= channels ? samples[y * stride + i - channels] : 0;
      const b = y > 0 ? samples[(y - 1) * stride + i] : 0;
      const c = y > 0 && i >= channels ? samples[(y - 1) * stride + i - channels] : 0;
      let predicted = 0;
      if (filter === 1) predicted = a;
      else if (filter === 2) predicted = b;
      else if (filter === 3) predicted = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      raw[y * (stride + 1) + 1 + i] = (value - predicted) & 255;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = bitDepth;
  header[9] = colorType;
  header[12] = interlace;
  const parts = [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header)];
  if (palette) parts.push(chunk("PLTE", Buffer.from(palette)));
  parts.push(chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(parts);
}

// A canvas of one color with helpers to draw on it; returns { width, height, rgb }.
function canvas(width, height, [r, g, b]) {
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i++) rgb.set([r, g, b], i * 3);
  const image = { width, height, rgb };
  image.fill = (x, y, w, h, color) => {
    for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) rgb.set(color, (row * width + col) * 3);
    return image;
  };
  // Rows that look like a line of text: dark strokes two pixels wide, four pixels apart.
  image.text = (x, y, w, h, color = [20, 20, 20]) => {
    for (let col = x; col < x + w; col += 6) image.fill(col, y, 2, h, color);
    return image;
  };
  return image;
}

// ---------- Decoding ----------

test("decodePng: every filter type gives back the same pixels", () => {
  const width = 7;
  const height = 5;
  const samples = new Uint8Array(width * height * 3);
  for (let i = 0; i < samples.length; i++) samples[i] = (i * 37 + (i % 5) * 61) & 255;
  for (const filter of [0, 1, 2, 3, 4]) {
    const image = decodePng(encodePng(width, height, samples, { filter }));
    assert.equal(image.width, width);
    assert.equal(image.height, height);
    assert.deepEqual([...image.rgb], [...samples], `filter ${filter}`);
  }
});

test("decodePng: alpha is laid over white, and palette and grey images become RGB", () => {
  const rgba = decodePng(encodePng(2, 1, new Uint8Array([0, 0, 0, 255, 0, 0, 0, 0]), { colorType: 6 }));
  assert.deepEqual([...rgba.rgb], [0, 0, 0, 255, 255, 255]);
  const half = decodePng(encodePng(1, 1, new Uint8Array([0, 0, 0, 128]), { colorType: 6 }));
  assert.deepEqual([...half.rgb], [127, 127, 127]);
  const indexed = decodePng(encodePng(2, 1, new Uint8Array([1, 0]), { colorType: 3, palette: [255, 0, 0, 0, 0, 255] }));
  assert.deepEqual([...indexed.rgb], [0, 0, 255, 255, 0, 0]);
  const grey = decodePng(encodePng(2, 1, new Uint8Array([10, 200]), { colorType: 0 }));
  assert.deepEqual([...grey.rgb], [10, 10, 10, 200, 200, 200]);
});

test("decodePng: says what to do with a file it cannot read", () => {
  assert.throws(() => decodePng(Buffer.from("not an image at all")), /Not a PNG file/);
  assert.throws(() => decodePng(encodePng(1, 1, new Uint8Array([0, 0, 0]), { interlace: 1 })), /Interlaced/);
  assert.throws(() => decodePng(encodePng(1, 1, new Uint8Array([0, 0, 0, 0, 0, 0]), { bitDepth: 16 })), /bit depth 16/);
});

// ---------- Scale ----------

test("resolveScale: recognizes common screenshot widths and says when it assumed", () => {
  assert.deepEqual(resolveScale(1170, 2532), { value: 3, source: "matched" });
  assert.deepEqual(resolveScale(750, 1334), { value: 2, source: "matched" });
  assert.deepEqual(resolveScale(390, 844), { value: 1, source: "matched" });
  assert.deepEqual(resolveScale(2880, 1800), { value: 2, source: "matched" });
  assert.deepEqual(resolveScale(1000, 1688), { value: 1, source: "assumed" });
  assert.deepEqual(resolveScale(1000, 1688, 2), { value: 2, source: "given" });
  assert.throws(() => resolveScale(100, 100, 0), /--scale/);
});

test("resolveScale: the four rows of the spec's scale table", () => {
  assert.deepEqual(resolveScale(1170, 2532), { value: 3, source: "matched" });
  assert.deepEqual(resolveScale(780, 1688), { value: 2, source: "matched" });
  assert.deepEqual(resolveScale(1000, 700), { value: 1, source: "assumed" });
  assert.deepEqual(resolveScale(1000, 700, 2), { value: 2, source: "given" });
});

// ---------- Color ----------

test("rgbToLch: greys have no chroma and a saturated blue has a blue hue", () => {
  assert.ok(rgbToLch(128, 128, 128).chroma < 0.01);
  assert.ok(Math.abs(rgbToLch(255, 255, 255).lightness - 100) < 0.01);
  const blue = rgbToLch(10, 132, 255);
  assert.ok(blue.chroma > 60);
  assert.ok(blue.hue > 250 && blue.hue < 290);
});

test("colorShares: a 10 x 10 accent on a 100 x 100 white screen is 1% of the area", () => {
  const image = canvas(100, 100, [255, 255, 255]).fill(0, 0, 10, 10, [10, 132, 255]);
  const shares = colorShares(image);
  assert.deepEqual(shares.background, { hex: "#ffffff", share: 99 });
  assert.equal(shares.totals.neutral, 99);
  assert.equal(shares.totals.chromatic, 1);
  assert.equal(shares.hueGroups.length, 1);
  assert.equal(shares.hueGroups[0].hex, "#0a84ff");
  assert.equal(shares.hueGroups[0].share, 1);
});

test("colorShares: two far-apart hues are two groups, close hues are one, a tinted grey is not chromatic", () => {
  const image = canvas(100, 100, [246, 245, 240])
    .fill(0, 0, 10, 10, [200, 30, 30])
    .fill(20, 0, 10, 10, [220, 60, 40])
    .fill(40, 0, 10, 10, [20, 140, 70]);
  const shares = colorShares(image);
  assert.equal(shares.hueGroups.length, 2);
  assert.equal(shares.hueGroups[0].share, 2);
  assert.equal(shares.hueGroups[1].share, 1);
  assert.equal(shares.totals.chromatic, 3);
  assert.equal(shares.totals.neutral + shares.totals.tinted, 97);
});

// ---------- Bands ----------

test("contentBands: three lines of text give two gaps, measured between the lines", () => {
  const image = canvas(200, 300, [255, 255, 255]).text(16, 20, 120, 20).text(16, 60, 120, 20).text(16, 140, 120, 20);
  const { bands, gaps } = contentBands(image, 1);
  assert.deepEqual(bands.map((band) => [band.y, band.height, band.left]), [[20, 20, 16], [60, 20, 16], [140, 20, 16]]);
  assert.deepEqual(gaps.map((gap) => gap.size), [20, 60]);
});

test("contentBands: the sides of a card and the ends of a filled button are not content", () => {
  const image = canvas(300, 400, [240, 240, 240])
    .fill(20, 20, 260, 200, [255, 255, 255]) // a card: its two sides run down 200px
    .text(40, 40, 120, 16)
    .text(40, 80, 120, 16)
    .fill(20, 260, 120, 48, [20, 80, 90]) // a filled button
    .text(40, 276, 60, 16, [255, 255, 255]);
  const { bands } = contentBands(image, 1);
  assert.deepEqual(bands.map((band) => [band.y, band.height]), [[40, 16], [80, 16], [276, 16]]);
});

test("contentBands: at scale 3 thin breaks inside a line are joined and one-point specks are dropped", () => {
  const image = canvas(300, 300, [255, 255, 255])
    .text(30, 30, 200, 20)
    .text(30, 54, 200, 20) // 4px below the first: closer than 2pt at scale 3
    .text(30, 150, 200, 3); // 1pt tall
  const { bands } = contentBands(image, 3);
  assert.deepEqual(bands.map((band) => [band.y, band.height]), [[30, 44]]);
});

test("contentBands: a short label keeps its sparse first and last strokes", () => {
  // Two "characters" whose top and bottom 3px hold one stroke each: too few edges to count
  // as content alone. The band still spans all 16px of ink.
  const image = canvas(200, 120, [255, 255, 255])
    .fill(20, 40, 2, 3, [20, 20, 20])
    .fill(40, 40, 2, 3, [20, 20, 20])
    .text(16, 43, 36, 10)
    .fill(24, 53, 2, 3, [20, 20, 20])
    .fill(120, 20, 60, 2, [200, 200, 200]); // a hairline far away stays out of it
  const { bands } = contentBands(image, 1);
  assert.equal(bands.length, 1);
  assert.deepEqual([bands[0].y, bands[0].height], [40, 16]);
});

test("contentBands: a label on a rounded button does not grow into the button's curved ends", () => {
  const image = canvas(240, 120, [255, 255, 255]);
  // A filled pill 40px tall: each row is a run whose ends curve in toward the top and bottom.
  for (let row = 0; row < 40; row++) {
    const inset = Math.round(20 - Math.sqrt(Math.max(0, 400 - (row - 19.5) ** 2)));
    image.fill(40 + inset, 40 + row, 160 - 2 * inset, 1, [20, 80, 90]);
  }
  image.text(90, 54, 60, 12, [255, 255, 255]);
  const { bands } = contentBands(image, 1);
  assert.equal(bands.length, 1);
  assert.deepEqual([bands[0].y, bands[0].height], [54, 12]);
  assert.equal(bands[0].left, 90, "the left edge is the label's, not the pill's");
});

test("contentBands: a figure that starts with a narrow 1 keeps the 1 as its left edge", () => {
  // The stem of the 1 is two edges a row, more than 8pt from the next digit: too sparse to be
  // found as text, and still the start of the line.
  const image = canvas(240, 80, [255, 255, 255]).fill(20, 30, 3, 20, [20, 20, 20]);
  image.text(34, 30, 80, 20);
  const { bands } = contentBands(image, 1);
  assert.equal(bands.length, 1);
  assert.equal(bands[0].left, 20);
});

test("contentBands: a label on a short chip reports the label's left edge, not the chip's", () => {
  // A chip 24px tall: its sides are too short to be set aside as structure.
  const image = canvas(240, 80, [255, 255, 255]).fill(20, 28, 120, 24, [225, 230, 228]);
  image.text(40, 34, 60, 12, [20, 20, 20]);
  const { bands } = contentBands(image, 1);
  assert.equal(bands.length, 1);
  assert.equal(bands[0].left, 40);
});

test("contentBands: a large figure whose middle rows hold only far-apart strokes stays one band", () => {
  // Like the counter of a large 0: dense rows above and below, two lone strokes between.
  const image = canvas(200, 80, [255, 255, 255])
    .text(10, 10, 60, 10)
    .fill(10, 20, 2, 10, [20, 20, 20])
    .fill(66, 20, 2, 10, [20, 20, 20])
    .text(10, 30, 60, 10);
  const { bands } = contentBands(image, 1);
  assert.equal(bands.length, 1);
  assert.deepEqual([bands[0].y, bands[0].height], [10, 30]);
});

test("clusterValues: values one point from a more frequent value are counted with it", () => {
  assert.deepEqual(clusterValues([8, 8, 8, 7, 16, 16, 17, 40]), [
    { pt: 8, count: 4 },
    { pt: 16, count: 3 },
    { pt: 40, count: 1 },
  ]);
  assert.deepEqual(clusterValues([16, 16, 18], 2), [{ pt: 16, count: 3 }]);
});

// ---------- Whole report ----------

test("measure: reports points at the resolved scale and a note when the scale was assumed", () => {
  const image = canvas(780, 400, [255, 255, 255]).text(32, 40, 300, 30).text(32, 100, 300, 30).text(32, 160, 300, 30);
  const report = measure(image, { scale: 2 });
  assert.equal(report.scale.pointWidth, 390);
  assert.deepEqual(report.bands.map((band) => [band.yPt, band.heightPt, band.leftPt]), [[20, 15, 16], [50, 15, 16], [80, 15, 16]]);
  assert.deepEqual(report.gapClusters, [{ pt: 15, count: 2 }]);
  assert.deepEqual(report.notes, []);
  const assumed = measure(image, {});
  assert.equal(assumed.scale.source, "assumed");
  assert.match(assumed.notes[0], /--scale/);
});

test("cropImage: measures only the region and rejects one outside the image", () => {
  const image = canvas(100, 100, [255, 255, 255]).fill(0, 0, 50, 100, [200, 30, 30]);
  const right = cropImage(image, { x: 50, y: 0, width: 50, height: 100 });
  assert.equal(right.width, 50);
  assert.equal(colorShares(right).totals.chromatic, 0);
  assert.throws(() => cropImage(image, { x: 200, y: 0, width: 10, height: 10 }), /outside the image/);
});

test("CLI: prints JSON for a PNG file and exits 2 with a reason otherwise", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "reference-measure-"));
  try {
    const image = canvas(390, 400, [255, 255, 255]).text(16, 20, 200, 16).text(16, 60, 200, 16).text(16, 100, 200, 16).fill(300, 20, 40, 40, [10, 132, 255]);
    const samples = image.rgb;
    const file = path.join(folder, "shot.png");
    fs.writeFileSync(file, encodePng(390, 400, samples, { filter: 4 }));
    const report = JSON.parse(execFileSync("node", [SCRIPT, file, "--json"], { encoding: "utf8" }));
    assert.equal(report.scale.source, "matched");
    assert.equal(report.width, 390);
    assert.equal(report.hueGroups.length, 1);
    assert.deepEqual(report.gapClusters, [{ pt: 24, count: 2 }]);
    const text = execFileSync("node", [SCRIPT, file, "--region", "0,0,200,200"], { encoding: "utf8" });
    assert.match(text, /Region: x 0, y 0, 200 x 200 px/);
    assert.match(text, /No chromatic color above 0.2%/);

    const notPng = path.join(folder, "shot.jpg");
    fs.writeFileSync(notPng, "JFIF");
    const bad = spawnSync("node", [SCRIPT, notPng], { encoding: "utf8" });
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /Not a PNG file/);
    assert.match(bad.stderr, /sips/, "the message says how to convert the file");
    const none = spawnSync("node", [SCRIPT], { encoding: "utf8" });
    assert.equal(none.status, 2);
    assert.match(none.stderr, /Usage/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test("CLI: run through a symbolic link (macOS /tmp), it still answers", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "measure-link-"));
  try {
    const linked = path.join(folder, "scripts");
    fs.symlinkSync(path.dirname(SCRIPT), linked);
    const none = spawnSync("node", [path.join(linked, path.basename(SCRIPT))], { encoding: "utf8" });
    assert.equal(none.status, 2, "a script that did not recognize itself as the entry point exits 0 and prints nothing");
    assert.match(none.stderr, /Usage/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
