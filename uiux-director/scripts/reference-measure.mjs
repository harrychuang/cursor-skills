#!/usr/bin/env node
// Measurements from a reference screenshot, for uiux-director's reference study
// (references/reference-study.md). Only Node built-ins. Reads 8-bit, non-interlaced PNG.
//
//   node reference-measure.mjs <image.png> [--scale <n>] [--region <x,y,w,h>] [--json]
//
// Reports three things a reader cannot judge reliably by eye:
//   - how much of the area each color takes: neutral against chromatic, and the hue groups;
//   - the rows of content down the screen and the gaps between them (the vertical rhythm);
//   - the left edges those rows start at.
// It measures pixels. What a band is (a title, a list row) is for whoever looks at the
// screenshot to say, by matching the y positions.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

// Lab chroma below which a color reads as neutral, and below which it reads as a tinted
// neutral. Rules of thumb, not measured here.
export const CHROMA_BANDS = { neutral: 5, tinted: 15 };
// Two neighboring pixels differ when any channel differs by more than this (0-255).
export const EDGE_TOLERANCE = 24;
// Edges closer together than one point are one edge: an antialiased or bordered side.
// A row is content when it holds a run of at least this many edges, each within this many
// points of the one before, after long vertical edges are set aside. Text packs its strokes
// close together; the sides of filled shapes, rounded corners, and chips sit apart from it.
// Two Chinese characters at body size make such a run.
export const TEXT_EDGES = 3;
export const TEXT_GAP_PT = 8;
// An edge that runs this many points straight down is the side of a container or an
// image, not a stroke of text.
export const STRUCTURAL_RUN_PT = 40;
// Content rows closer than this are one band; a band shorter than this is noise.
export const MERGE_GAP_PT = 2;
export const MIN_BAND_PT = 2;
// A band grows into the rows just above and below it that hold any edge inside its own
// width, by at most this share of its height: the first and last strokes of a short label
// (two Chinese characters) are too few to count as content on their own.
export const BAND_GROWTH = 0.4;

const PORTRAIT_POINT_WIDTHS = [320, 360, 375, 384, 390, 393, 402, 411, 412, 414, 428, 430, 440, 744, 768, 810, 820, 834];
const LANDSCAPE_POINT_WIDTHS = [1024, 1280, 1366, 1440, 1512, 1536, 1680, 1728, 1920];
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// ---------- PNG ----------

export function decodePng(buffer) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(SIGNATURE)) {
    throw new Error("Not a PNG file. Convert it first (macOS: sips -s format png <in> --out <out.png>).");
  }
  let offset = 8;
  let header = null;
  let palette = null;
  let transparency = null;
  const data = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("latin1", offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), bitDepth: body[8], colorType: body[9], interlace: body[12] };
    } else if (type === "PLTE") palette = body;
    else if (type === "tRNS") transparency = body;
    else if (type === "IDAT") data.push(body);
    else if (type === "IEND") break;
    offset += 12 + length;
  }
  if (!header) throw new Error("PNG has no IHDR chunk.");
  if (header.bitDepth !== 8) throw new Error(`PNG bit depth ${header.bitDepth} is not supported: save it as 8-bit.`);
  if (header.interlace !== 0) throw new Error("Interlaced PNG is not supported: save it without interlacing.");
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[header.colorType];
  if (!channels) throw new Error(`PNG color type ${header.colorType} is not valid.`);
  if (header.colorType === 3 && !palette) throw new Error("Palette PNG has no PLTE chunk.");

  const { width, height } = header;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(data));
  if (raw.length < (stride + 1) * height) throw new Error("PNG data is shorter than its header says.");
  const samples = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = samples.subarray(y * stride, (y + 1) * stride);
    const above = y > 0 ? samples.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? out[i - channels] : 0;
      const b = above ? above[i] : 0;
      const c = above && i >= channels ? above[i - channels] : 0;
      let value = line[i];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`PNG filter type ${filter} is not valid.`);
      out[i] = value & 255;
    }
  }

  // RGB, with any transparency laid over white, as a screenshot viewer shows it.
  const rgb = new Uint8Array(width * height * 3);
  const over = (value, alpha) => Math.round((value * alpha + 255 * (255 - alpha)) / 255);
  for (let i = 0; i < width * height; i++) {
    let r;
    let g;
    let b;
    let alpha = 255;
    if (header.colorType === 2 || header.colorType === 6) {
      r = samples[i * channels];
      g = samples[i * channels + 1];
      b = samples[i * channels + 2];
      if (header.colorType === 6) alpha = samples[i * channels + 3];
    } else if (header.colorType === 3) {
      const index = samples[i];
      r = palette[index * 3];
      g = palette[index * 3 + 1];
      b = palette[index * 3 + 2];
      if (transparency && index < transparency.length) alpha = transparency[index];
    } else {
      r = g = b = samples[i * channels];
      if (header.colorType === 4) alpha = samples[i * channels + 1];
    }
    rgb[i * 3] = alpha === 255 ? r : over(r, alpha);
    rgb[i * 3 + 1] = alpha === 255 ? g : over(g, alpha);
    rgb[i * 3 + 2] = alpha === 255 ? b : over(b, alpha);
  }
  return { width, height, rgb };
}

export function cropImage(image, region) {
  const x = Math.max(0, Math.min(image.width, Math.round(region.x)));
  const y = Math.max(0, Math.min(image.height, Math.round(region.y)));
  const width = Math.max(0, Math.min(image.width - x, Math.round(region.width)));
  const height = Math.max(0, Math.min(image.height - y, Math.round(region.height)));
  if (!width || !height) throw new Error("The region lies outside the image.");
  const rgb = new Uint8Array(width * height * 3);
  for (let row = 0; row < height; row++) {
    const start = ((y + row) * image.width + x) * 3;
    rgb.set(image.rgb.subarray(start, start + width * 3), row * width * 3);
  }
  return { width, height, rgb };
}

// ---------- Scale ----------

export function resolveScale(width, height, given) {
  if (given !== undefined) {
    if (!(given > 0)) throw new Error("--scale needs a number above 0, such as 3 for an iPhone screenshot.");
    return { value: given, source: "given" };
  }
  const portrait = height >= width;
  for (const value of portrait ? [3, 2, 1] : [2, 1]) {
    if (width % value === 0 && (portrait ? PORTRAIT_POINT_WIDTHS : LANDSCAPE_POINT_WIDTHS).includes(width / value)) {
      return { value, source: "matched" };
    }
  }
  return { value: 1, source: "assumed" };
}

// ---------- Color ----------

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const labF = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

export function rgbToLch(r, g, b) {
  const [lr, lg, lb] = [r, g, b].map((v) => toLinear(v / 255));
  const fx = labF((0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047);
  const fy = labF(0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb);
  const fz = labF((0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883);
  const a = 500 * (fx - fy);
  const bb = 200 * (fy - fz);
  const hue = (Math.atan2(bb, a) * 180) / Math.PI;
  return { lightness: 116 * fy - 16, chroma: Math.hypot(a, bb), hue: hue < 0 ? hue + 360 : hue };
}

const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;

export function colorShares(image, { limit = 8, minShare = 0.005 } = {}) {
  const total = image.width * image.height;
  const buckets = new Map();
  for (let i = 0; i < total; i++) {
    const r = image.rgb[i * 3];
    const g = image.rgb[i * 3 + 1];
    const b = image.rgb[i * 3 + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, (bucket = [0, 0, 0, 0]));
    bucket[0]++;
    bucket[1] += r;
    bucket[2] += g;
    bucket[3] += b;
  }
  const entries = [...buckets.values()]
    .map(([count, r, g, b]) => {
      const lch = rgbToLch(r / count, g / count, b / count);
      const kind = lch.chroma < CHROMA_BANDS.neutral ? "neutral" : lch.chroma < CHROMA_BANDS.tinted ? "tinted" : "chromatic";
      return { hex: hex(r / count, g / count, b / count), count, share: count / total, kind, chroma: lch.chroma, hue: lch.hue };
    })
    .sort((x, y) => y.count - x.count);

  const totals = { neutral: 0, tinted: 0, chromatic: 0 };
  for (const entry of entries) totals[entry.kind] += entry.share;

  // Hue groups: 30-degree bins over the chromatic colors, neighbors joined around the circle.
  const bins = Array.from({ length: 12 }, () => ({ share: 0, x: 0, y: 0, top: null }));
  for (const entry of entries) {
    if (entry.kind !== "chromatic") continue;
    const bin = bins[Math.floor(entry.hue / 30) % 12];
    bin.share += entry.share;
    bin.x += Math.cos((entry.hue * Math.PI) / 180) * entry.share;
    bin.y += Math.sin((entry.hue * Math.PI) / 180) * entry.share;
    if (!bin.top || entry.share > bin.top.share) bin.top = entry;
  }
  const hueGroups = [];
  const start = bins.findIndex((bin) => bin.share === 0);
  if (start === -1) {
    hueGroups.push(joinBins(bins));
  } else {
    let run = [];
    for (let step = 1; step <= 12; step++) {
      const bin = bins[(start + step) % 12];
      if (bin.share > 0) run.push(bin);
      else if (run.length) {
        hueGroups.push(joinBins(run));
        run = [];
      }
    }
  }

  const present = (entry) => ({ hex: entry.hex, share: round(entry.share * 100, 2), kind: entry.kind, chroma: round(entry.chroma), hue: entry.kind === "neutral" ? null : Math.round(entry.hue) });
  return {
    background: entries.length ? { hex: entries[0].hex, share: round(entries[0].share * 100, 2) } : null,
    colors: entries.filter((entry) => entry.share >= minShare).slice(0, limit).map(present),
    totals: { neutral: round(totals.neutral * 100, 2), tinted: round(totals.tinted * 100, 2), chromatic: round(totals.chromatic * 100, 2) },
    hueGroups: hueGroups
      .filter((group) => group.share >= 0.002)
      .sort((x, y) => y.share - x.share)
      .map((group) => ({ hue: group.hue, share: round(group.share * 100, 2), hex: group.hex })),
  };
}

function joinBins(run) {
  const share = run.reduce((sum, bin) => sum + bin.share, 0);
  const angle = (Math.atan2(run.reduce((sum, bin) => sum + bin.y, 0), run.reduce((sum, bin) => sum + bin.x, 0)) * 180) / Math.PI;
  const top = run.reduce((best, bin) => (!best || bin.top.share > best.share ? bin.top : best), null);
  return { share, hue: Math.round(angle < 0 ? angle + 360 : angle) % 360, hex: top.hex };
}

// ---------- Bands ----------

export function contentBands(image, scale = 1) {
  const { width, height, rgb } = image;
  // 1 = an edge between this pixel and the one to its left.
  const edges = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < width; x++) {
      const i = (y * width + x) * 3;
      if (
        Math.abs(rgb[i] - rgb[i - 3]) > EDGE_TOLERANCE ||
        Math.abs(rgb[i + 1] - rgb[i - 2]) > EDGE_TOLERANCE ||
        Math.abs(rgb[i + 2] - rgb[i - 1]) > EDGE_TOLERANCE
      ) {
        edges[y * width + x] = 1;
      }
    }
  }
  // Set aside edges that run straight down for a long way: container and image sides.
  const structural = Math.max(2, Math.round(STRUCTURAL_RUN_PT * scale));
  for (let x = 1; x < width; x++) {
    let runStart = -1;
    for (let y = 0; y <= height; y++) {
      const on = y < height && edges[y * width + x] === 1;
      if (on && runStart === -1) runStart = y;
      if (!on && runStart !== -1) {
        if (y - runStart >= structural) for (let row = runStart; row < y; row++) edges[row * width + x] = 2;
        runStart = -1;
      }
    }
  }
  const joinEdges = Math.max(2, Math.round(scale));
  const textGap = Math.max(joinEdges + 1, Math.round(TEXT_GAP_PT * scale));
  const rows = [];
  for (let y = 0; y < height; y++) {
    const starts = [];
    let last = -Infinity;
    for (let x = 1; x < width; x++) {
      if (edges[y * width + x] === 1) {
        if (x - last > joinEdges) starts.push(x);
        last = x;
      }
    }
    // The text in this row: the edges that sit in a close group, without the shapes around it.
    let textFirst = Infinity;
    let textLast = -Infinity;
    for (let i = 0; i < starts.length; ) {
      let j = i;
      while (j + 1 < starts.length && starts[j + 1] - starts[j] <= textGap) j++;
      if (j - i + 1 >= TEXT_EDGES) {
        textFirst = Math.min(textFirst, starts[i]);
        textLast = Math.max(textLast, starts[j] + joinEdges);
      }
      i = j + 1;
    }
    rows.push({ content: textFirst !== Infinity, textFirst, textLast });
  }
  const hasEdgeWithin = (y, from, to) => {
    for (let x = Math.max(1, from); x <= Math.min(width - 1, to); x++) if (edges[y * width + x] === 1) return true;
    return false;
  };

  const mergeGap = Math.max(1, Math.round(MERGE_GAP_PT * scale));
  const minBand = Math.max(1, Math.round(MIN_BAND_PT * scale));
  const bands = [];
  let current = null;
  for (let y = 0; y < height; y++) {
    if (!rows[y].content) continue;
    if (current && y - (current.y + current.height) <= mergeGap) {
      current.height = y + 1 - current.y;
      current.left = Math.min(current.left, rows[y].textFirst);
    } else {
      // The left edge is where the text starts, not the side of the chip or button around it.
      current = { y, height: 1, left: rows[y].textFirst };
      bands.push(current);
    }
  }
  // Grow each band into the sparse first and last rows of its own strokes.
  const taken = new Uint8Array(height);
  for (const band of bands) for (let y = band.y; y < band.y + band.height; y++) taken[y] = 1;
  for (const band of bands) {
    let from = Infinity;
    let to = -Infinity;
    for (let y = band.y; y < band.y + band.height; y++) {
      if (!rows[y].content) continue;
      from = Math.min(from, rows[y].textFirst);
      to = Math.max(to, rows[y].textLast);
    }
    const limit = Math.max(1, Math.round(band.height * BAND_GROWTH));
    for (let step = 0; step < limit; step++) {
      const y = band.y - 1;
      if (y < 0 || taken[y] || !hasEdgeWithin(y, from, to)) break;
      band.y = y;
      band.height++;
      taken[y] = 1;
    }
    for (let step = 0; step < limit; step++) {
      const y = band.y + band.height;
      if (y >= height || taken[y] || !hasEdgeWithin(y, from, to)) break;
      band.height++;
      taken[y] = 1;
    }
  }
  // Grown bands that now touch are one line: a large figure whose middle rows hold only
  // far-apart strokes (the counters of 0 and 8) is found as two halves first.
  const joined = [];
  for (const band of bands) {
    const previous = joined[joined.length - 1];
    if (previous && band.y - (previous.y + previous.height) <= mergeGap) {
      previous.height = band.y + band.height - previous.y;
      previous.left = Math.min(previous.left, band.left);
    } else {
      joined.push({ ...band });
    }
  }
  const kept = joined.filter((band) => band.height >= minBand);
  // A band's left edge starts from its text (the side of a chip or a button is not content). A
  // narrow first stroke that stands apart from the rest, such as the stem of a leading 1, is too
  // sparse to count as text by itself, so it is added back when it lies inside the band's own
  // rows: a stroke ends with the line, and the side of a shape runs on above and below it.
  for (const band of kept) {
    const above = band.y - 1;
    const below = band.y + band.height;
    const runsOn = (x) =>
      (above >= 0 && hasEdgeWithin(above, x - joinEdges, x + joinEdges)) ||
      (below < height && hasEdgeWithin(below, x - joinEdges, x + joinEdges));
    for (let y = band.y; y < band.y + band.height; y++) {
      for (let x = 1; x < band.left; x++) {
        if (edges[y * width + x] === 1 && !runsOn(x)) {
          band.left = x;
          break;
        }
      }
    }
  }
  const gaps = [];
  for (let i = 1; i < kept.length; i++) {
    const y = kept[i - 1].y + kept[i - 1].height;
    gaps.push({ y, size: kept[i].y - y });
  }
  return { bands: kept, gaps };
}

// Values within the tolerance (one point) of a more frequent value are counted with it.
export function clusterValues(values, tolerance = 1) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const clusters = [];
  for (const [value, count] of [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    const near = clusters.find((cluster) => Math.abs(cluster.pt - value) <= tolerance);
    if (near) near.count += count;
    else clusters.push({ pt: value, count });
  }
  return clusters.sort((a, b) => a.pt - b.pt);
}

// ---------- Report ----------

export function measure(image, { scale, file = null, region = null } = {}) {
  const resolved = resolveScale(image.width, image.height, scale);
  const pt = (px) => Math.round(px / resolved.value);
  const shares = colorShares(image);
  const { bands, gaps } = contentBands(image, resolved.value);
  const notes = [];
  if (resolved.source === "assumed") {
    notes.push("The scale was not recognized from the image width, so 1 was assumed and points equal pixels. Pass --scale (3 for most iPhone screenshots, 2 for a Retina desktop).");
  }
  if (shares.background && shares.background.share < 40) {
    notes.push("The most common color covers under 40% of the area: the screen is image-heavy or has no flat background, so the color shares describe its images as much as its interface. Use --region on the interface part.");
  }
  if (bands.length < 3) notes.push("Fewer than three content bands were found: the gaps say little about rhythm.");
  return {
    file,
    width: image.width,
    height: image.height,
    scale: { ...resolved, pointWidth: round(image.width / resolved.value), pointHeight: round(image.height / resolved.value) },
    region,
    ...shares,
    bands: bands.map((band) => ({ y: band.y, height: band.height, left: band.left, yPt: pt(band.y), heightPt: pt(band.height), leftPt: pt(band.left) })),
    gaps: gaps.map((gap) => ({ y: gap.y, size: gap.size, yPt: pt(gap.y), sizePt: pt(gap.size) })),
    gapClusters: clusterValues(gaps.map((gap) => pt(gap.size))),
    bandHeightClusters: clusterValues(bands.map((band) => pt(band.height))),
    leftEdges: clusterValues(bands.map((band) => pt(band.left)), 2),
    notes,
  };
}

function printReport(report) {
  const s = report.scale;
  const scaleNote = s.source === "given" ? "given" : s.source === "matched" ? `matched ${s.pointWidth}pt wide` : "assumed";
  console.log(`Image: ${report.width} x ${report.height} px, scale ${s.value} (${scaleNote}) = ${s.pointWidth} x ${s.pointHeight} pt`);
  if (report.region) console.log(`Region: x ${report.region.x}, y ${report.region.y}, ${report.region.width} x ${report.region.height} px of the original`);
  console.log(`\nColor shares of the area (close colors can be listed apart):`);
  for (const color of report.colors) {
    console.log(`  ${color.hex}  ${String(color.share.toFixed(2)).padStart(6)}%  ${color.kind}${color.hue === null ? "" : `, hue ${color.hue}`}`);
  }
  console.log(`  Neutral ${report.totals.neutral}%, tinted neutral ${report.totals.tinted}%, chromatic ${report.totals.chromatic}%`);
  if (report.hueGroups.length) {
    console.log(`  Hue groups among the chromatic: ${report.hueGroups.map((group) => `${group.hue} deg ${group.share}% (${group.hex})`).join(", ")}`);
  } else console.log("  No chromatic color above 0.2% of the area.");
  console.log(`\nContent bands down the screen, in pt (y, height, left edge), with the gap after each:`);
  report.bands.forEach((band, index) => {
    const gap = report.gaps[index];
    console.log(`  y ${String(band.yPt).padStart(4)}  height ${String(band.heightPt).padStart(3)}  left ${String(band.leftPt).padStart(3)}${gap ? `   gap ${gap.sizePt}` : ""}`);
  });
  const list = (clusters) => clusters.map((cluster) => `${cluster.pt}pt x${cluster.count}`).join(", ") || "none";
  console.log(`\nGaps by size: ${list(report.gapClusters)}`);
  console.log(`Band heights: ${list(report.bandHeightClusters)}`);
  console.log(`Left edges: ${list(report.leftEdges)}`);
  for (const note of report.notes) console.log(`\nNote: ${note}`);
}

function parseArgs(argv) {
  const options = { files: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") options.json = true;
    else if (arg === "--scale") options.scale = Number(argv[++i]);
    else if (arg === "--region") {
      const parts = String(argv[++i] ?? "").split(",").map(Number);
      if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) throw new Error("--region needs x,y,width,height in pixels of the image.");
      options.region = { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
    } else if (arg.startsWith("--")) throw new Error(`Unknown option: ${arg}`);
    else options.files.push(arg);
  }
  return options;
}

function main(argv) {
  const options = parseArgs(argv);
  if (options.files.length !== 1) {
    console.error("Usage: node reference-measure.mjs <image.png> [--scale <n>] [--region <x,y,w,h>] [--json]");
    process.exitCode = 2;
    return;
  }
  let image = decodePng(fs.readFileSync(options.files[0]));
  if (options.region) image = cropImage(image, options.region);
  const report = measure(image, { scale: options.scale, file: options.files[0], region: options.region ?? null });
  if (options.json) console.log(JSON.stringify(report, null, 2));
  else printReport(report);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
