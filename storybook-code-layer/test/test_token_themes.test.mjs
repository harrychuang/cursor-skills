// Theme blocks of a token file (template 1.14.0): the tokens.themes values a
// binding accepts, the index read from the scope rule and the theme rules after
// it, and a re-bind written into the block that sets the token, undone and
// reversed in that block.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { addon, loadPostcss, makeWorkspace } from "./helpers.mjs";
import { batch, fxTokenOp, treeFacts, treeHashes } from "./ops.mjs";

const { resolveConfig } = await addon("server/config.mjs");
const { buildIndex, serializeIndex } = await addon("server/index-builder.mjs");
const { createEngine } = await addon("server/transaction.mjs");
const postcss = await loadPostcss();
const quiet = { info() {}, warn() {}, error() {} };

const BASE = [
  ".sv-theme {",
  "  --t-ref-palette-primary40: #735C00;",
  "  --t-ref-palette-primary80: #E9C400;",
  "  --t-ref-palette-primary90: #FFE170;",
  "  --t-ref-color-blue-70: #10A0E2;",
  "  --t-sys-color-primary: var(--t-ref-palette-primary40);",
  "  --t-sys-color-secondary: var(--t-ref-color-blue-70);",
  "  --t-comp-seal-container-color: var(--t-sys-color-primary);",
  "}",
].join("\n");
const DARK = [".sv-theme.sv-theme--dark {", "  color-scheme: dark;", "  --t-sys-color-primary: var(--t-ref-palette-primary80);", "}"].join("\n");
const themed = (...blocks) => `/* themed tokens */\n${blocks.join("\n")}\n`;
const DARK_THEME = { name: "dark", selector: ".sv-theme.sv-theme--dark" };
const TIERS = [{ tier: "ref" }, { tier: "sys", writable: true }, { tier: "comp", writable: true }];

/** A workspace whose single token file is tokens/all.css (mirrored in sb/tokens/all.css); themes null leaves tokens.themes out. */
function workspace({ text = themed(BASE, DARK), themes = [DARK_THEME] } = {}) {
  return makeWorkspace({
    files: { "tokens/all.css": text, "sb/tokens/all.css": text },
    config: {
      tokens: {
        prefix: "t",
        scope: ".sv-theme",
        ...(themes === null ? {} : { themes }),
        entry: { source: "../tokens/all.css", mirror: "tokens/all.css" },
        tiers: TIERS,
        readonlySources: [],
      },
    },
  });
}

const themeOp = (token, from, to, theme, id = "op-1") => ({ ...fxTokenOp(token, from, to, id), ...(theme ? { theme } : {}) });
const changedLines = (before, after) => after.split("\n").filter((line, i) => line !== before.split("\n")[i]);

test("theme values: absent is no themes; 1 to 8 named compound selectors on the scope element; anything else is invalid", async () => {
  const { raw, projectRoot, configFile } = await workspace({ themes: null });
  const resolve = (themes) => {
    const tokens = { ...raw.tokens };
    if (themes === undefined) delete tokens.themes;
    else tokens.themes = themes;
    try {
      return { ok: true, themes: resolveConfig({ ...raw, tokens }, { projectRoot, configFile }).tokens.themes };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  };
  const DAY = { name: "day", selector: ".sv-theme.sv-theme--day" };
  assert.deepEqual(resolve(undefined), { ok: true, themes: [] });
  assert.deepEqual(resolve([DARK_THEME]), { ok: true, themes: [DARK_THEME] });
  assert.deepEqual(resolve([DARK_THEME, DAY]), { ok: true, themes: [DARK_THEME, DAY] });
  assert.deepEqual(resolve([{ name: "night", selector: ":root.night" }]), { ok: true, themes: [{ name: "night", selector: ":root.night" }] });
  const refused = [
    [[], "config.tokens.themes must list 1 to 8 themes"],
    [Array.from({ length: 9 }, (_, i) => ({ name: `t${i}`, selector: `.sv-theme.t${i}` })), "config.tokens.themes must list 1 to 8 themes"],
    [[{ name: "Dark", selector: ".sv-theme.sv-theme--dark" }], "config.tokens.themes[0].name must be lowercase letters, digits and hyphens"],
    [[{ name: "dark", selector: ".dark .sv-theme" }], "config.tokens.themes[0].selector must be one compound selector of classes and ids"],
    [[{ name: "dark", selector: "main" }], "config.tokens.themes[0].selector must be one compound selector of classes and ids"],
    [[{ name: "dark", selector: ".sv-theme" }], "config.tokens.themes[0].selector is the scope"],
    [[DARK_THEME, { name: "dark", selector: ".sv-theme.x" }], "config.tokens.themes[1].name is used twice"],
    [[DARK_THEME, { name: "night", selector: ".sv-theme.sv-theme--dark" }], "config.tokens.themes[1].selector is used twice"],
    [[{ name: "dark" }], "config.tokens.themes[0].selector must be one compound selector of classes and ids"],
    [[{ name: "dark", selector: ".sv-theme.d", extra: 1 }], "config.tokens.themes[0]"],
    ["dark", "config.tokens.themes must list 1 to 8 themes"],
  ];
  for (const [themes, message] of refused) {
    const result = resolve(themes);
    assert.equal(result.ok, false, JSON.stringify(themes));
    assert.ok(result.message.includes(message), `${JSON.stringify(themes)}: ${result.message}`);
  }
});

test("index with themes: theme declarations are recorded on their tokens; other top-level shapes disable token editing", async () => {
  const { config } = await workspace();
  const index = buildIndex({ config, postcss });
  const { tokens, tokenEditing, diagnostics } = index.tokenIndex;
  assert.deepEqual(tokenEditing, { ok: true, problems: [] });
  assert.deepEqual(diagnostics.filter((d) => d.code === "duplicate-token-declaration"), []);
  const primary = tokens.get("--t-sys-color-primary");
  assert.deepEqual([primary.duplicate, primary.alias, primary.line, primary.themeOnly], [false, "--t-ref-palette-primary40", 7, false]);
  assert.deepEqual(primary.themes, [{ theme: "dark", line: 13, rawValue: "var(--t-ref-palette-primary80)", declaredValue: "var(--t-ref-palette-primary80)", shape: "single-var", alias: "--t-ref-palette-primary80", duplicate: false }]);
  assert.deepEqual(tokens.get("--t-comp-seal-container-color").themes, []);
  assert.equal(tokens.has("color-scheme"), false);
  assert.equal([...tokens.values()].filter((t) => t.source === "tier").length, 7, "a theme declaration is not a new token");

  const served = serializeIndex(index, config).tokens;
  assert.deepEqual(served.themes, [DARK_THEME]);
  const item = served.items.find((t) => t.name === "--t-sys-color-primary");
  assert.deepEqual([item.themeOnly, item.themes.map((d) => [d.theme, d.line, d.declaredValue, d.alias, d.duplicate])], [false, [["dark", 13, "var(--t-ref-palette-primary80)", "--t-ref-palette-primary80", false]]]);

  const message = "tokens/all.css must contain exactly one top-level .sv-theme rule and, after it, at most one rule per theme of tokens.themes";
  const editingOf = async (text) => buildIndex({ config: (await workspace({ text })).config, postcss }).tokenIndex;
  const before = await editingOf(themed(DARK, BASE));
  assert.equal(before.tokenEditing.ok, false);
  assert.ok(before.tokenEditing.problems.includes(message), before.tokenEditing.problems.join("; "));
  const day = await editingOf(themed(BASE, DARK, ".sv-theme.sv-theme--day {\n  --t-sys-color-primary: var(--t-ref-palette-primary90);\n}"));
  assert.equal(day.tokenEditing.ok, false);
  assert.ok(day.tokenEditing.problems.includes(message), day.tokenEditing.problems.join("; "));
  const twice = await editingOf(themed(BASE, DARK, DARK));
  assert.ok(twice.tokenEditing.problems.includes(message), twice.tokenEditing.problems.join("; "));

  // A token only a theme declares is indexed, but resolves nowhere outside that theme.
  const glow = await editingOf(themed(BASE, ".sv-theme.sv-theme--dark {\n  --t-sys-color-glow: var(--t-ref-palette-primary90);\n}"));
  assert.deepEqual(glow.tokenEditing, { ok: true, problems: [] });
  const only = glow.tokens.get("--t-sys-color-glow");
  assert.deepEqual([only.themeOnly, only.declaredValue, only.alias, only.resolution, only.tier], [true, null, null, "undefined", "sys"]);
  assert.deepEqual(only.themes.map((d) => [d.theme, d.alias]), [["dark", "--t-ref-palette-primary90"]]);

  // Twice in one theme rule: a duplicate in that theme only.
  const dup = await editingOf(themed(BASE, ".sv-theme.sv-theme--dark {\n  --t-sys-color-primary: var(--t-ref-palette-primary80);\n  --t-sys-color-primary: var(--t-ref-palette-primary90);\n}"));
  const doubled = dup.tokens.get("--t-sys-color-primary");
  assert.deepEqual([doubled.duplicate, doubled.themes.length, doubled.themes[0].duplicate], [false, 1, true]);
  assert.ok(dup.diagnostics.some((d) => d.code === "duplicate-token-declaration" && d.token === "--t-sys-color-primary" && d.line === 13));

  // Without tokens.themes a theme rule still disables token editing, with the 1.13.0 wording.
  const plain = await workspace({ themes: null });
  assert.deepEqual(buildIndex({ config: plain.config, postcss }).tokenIndex.tokenEditing.problems, ["tokens/all.css must contain exactly one top-level .sv-theme rule"]);
});

test("a theme block re-bind through the API: only the dark line changes, the mirror follows, undo restores every byte", async () => {
  const { ws, config } = await workspace();
  const engine = createEngine({ config, postcss, log: quiet });
  const file = path.join(ws, "tokens/all.css");
  const before = fs.readFileSync(file, "utf8");
  const hashes = treeHashes(ws);
  const result = await engine.apply(batch([themeOp("--t-sys-color-primary", "--t-ref-palette-primary80", "--t-ref-palette-primary90", "dark")]));
  assert.equal(result.ok, true);
  const after = fs.readFileSync(file, "utf8");
  assert.deepEqual(changedLines(before, after), ["  --t-sys-color-primary: var(--t-ref-palette-primary90);"]);
  assert.equal(after.split("\n")[12], "  --t-sys-color-primary: var(--t-ref-palette-primary90);", "line 13 is in the dark rule");
  assert.equal(after.split("\n")[6], "  --t-sys-color-primary: var(--t-ref-palette-primary40);", "the base rule is unchanged");
  assert.ok(fs.readFileSync(file).equals(fs.readFileSync(path.join(ws, "sb/tokens/all.css"))), "mirror equals source");
  assert.deepEqual(result.expect.tokens, [{ token: "--t-sys-color-primary", value: "var(--t-ref-palette-primary90)", theme: "dark" }]);
  assert.equal(result.results[0].theme, "dark");
  await engine.undo({ applyId: result.applyId });
  assert.deepEqual(treeHashes(ws), hashes, "undo restores every byte");

  // Without a theme the same token is re-bound in the base rule; the dark line stays.
  const base = await engine.apply(batch([themeOp("--t-sys-color-primary", "--t-ref-palette-primary40", "--t-ref-color-blue-70", null)]));
  assert.deepEqual(changedLines(before, fs.readFileSync(file, "utf8")), ["  --t-sys-color-primary: var(--t-ref-color-blue-70);"]);
  assert.equal(fs.readFileSync(file, "utf8").split("\n")[6], "  --t-sys-color-primary: var(--t-ref-color-blue-70);");
  assert.deepEqual(base.expect.tokens, [{ token: "--t-sys-color-primary", value: "var(--t-ref-color-blue-70)" }]);
  await engine.undo({ applyId: base.applyId });
  assert.deepEqual(treeHashes(ws), hashes);

  // The before value is the theme declaration's; an unknown theme, or a theme without the token, is not a target.
  const refused = async (op, code) => assert.rejects(engine.apply(batch([op])), (e) => e.code === code, `expected ${code}`);
  await refused(themeOp("--t-sys-color-primary", "--t-ref-palette-primary40", "--t-ref-palette-primary90", "dark"), "stale-before");
  await refused(themeOp("--t-sys-color-primary", "--t-ref-palette-primary80", "--t-ref-palette-primary90", "night"), "locator-mismatch");
  await refused(themeOp("--t-comp-seal-container-color", "--t-sys-color-primary", "--t-sys-color-secondary", "dark"), "locator-mismatch");
  await refused(themeOp("--t-sys-color-primary", "--t-ref-palette-primary80", "--t-ref-palette-primary90", "Dark"), "schema-invalid");
  assert.deepEqual(treeHashes(ws), hashes, "nothing was written");
});

test("a theme-only token cannot be re-bound in the base rule, only in its theme", async () => {
  const text = themed(BASE, ".sv-theme.sv-theme--dark {\n  --t-sys-color-glow: var(--t-ref-palette-primary80);\n}");
  const { ws, config } = await workspace({ text });
  const engine = createEngine({ config, postcss, log: quiet });
  const hashes = treeHashes(ws);
  await assert.rejects(engine.apply(batch([themeOp("--t-sys-color-glow", "--t-ref-palette-primary80", "--t-ref-palette-primary90", null)])), (e) => e.code === "locator-mismatch");
  assert.deepEqual(treeHashes(ws), hashes);
  const result = await engine.apply(batch([themeOp("--t-sys-color-glow", "--t-ref-palette-primary80", "--t-ref-palette-primary90", "dark")]));
  assert.equal(result.ok, true);
  assert.match(fs.readFileSync(path.join(ws, "tokens/all.css"), "utf8"), /--t-sys-color-glow: var\(--t-ref-palette-primary90\);/);
  await engine.undo({ applyId: result.applyId });
  assert.deepEqual(treeHashes(ws), hashes);
});

test("reverse apply of a theme re-bind puts the dark line back and keeps a person's other edit", async () => {
  const { ws, config } = await workspace();
  const engine = createEngine({ config, postcss, log: quiet });
  const truth = path.join(ws, "tokens/all.css");
  const mirror = path.join(ws, "sb/tokens/all.css");
  const original = fs.readFileSync(truth, "utf8");
  const applied = await engine.apply(batch([themeOp("--t-sys-color-primary", "--t-ref-palette-primary80", "--t-ref-palette-primary90", "dark")]));
  for (const file of [truth, mirror]) fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("/* themed tokens */", "/* edited by hand */"));
  const facts = treeFacts(ws);
  await assert.rejects(engine.undo({ applyId: applied.applyId }), (e) => e.code === "undo-conflict" && e.details.canReverse === true);
  assert.deepEqual(treeFacts(ws), facts, "the refused undo wrote nothing");
  const reversed = await engine.reverse({ applyId: applied.applyId });
  assert.equal(reversed.mode, "reverse");
  assert.equal(fs.readFileSync(truth, "utf8"), original.replace("/* themed tokens */", "/* edited by hand */"));
  assert.ok(fs.readFileSync(truth).equals(fs.readFileSync(mirror)));
  assert.deepEqual(reversed.expect.tokens, [{ token: "--t-sys-color-primary", value: "var(--t-ref-palette-primary80)", theme: "dark" }]);
});
