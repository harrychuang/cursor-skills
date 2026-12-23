// One binding with a CSS token system and 3D writes (scene.write, scene.swap):
// the binding, the two write engines behind one queue, AI lock and read-only
// reasons, undo routed to the engine that wrote the entry, AI requests routed
// by the selection, the start line and the command line. Needs no Storybook
// and starts no real agent or Blender.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { test } from "node:test";

import { ORCHESTRATOR, quiet, runnerFileFor, testConfirmer, waitFinal } from "./agent_helpers.mjs";
import { ADDON_ROOT, FIXTURE_FILES, SKILL_ROOT, addon, loadPostcss, tempDir, testProject, writeFiles } from "./helpers.mjs";
import { MANIFEST, PALETTE_PY, PLACES_TS, SWAP, VILLAGE_TSX, binary, glb } from "./scene_fixture.mjs";

const { resolveConfig } = await addon("server/config.mjs");
const { createCombinedEngine } = await addon("server/combined-engine.mjs");
const { createEngine } = await addon("server/transaction.mjs");
const { loadTypeScript, locate, planResize, planSwap } = await addon("server/scene-swap.mjs");
const { createApp } = await addon("server/app.mjs");
const { extendWithWrites } = await addon("server/write-routes.mjs");
const { createCodeLayerPlugin } = await addon("server/plugin.mjs");
const { createAgentRuns } = await addon("server/agent/runs.mjs");
const { writeRunnerFile } = await addon("server/agent/runners.mjs");
const { buildIndex } = await addon("server/index-builder.mjs");
const postcss = await loadPostcss();

const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const pick = (c) => ({ file: c.file, start: c.start, end: c.end, hash: c.hash });
let batches = 0;
const batch = (operations) => ({ schemaVersion: 1, batchId: `b-${(batches += 1)}`, indexRevision: "sha256:test", operations });
/** Re-bind the seal's container color from primary to secondary: one line of tokens-comp.css. */
const tokenOp = () => ({ id: "op-1", type: "rebind-token", token: "--t-comp-seal-container-color", fromToken: "--t-sys-color-primary", toToken: "--t-sys-color-secondary", before: { value: "var(--t-sys-color-primary)" }, after: { value: "var(--t-sys-color-secondary)" } });

const FAKE_BLENDER = path.join(SKILL_ROOT, "test", "fixtures", "fake-blender.mjs");

export const SCENE_WRITE = {
  blender: process.execPath,
  source: "blender/source/{object}.blend",
  export: { args: ["-b", "--factory-startup", "--disable-autoexec", "--python-exit-code", "1", "-P", "blender/export.py", "--", "{objects}"], timeoutMs: 60000 },
  outputs: ["models/{object}.glb", "models/manifest.json", "previews/{object}.png"],
};

const PARTS = {
  sheep: [{ name: "body", materials: ["clay-cloud"] }, { name: "nose", materials: ["clay-pink"] }],
  star: [{ name: "body", materials: ["clay-crystal"] }],
  tree: [{ name: "crown", materials: ["clay-leaf"] }, { name: "trunk", materials: ["clay-bark"] }],
  pine: [{ name: "crown", materials: ["clay-leaf"] }],
};

/**
 * A Storybook project that is its own workspace root, like 3d-storybook: a
 * three-tier token system (entry with @imports, one :root per tier) and a
 * component stylesheet, plus a 3D scene with a palette, models, Blender
 * sources and a story that places sheep in three ways.
 */
export function combinedProject({ write = {}, swap = {}, agent = { enabled: true }, scene = {} } = {}) {
  const ws = tempDir("code-layer-combined-");
  const project = path.join(ws, "sb");
  const files = {
    "package.json": JSON.stringify({ name: "combined-fixture", dependencies: { three: "0.187.0" } }),
    ".storybook/main.ts": "export default { framework: { name: '@storybook/react-vite', options: {} }, addons: [] };\n",
    "tokens/tokens.css": FIXTURE_FILES["tokens/tokens.css"],
    "tokens/tokens-ref.css": FIXTURE_FILES["tokens/tokens-ref.css"],
    "tokens/tokens-sys.css": FIXTURE_FILES["tokens/tokens-sys.css"],
    "tokens/tokens-comp.css": FIXTURE_FILES["tokens/tokens-comp.css"],
    "src/components/seal/Seal.css": FIXTURE_FILES["sb/src/components/seal/Seal.css"],
    "src/components/seal/Seal.tsx": 'import "./Seal.css";\nexport function Seal() {\n  return <div className="t-seal" />;\n}\n',
    "blender/clay.py": PALETTE_PY,
    "blender/export.py": "import clay\n",
    "models/manifest.json": `${JSON.stringify(MANIFEST, null, 2)}\n`,
    "src/Village.stories.tsx": 'import { Village } from "./Village";\nexport default { component: Village };\nexport const Default = {};\n',
    "src/Village.tsx": VILLAGE_TSX,
    "src/places.ts": PLACES_TS,
    "src/Thing.tsx": "export function Thing(props: { name: string; scale?: number }) {\n  return null;\n}\n",
  };
  for (const [name, parts] of Object.entries(PARTS)) {
    files[`blender/source/${name}.blend`] = binary(name);
    files[`models/${name}.glb`] = glb(parts);
    files[`previews/${name}.png`] = binary(`png ${name}`);
  }
  writeFiles(project, files);
  // The test project's packages: Vite's PostCSS for the token side, typescript for swaps.
  fs.symlinkSync(path.join(testProject(), "node_modules"), path.join(project, "node_modules"), "dir");
  const binding = {
    schemaVersion: 1,
    projectId: "combined-fixture",
    workspaceRoot: ".",
    stateDir: "../.code-layer/combined-fixture",
    tokens: {
      prefix: "t",
      entry: { source: "tokens/tokens.css" },
      tiers: [
        { tier: "ref", source: "tokens/tokens-ref.css", writable: false },
        { tier: "sys", source: "tokens/tokens-sys.css", writable: false },
        { tier: "comp", source: "tokens/tokens-comp.css", writable: true },
      ],
    },
    components: { roots: ["src/components"], classPrefixes: ["t-"] },
    checks: [],
    agent,
    scene: {
      palette: { source: "blender/clay.py", block: "PALETTE" },
      materialToken: "^clay-(.+)$",
      components: { source: "models/manifest.json" },
      units: "m",
      ...(write === null ? {} : { write: { ...SCENE_WRITE, ...write } }),
      ...(swap === null ? {} : { swap: { ...SWAP, ...swap } }),
      ...scene,
    },
  };
  const configFile = path.join(project, ".storybook/code-layer/code-layer.config.json");
  writeFiles(project, { ".storybook/code-layer/code-layer.config.json": JSON.stringify(binding, null, 2) });
  const config = resolveConfig(binding, { projectRoot: project, configFile });
  fs.mkdirSync(config.stateDir, { recursive: true });
  const abs = (rel) => path.join(project, rel);
  const edges = new Map([
    [abs("src/Village.stories.tsx"), [abs("src/Village.tsx")]],
    [abs("src/Village.tsx"), [abs("src/places.ts"), abs("src/Thing.tsx")]],
    [abs("src/places.ts"), []],
    [abs("src/Thing.tsx"), []],
  ]);
  const graph = { imports: (file) => edges.get(file) ?? null };
  return { ws, project, binding, configFile, config, abs, graph, fakeBlender: FAKE_BLENDER };
}

// ---- the binding -------------------------------------------------------------------------------

test("a binding may combine tokens with scene.write and scene.swap; each part is still checked", () => {
  const { config, binding, project, configFile } = combinedProject();
  assert.equal(config.tokens.prefix, "t");
  assert.equal(config.tokens.tiers.length, 3);
  assert.ok(config.scene.write, "scene.write kept");
  assert.deepEqual(config.scene.swap.files, ["src/**/*.{ts,tsx}"]);
  const refuse = (raw, pattern) => assert.throws(() => resolveConfig(raw, { projectRoot: project, configFile }), (error) => error.code === "config-invalid" && pattern.test(error.message));
  refuse({ ...binding, scene: { ...binding.scene, swap: { ...SWAP, files: ["../elsewhere/*.ts"] } } }, /relative to the project root/);
  refuse({ ...binding, scene: { ...binding.scene, write: { ...SCENE_WRITE, blender: "blender" } } }, /absolute path/);
  refuse({ ...binding, tokens: { ...binding.tokens, tiers: [{ tier: "ref", source: "tokens/tokens-ref.css", writable: true }] } }, /ref tier cannot be writable/);
});

// ---- the engines -------------------------------------------------------------------------------

/** The combined engine on a fresh project, and the sheep's three places (PARADE entry, JSX element, places.ts entry). */
function combinedEngine(options) {
  const made = combinedProject(options);
  const engine = createCombinedEngine({ config: made.config, postcss, log: quiet });
  const ts = loadTypeScript(made.project);
  const places = () => locate({ config: made.config, ts, graph: made.graph, storyFile: "src/Village.stories.tsx", object: "sheep" }).candidates;
  const swap = (place, to = "star") => engine.applySwap(planSwap({ config: made.config, ts, body: { object: "sheep", to, candidate: pick(place) } }), { object: "sheep", to });
  const resize = (place, size) => {
    const plan = planResize({ config: made.config, ts, body: { object: "sheep", candidate: pick(place), size } });
    return engine.applyResize(plan, { object: "sheep", from: plan.from, to: plan.to });
  };
  const hash = (rel) => sha256(fs.readFileSync(made.abs(rel)));
  return { ...made, engine, ts, places, swap, resize, hash };
}

test("which engine undoes which entry (the spec's example table)", async () => {
  const { engine, places, swap, resize, hash } = combinedEngine();
  const village = hash("src/Village.tsx");
  const comp = hash("tokens/tokens-comp.css");
  const [, jsx] = places();
  const S = await swap(jsx);
  const T = await engine.apply(batch([tokenOp()]));
  assert.notEqual(hash("src/Village.tsx"), village);
  assert.notEqual(hash("tokens/tokens-comp.css"), comp);
  // swap S, apply T; undo S → not-latest, latest T.
  await assert.rejects(engine.undo({ applyId: S.applyId }), (e) => e.code === "not-latest" && e.details.latest === T.applyId);
  // swap S, apply T; undo T → the token engine undoes T; S is now latest.
  const undoneT = await engine.undo({ applyId: T.applyId });
  assert.equal(undoneT.undone, T.applyId);
  assert.equal(hash("tokens/tokens-comp.css"), comp);
  assert.deepEqual(engine.state().undoStack.map((e) => e.applyId), [S.applyId]);
  // swap S; undo S → the 3D engine undoes S.
  await engine.undo({ applyId: S.applyId });
  assert.equal(hash("src/Village.tsx"), village);
  assert.deepEqual(engine.state().undoStack, []);
  // apply T, resize R; undo R → the 3D engine undoes R.
  const T2 = await engine.apply(batch([tokenOp()]));
  const R = await resize(places()[1], 2);
  assert.equal(engine.applyReport(R.applyId).source, "resize");
  assert.equal(engine.applyReport(T2.applyId).kind, "apply");
  await engine.undo({ applyId: R.applyId });
  assert.equal(hash("src/Village.tsx"), village);
  assert.deepEqual(engine.state().undoStack.map((e) => e.applyId), [T2.applyId]);
  await assert.rejects(engine.skip({ applyId: "nope" }), (e) => e.code === "not-latest");
  assert.deepEqual(await engine.skip({ applyId: T2.applyId }), { ok: true, skipped: T2.applyId });
  await assert.rejects(engine.undo({ applyId: T2.applyId }), (e) => e.code === "nothing-to-undo");
});

test("one AI lock and one queue: a run blocks swaps and token applies alike", async () => {
  const { engine, places, swap } = combinedEngine();
  await engine.lockForAgent("run-1");
  assert.equal(engine.agentRunId(), "run-1");
  assert.equal(engine.token.agentRunId(), "run-1");
  assert.equal(engine.scene.agentRunId(), "run-1");
  await assert.rejects(swap(places()[1]), (e) => e.code === "agent-run-active");
  await assert.rejects(engine.apply(batch([tokenOp()])), (e) => e.code === "agent-run-active");
  await assert.rejects(engine.lockForAgent("run-2"), (e) => e.code === "agent-run-active");
  engine.unlockAgent("run-1");
  assert.equal(engine.agentRunId(), null);
  // Started together, the two writes run one after the other and both land on the stack.
  const [S, T] = await Promise.all([swap(places()[1]), engine.apply(batch([tokenOp()]))]);
  assert.deepEqual(engine.state().undoStack.map((e) => e.applyId), [S.applyId, T.applyId]);
});

test("another dev server holding the lock: one reason, and both kinds of write are refused", async () => {
  const made = combinedProject();
  const sleeper = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { stdio: "ignore" });
  try {
    fs.writeFileSync(path.join(made.config.stateDir, "lock.json"), JSON.stringify({ pid: sleeper.pid }));
    const engine = createCombinedEngine({ config: made.config, postcss, log: quiet });
    assert.deepEqual(engine.readOnly.map((r) => r.code), ["locked"]);
    assert.equal(engine.state().write, false);
    await assert.rejects(engine.apply(batch([tokenOp()])), (e) => e.code === "read-only");
    const ts = loadTypeScript(made.project);
    const [, jsx] = locate({ config: made.config, ts, graph: made.graph, storyFile: "src/Village.stories.tsx", object: "sheep" }).candidates;
    await assert.rejects(engine.applySwap(planSwap({ config: made.config, ts, body: { object: "sheep", to: "star", candidate: pick(jsx) } }), { object: "sheep", to: "star" }), (e) => e.code === "read-only");
  } finally {
    sleeper.kill("SIGKILL");
  }
});

test("the state: one stack with source, swap and resize on every entry, both writable sets", async () => {
  const { engine, places, swap, config } = combinedEngine();
  const S = await swap(places()[1]);
  const T = await engine.apply(batch([tokenOp()]));
  const state = engine.state();
  assert.equal(state.write, true);
  assert.deepEqual(
    state.undoStack.map((e) => [e.applyId, e.kind, e.source, e.swap, e.resize]),
    [
      [S.applyId, "agent-import", "swap", { object: "sheep", to: "star" }, null],
      [T.applyId, "apply", null, null, null],
    ],
  );
  assert.deepEqual(state.undoStack[1].files, ["tokens/tokens-comp.css"]);
  // Token side: the comp tier and the seal stylesheet. 3D side: the palette, each object's source and outputs, the manifest, the swap files.
  const tokenFiles = engine.token.state().writableSet.files;
  const sceneFiles = engine.scene.state().writableSet.files;
  assert.equal(tokenFiles, 2);
  assert.equal(sceneFiles, 1 + 4 * 3 + 1 + 5);
  assert.equal(state.writableSet.files, tokenFiles + sceneFiles);
  assert.equal(config.tokens.prefix, "t");
});

// ---- the dev server ----------------------------------------------------------------------------

test("the dev server: a combined binding registers token, swap, resize and AI routes on one engine", async () => {
  const { project, configFile, graph, abs } = combinedProject();
  const app = await createApp({ projectRoot: project, configFile, log: quiet, graph, postcss });
  await extendWithWrites(app, {});
  assert.equal(app.engine.mode, "combined");
  assert.equal(app.capabilities.write, true);
  for (const route of ["POST /validate", "POST /apply", "POST /undo", "POST /undo/skip", "POST /undo/reverse", "POST /sync-mirror", "POST /pending-docs/resolve", "GET /applies/:id", "POST /applies/:id/verification", "POST /scene/locate", "POST /scene/swap", "POST /scene/resize", "GET /scene/objects", "POST /agent/runs", "GET /agent/status"]) {
    assert.ok(app.routes.has(route), route);
  }
  const call = (route, args = {}) => app.routes.get(route).handler(args);
  const before = fs.readFileSync(abs("src/Village.tsx"));
  const located = await call("POST /scene/locate", { body: { storyFile: "src/Village.stories.tsx", object: "sheep" } });
  const swapped = await call("POST /scene/swap", { body: { object: "sheep", to: "star", candidate: pick(located.candidates[1]) } });
  const applied = await call("POST /apply", { body: batch([tokenOp()]) });
  assert.deepEqual(app.stateExtras().undoStack.map((e) => e.source), ["swap", null]);
  await call("POST /undo", { body: { applyId: applied.applyId } });
  await call("POST /undo", { body: { applyId: swapped.applyId } });
  assert.ok(fs.readFileSync(abs("src/Village.tsx")).equals(before));
  // Only tokens: the token engine, no swap routes, as before.
  const tokensOnly = combinedProject({ write: null, swap: null });
  const plain = await createApp({ projectRoot: tokensOnly.project, configFile: tokensOnly.configFile, log: quiet, postcss });
  await extendWithWrites(plain, {});
  assert.equal(plain.engine.mode, undefined);
  assert.equal(plain.routes.has("POST /scene/swap"), false);
});

// ---- the start line and the command line -------------------------------------------------------

/** What the dev server logs when Storybook starts with this project's binding. */
async function startLines(made) {
  const lines = [];
  const logger = { info: (m) => lines.push(m), warn: (m) => lines.push(m), error: (m) => lines.push(m) };
  const plugin = createCodeLayerPlugin({ configDir: path.join(made.project, ".storybook"), extend: (app) => extendWithWrites(app, {}) });
  await plugin.configureServer({ config: { command: "serve", logger, root: made.project, server: { fs: { allow: [] } } }, middlewares: { use() {} }, watcher: { emit() {} } });
  return lines;
}

test("the start line names token writes and the binding's 3D writes", async () => {
  const ready = async (options) => (await startLines(combinedProject(options))).find((line) => line.includes("ready at"));
  assert.equal(await ready(), "[code-layer] ready at /__code-layer (writes enabled; 3D: AI requests, object swaps)");
  assert.equal(await ready({ swap: null }), "[code-layer] ready at /__code-layer (writes enabled; 3D: AI requests)");
  assert.equal(await ready({ write: null }), "[code-layer] ready at /__code-layer (writes enabled; 3D: object swaps)");
  assert.equal(await ready({ write: null, swap: null }), "[code-layer] ready at /__code-layer (writes enabled)");
});

test("the command line undoes a swap and a token apply of the combined binding", async () => {
  const { engine, places, swap, config, project, abs } = combinedEngine();
  const village = fs.readFileSync(abs("src/Village.tsx"));
  const comp = fs.readFileSync(abs("tokens/tokens-comp.css"));
  const S = await swap(places()[1]);
  const T = await engine.apply(batch([tokenOp()]));
  // This process played the dev server; it stops, and the command line may write.
  fs.rmSync(path.join(config.stateDir, "lock.json"));
  const cli = (...args) => spawnSync(process.execPath, [path.join(ADDON_ROOT, "server", "cli.mjs"), ...args, "--project", project], { encoding: "utf8" });
  const refused = cli("undo", "--apply-id", S.applyId);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /not-latest/);
  const undoneT = cli("undo", "--apply-id", T.applyId);
  assert.equal(undoneT.status, 0, undoneT.stderr);
  assert.ok(fs.readFileSync(abs("tokens/tokens-comp.css")).equals(comp));
  const undoneS = cli("undo", "--apply-id", S.applyId);
  assert.equal(undoneS.status, 0, undoneS.stderr);
  assert.equal(JSON.parse(undoneS.stdout).undone, S.applyId);
  assert.ok(fs.readFileSync(abs("src/Village.tsx")).equals(village), "the story file is back byte for byte");
});

// ---- AI requests ---------------------------------------------------------------------------------

const skipRuns = { skip: !fs.existsSync(ORCHESTRATOR) && "agent-automation is not next to this skill" };

/** A request about an element: the seal's heading, with its stylesheet in the reference. */
const domBody = (text) => ({
  text,
  reference: "[Code Layer reference v2]\nComponent: seal · element: h1\nCSS: src/components/seal/Seal.css · .t-seal (rule #0, line 2)",
  element: { label: "Seal › h1", storyId: "components-seal--default", descriptor: { storyId: "components-seal--default", anchor: { component: "Seal", variant: null, occurrence: 0 }, path: [{ tag: "h1", key: null, index: 0 }], signature: { tag: "h1", classes: ["t-seal"] }, label: "Seal › h1" } },
  locale: "en",
});

/** A request about a 3D object (or a part of it); object null is a canvas with no listed object. */
const sceneBody = (text, { object = "star", part = "body", kind = "edit" } = {}) => ({
  text,
  reference: `[Code Layer reference v2]\n3D object: ${object} · part: ${part} · type: Mesh`,
  element: { label: `${object} › ${part}`, storyId: "village--default", descriptor: { storyId: "village--default", anchor: { component: object, variant: null, occurrence: 0 }, path: [{ tag: "3d:Mesh", key: part, index: 0 }], signature: { tag: "3d:Mesh", classes: [] }, label: `${object} › ${part}` } },
  locale: "en",
  ...(kind === "swap" ? { kind, swap: { storyFile: "src/Village.stories.tsx" } } : {}),
});

/** AI runs on a combined project: the fake runner, a fake Blender, and a confirmer that approves (or, waiting, holds each run). */
async function combinedRuns(options = {}, { confirm = "approve" } = {}) {
  const made = combinedProject(options);
  writeRunnerFile(made.config.stateDir, runnerFileFor());
  // As the dev server picks it: the combined engine with 3D writes, the token engine without.
  const combined = Boolean(made.config.scene.write || made.config.scene.swap);
  const engine = (combined ? createCombinedEngine : createEngine)({ config: made.config, postcss, log: quiet });
  const blenderSpawn = (command, args, opts) => spawn(process.execPath, [made.fakeBlender, ...args], opts);
  const confirmer = testConfirmer({ auto: confirm });
  const runs = createAgentRuns({ config: made.config, engine, postcss, log: quiet, confirmer, blenderSpawn, graph: made.graph, indexFor: () => buildIndex({ config: made.config, postcss }) });
  const status = await runs.settled();
  return { ...made, engine, runs, confirmer, status };
}

/** Submit while the confirmer holds the run, read its scope and kind, then cancel it. */
async function accepted(runs, body) {
  const { runId } = runs.submit(body);
  const view = runs.get(runId);
  runs.cancel(runId);
  await waitFinal(runs, runId);
  return { scope: view.scope, kind: view.kind, swap: view.swap };
}

test("request kind by selection (the spec's example table)", skipRuns, async () => {
  const both = await combinedRuns({}, { confirm: null });
  assert.equal(both.status.scope, "both");
  assert.deepEqual(both.status.kinds, { edit: true, swap: true });
  assert.deepEqual(both.status.sceneReasons, []);
  assert.equal(both.status.ready, true, JSON.stringify(both.status.reasons));
  assert.deepEqual(await accepted(both.runs, domBody("rounder")), { scope: "dom", kind: "edit", swap: null });
  assert.deepEqual(await accepted(both.runs, sceneBody("purple star")), { scope: "scene", kind: "edit", swap: null });
  const swapped = await accepted(both.runs, sceneBody("another object", { kind: "swap" }));
  assert.deepEqual([swapped.scope, swapped.kind, swapped.swap.files], ["scene", "swap", ["src/Village.tsx", "src/Village.stories.tsx", "src/places.ts", "src/Thing.tsx"]], "the story's files");
  assert.throws(() => both.runs.submit(sceneBody("x", { object: null })), (e) => e.code === "scene-selection-invalid");
  assert.throws(() => both.runs.submit(sceneBody("x", { object: "dragon" })), (e) => e.code === "scene-selection-invalid");
  assert.throws(() => both.runs.submit({ ...domBody("x"), kind: "swap", swap: { storyFile: "src/Village.stories.tsx" } }), (e) => e.code === "scene-selection-invalid");

  const swapOnly = await combinedRuns({ write: null }, { confirm: null });
  assert.deepEqual([swapOnly.status.scope, swapOnly.status.kinds], ["both", { edit: false, swap: true }]);
  assert.throws(() => swapOnly.runs.submit(sceneBody("purple star")), (e) => e.code === "scene-edit-unavailable");

  const tokensOnly = await combinedRuns({ write: null, swap: null }, { confirm: null });
  assert.deepEqual([tokensOnly.status.scope, tokensOnly.status.kinds, tokensOnly.status.sceneReasons], ["dom", null, undefined]);
  assert.throws(() => tokensOnly.runs.submit(sceneBody("purple star")), (e) => e.code === "scene-selection-invalid");
  assert.deepEqual(await accepted(tokensOnly.runs, domBody("rounder")), { scope: "dom", kind: "edit", swap: null });
});

test("each selection gets its own request: an element run through the token engine, a 3D run through the 3D engine", skipRuns, async () => {
  const { runs, engine, abs } = await combinedRuns();
  const comp = fs.readFileSync(abs("tokens/tokens-comp.css"));
  const palette = fs.readFileSync(abs("blender/clay.py"));
  const dom = await waitFinal(runs, runs.submit(domBody('Use the secondary color.\n@edit tokens/tokens-comp.css "var(--t-sys-color-primary)" "var(--t-sys-color-secondary)"')).runId);
  assert.equal(dom.state, "imported", JSON.stringify(dom.reasons));
  assert.equal(dom.scope, "dom");
  assert.deepEqual(engine.applyReport(dom.applyId).files, [{ file: "tokens/tokens-comp.css", role: "token-source" }]);
  // A 3D request may not change a stylesheet.
  const outside = await waitFinal(runs, runs.submit(sceneBody('@edit tokens/tokens-comp.css "var(--t-sys-shape-corner-sm)" "var(--t-sys-shape-corner-md)"')).runId);
  assert.deepEqual([outside.state, outside.reasons[0].code], ["rejected", "outside-allowed-set"]);
  const scene = await waitFinal(runs, runs.submit(sceneBody('Greener leaves.\n@edit blender/clay.py "\\"leaf\\": \\"#93CF6B\\"" "\\"leaf\\": \\"#7FBF5A\\""')).runId);
  assert.equal(scene.state, "imported", JSON.stringify(scene.reasons));
  assert.equal(scene.scope, "scene");
  const roles = new Set(engine.applyReport(scene.applyId).files.map((f) => f.role));
  assert.ok(roles.has("palette") && roles.has("scene-output"), [...roles].join(", "));
  // One stack: the 3D import is undone by the 3D engine, then the element's by the token engine.
  assert.deepEqual(engine.state().undoStack.map((e) => e.applyId), [dom.applyId, scene.applyId]);
  await engine.undo({ applyId: scene.applyId });
  assert.ok(fs.readFileSync(abs("blender/clay.py")).equals(palette));
  await engine.undo({ applyId: dom.applyId });
  assert.ok(fs.readFileSync(abs("tokens/tokens-comp.css")).equals(comp));
});

test("Blender is missing: element requests and AI swaps stay ready, a 3D color edit is not", skipRuns, async () => {
  const { runs, status } = await combinedRuns({ write: { blender: "/nonexistent/Blender" } }, { confirm: null });
  assert.equal(status.ready, true, JSON.stringify(status.reasons));
  assert.equal(status.scope, "both");
  assert.deepEqual(status.kinds, { edit: false, swap: true });
  assert.deepEqual(status.sceneReasons.map((r) => r.code), ["scene-blender-missing"]);
  assert.equal(status.reasons.some((r) => r.code === "scene-blender-missing"), false);
  assert.equal((await accepted(runs, domBody("rounder"))).scope, "dom");
  assert.equal((await accepted(runs, sceneBody("another object", { kind: "swap" }))).kind, "swap");
  assert.throws(() => runs.submit(sceneBody("purple star")), (e) => e.code === "agent-not-ready" && e.details.reasons[0].code === "scene-blender-missing");
});
