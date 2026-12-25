// Fallbacks and aliases (template 1.15.0): a var() with a literal fallback is
// re-bound like one without, its fallback replaced with the new token's value;
// an alias custom property declared in a component stylesheet is rewritten as a
// declaration re-bind, undone and reversed with its fallback.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { addon, FIXTURE_FILES, loadPostcss, makeWorkspace } from "./helpers.mjs";
import { batch, fxDeclOp, treeFacts, treeHashes } from "./ops.mjs";

const refs = await addon("shared/value-refs.mjs");
const { createEngine } = await addon("server/transaction.mjs");
const postcss = await loadPostcss();
const quiet = { info() {}, warn() {}, error() {} };

const SEAL = "sb/src/components/seal/Seal.css";
const ALIAS_RULES = [
  ".t-alias-host {",
  "  --demo-accent: var(--t-sys-color-primary, #FE0B05);",
  "  --demo-tight: var(--t-sys-color-primary,#FE0B05);",
  "  --demo-nested: var(--t-sys-color-primary, var(--t-sys-color-secondary));",
  "}",
  ".t-seal__note {",
  "  color: var(--demo-accent);",
  "}",
  "",
].join("\n");

/** The fixture with an alias host rule (ordinal 2) and a rule that uses it (ordinal 3) in Seal.css, and a comp token of another component. */
function workspace() {
  return makeWorkspace({
    files: {
      [SEAL]: `${FIXTURE_FILES[SEAL]}${ALIAS_RULES}`,
      "tokens/tokens-comp.css": FIXTURE_FILES["tokens/tokens-comp.css"].replace("}\n", "  --t-comp-badge-color: var(--t-sys-color-secondary);\n}\n"),
      "sb/tokens/tokens-comp.css": FIXTURE_FILES["tokens/tokens-comp.css"].replace("}\n", "  --t-comp-badge-color: var(--t-sys-color-secondary);\n}\n"),
    },
  });
}

const aliasOp = (property, before, after, to = "--t-sys-color-secondary", id = "op-1") =>
  fxDeclOp({ id, ordinal: 2, selector: ".t-alias-host", property, from: "--t-sys-color-primary", to, before, after });
const changedLines = (before, after) => after.split("\n").filter((line, i) => line !== before.split("\n")[i]);

test("fallback values: the fallback is found when it is a literal, and replaced with the new token's value", () => {
  const rows = [
    ["var(--t-sys-color-primary, #6750a4)", "var(--t-sys-color-secondary, #625b71)", "#6750a4"],
    ["var(--t-sys-color-primary,#6750a4)", "var(--t-sys-color-secondary,#625b71)", "#6750a4"],
    ["var(--t-sys-color-primary)", "var(--t-sys-color-secondary)", null],
  ];
  for (const [declared, result, fallback] of rows) {
    const found = refs.literalFallbackOf(declared, 0);
    assert.equal(found === null ? null : found.text, fallback, declared);
    assert.equal(refs.rebindVarValue(declared, 0, "--t-sys-color-primary", "--t-sys-color-secondary", "#625b71"), result, declared);
  }
  // Without a new fallback only the name changes.
  assert.equal(refs.rebindVarValue("var(--t-sys-color-primary, #6750a4)", 0, "--t-sys-color-primary", "--t-sys-color-secondary", null), "var(--t-sys-color-secondary, #6750a4)");
  // A fallback that holds a var() is not a literal: nothing to replace, and a replacement is refused.
  const nested = "var(--t-sys-color-primary, var(--t-sys-color-on-surface))";
  assert.equal(refs.literalFallbackOf(nested, 0), false);
  assert.throws(() => refs.rebindVarValue(nested, 0, "--t-sys-color-primary", "--t-sys-color-secondary", "#625b71"), (e) => e.code === "unsupported-value-shape");
  // A reference that is not the one named is refused, as by replaceVarName.
  assert.throws(() => refs.rebindVarValue("var(--t-sys-color-primary, #6750a4)", 0, "--t-sys-color-tertiary", "--t-sys-color-secondary", "#625b71"), (e) => e.code === "locator-mismatch");
});

test("an alias rewrite through the API: only the alias line changes, its fallback becomes the new token's value, undo restores every byte", async () => {
  const { ws, config } = await workspace();
  const engine = createEngine({ config, postcss, log: quiet });
  const file = path.join(ws, SEAL);
  const before = fs.readFileSync(file, "utf8");
  const hashes = treeHashes(ws);
  const result = await engine.apply(batch([aliasOp("--demo-accent", "var(--t-sys-color-primary, #FE0B05)", "var(--t-sys-color-secondary, #10A0E2)")]));
  assert.equal(result.ok, true);
  assert.deepEqual(changedLines(before, fs.readFileSync(file, "utf8")), ["  --demo-accent: var(--t-sys-color-secondary, #10A0E2);"]);
  assert.deepEqual(result.results[0].fallback, { from: "#FE0B05", to: "#10A0E2" });
  await engine.undo({ applyId: result.applyId });
  assert.deepEqual(treeHashes(ws), hashes, "undo restores every byte");

  // Without a space before the fallback, the space stays out.
  const tight = await engine.apply(batch([aliasOp("--demo-tight", "var(--t-sys-color-primary,#FE0B05)", "var(--t-sys-color-secondary,#10A0E2)")]));
  assert.deepEqual(changedLines(before, fs.readFileSync(file, "utf8")), ["  --demo-tight: var(--t-sys-color-secondary,#10A0E2);"]);
  await engine.undo({ applyId: tight.applyId });
  assert.deepEqual(treeHashes(ws), hashes);
});

test("another fallback in the request, or a fallback that holds a var(), is refused and nothing is written", async () => {
  const { ws, config } = await workspace();
  const engine = createEngine({ config, postcss, log: quiet });
  const hashes = treeHashes(ws);
  const refused = async (op, code) => assert.rejects(engine.apply(batch([op])), (e) => e.code === code, `expected ${code}`);
  await refused(aliasOp("--demo-accent", "var(--t-sys-color-primary, #FE0B05)", "var(--t-sys-color-secondary, #000000)"), "after-value-mismatch");
  await refused(aliasOp("--demo-accent", "var(--t-sys-color-primary, #FE0B05)", "var(--t-sys-color-secondary, #FE0B05)"), "after-value-mismatch");
  await refused(aliasOp("--demo-nested", "var(--t-sys-color-primary, var(--t-sys-color-secondary))", "var(--t-sys-color-secondary, var(--t-sys-color-secondary))"), "unsupported-value-shape");
  await refused(aliasOp("--demo-accent", "var(--t-sys-color-primary, #000000)", "var(--t-sys-color-secondary, #10A0E2)"), "stale-before");
  assert.deepEqual(treeHashes(ws), hashes, "nothing was written");
});

test("an alias may name another component's comp token; a rule property still may not", async () => {
  const { ws, config } = await workspace();
  const engine = createEngine({ config, postcss, log: quiet });
  const file = path.join(ws, SEAL);
  const before = fs.readFileSync(file, "utf8");
  const hashes = treeHashes(ws);
  const alias = await engine.apply(batch([aliasOp("--demo-accent", "var(--t-sys-color-primary, #FE0B05)", "var(--t-comp-badge-color, #10A0E2)", "--t-comp-badge-color")]));
  assert.deepEqual(changedLines(before, fs.readFileSync(file, "utf8")), ["  --demo-accent: var(--t-comp-badge-color, #10A0E2);"]);
  await engine.undo({ applyId: alias.applyId });
  assert.deepEqual(treeHashes(ws), hashes);
  const rule = fxDeclOp({ property: "background", selector: ".t-seal", from: "--t-comp-seal-container-color", to: "--t-comp-badge-color" });
  await assert.rejects(engine.apply(batch([rule])), (e) => e.code === "foreign-comp-token");
  assert.deepEqual(treeHashes(ws), hashes);
});

test("reverse apply of an alias rewrite puts back the token and the fallback, and keeps a person's other edit", async () => {
  const { ws, config } = await workspace();
  const engine = createEngine({ config, postcss, log: quiet });
  const file = path.join(ws, SEAL);
  const original = fs.readFileSync(file, "utf8");
  const applied = await engine.apply(batch([aliasOp("--demo-accent", "var(--t-sys-color-primary, #FE0B05)", "var(--t-sys-color-secondary, #10A0E2)")]));
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("/* seal — 昭和 */", "/* edited by hand */"));
  const facts = treeFacts(ws);
  await assert.rejects(engine.undo({ applyId: applied.applyId }), (e) => e.code === "undo-conflict" && e.details.canReverse === true);
  assert.deepEqual(treeFacts(ws), facts, "the refused undo wrote nothing");
  const reversed = await engine.reverse({ applyId: applied.applyId });
  assert.equal(reversed.mode, "reverse");
  assert.equal(fs.readFileSync(file, "utf8"), original.replace("/* seal — 昭和 */", "/* edited by hand */"));
});
