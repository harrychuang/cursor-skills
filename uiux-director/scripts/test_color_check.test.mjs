import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  TONES,
  buildScheme,
  checkCss,
  contrastRatio,
  THRESHOLDS,
  contrastReport,
  cvdReport,
  deltaE2000,
  deltaE2000Lab,
  hexToLab,
  simulateCvd,
  toneColor,
} from "./color-check.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "color-check.mjs");

test("contrast: black on white is 21:1 and #777777 on white just misses body text", () => {
  assert.equal(Math.round(contrastRatio("#000000", "#ffffff") * 100) / 100, 21);
  const grey = contrastReport("#777777", "#ffffff");
  assert.equal(grey.ratio, 4.48);
  assert.equal(grey.text, false);
  assert.equal(grey.large, true);
  assert.equal(grey.nonText, true);
});

test("contrast is symmetric", () => {
  assert.equal(contrastRatio("#1f3a68", "#f4f4f1"), contrastRatio("#f4f4f1", "#1f3a68"));
});

test("tones: every tone's L* is within 0.5 of the target and inside sRGB", () => {
  for (const key of ["#1f3a68", "#c62828", "#1b7a3a", "#f5c400", "#7a3e1d"]) {
    const scheme = buildScheme({ primary: key });
    for (const palette of Object.values(scheme.palettes)) {
      for (const tone of TONES) {
        const hex = palette.tones[tone];
        assert.match(hex, /^#[0-9a-f]{6}$/);
        assert.ok(Math.abs(hexToLab(hex)[0] - tone) <= 0.5, `${key} tone ${tone} → ${hex} has L* ${hexToLab(hex)[0]}`);
      }
    }
  }
});

test("tones keep the hue of the key color", () => {
  const hex = toneColor(282, 30, 40);
  const [, a, b] = hexToLab(hex);
  const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  assert.ok(Math.abs(hue - 282) < 3, `hue ${hue}`);
});

test("scheme: light and dark text pairs meet 4.5:1 and outline meets 3:1", () => {
  for (const key of ["#1f3a68", "#24525a", "#7a3e1d", "#f5c400"]) {
    const scheme = buildScheme({ primary: key, extras: { "sale": "#c62828", "in-stock": "#1b7a3a" } });
    for (const theme of ["light", "dark"]) {
      for (const pair of scheme.themes[theme].contrast) {
        assert.ok(pair.pass, `${key} ${theme} ${pair.fg} on ${pair.bg} is ${pair.ratio}:1`);
      }
    }
    assert.ok(contrastRatio(scheme.themes.light.roles["on-primary"], scheme.themes.light.roles.primary) >= 4.5);
  }
});

test("scheme: dark surfaces sit near tone 6 and dark primary near tone 80", () => {
  const scheme = buildScheme({ primary: "#1f3a68" });
  assert.ok(Math.abs(hexToLab(scheme.themes.dark.roles.surface)[0] - 6) <= 0.5);
  assert.ok(Math.abs(hexToLab(scheme.themes.dark.roles.primary)[0] - 80) <= 0.5);
  assert.ok(Math.abs(hexToLab(scheme.themes.light.roles.primary)[0] - 40) <= 0.5);
});

test("scheme: a light yellow brand color is flagged as not usable for actions", () => {
  const scheme = buildScheme({ primary: "#f5c400" });
  assert.equal(scheme.source.usableAsActionColor, false);
  assert.ok(scheme.source.againstLightSurface < 3);
  assert.ok(contrastRatio("#ffffff", scheme.themes.light.roles.primary) >= 4.5, "primary at tone 40 still works for actions");
});

test("color vision: sale red and in-stock green are hard to tell apart for deuteranopes", () => {
  const report = cvdReport("#c62828", "#1b7a3a");
  assert.equal(report.normal.result, "clear");
  assert.equal(report.deuteranopia.result, "not distinct");
  assert.equal(report.needsNonColorCue, true);
  assert.ok(report.lightnessDifference < 5);
});

test("color vision: a dark blue and a light yellow stay distinct", () => {
  const report = cvdReport("#1f3a68", "#f5c400");
  assert.equal(report.result, "clear");
  assert.equal(report.needsNonColorCue, false);
});

test("color vision: simulation leaves greys unchanged and ΔE of a color with itself is 0", () => {
  assert.equal(simulateCvd("#808080", "deuteranopia"), "#808080");
  assert.equal(deltaE2000("#c62828", "#c62828"), 0);
});

test("CIEDE2000 matches the published test data (Sharma, Wu & Dalal 2005)", () => {
  const pairs = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ];
  for (const [a, b, expected] of pairs) {
    assert.ok(Math.abs(deltaE2000Lab(a, b) - expected) < 1e-4, `${a} / ${b}: ${deltaE2000Lab(a, b)} ≠ ${expected}`);
  }
});

test("scheme reports color-vision checks for extension colors in both themes", () => {
  const scheme = buildScheme({ primary: "#1f3a68", extras: { "sale": "#c62828", "in-stock": "#1b7a3a" } });
  assert.equal(scheme.cvd.length, 2);
  assert.deepEqual(scheme.cvd.map((c) => c.theme).sort(), ["dark", "light"]);
});

test("check: finds failing on-* pairs per selector and resolves var() aliases", () => {
  const css = `
    :root {
      --md-ref-palette-primary-40: #8fa2d8; /* too light for white text */
      --md-sys-color-primary: var(--md-ref-palette-primary-40);
      --md-sys-color-on-primary: #ffffff;
      --md-sys-color-surface: #fbfbfc;
      --md-sys-color-on-surface: #191c21;
      --md-sys-color-outline: #e0e0e0;
    }
    [data-theme="dark"] {
      --md-sys-color-surface: #111318;
      --md-sys-color-on-surface: #e2e2e9;
      --md-sys-color-on-primary: #ffffff;
    }
    .glass { --md-sys-color-on-surface: rgba(0, 0, 0, 0.6); --md-sys-color-surface: #fff; }
  `;
  const result = checkCss(css, "theme.css");
  const fail = (sel, fg) => result.failures.some((f) => f.selector === sel && f.fg === fg);
  assert.ok(fail(":root", "--md-sys-color-on-primary"), "white on #8fa2d8 fails");
  assert.ok(fail(":root", "--md-sys-color-outline"), "outline below 3:1");
  assert.ok(!fail(":root", "--md-sys-color-on-surface"));
  assert.ok(!fail('[data-theme="dark"]', "--md-sys-color-on-surface"));
  const darkPrimary = result.results.find((r) => r.selector === '[data-theme="dark"]' && r.fg === "--md-sys-color-on-primary");
  assert.equal(darkPrimary.bgFromRoot, true);
  assert.ok(result.unresolved.some((u) => u.selector === ".glass"), "translucent colors are reported, not guessed");
});

test("scheme: a ratio that rounds to 4.5:1 but is below it is not usable for actions", () => {
  // White on #008769 is 4.497:1: it displays as 4.5:1 and still fails body text.
  assert.ok(contrastRatio("#ffffff", "#008769") < 4.5);
  const scheme = buildScheme({ primary: "#008769" });
  assert.equal(scheme.source.whiteTextOnIt, 4.5);
  assert.equal(scheme.source.usableAsActionColor, false);
  for (const theme of ["light", "dark"]) {
    for (const c of scheme.themes[theme].contrast) {
      assert.equal(c.pass, contrastRatio(c.fgHex, c.bgHex) >= THRESHOLDS[c.need], `${theme} ${c.fg} on ${c.bg}`);
    }
  }
});

test("scheme: black, grey, and white key colors give neutral palettes, not a hue made of rounding noise", () => {
  const isGrey = (hex) => hex.slice(1, 3) === hex.slice(3, 5) && hex.slice(3, 5) === hex.slice(5, 7);
  for (const key of ["#000000", "#333333", "#ffffff"]) {
    const scheme = buildScheme({ primary: key });
    assert.equal(scheme.source.achromatic, true, key);
    assert.equal(scheme.source.hue, null, key);
    for (const name of ["primary", "secondary", "tertiary", "neutral", "neutralVariant"]) {
      assert.equal(scheme.palettes[name].chroma, 0, `${key} ${name}`);
      for (const hex of Object.values(scheme.palettes[name].tones)) assert.ok(isGrey(hex), `${key} ${name} ${hex}`);
    }
  }
  const tinted = buildScheme({ primary: "#333333", secondary: "#1f3a68" });
  assert.ok(tinted.palettes.secondary.chroma > 0, "an explicit colored secondary keeps its hue");
  assert.equal(buildScheme({ primary: "#1f3a68" }).source.achromatic, false);
});

test("check: dark-mode blocks that only change the background are measured, and @media blocks stay separate", () => {
  const css = `
    :root {
      --md-sys-color-surface: #ffffff;
      --md-sys-color-on-surface: #1a1c1e;
      --md-sys-color-on-surface-variant: #9a9a9a;
    }
    @media (prefers-color-scheme: dark) {
      :root { --md-sys-color-surface: #121212; }
    }
    [data-theme="dark"] { --md-sys-color-surface: #2a2a2a; }
  `;
  const result = checkCss(css, "theme.css");
  const find = (selector, media, fg) => result.results.find((r) => r.selector === selector && r.media === media && r.fg === fg);
  const light = find(":root", null, "--md-sys-color-on-surface");
  assert.equal(light.bgHex, "#ffffff", "the @media :root block does not overwrite the light values");
  assert.equal(light.pass, true);
  const mediaDark = find(":root", "@media (prefers-color-scheme: dark)", "--md-sys-color-on-surface");
  assert.ok(mediaDark, "a background-only override inside @media is measured");
  assert.equal(mediaDark.pass, false);
  assert.equal(mediaDark.fgFromRoot, true);
  const themeDark = find('[data-theme="dark"]', null, "--md-sys-color-on-surface");
  assert.ok(themeDark && !themeDark.pass, "a background-only theme block is measured");
  const variant = find(":root", null, "--md-sys-color-on-surface-variant");
  assert.ok(variant, "on-surface-variant is measured on surface when surface-variant is not defined");
  assert.equal(variant.bg, "--md-sys-color-surface");
  assert.equal(variant.pass, false);
});

test("check: a pair whose background token is missing is listed, not skipped", () => {
  const result = checkCss(":root { --md-sys-color-on-primary: #ffffff; }", "theme.css");
  assert.equal(result.results.length, 0);
  assert.ok(result.unresolved.some((u) => u.fg === "--md-sys-color-on-primary" && /not defined/.test(u.reason)));
});

test("CLI: contrast, cvd, palette, and check run and print JSON", () => {
  const run = (...args) => JSON.parse(execFileSync(process.execPath, [SCRIPT, ...args, "--json"], { encoding: "utf8" }));
  assert.equal(run("contrast", "#000", "#fff").results[0].ratio, 21);
  assert.equal(run("cvd", "#c62828", "#1b7a3a").results[0].needsNonColorCue, true);
  const palette = run("palette", "--primary", "#1f3a68", "--extra", "sale=#c62828");
  assert.ok(palette.note.includes("approximate"));
  assert.ok(palette.themes.light.roles["sale"]);
  const usage = (() => {
    try {
      execFileSync(process.execPath, [SCRIPT, "nope"], { encoding: "utf8", stdio: "pipe" });
      return 0;
    } catch (error) {
      return error.status;
    }
  })();
  assert.equal(usage, 2);
});

test("CLI: run through a symbolic link (macOS /tmp), it still prints", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "color-link-"));
  try {
    const linked = path.join(folder, "scripts");
    fs.symlinkSync(path.dirname(SCRIPT), linked);
    const out = execFileSync("node", [path.join(linked, path.basename(SCRIPT)), "contrast", "#000000", "#ffffff"], { encoding: "utf8" });
    assert.match(out, /21:1/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
