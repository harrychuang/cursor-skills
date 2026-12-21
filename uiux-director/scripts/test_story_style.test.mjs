// Tests for story-style.mjs: finding a project's colors and typefaces, checking a `style` block,
// and turning it into the colors and faces a story page and a film use.
// Run with: node --test uiux-director/scripts/test_story_style.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { contrast, findStyle, formatStyle, isColor, mix, normalize, resolveStyle, roleOf, validateStyle } from "./story-style.mjs";

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

// A project folder with the given files, each path relative to its root.
function project(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "story-style-"));
  made.push(root);
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(root, ...name.split("/"));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  return root;
}

const DIRECTION = [
  "# Design Direction",
  "",
  "### Key Colors",
  "",
  "| Key color | Value | Source or audience reason | Confirmation |",
  "| --- | --- | --- | --- |",
  "| primary | #1f5c4d | 品牌綠 | confirmed |",
  "| error | #b3261e | | |",
  "",
  "### System Color Roles",
  "",
  "| Role | Light value or alias | Dark value or alias | Meaning in this product | Confirmation |",
  "| --- | --- | --- | --- | --- |",
  "| surface | var(--md-ref-neutral-98) | | | |",
  "| on-surface | `#1b1c1a` | | | |",
  "",
  "| Item | Plan | Tokens | Confirmation |",
  "| --- | --- | --- | --- |",
  '| Font stacks | brand: `"Brand Sans", "PingFang TC", sans-serif`; plain: `"Inter", "Noto Sans TC", sans-serif` | | |',
  "| Delivery | `src/fonts/brand.woff2`, woff2, 40 KB | | |",
  "",
].join("\n");

// ---------- the basics ----------

test("colors are written as #rgb or #rrggbb, and their contrast is the WCAG ratio", () => {
  assert.equal(isColor("#fff"), true);
  assert.equal(isColor("#1F5C4D"), true);
  assert.equal(isColor("rgb(0,0,0)"), false);
  assert.equal(normalize("#FFF"), "#ffffff");
  assert.equal(contrast("#000000", "#ffffff").toFixed(1), "21.0");
  assert.equal(contrast("#777777", "#ffffff").toFixed(2), "4.48");
  assert.equal(mix("#000000", "#ffffff", 0.5), "#808080");
});

test("a name says which role its color plays, and a name of a line or a color on another says none", () => {
  assert.equal(roleOf("INK"), "text");
  assert.equal(roleOf("colorTextSecondary"), "muted");
  assert.equal(roleOf("md-sys-color-primary"), "accent");
  assert.equal(roleOf("BRAND"), "accent");
  assert.equal(roleOf("paper"), "surface");
  assert.equal(roleOf("pageBg"), "background");
  assert.equal(roleOf("danger"), "attention");
  assert.equal(roleOf("md-sys-color-on-primary"), null);
  assert.equal(roleOf("borderColor"), null);
  assert.equal(roleOf("primary-container"), null);
  assert.equal(roleOf("sheep"), undefined);
});

// ---------- checking a style block ----------

test("a style block is checked role by role, and its font files must be inside the project", () => {
  const root = project({ "fonts/brand.woff2": "font" });
  assert.deepEqual(validateStyle(undefined, root), []);
  assert.deepEqual(validateStyle({ background: "#f6f4ef", font: '"Inter", sans-serif', fonts: [{ family: "Brand", file: "fonts/brand.woff2", weight: "700" }], source: "src/a.css" }, root), []);
  const problems = validateStyle(
    {
      backdrop: "#000",
      text: "black",
      font: "Inter; } body { color: red",
      fonts: [{ family: "Brand", file: "../outside.woff2" }, { family: "Gone", file: "fonts/gone.woff2" }, { family: "Bad", file: "fonts/brand.exe" }],
    },
    root,
  );
  assert.equal(problems.length, 6, problems.join("\n"));
  assert.match(problems.join("\n"), /backdrop is not a role a story knows/);
  assert.match(problems.join("\n"), /text "black" is not a color/);
  assert.match(problems.join("\n"), /font is not a font stack/);
  assert.match(problems.join("\n"), /fonts 1: \.\.\/outside\.woff2 is outside the project/);
  assert.match(problems.join("\n"), /fonts 2: fonts\/gone\.woff2 does not exist/);
  assert.match(problems.join("\n"), /fonts 3: file is not a \.woff2/);
  assert.deepEqual(validateStyle(["#fff"]), ["style is not an object"]);
});

// ---------- resolving a style into the page's colors and faces ----------

test("a light background gives a light page, a dark one a dark page, and without one the page keeps its own", () => {
  assert.equal(resolveStyle({ background: "#f6f4ef" }).theme, "light");
  assert.equal(resolveStyle({ background: "#101418" }).theme, "dark");
  assert.equal(resolveStyle({}, { theme: "dark" }).theme, "dark");
  assert.equal(resolveStyle({}, { theme: "light" }).theme, "light");
});

test("the project's colors become the page's variables, and words stay readable on it", () => {
  const look = resolveStyle({ background: "#f6f4ef", text: "#3b3340", accent: "#1f5c4d", attention: "#b3261e", waiting: "#ffd44d" });
  assert.deepEqual(look.notes, []);
  assert.match(look.css, /--md-sys-color-background: #f6f4ef;/);
  assert.match(look.css, /--md-sys-color-on-background: #3b3340;/);
  assert.match(look.css, /--md-sys-color-primary: #1f5c4d;/);
  assert.match(look.css, /--story-attention: #b3261e;/);
  assert.match(look.css, /--story-waiting: #ffd44d;/);
  for (const [word, ground] of [["text", "background"], ["muted", "background"], ["text", "surface"], ["waitText", "waitBackground"], ["okText", "okBackground"]]) {
    assert.ok(contrast(look.colors[word], look.colors[ground]) >= 4.5, `${word} on ${ground}: ${contrast(look.colors[word], look.colors[ground]).toFixed(2)}`);
  }
  assert.notEqual(look.colors.surface, look.colors.background, "a surface is made when none is given");
});

test("a text color too faint for the background gives way, and build says what took its place", () => {
  const look = resolveStyle({ background: "#ffffff", text: "#bbbbbb" });
  assert.ok(contrast(look.colors.text, "#ffffff") >= 4.5);
  assert.match(look.notes.join("\n"), /style: text #bbbbbb has a contrast of 1\.\d\d on the page, under 4\.5; #\w{6} is used/);
});

test("a faint brand color keeps its hue, made only as much deeper as the page needs", () => {
  const look = resolveStyle({ background: "#f6f4ef", text: "#3b3340", accent: "#f2c14e" });
  const accent = look.colors.accent;
  assert.notEqual(accent, "#f2c14e");
  assert.ok(contrast(accent, "#f6f4ef") >= 3, `the accent reaches 3:1 (${contrast(accent, "#f6f4ef").toFixed(2)})`);
  assert.ok(contrast(accent, "#f6f4ef") < 4.5, "and goes no deeper than it needs");
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(accent.slice(at, at + 2), 16));
  assert.ok(r > g && g > b, `${accent} is still a yellow`);
  assert.match(look.notes.join("\n"), /accent: #f2c14e has a contrast of 1\.\d\d on the page's background, under 3; #\w{6}, the same hue moved toward the text, is used/);
});

test("the older accent of a story file is used when the style names none", () => {
  assert.equal(resolveStyle({ background: "#ffffff" }, { accent: "#1f5c4d" }).colors.accent, "#1f5c4d");
  assert.equal(resolveStyle({ background: "#ffffff", accent: "#0b57d0" }, { accent: "#1f5c4d" }).colors.accent, "#0b57d0");
});

test("a project's typefaces come first, Chinese faces before the generic family, and its font files go inside the page", () => {
  const root = project({ "fonts/brand.woff2": "wOF2-pretend" });
  const look = resolveStyle({ font: '"Inter", sans-serif', display: '"Brand Sans", serif', mono: '"JetBrains Mono", monospace', fonts: [{ family: "Brand Sans", file: "fonts/brand.woff2", weight: "700" }] }, { root });
  assert.match(look.fonts.font, /^"Inter", .*"PingFang TC".*, sans-serif$/);
  assert.match(look.fonts.display, /^"Brand Sans", .*serif$/);
  assert.ok(!/sans-serif/.test(look.fonts.display.split(",").slice(1).join(",")), "a serif stack keeps a serif fallback");
  assert.equal(look.fonts.mono, '"JetBrains Mono", monospace');
  assert.match(look.css, /@font-face \{ font-family: "Brand Sans"; src: url\(data:font\/woff2;base64,[A-Za-z0-9+/=]+\) format\("woff2"\); font-weight: 700;/);
  assert.match(look.css, /--font-display: "Brand Sans"/);
  const plain = resolveStyle({});
  assert.match(plain.fonts.font, /^system-ui, /);
});

// ---------- finding the look in a project ----------

test("the recorded direction decides first: its key colors, color roles, font stacks, and font files", () => {
  const root = project({
    "product-design/DESIGN_DIRECTION.md": DIRECTION,
    "src/tokens.css": ":root { --md-ref-neutral-98: #faf9f6; --md-sys-color-primary: #ff0000; }\nbody { background: #ffffff; color: #222222; font-family: system-ui, sans-serif; }",
    "src/fonts/brand.woff2": "font",
    "src/fonts.css": '@font-face { font-family: "Brand Sans"; src: url("./fonts/brand.woff2") format("woff2"); font-weight: 700; }',
  });
  const found = findStyle(root);
  assert.equal(found.style.accent, "#1f5c4d", "the direction's primary wins over a token");
  assert.equal(found.style.attention, "#b3261e");
  assert.equal(found.style.surface, "#faf9f6", "a role written as var() is read through the stylesheets");
  assert.equal(found.style.text, "#1b1c1a");
  assert.equal(found.style.display, '"Brand Sans", "PingFang TC", sans-serif');
  assert.equal(found.style.font, '"Inter", "Noto Sans TC", sans-serif');
  assert.equal(found.style.background, "#ffffff", "the page's own background, which the direction does not give");
  assert.deepEqual(found.style.fonts, [{ family: "Brand Sans", file: "src/fonts/brand.woff2", weight: "700" }]);
  assert.equal(found.chosen.accent.file, "product-design/DESIGN_DIRECTION.md");
  assert.deepEqual(validateStyle(found.style, root), []);
});

test("without a direction, the page's own rules and the named values of the code give the look", () => {
  const root = project({
    "src/app.css": ":root { --paper: #f6f4ef; --ink: #3b3340; }\nhtml, body { background: var(--paper); color: var(--ink); font-family: \"Helvetica Neue\", Arial, sans-serif; }\n.chip { background: #f2c14e; }",
    "src/theme.ts": "export const INK = '#3B3340';\nexport const SOFT = '#6f6776';\nexport const BRAND = '#3e9b5f';\nexport const MONO_FONT = '\"SF Mono\", Menlo, monospace';\n",
    "node_modules/lib/index.css": "body { background: #000000; color: #ffffff; }",
    ".cache/x.css": "body { background: #000000; }",
    "dist/app.css": "body { background: #000000; }",
  });
  const found = findStyle(root);
  assert.equal(found.style.background, "#f6f4ef");
  assert.equal(found.style.text, "#3b3340");
  assert.equal(found.style.muted, "#6f6776");
  assert.equal(found.style.accent, "#3e9b5f");
  assert.equal(found.style.font, '"Helvetica Neue", Arial, sans-serif');
  assert.equal(found.style.mono, '"SF Mono", Menlo, monospace');
  assert.ok(!("surface" in found.style), "the paper is the page's background, not a card");
  assert.equal(found.scanned, 2, "built, installed, and hidden folders are not read");
  assert.match(found.style.source, /src\/app\.css/);
});

test("a project with nothing to find gives an empty style, and the report says what was not found", () => {
  const root = project({ "README.md": "# nothing" });
  const found = findStyle(root);
  assert.deepEqual(found.style, {});
  const text = formatStyle(found);
  assert.match(text, /^style: 0 files read/);
  assert.match(text, /- background: not found \(the page keeps its own\)/);
  assert.match(text, /- accent: not found \(the page uses a quiet mark\)/);
  assert.match(text, /story\.md › The Project's Look/);
});

test("the report names where each value was found, the other candidates, and the colors used most", () => {
  const root = project({
    "src/a.css": "body { background: #ffffff; color: #222222; }\n.x { color: #e8675a; }",
    "src/b.ts": "const accent = '#e8675a';\nconst primary = '#0b57d0';\nconst primaryColor = '#0b57d0';",
  });
  const found = findStyle(root);
  const text = formatStyle(found);
  assert.equal(found.style.accent, "#0b57d0", "the value named in more places wins");
  assert.match(text, /- accent: #0b57d0 {2}primary at src\/b\.ts:2, 2 places; also #e8675a \(accent, src\/b\.ts:1\)/);
  assert.match(text, /colors used most: /);
  assert.match(text, /"background": "#ffffff"/);
});
