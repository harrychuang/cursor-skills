// 3D inspection, server side: the scene key of the binding, the palette reader,
// and a dev server started from a binding that has no token system. Needs no
// Storybook project (a scene-only server loads no PostCSS).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { validateBinding } from "../scripts/lib/plan.mjs";
import { addon, tempDir, writeFiles } from "./helpers.mjs";

const { resolveConfig } = await addon("server/config.mjs");
const { parsePalette, blockRange } = await addon("server/scene-index.mjs");
const { createApp } = await addon("server/app.mjs");
const { extendWithWrites } = await addon("server/write-routes.mjs");

const quietLog = { info() {}, warn() {}, error() {} };
const PALETTE_PY = `"""Shared colors."""

PALETTE = {
    # plants (don't reorder)
    "leaf": "#93CF6B",
    "bark": "#A8754F",
    # sky
    "cloud": "#F5F2EC",
}

OTHER = {"leaf": "#000000"}
`;

/** A Storybook-shaped folder with a scene-only binding. */
function sceneProject(scene = { palette: { source: "blender/clay.py", block: "PALETTE" }, materialToken: "^clay-(.+)$", components: { source: "models/manifest.json" }, units: "m" }) {
  const ws = tempDir("code-layer-scene-");
  const project = path.join(ws, "sb");
  writeFiles(project, {
    "package.json": JSON.stringify({ name: "scene-fixture", dependencies: { three: "0.187.0" } }),
    ".storybook/main.ts": "export default { framework: { name: '@storybook/react-vite', options: {} }, addons: [] };\n",
    "blender/clay.py": PALETTE_PY,
    "models/manifest.json": JSON.stringify({ bunny: { file: "bunny.glb" }, tree: { file: "tree.glb" } }),
  });
  const binding = { schemaVersion: 1, projectId: "scene-fixture", workspaceRoot: ".", stateDir: "../.code-layer/scene-fixture", scene };
  const configFile = path.join(project, ".storybook/code-layer/code-layer.config.json");
  writeFiles(project, { ".storybook/code-layer/code-layer.config.json": JSON.stringify(binding, null, 2) });
  return { ws, project, binding, configFile };
}

test("a binding may describe a scene instead of tokens; one of the two is required", () => {
  const base = { schemaVersion: 1, projectId: "p", stateDir: "../state" };
  const config = resolveConfig({ ...base, scene: {} }, { projectRoot: "/tmp/p" });
  assert.equal(config.tokens, null);
  assert.deepEqual(config.components, { roots: [], classPrefixes: [] });
  assert.deepEqual(config.scene, { palette: null, materialToken: null, components: null, units: null, write: null, swap: null });
  const refused = (raw) => assert.throws(() => resolveConfig(raw, { projectRoot: "/tmp/p" }), (error) => error.code === "config-invalid");
  refused({ ...base });
  refused({ ...base, scene: { materialToken: "^clay-.+$" } }); // no capture group
  refused({ ...base, scene: { materialToken: "(" } }); // not a regular expression
  refused({ ...base, scene: { color: "#fff" } }); // unknown key
  refused({ ...base, scene: { components: {} } }); // neither source nor names
  refused({ ...base, scene: { components: { source: "a.json", names: ["a"] } } }); // both
  refused({ ...base, scene: { palette: { source: "p.py", block: "not a name" } } });
  refused({ ...base, scene: { units: "metres-and-more" } });
});

test("the palette reader finds named colors in Python, JSON and CSS, with their lines, inside the named block only", () => {
  const python = parsePalette(PALETTE_PY, "PALETTE");
  assert.deepEqual(python.entries, [
    { name: "leaf", value: "#93CF6B", line: 5 },
    { name: "bark", value: "#A8754F", line: 6 },
    { name: "cloud", value: "#F5F2EC", line: 8 },
  ]);
  assert.equal(parsePalette(PALETTE_PY).entries.find((e) => e.name === "leaf").value, "#93CF6B", "the first of a duplicated name wins");
  assert.deepEqual(parsePalette('{\n  "sky": "#a9cdea",\n  "ink": "#3B3340"\n}').entries, [
    { name: "sky", value: "#A9CDEA", line: 2 },
    { name: "ink", value: "#3B3340", line: 3 },
  ]);
  assert.deepEqual(parsePalette(":root {\n  --leaf: #93cf6b;\n  --edge: rgba(0, 0, 0, .2);\n  --dot: #fff;\n}").entries, [
    { name: "leaf", value: "#93CF6B", line: 2 },
    { name: "dot", value: "#FFF", line: 4 },
  ]);
  assert.equal(parsePalette("x = 1", "PALETTE").problem, 'block "PALETTE" was not found');
  assert.equal(parsePalette("nothing here").problem, "no named hex colors were found");
  // A brace or an apostrophe in a comment does not end the block early.
  const [start, end] = blockRange("P = {\n # it's } here\n 'a': '#111111', // } too\n}\n", "P");
  assert.ok(end > start + 30);
});

test("the installer accepts a scene-only binding whose files exist, and names a missing one", async () => {
  const { project, binding, configFile } = sceneProject();
  const valid = await validateBinding({ projectRoot: project, bindingFile: configFile, text: JSON.stringify(binding) });
  assert.deepEqual(valid.issues, []);
  fs.rmSync(path.join(project, "blender/clay.py"));
  const missing = await validateBinding({ projectRoot: project, bindingFile: configFile, text: JSON.stringify(binding) });
  assert.deepEqual(missing.issues.map((i) => i.code), ["binding-path-missing"]);
  const neither = await validateBinding({ projectRoot: project, bindingFile: configFile, text: JSON.stringify({ ...binding, scene: undefined }) });
  assert.deepEqual(neither.issues.map((i) => i.code), ["binding-invalid"]);
});

test("a scene-only dev server needs no PostCSS, serves the palette, is read-only with no-token-system and has no write routes", async () => {
  const { project, configFile } = sceneProject();
  const app = await createApp({ projectRoot: project, configFile, servedRoots: [project], log: quietLog });
  await extendWithWrites(app);
  assert.equal(app.postcss, null, "PostCSS is not loaded");
  assert.deepEqual(app.readOnlyReasons.map((r) => r.code), ["no-token-system"]);
  assert.equal(app.capabilities.write, false);
  assert.equal(app.routes.has("POST /apply"), false);
  assert.equal(app.routes.has("POST /undo"), false);

  const index = await app.routes.get("GET /index").handler({});
  assert.deepEqual([index.tokens.items, index.css.files, index.tokens.prefix], [[], [], ""]);
  assert.equal(index.governance.drift, null);
  assert.deepEqual(index.scene, {
    palette: {
      file: "blender/clay.py",
      block: "PALETTE",
      entries: [
        { name: "leaf", value: "#93CF6B", line: 5 },
        { name: "bark", value: "#A8754F", line: 6 },
        { name: "cloud", value: "#F5F2EC", line: 8 },
      ],
    },
    materialToken: "^clay-(.+)$",
    components: { file: "models/manifest.json", names: ["bunny", "tree"] },
    units: "m",
    problems: [],
  });
  const state = await app.routes.get("GET /state").handler({});
  assert.deepEqual([state.readOnly.active, state.readOnly.reasons.map((r) => r.code)], [true, ["no-token-system"]]);
  // Every part the panel reads is there, empty: a missing one stopped the whole Storybook manager.
  assert.deepEqual(
    { mirrors: state.mirrors, undoStack: state.undoStack, pendingDocs: state.pendingDocs, governance: state.governance, refused: state.postApply.refused, write: state.write },
    { mirrors: [], undoStack: [], pendingDocs: [], governance: { componentSpecsDir: null, drift: null }, refused: [], write: false },
  );

  // The index follows the palette file.
  const before = index.revision;
  fs.appendFileSync(path.join(project, "blender/clay.py"), '\nPALETTE2 = {"x": "#123456"}\n');
  fs.writeFileSync(path.join(project, "blender/clay.py"), PALETTE_PY.replace('"cloud": "#F5F2EC"', '"cloud": "#F5F2ED"'));
  const after = await app.routes.get("GET /index").handler({});
  assert.notEqual(after.revision, before);
  assert.equal(after.scene.palette.entries[2].value, "#F5F2ED");
});

test("a palette problem is reported in the index, not thrown", async () => {
  const { project, configFile } = sceneProject({ palette: { source: "blender/clay.py", block: "COLORS" } });
  const app = await createApp({ projectRoot: project, configFile, servedRoots: [project], log: quietLog });
  const index = await app.routes.get("GET /index").handler({});
  assert.deepEqual([index.scene.palette.entries, index.scene.problems], [[], ['palette: block "COLORS" was not found']]);
});

test("a read-only start without a write engine (an invalid binding) still reports every part of /state", async () => {
  const { project, configFile } = sceneProject();
  fs.writeFileSync(configFile, JSON.stringify({ schemaVersion: 1, projectId: "p", stateDir: "../state", nonsense: true }));
  const app = await createApp({ projectRoot: project, configFile, servedRoots: [project], log: quietLog });
  const state = await app.routes.get("GET /state").handler({});
  assert.deepEqual(state.readOnly.reasons.map((r) => r.code), ["config-invalid"]);
  assert.deepEqual([state.governance, state.postApply.refused, state.pendingDocs, state.undoStack], [{ componentSpecsDir: null, drift: null }, [], [], []]);
});
