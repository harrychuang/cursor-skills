// The three token tiers in one file (template 1.12.0): binding shapes, tiers
// told apart by name prefix, per-tier writability of re-binds, one write per
// batch, mirror and undo.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { addon, loadPostcss, makeWorkspace } from "./helpers.mjs";
import { batch, fxTokenOp, sha, treeHashes } from "./ops.mjs";

const { resolveConfig } = await addon("server/config.mjs");
const { buildIndex } = await addon("server/index-builder.mjs");
const { createEngine } = await addon("server/transaction.mjs");
const postcss = await loadPostcss();
const quiet = { info() {}, warn() {}, error() {} };

const ALL_TIERS = [
  "/* all tiers — ō */",
  ":root {",
  "  --t-ref-color-red-60: #FE0B05;",
  "  --t-ref-color-blue-70: #10A0E2;",
  "  --t-ref-radius-4: 4px;",
  "  --t-ref-radius-8: 8px;",
  "  --t-ref-size-24: 24px;",
  "  --t-sys-color-primary: var(--t-ref-color-red-60);",
  "  --t-sys-color-secondary: var(--t-ref-color-blue-70);",
  "  --t-sys-shape-corner-sm: var(--t-ref-radius-4);",
  "  --t-sys-shape-corner-md: var(--t-ref-radius-8);",
  "  --t-sys-size-min: var(--t-ref-size-24);",
  "  --t-comp-seal-container-color: var(--t-sys-color-primary);   /* voice */",
  "  --t-comp-seal-shape: var(--t-sys-shape-corner-sm);",
  "}",
  "",
].join("\n");

const SINGLE_TIERS = [{ tier: "ref" }, { tier: "sys" }, { tier: "comp", writable: true }];

/** A workspace whose tokens live in tokens/all.css (mirrored in sb/tokens/all.css). */
function single({ text = ALL_TIERS, tiers = SINGLE_TIERS } = {}) {
  return makeWorkspace({
    files: { "tokens/all.css": text, "sb/tokens/all.css": text },
    config: {
      tokens: {
        prefix: "t",
        entry: { source: "../tokens/all.css", mirror: "tokens/all.css" },
        tiers,
        readonlySources: ["src/styles/chrome.css"],
      },
    },
  });
}

test("tier shapes: one file for all tiers is valid; mixed shapes and a tier mirror without a source are not", async () => {
  const { raw, projectRoot, configFile } = await single();
  const shape = (tiers) => {
    try {
      const config = resolveConfig({ ...raw, tokens: { ...raw.tokens, tiers } }, { projectRoot, configFile });
      return { ok: true, layout: config.tokens.layout, sources: [...new Set(config.tokens.tiers.map((t) => path.basename(t.source)))] };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  };
  const files = [
    { tier: "ref", source: "../tokens/tokens-ref.css" },
    { tier: "sys", source: "../tokens/tokens-sys.css" },
    { tier: "comp", source: "../tokens/tokens-comp.css", writable: true },
  ];
  assert.deepEqual(shape(files), { ok: true, layout: "tier-files", sources: ["tokens-ref.css", "tokens-sys.css", "tokens-comp.css"] });
  assert.deepEqual(shape(SINGLE_TIERS), { ok: true, layout: "single-file", sources: ["all.css"] });
  const mixed = shape([files[0], files[1], { tier: "comp", writable: true }]);
  assert.equal(mixed.ok, false);
  assert.match(mixed.message, /every tier names its own source file, or none does/);
  const mirrored = shape([{ tier: "ref" }, { tier: "sys" }, { tier: "comp", mirror: "x.css" }]);
  assert.equal(mirrored.ok, false);
  assert.match(mirrored.message, /a tier without source is mirrored by tokens\.entry\.mirror/);
  const refWritable = shape([{ tier: "ref", writable: true }, { tier: "sys" }, { tier: "comp" }]);
  assert.equal(refWritable.ok, false);
  assert.match(refWritable.message, /the ref tier cannot be writable/);

  const { config } = await single();
  assert.ok(config.tokens.tiers.every((t) => t.source === config.tokens.entry.source && t.mirror === config.tokens.entry.mirror), "each tier points at the entry file and its mirror");
});

test("tier by prefix: each declaration of the file is a token of its tier; a name without a tier is not a design token", async () => {
  const text = ALL_TIERS.replace("}\n", "  --t-brand-glow: 4px;\n}\n");
  const { config } = await single({ text });
  const index = buildIndex({ config, postcss });
  const { tokens, tokenEditing, diagnostics, files, entry } = index.tokenIndex;
  assert.deepEqual(tokenEditing, { ok: true, problems: [] });
  const facts = (name) => {
    const t = tokens.get(name);
    return t ? [t.tier, t.writable, t.source, t.file] : null;
  };
  assert.deepEqual(facts("--t-ref-color-red-60"), ["ref", false, "tier", "tokens/all.css"]);
  assert.deepEqual(facts("--t-sys-color-primary"), ["sys", false, "tier", "tokens/all.css"]);
  assert.deepEqual(facts("--t-comp-seal-shape"), ["comp", true, "tier", "tokens/all.css"]);
  assert.equal(facts("--t-brand-glow"), null);
  assert.deepEqual(diagnostics.filter((d) => d.code === "token-without-tier").map((d) => d.token), ["--t-brand-glow"]);
  assert.equal(tokens.get("--t-comp-seal-shape").resolvedValue, "4px", "the chain resolves inside the one file");
  const tokenFiles = files.filter((f) => f.id.startsWith("tokens:"));
  assert.deepEqual(tokenFiles.map((f) => [f.id, f.role, f.source, f.writable, f.tokenCount]), [["tokens:file", "tiers", "tokens/all.css", true, 12]]);
  assert.deepEqual(tokenFiles[0].tiers, ["ref", "sys", "comp"]);
  assert.equal(entry.devId, fs.realpathSync(config.tokens.entry.mirror), "the served file is the mirror, as for an entry");
  assert.deepEqual(index.tokenIndex.mirrors.map((m) => [m.id, m.inSync]), [["tokens:file", true]], "one mirror pair");
});

test("a second top-level rule disables token editing with a problem naming the file", async () => {
  const { config } = await single({ text: `${ALL_TIERS}.dark {\n  --t-sys-color-primary: var(--t-ref-color-blue-70);\n}\n` });
  const { tokenEditing } = buildIndex({ config, postcss }).tokenIndex;
  assert.equal(tokenEditing.ok, false);
  assert.ok(tokenEditing.problems.some((p) => /tokens\/all\.css must contain exactly one top-level :root rule/.test(p)), tokenEditing.problems.join("; "));
});

test("which re-binds are accepted: each tier keeps its writability inside one file", async () => {
  const closed = await single();
  const engine = createEngine({ config: closed.config, postcss, log: quiet });
  const file = path.join(closed.ws, "tokens/all.css");
  const before = fs.readFileSync(file, "utf8");
  const facts = treeHashes(closed.ws);

  await assert.rejects(engine.apply(batch([fxTokenOp("--t-sys-color-primary", "--t-ref-color-red-60", "--t-ref-color-blue-70")])), (e) => e.code === "tier-not-writable" && e.details.tier === "sys");
  await assert.rejects(engine.apply(batch([fxTokenOp("--t-ref-radius-4", "--t-ref-radius-8", "--t-ref-size-24")])), (e) => e.code === "tier-not-writable" && e.details.tier === "ref");
  assert.deepEqual(treeHashes(closed.ws), facts, "refusals write nothing");

  const result = await engine.apply(batch([fxTokenOp("--t-comp-seal-shape", "--t-sys-shape-corner-sm", "--t-sys-shape-corner-md")]));
  assert.equal(result.ok, true);
  const after = fs.readFileSync(file, "utf8");
  const changed = before.split("\n").filter((line, i) => line !== after.split("\n")[i]);
  assert.deepEqual(changed, ["  --t-comp-seal-shape: var(--t-sys-shape-corner-sm);"], "one line of the file changes");
  assert.ok(after.includes("  --t-comp-seal-shape: var(--t-sys-shape-corner-md);"));
  assert.ok(fs.readFileSync(file).equals(fs.readFileSync(path.join(closed.ws, "sb/tokens/all.css"))), "mirror equals source");
  await engine.undo({ applyId: result.applyId });
  assert.deepEqual(treeHashes(closed.ws), facts, "undo restores every byte");

  const open = await single({ tiers: [{ tier: "ref" }, { tier: "sys", writable: true }, { tier: "comp", writable: true }] });
  const openEngine = createEngine({ config: open.config, postcss, log: quiet });
  const sys = await openEngine.apply(batch([fxTokenOp("--t-sys-color-primary", "--t-ref-color-red-60", "--t-ref-color-blue-70")]));
  assert.equal(sys.ok, true);
  assert.ok(fs.readFileSync(path.join(open.ws, "tokens/all.css"), "utf8").includes("  --t-sys-color-primary: var(--t-ref-color-blue-70);"));
  await assert.rejects(openEngine.apply(batch([fxTokenOp("--t-ref-radius-4", "--t-ref-radius-8", "--t-ref-size-24")])), (e) => e.code === "tier-not-writable" && e.details.tier === "ref", "the ref tier is never written");
});

test("two tiers in one batch: the file is written once, the mirror follows, undo restores both", async () => {
  const { ws, config } = await single({ tiers: [{ tier: "ref" }, { tier: "sys", writable: true }, { tier: "comp", writable: true }] });
  const engine = createEngine({ config, postcss, log: quiet });
  const file = path.join(ws, "tokens/all.css");
  const mirror = path.join(ws, "sb/tokens/all.css");
  const before = { file: sha(file), mirror: sha(mirror) };
  const text = fs.readFileSync(file, "utf8");
  const result = await engine.apply(
    batch([
      fxTokenOp("--t-comp-seal-shape", "--t-sys-shape-corner-sm", "--t-sys-shape-corner-md", "op-1"),
      fxTokenOp("--t-sys-color-primary", "--t-ref-color-red-60", "--t-ref-color-blue-70", "op-2"),
    ]),
  );
  assert.equal(result.ok, true);
  assert.deepEqual(result.files.map((f) => [f.file, f.role]), [["tokens/all.css", "token-source"], ["sb/tokens/all.css", "token-mirror"]], "one write of the file and one of its mirror");
  const after = fs.readFileSync(file, "utf8");
  assert.equal(text.split("\n").filter((line, i) => line !== after.split("\n")[i]).length, 2, "both lines changed");
  assert.ok(fs.readFileSync(file).equals(fs.readFileSync(mirror)));
  assert.deepEqual(engine.state().undoStack.map((u) => u.applyId), [result.applyId], "one apply");
  await engine.undo({ applyId: result.applyId });
  assert.deepEqual({ file: sha(file), mirror: sha(mirror) }, before);
});

test("a drifted mirror of the one file is one pair: applies wait for one sync, which writes it once", async () => {
  const drifted = ALL_TIERS.replace("--t-comp-seal-shape: var(--t-sys-shape-corner-sm)", "--t-comp-seal-shape: var(--t-sys-shape-corner-md)");
  const { ws, config } = await makeWorkspace({
    files: { "tokens/all.css": ALL_TIERS, "sb/tokens/all.css": drifted },
    config: { tokens: { prefix: "t", entry: { source: "../tokens/all.css", mirror: "tokens/all.css" }, tiers: SINGLE_TIERS, readonlySources: [] } },
  });
  const engine = createEngine({ config, postcss, log: quiet });
  await assert.rejects(engine.apply(batch([fxTokenOp("--t-comp-seal-container-color", "--t-sys-color-primary", "--t-sys-color-secondary")])), (e) => e.code === "mirror-drift" && e.details.mirrors.map((m) => m.id).join() === "tokens:file");
  assert.deepEqual((await engine.syncMirror({ dryRun: true })).changed, ["sb/tokens/all.css"]);
  assert.deepEqual((await engine.syncMirror({})).changed, ["sb/tokens/all.css"]);
  assert.ok(fs.readFileSync(path.join(ws, "tokens/all.css")).equals(fs.readFileSync(path.join(ws, "sb/tokens/all.css"))));
  assert.equal((await engine.apply(batch([fxTokenOp("--t-comp-seal-container-color", "--t-sys-color-primary", "--t-sys-color-secondary")]))).ok, true);
});
