// Tokens declared on a selector other than :root (template 1.13.0): the scope
// values a binding accepts, the index read from the scope rule, read-only
// sources, and a re-bind that rewrites the scope rule and is undone exactly.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { addon, loadPostcss, makeWorkspace } from "./helpers.mjs";
import { batch, fxTokenOp, treeHashes } from "./ops.mjs";

const { resolveConfig } = await addon("server/config.mjs");
const { buildIndex } = await addon("server/index-builder.mjs");
const { createEngine } = await addon("server/transaction.mjs");
const { findRootDeclaration } = await addon("shared/value-refs.mjs");
const postcss = await loadPostcss();
const quiet = { info() {}, warn() {}, error() {} };

const BODY = [
  "  --t-ref-color-red-60: #FE0B05;",
  "  --t-ref-color-blue-70: #10A0E2;",
  "  --t-sys-color-primary: var(--t-ref-color-red-60);",
  "  --t-sys-color-secondary: var(--t-ref-color-blue-70);",
  "  --t-comp-seal-container-color: var(--t-sys-color-primary);",
].join("\n");
const scoped = (selector = ".sv-theme", extra = "") => `/* scoped tokens */\n${selector} {\n${BODY}\n}\n${extra}`;
const TIERS = [{ tier: "ref" }, { tier: "sys" }, { tier: "comp", writable: true }];

/** A workspace whose single token file is tokens/all.css (mirrored in sb/tokens/all.css); scope null leaves tokens.scope out. */
function workspace({ text = scoped(), scope = ".sv-theme", chrome = null } = {}) {
  return makeWorkspace({
    files: { "tokens/all.css": text, "sb/tokens/all.css": text, ...(chrome ? { "sb/src/styles/chrome.css": chrome } : {}) },
    config: {
      tokens: {
        prefix: "t",
        ...(scope === null ? {} : { scope }),
        entry: { source: "../tokens/all.css", mirror: "tokens/all.css" },
        tiers: TIERS,
        readonlySources: ["src/styles/chrome.css"],
      },
    },
  });
}

test("scope values: absent is :root; one compound selector of an element name, classes and ids; anything else is invalid", async () => {
  const { raw, projectRoot, configFile } = await workspace();
  const resolve = (scope) => {
    const tokens = { ...raw.tokens };
    if (scope === undefined) delete tokens.scope;
    else tokens.scope = scope;
    try {
      return { ok: true, scope: resolveConfig({ ...raw, tokens }, { projectRoot, configFile }).tokens.scope };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  };
  assert.deepEqual(resolve(undefined), { ok: true, scope: ":root" });
  assert.deepEqual(resolve(".sv-theme"), { ok: true, scope: ".sv-theme" });
  assert.deepEqual(resolve("main.app#root"), { ok: true, scope: "main.app#root" });
  assert.deepEqual(resolve(":root"), { ok: true, scope: ":root" });
  const message = "config.tokens.scope must be :root or one compound selector of an element name, classes and ids";
  for (const bad of [".app .theme", ".a, .b", "[data-theme]", "", ".a > .b", ":hover", 7]) {
    const result = resolve(bad);
    assert.equal(result.ok, false, JSON.stringify(bad));
    assert.ok(result.message.includes(message), `${JSON.stringify(bad)}: ${result.message}`);
  }
});

test("index under a scope: tokens come from the one top-level scope rule; any other top level disables token editing", async () => {
  const { config } = await workspace();
  const { tokens, tokenEditing, files } = buildIndex({ config, postcss }).tokenIndex;
  assert.deepEqual(tokenEditing, { ok: true, problems: [] });
  const token = tokens.get("--t-comp-seal-container-color");
  assert.deepEqual([token.tier, token.writable, token.inRoot, token.line, token.resolvedValue], ["comp", true, true, 7, "#FE0B05"]);
  assert.equal(files.find((f) => f.id === "tokens:file").singleRoot, true);

  const problemsOf = async (text) => buildIndex({ config: (await workspace({ text })).config, postcss }).tokenIndex.tokenEditing;
  const root = await problemsOf(scoped(":root"));
  assert.equal(root.ok, false);
  assert.ok(root.problems.some((p) => p === "tokens/all.css must contain exactly one top-level .sv-theme rule"), root.problems.join("; "));
  const themed = await problemsOf(scoped(".sv-theme", ".sv-theme.sv-theme--dark {\n  --t-sys-color-primary: var(--t-ref-color-blue-70);\n}\n"));
  assert.equal(themed.ok, false);
  assert.ok(themed.problems.some((p) => p === "tokens/all.css must contain exactly one top-level .sv-theme rule"));

  // Without a scope the rule is :root, with the 1.12.0 wording.
  const plain = await workspace({ text: scoped(":root"), scope: null });
  assert.equal(plain.config.tokens.scope, ":root");
  assert.deepEqual(buildIndex({ config: plain.config, postcss }).tokenIndex.tokenEditing, { ok: true, problems: [] });
  const wrong = await workspace({ text: scoped(".sv-theme"), scope: null });
  assert.ok(buildIndex({ config: wrong.config, postcss }).tokenIndex.tokenEditing.problems.includes("tokens/all.css must contain exactly one top-level :root rule"));
});

test("read-only sources: declarations on :root and on the scope are root declarations; other selectors are variants", async () => {
  const chrome = ":root {\n  --t-sys-chrome-a: 1px;\n}\n.sv-theme {\n  --t-sys-chrome-b: 2px;\n}\n.other {\n  --t-sys-chrome-c: 3px;\n}\n";
  const { config } = await workspace({ chrome });
  const { tokens } = buildIndex({ config, postcss }).tokenIndex;
  const facts = (name) => {
    const t = tokens.get(name);
    return [t.source, t.inRoot, t.rootless, t.declaredValue];
  };
  assert.deepEqual(facts("--t-sys-chrome-a"), ["readonly", true, false, "1px"]);
  assert.deepEqual(facts("--t-sys-chrome-b"), ["readonly", true, false, "2px"]);
  assert.deepEqual(facts("--t-sys-chrome-c"), ["readonly", false, true, null]);
});

test("a re-bind under a scope rewrites the scope rule: one line changes, the mirror follows, undo restores every byte", async () => {
  const { ws, config } = await workspace();
  const engine = createEngine({ config, postcss, log: quiet });
  const file = path.join(ws, "tokens/all.css");
  const before = fs.readFileSync(file, "utf8");
  const facts = treeHashes(ws);
  const result = await engine.apply(batch([fxTokenOp("--t-comp-seal-container-color", "--t-sys-color-primary", "--t-sys-color-secondary")]));
  assert.equal(result.ok, true);
  const after = fs.readFileSync(file, "utf8");
  const changed = after.split("\n").filter((line, i) => line !== before.split("\n")[i]);
  assert.deepEqual(changed, ["  --t-comp-seal-container-color: var(--t-sys-color-secondary);"]);
  assert.ok(fs.readFileSync(file).equals(fs.readFileSync(path.join(ws, "sb/tokens/all.css"))), "mirror equals source");
  await engine.undo({ applyId: result.applyId });
  assert.deepEqual(treeHashes(ws), facts, "undo restores every byte");
});

test("findRootDeclaration finds a declaration in the given block only", () => {
  const text = scoped(".sv-theme");
  assert.equal(findRootDeclaration(text, "--t-sys-color-primary"), null, ":root by default");
  const found = findRootDeclaration(text, "--t-sys-color-primary", ".sv-theme");
  assert.equal(found.value, "var(--t-ref-color-red-60)");
  assert.equal(text.slice(found.valueStart, found.valueEnd), "var(--t-ref-color-red-60)");
  assert.equal(findRootDeclaration(`:root {\n${BODY}\n}\n`, "--t-sys-color-primary").value, "var(--t-ref-color-red-60)");
});
