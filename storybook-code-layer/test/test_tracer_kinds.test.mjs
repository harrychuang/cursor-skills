// The kind of a reference inside a shorthand (runtime/tracer.ts, 1.16.1): a custom property that is
// not a design token (an alias) is read on the traced element, because it may be declared on a theme
// or prototype root and be undefined on <html>. The runtime is TypeScript with extensionless imports,
// so it is bundled with the test project's Vite; the browser parts it reads are stood in for.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";

import { ADDON_ROOT, tempDir, testProject } from "./helpers.mjs";

let collectWinners;
const saved = { document: globalThis.document, getComputedStyle: globalThis.getComputedStyle };

before(async () => {
  const require = createRequire(path.join(testProject(), "package.json"));
  const { build } = await import(pathToFileURL(path.join(path.dirname(require.resolve("vite/package.json")), "dist/node/index.js")).href);
  const outDir = tempDir("code-layer-tracer-");
  await build({
    configFile: false,
    root: ADDON_ROOT,
    logLevel: "silent",
    build: { outDir, emptyOutDir: false, minify: false, lib: { entry: path.join(ADDON_ROOT, "runtime/tracer.ts"), formats: ["es"], fileName: () => "tracer.mjs" } },
  });
  ({ collectWinners } = await import(pathToFileURL(path.join(outDir, "tracer.mjs")).href));
  fs.rmSync(outDir, { recursive: true, force: true });
  globalThis.document = { documentElement: { vars: { "--root-alias": "#ffd65c" } } };
  // Custom properties inherit: an element has <html>'s and its own.
  globalThis.getComputedStyle = (element) => ({
    writingMode: "horizontal-tb",
    direction: "ltr",
    getPropertyValue: (name) => ({ ...globalThis.document.documentElement.vars, ...element.vars })[name] ?? "",
  });
});

after(() => Object.assign(globalThis, saved));

/** The winner of a slot on an element whose one rule holds the declarations. */
function winner(slot, cssText, vars = {}) {
  const candidate = { entry: { order: 0, identity: null }, flat: { index: 0, rule: { style: { cssText } } }, specificity: [0, 1, 0], uncertain: false };
  const found = collectWinners({ vars }, [candidate], { tokens: new Map() }).get(slot);
  return { component: found.component, failure: found.failure };
}

test("a background that is one alias declared below <html> sets the fill", () => {
  assert.deepEqual(winner("background-color", "background: var(--proto-action)", { "--proto-action": "#ffd65c" }), { component: 0, failure: null });
  assert.deepEqual(winner("background-color", "background: var(--proto-action, #ffd65c)", { "--proto-action": "#ffd65c" }), { component: 0, failure: null });
});

test("an alias declared on <html> still works, and the element's own value wins over it", () => {
  assert.deepEqual(winner("background-color", "background: var(--root-alias)"), { component: 0, failure: null });
  assert.notEqual(winner("background-color", "background: var(--root-alias)", { "--root-alias": "linear-gradient(red, blue)" }).component, 0);
});

test("a border's color through such an alias is found among its components", () => {
  assert.deepEqual(winner("border-block-start-color", "border: 1px solid var(--proto-border)", { "--proto-border": "#cdc6b8" }), { component: 2, failure: null });
});

test("a reference that is defined nowhere stays read-only", () => {
  assert.deepEqual(winner("background-color", "background: var(--proto-missing)"), { component: null, failure: "unsupported-value" });
});
