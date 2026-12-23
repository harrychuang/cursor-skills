// AI edits of 3D objects, server side: the scene.write binding, the edit gate
// (palette colors and part assignments), the output gate, the scene write
// engine, the 3D request and result, and the whole run with the fake runner
// and a fake Blender. Needs no Storybook project and starts no real agent or
// Blender (the browser test does the real export).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { test } from "node:test";

import { ORCHESTRATOR, quiet, runnerFileFor, testConfirmer, waitFinal, waitState } from "./agent_helpers.mjs";
import { SKILL_ROOT, addon, tempDir, writeFiles } from "./helpers.mjs";
import { PALETTE_PY, binary, glb } from "./scene_fixture.mjs";

const { resolveConfig, materialAffix } = await addon("server/config.mjs");
const { paletteEdit, glbParts, sceneObjects, tokenUsage, judgeSceneEdits, judgeSceneOutputs } = await addon("server/scene-edits.mjs");
const { exportArgs, applyArgs, failureLine } = await addon("server/scene-build.mjs");
const { createSceneEngine } = await addon("server/scene-engine.mjs");
const { createWorkCopy } = await addon("server/agent/workcopy.mjs");
const { readResult, requestMarkdown } = await addon("server/agent/request-file.mjs");
const { buildContract } = await addon("server/agent/contract.mjs");
const { confirmationSummary } = await addon("server/agent/confirm.mjs");
const { createAgentRuns } = await addon("server/agent/runs.mjs");
const { writeRunnerFile } = await addon("server/agent/runners.mjs");
const { createApp } = await addon("server/app.mjs");
const { extendWithWrites } = await addon("server/write-routes.mjs");

const FAKE_BLENDER = path.join(SKILL_ROOT, "test", "fixtures", "fake-blender.mjs");

const SCENE_WRITE = {
  blender: process.execPath,
  source: "blender/source/{object}.blend",
  export: { args: ["-b", "--factory-startup", "--disable-autoexec", "--python-exit-code", "1", "-P", "blender/export.py", "--", "{objects}"], timeoutMs: 60000 },
  outputs: ["models/{object}.glb", "models/manifest.json", "previews/{object}.png"],
};

/** A 3D project: bunny (pink, cloud), tree (leaf, bark), cat (pink, cloud); a scene-only binding with scene.write. */
function sceneProject({ write = {}, agent = { enabled: true } } = {}) {
  const ws = tempDir("code-layer-scene-edits-");
  const project = path.join(ws, "sb");
  writeFiles(project, {
    "package.json": JSON.stringify({ name: "scene-edits-fixture", dependencies: { three: "0.187.0" } }),
    ".storybook/main.ts": "export default { framework: { name: '@storybook/react-vite', options: {} }, addons: [] };\n",
    "blender/clay.py": PALETTE_PY,
    "blender/export.py": "import clay\n",
    "models/manifest.json": `${JSON.stringify({ bunny: { file: "bunny.glb" }, cat: { file: "cat.glb" }, tree: { file: "tree.glb" } }, null, 2)}\n`,
    "src/Bunny.stories.tsx": "export default {};\n",
  });
  const files = {
    bunny: [{ name: "body", materials: ["clay-cloud"] }, { name: "nose", materials: ["clay-pink"] }, { name: "inner_l", materials: ["clay-pink"] }],
    cat: [{ name: "body", materials: ["clay-cloud"] }, { name: "nose", materials: ["clay-pink"] }],
    tree: [{ name: "crown", materials: ["clay-leaf"] }, { name: "trunk", materials: ["clay-bark"] }],
  };
  for (const [name, parts] of Object.entries(files)) {
    fs.mkdirSync(path.join(project, "blender/source"), { recursive: true });
    fs.mkdirSync(path.join(project, "models"), { recursive: true });
    fs.mkdirSync(path.join(project, "previews"), { recursive: true });
    fs.writeFileSync(path.join(project, `blender/source/${name}.blend`), binary(name));
    fs.writeFileSync(path.join(project, `models/${name}.glb`), glb(parts));
    fs.writeFileSync(path.join(project, `previews/${name}.png`), binary(`png ${name}`));
  }
  const binding = {
    schemaVersion: 1,
    projectId: "scene-edits-fixture",
    workspaceRoot: ".",
    stateDir: "../.code-layer/scene-edits-fixture",
    agent,
    scene: { palette: { source: "blender/clay.py", block: "PALETTE" }, materialToken: "^clay-(.+)$", components: { source: "models/manifest.json" }, units: "m", write: { ...SCENE_WRITE, ...write } },
  };
  const configFile = path.join(project, ".storybook/code-layer/code-layer.config.json");
  writeFiles(project, { ".storybook/code-layer/code-layer.config.json": JSON.stringify(binding, null, 2) });
  const config = resolveConfig(binding, { projectRoot: project, configFile });
  fs.mkdirSync(config.stateDir, { recursive: true });
  return { ws, project, binding, configFile, config, abs: (rel) => path.join(project, rel) };
}

/** A copy of the project as a run would make it, under the state directory. */
function copyOf(config, name = "run") {
  const dir = path.join(config.stateDir, "agent", name);
  fs.mkdirSync(dir, { recursive: true });
  return createWorkCopy({ workspaceRoot: config.workspaceRoot, target: path.join(dir, "work"), stateDir: config.stateDir, exclude: [], maxFiles: 1000, maxBytes: 1e8 });
}

const editCopy = (copy, rel, from, to) => {
  const file = path.join(copy.root, rel);
  const text = fs.readFileSync(file, "utf8");
  assert.ok(text.includes(from), `${rel} contains ${from}`);
  fs.writeFileSync(file, text.replace(from, to));
};

// ---- binding -------------------------------------------------------------------------------

test("scene.write: a complete binding loads; unsafe or incomplete ones are refused", () => {
  const { config, binding, project } = sceneProject();
  assert.deepEqual(config.scene.write.affix, { prefix: "clay-", suffix: "" });
  assert.deepEqual(config.scene.write.rel, { source: "blender/source/{object}.blend", outputs: ["models/{object}.glb", "models/manifest.json", "previews/{object}.png"] });
  assert.equal(config.scene.write.maxObjects, 12);
  const refused = (scene, pattern) =>
    assert.throws(() => resolveConfig({ ...binding, scene: { ...binding.scene, ...scene } }, { projectRoot: project }), (error) => error.code === "config-invalid" && pattern.test(error.message));
  const write = (patch) => ({ write: { ...SCENE_WRITE, ...patch } });
  refused(write({ export: { args: ["-b", "-P", "blender/export.py", "--", "{objects}"] } }), /--disable-autoexec/);
  refused(write({ export: { args: ["-b", "--disable-autoexec", "-P", "x.py"] } }), /\{objects\}/);
  refused(write({ export: { args: ["--disable-autoexec", "-P", "x.py", "--", "{objects}"] } }), /-b/);
  refused(write({ export: { args: ["-b", "--disable-autoexec", "-y", "--", "{objects}"] } }), /must not enable/);
  refused(write({ outputs: ["models/manifest.json"] }), /\.glb/);
  refused(write({ source: "blender/source/bunny.blend" }), /\{object\}/);
  refused(write({ source: "blender/{name}/{object}.blend" }), /one placeholder/);
  refused(write({ blender: "blender" }), /absolute path/);
  refused(write({ maxObjects: 0 }), /maxObjects/);
  refused({ materialToken: "clay-(\\w+)" }, /\^prefix\(\.\+\)suffix\$/);
  refused({ palette: undefined }, /scene\.palette/);
  assert.throws(() => resolveConfig({ ...binding, workspaceRoot: "src", scene: binding.scene }, { projectRoot: project }), /inside the workspace root/);
  // Since 1.11.0 a binding with tokens may also have scene.write (test_combined_binding covers the rest).
  const tokens = { prefix: "md", entry: { source: "tokens/index.css" }, tiers: [{ tier: "ref", source: "tokens/ref.css", writable: false }] };
  const combined = resolveConfig({ ...binding, tokens, components: { roots: ["src"], classPrefixes: ["md-"] } }, { projectRoot: project });
  assert.ok(combined.tokens && combined.scene.write, "tokens and scene.write together");
  assert.deepEqual(materialAffix("^mat_(.+)_v1$"), { prefix: "mat_", suffix: "_v1" });
  assert.equal(materialAffix("^clay-(\\d+)$"), null);
});

// ---- gate A ----------------------------------------------------------------------------------

test("the palette may change only in the colors of existing entries inside its block", () => {
  const swap = (from, to) => paletteEdit(PALETTE_PY, PALETTE_PY.replace(from, to), "PALETTE");
  assert.deepEqual(swap('"pink": "#F4A6B8"', '"pink": "#f28ca8"'), { ok: true, changed: [{ name: "pink", before: "#F4A6B8", after: "#F28CA8", line: 9 }] });
  assert.deepEqual(paletteEdit(PALETTE_PY, PALETTE_PY, "PALETTE"), { ok: true, changed: [] });
  const code = (result) => result.ok ? "ok" : result.problem.code;
  assert.equal(code(swap('    "cloud": "#F5F2EC",\n', '    "cloud": "#F5F2EC",\n    "moss": "#5C7A3A",\n')), "scene-palette-structure", "an added entry");
  assert.equal(code(swap('    "bark": "#A8754F",\n', "")), "scene-palette-structure", "a removed entry");
  assert.equal(code(swap('"pink": "#F4A6B8"', '"rose": "#F4A6B8"')), "scene-palette-structure", "a renamed entry");
  assert.equal(code(swap('"pink": "#F4A6B8",', '"pink": "#F4A6B8",  # soft')), "scene-palette-structure", "a comment added on the line");
  assert.equal(code(swap("# warm", "# hot")), "scene-palette-structure", "a comment line changed");
  assert.equal(code(swap("return PALETTE[color]", "return PALETTE.get(color)")), "scene-palette-structure", "code outside the block");
  assert.equal(code(swap('"pink": "#F4A6B8"', '"pink": "#F4A6B8CC"')), "scene-palette-value", "eight hex digits");
  assert.equal(code(swap('"pink": "#F4A6B8"', '"pink": "#FAB"')), "scene-palette-value", "three hex digits");
});

test("models are read for their parts and the tokens each part uses", () => {
  const { config } = sceneProject();
  assert.deepEqual(glbParts(glb([{ name: "nose", materials: ["clay-pink", "eyes"] }])), [{ name: "nose", materials: ["clay-pink", "eyes"] }]);
  assert.throws(() => glbParts(Buffer.from("not a model")), /not a GLB/);
  const objects = sceneObjects(config, config.workspaceRoot);
  assert.deepEqual([...objects.keys()], ["bunny", "cat", "tree"]);
  assert.deepEqual(objects.get("bunny").parts, [{ name: "body", tokens: ["cloud"] }, { name: "nose", tokens: ["pink"] }, { name: "inner_l", tokens: ["pink"] }]);
  assert.equal(objects.get("bunny").source, "blender/source/bunny.blend");
  assert.deepEqual(Object.fromEntries(tokenUsage(objects)), { cloud: ["bunny", "cat"], pink: ["bunny", "cat"], leaf: ["tree"], bark: ["tree"] });
});

test("gate A: only the palette may change, assignments must name what exists, the affected objects are capped", () => {
  const { config } = sceneProject();
  const judge = (prepare, assign = [], name = "a") => {
    const copy = copyOf(config, name);
    prepare(copy);
    return judgeSceneEdits({ config, copyRoot: copy.root, snapshot: copy.snapshot, assign });
  };
  // A palette color reaches every object whose model uses it; an assignment adds its object.
  const ok = judge((c) => editCopy(c, "blender/clay.py", '"leaf": "#93CF6B"', '"leaf": "#7FBF5A"'), [{ object: "bunny", part: "nose", token: "crystal" }], "ok");
  assert.equal(ok.ok, true, JSON.stringify(ok.violations));
  assert.deepEqual(ok.plan.affected, ["bunny", "tree"]);
  assert.deepEqual(ok.plan.changed.map((c) => c.name), ["leaf"]);
  const codes = (result) => (result.ok ? ["ok"] : result.violations.map((v) => v.code));
  assert.deepEqual(codes(judge((c) => editCopy(c, "blender/export.py", "import clay", "import os"), [], "b")), ["outside-allowed-set"]);
  assert.deepEqual(codes(judge((c) => fs.writeFileSync(path.join(c.root, "models/new.glb"), "x"), [], "c")), ["file-created"]);
  assert.deepEqual(codes(judge((c) => editCopy(c, "blender/clay.py", '    "cloud": "#F5F2EC",\n', '    "cloud": "#F5F2EC",\n    "moss": "#5C7A3A",\n'), [], "d")), ["scene-palette-structure"]);
  assert.deepEqual(codes(judge(() => {}, [{ object: "dragon", token: "pink" }], "e")), ["scene-assign-invalid"]);
  assert.deepEqual(codes(judge(() => {}, [{ object: "bunny", part: "tail", token: "pink" }], "f")), ["scene-assign-invalid"]);
  assert.deepEqual(codes(judge(() => {}, [{ object: "bunny", part: "nose", token: "moss" }], "g")), ["scene-assign-invalid"]);
  assert.deepEqual(codes(judge(() => {}, [{ object: "bunny", part: "nose", from: "leaf", token: "crystal" }], "h")), ["scene-assign-invalid"]);
  assert.deepEqual(codes(judge(() => {}, [], "i")), ["no-changes"]);
  // A token the new palette names can be assigned in the same run.
  const capped = sceneProject({ write: { maxObjects: 1 } });
  const copy = copyOf(capped.config, "cap");
  editCopy(copy, "blender/clay.py", '"pink": "#F4A6B8"', '"pink": "#F28CA8"');
  const result = judgeSceneEdits({ config: capped.config, copyRoot: copy.root, snapshot: copy.snapshot, assign: [] });
  assert.deepEqual(codes(result), ["scene-too-many-objects"]);
  assert.match(result.violations[0].detail, /2 objects would change; the limit is 1/);
});

// ---- gate B ----------------------------------------------------------------------------------

test("gate B: only the affected objects' sources and outputs and the shared outputs may change", () => {
  const { config } = sceneProject();
  const run = (name, after) => {
    const copy = copyOf(config, name);
    editCopy(copy, "blender/clay.py", '"leaf": "#93CF6B"', '"leaf": "#7FBF5A"');
    const gate = judgeSceneEdits({ config, copyRoot: copy.root, snapshot: copy.snapshot, assign: [] });
    assert.equal(gate.ok, true);
    const touch = (rel) => fs.appendFileSync(path.join(copy.root, rel), "\0changed");
    touch("blender/source/tree.blend");
    touch("models/tree.glb");
    touch("previews/tree.png");
    const manifest = path.join(copy.root, "models/manifest.json");
    fs.writeFileSync(manifest, JSON.stringify({ ...JSON.parse(fs.readFileSync(manifest, "utf8")), tree: { file: "tree.glb", parts: [] } }));
    fs.mkdirSync(path.join(copy.root, "blender/__pycache__"), { recursive: true });
    fs.writeFileSync(path.join(copy.root, "blender/__pycache__/clay.cpython-311.pyc"), "bytecode");
    after?.(copy, touch);
    return judgeSceneOutputs({ config, copyRoot: copy.root, snapshot: copy.snapshot, plan: gate.plan });
  };
  const ok = run("ok");
  assert.equal(ok.ok, true, JSON.stringify(ok.violations));
  assert.deepEqual(ok.changes, [
    { path: "blender/clay.py", role: "palette" },
    { path: "blender/source/tree.blend", role: "scene-source" },
    { path: "models/manifest.json", role: "scene-output" },
    { path: "models/tree.glb", role: "scene-output" },
    { path: "previews/tree.png", role: "scene-output" },
  ]);
  const codes = (result) => (result.ok ? ["ok"] : result.violations.map((v) => `${v.code}${v.path ? ` ${v.path}` : ""}`));
  assert.deepEqual(codes(run("extra", (_, touch) => touch("models/bunny.glb"))), ["scene-output-unexpected models/bunny.glb"]);
  assert.deepEqual(codes(run("created", (copy) => fs.writeFileSync(path.join(copy.root, "blender/source/tree.blend1"), "backup"))), ["scene-output-unexpected blender/source/tree.blend1"]);
  assert.deepEqual(codes(run("model", (copy) => fs.copyFileSync(path.join(config.workspaceRoot, "models/tree.glb"), path.join(copy.root, "models/tree.glb")))), ["scene-export-incomplete models/tree.glb"]);
  assert.deepEqual(
    codes(run("keys", (copy) => fs.writeFileSync(path.join(copy.root, "models/manifest.json"), JSON.stringify({ bunny: {}, tree: {} })))),
    ["scene-components-changed models/manifest.json"],
  );
  assert.deepEqual(codes(run("palette", (copy) => editCopy(copy, "blender/clay.py", '"leaf": "#7FBF5A"', '"leaf": "#000000"'))), ["scene-output-unexpected blender/clay.py"]);
});

// ---- Blender steps ---------------------------------------------------------------------------

test("the Blender steps: embedded scripts off, {objects} expanded, the script's own error first", () => {
  assert.deepEqual(exportArgs(["-b", "--disable-autoexec", "-P", "e.py", "--", "{objects}", "--no-preview"], ["bunny", "tree"]), ["-b", "--disable-autoexec", "-P", "e.py", "--", "bunny", "tree", "--no-preview"]);
  const apply = applyArgs("/state/job.json");
  for (const flag of ["-b", "--factory-startup", "--disable-autoexec"]) assert.ok(apply.includes(flag), flag);
  assert.equal(apply.at(-1), "/state/job.json");
  assert.equal(failureLine('Read blend\nCODE_LAYER_SCENE_ERROR {"object":"bunny","message":"no mesh object nose"}\nBlender quit\n'), "bunny: no mesh object nose");
  assert.equal(failureLine("Traceback (most recent call last):\n  File x\nRuntimeError: Error: boom\n"), "RuntimeError: Error: boom");
});

// ---- the scene write engine ------------------------------------------------------------------

test("the scene engine imports binary files as one transaction and undoes them byte for byte", async () => {
  const { config, abs } = sceneProject();
  const engine = createSceneEngine({ config, log: quiet });
  assert.equal(engine.readOnly.length, 0);
  const state = engine.state();
  assert.deepEqual(Object.keys(state).sort(), ["agentRunId", "baseline", "governance", "pendingDocs", "postApply", "readOnlyReasons", "undoStack", "writableSet", "write"].sort());
  assert.equal(state.writableSet.files, 1 + 3 * 3 + 1, "palette, three files per object, the manifest");
  const copy = copyOf(config, "import");
  const files = ["blender/clay.py", "blender/source/bunny.blend", "models/bunny.glb", "previews/bunny.png", "models/manifest.json"];
  const before = Object.fromEntries(files.map((rel) => [rel, fs.readFileSync(abs(rel))]));
  for (const rel of files) fs.appendFileSync(path.join(copy.root, rel), rel.endsWith(".py") || rel.endsWith(".json") ? "\n" : "\0new");
  await assert.rejects(engine.importAgentChanges({ runId: "r1", copyRoot: copy.root, snapshot: copy.snapshot, changes: [] }), (e) => e.code === "agent-run-active", "without the lock");
  await engine.lockForAgent("r1");
  const changes = files.map((rel) => ({ path: rel, role: rel.endsWith(".py") ? "palette" : rel.endsWith(".blend") ? "scene-source" : "scene-output" }));
  const imported = await engine.importAgentChanges({ runId: "r1", copyRoot: copy.root, snapshot: copy.snapshot, changes });
  engine.unlockAgent("r1");
  for (const rel of files) assert.ok(fs.readFileSync(abs(rel)).equals(fs.readFileSync(path.join(copy.root, rel))), `${rel} imported`);
  assert.equal(imported.files.find((f) => f.file === "models/bunny.glb").bytesAfter, before["models/bunny.glb"].length + 4);
  assert.deepEqual(engine.state().undoStack.map((u) => u.applyId), [imported.applyId]);
  assert.equal(engine.applyReport(imported.applyId).kind, "agent-import");
  const undone = await engine.undo({ applyId: imported.applyId });
  assert.equal(undone.undone, imported.applyId);
  for (const rel of files) assert.ok(fs.readFileSync(abs(rel)).equals(before[rel]), `${rel} restored`);
  assert.deepEqual(engine.state().undoStack, []);
});

test("the scene engine refuses a stale file, a file outside its set, and recovers an interrupted import", async () => {
  const { config, abs } = sceneProject();
  const engine = createSceneEngine({ config, log: quiet });
  const copy = copyOf(config, "stale");
  fs.appendFileSync(path.join(copy.root, "models/cat.glb"), "\0x");
  fs.appendFileSync(abs("models/cat.glb"), "\0changed in the project");
  await engine.lockForAgent("r2");
  await assert.rejects(engine.importAgentChanges({ runId: "r2", copyRoot: copy.root, snapshot: copy.snapshot, changes: [{ path: "models/cat.glb", role: "scene-output" }] }), (e) => e.code === "stale-base");
  fs.appendFileSync(path.join(copy.root, "src/Bunny.stories.tsx"), "// x\n");
  await assert.rejects(engine.importAgentChanges({ runId: "r2", copyRoot: copy.root, snapshot: copy.snapshot, changes: [{ path: "src/Bunny.stories.tsx", role: "scene-output" }] }), (e) => e.code === "read-only");
  engine.unlockAgent("r2");

  // A pending record whose files were half written: the next engine restores them.
  const target = abs("previews/tree.png");
  const original = fs.readFileSync(target);
  const crypto = await import("node:crypto");
  const hash = (bytes) => `sha256:${crypto.createHash("sha256").update(bytes).digest("hex")}`;
  const written = Buffer.concat([original, Buffer.from("\0half")]);
  engine.journal.append({ type: "pending", applyId: "agent-crash", kind: "agent-import", runId: "r3", files: [{ path: target, rel: "previews/tree.png", role: "scene-output", beforeHash: hash(original), afterHash: hash(written), backup: engine.journal.backup("agent-crash", 0, original) }] });
  fs.writeFileSync(target, written);
  fs.rmSync(path.join(config.stateDir, "lock.json"), { force: true });
  const next = createSceneEngine({ config, log: quiet });
  assert.equal(next.readOnly.length, 0);
  assert.ok(fs.readFileSync(target).equals(original));
});

// ---- request, result, contract, approval ---------------------------------------------------------

test("a 3D request explains the two allowed changes and accepts part assignments only for 3D", () => {
  const scene = {
    palette: { file: "blender/clay.py", block: "PALETTE" },
    entries: [{ name: "pink", value: "#F4A6B8", objects: ["bunny", "cat"] }, { name: "crystal", value: "#B7A3F2", objects: [] }],
    object: { name: "bunny", source: "blender/source/bunny.blend", parts: [{ name: "nose", tokens: ["pink"] }] },
    maxObjects: 12,
  };
  const markdown = requestMarkdown({ runId: "r-1", text: "Make the nose purple.", reference: "[ref]", element: { label: "Bunny › nose", storyId: "s" }, allowed: { paths: ["blender/clay.py"] }, scene });
  for (const part of ["`PALETTE` block of `blender/clay.py`", "`assign`", "never edit `.blend`", "- `nose`: `pink`", "- `pink` #F4A6B8 — 2 objects: bunny, cat", "- `crystal` #B7A3F2 — not used by any model", "more than 12 objects"]) {
    assert.ok(markdown.includes(part), part);
  }
  const ws = tempDir("code-layer-result-");
  fs.mkdirSync(path.join(ws, ".code-layer-agent"));
  const write = (data) => fs.writeFileSync(path.join(ws, ".code-layer-agent/result.json"), JSON.stringify({ runId: "r-1", status: "done", summary: "Nose is crystal now.", question: null, ...data }));
  write({ assign: [{ object: "bunny", part: "nose", token: "crystal" }] });
  assert.deepEqual(readResult(ws, "r-1", { scene: true }).result.assign, [{ object: "bunny", part: "nose", token: "crystal" }]);
  assert.equal(readResult(ws, "r-1").reason, "result-malformed", "a DOM result has no assign");
  write({ assign: [{ object: "bunny", token: "crystal", color: "#fff" }] });
  assert.equal(readResult(ws, "r-1", { scene: true }).reason, "result-malformed");
  write({ assign: [{ object: "../bunny", token: "crystal" }] });
  assert.equal(readResult(ws, "r-1", { scene: true }).reason, "result-malformed");
  write({});
  assert.deepEqual(readResult(ws, "r-1", { scene: true }).result.assign, []);
  const contract = buildContract({ runnerFile: runnerFileFor(), runId: "r-1", timeoutMs: 1000, scene: true });
  assert.ok(contract.tasks["code-layer-edit"].verification[0].args.includes("--scene"));
  for (const locale of ["zh-Hant", "en"]) {
    const summary = confirmationSummary({ locale, projectId: "p", element: "Bunny › nose", runner: "Claude Code", allowed: ["blender/clay.py"], text: "purple nose", scene: { palette: "blender/clay.py" } });
    assert.match(summary, /Blender/);
    assert.match(summary, /blender\/clay\.py/);
  }
});

// ---- whole runs: fake runner, fake Blender ---------------------------------------------------------

function sceneRuns(options = {}) {
  const made = sceneProject(options);
  writeRunnerFile(made.config.stateDir, runnerFileFor());
  const engine = createSceneEngine({ config: made.config, log: quiet });
  const log = path.join(made.ws, "blender.log");
  const blenderSpawn = (command, args, opts) => spawn(process.execPath, [FAKE_BLENDER, ...args], { ...opts, env: { ...opts.env, FAKE_BLENDER_LOG: log, FAKE_BLENDER_MODE: process.env.FAKE_BLENDER_MODE_NEXT ?? "" } });
  const confirmer = testConfirmer();
  const runs = createAgentRuns({ config: made.config, engine, postcss: null, log: quiet, confirmer, blenderSpawn });
  const starts = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n") : []);
  return { ...made, engine, runs, confirmer, starts };
}

const sceneBody = (text, { object = "bunny", label = "Bunny › nose", tag = "3d:Mesh" } = {}) => ({
  text,
  reference: "[Code Layer reference v2]\n3D object: bunny · part: nose · type: Mesh",
  element: { label, storyId: "objects-bunny--default", descriptor: { storyId: "objects-bunny--default", anchor: { component: object, variant: null, occurrence: 0 }, path: [{ tag: "3d:Mesh", key: "nose", index: 0 }], signature: { tag, classes: [] }, label } },
  locale: "en",
});

async function withMode(mode, fn) {
  process.env.FAKE_BLENDER_MODE_NEXT = mode;
  try {
    return await fn();
  } finally {
    delete process.env.FAKE_BLENDER_MODE_NEXT;
  }
}

test("a 3D run: palette color and part assignment, Blender in the copy, one undoable import", { skip: !fs.existsSync(ORCHESTRATOR) && "agent-automation is not next to this skill" }, async () => {
  const { runs, engine, abs, confirmer, starts } = sceneRuns();
  const status = await runs.settled();
  assert.equal(status.scope, "scene");
  assert.equal(status.ready, true, JSON.stringify(status.reasons));
  const before = Object.fromEntries(["blender/clay.py", "blender/source/bunny.blend", "blender/source/tree.blend", "models/bunny.glb", "models/manifest.json", "previews/bunny.png", "models/cat.glb"].map((rel) => [rel, fs.readFileSync(abs(rel))]));
  const { runId } = runs.submit(sceneBody('Purple nose, greener leaves.\n@edit blender/clay.py "\\"leaf\\": \\"#93CF6B\\"" "\\"leaf\\": \\"#7FBF5A\\""\n@assign bunny nose crystal'));
  const view = await waitFinal(runs, runId);
  assert.equal(view.state, "imported", JSON.stringify(view.reasons));
  assert.equal(view.scope, "scene");
  assert.deepEqual(view.scene.affected, ["bunny", "tree"]);
  assert.deepEqual(view.scene.changed.map((c) => [c.name, c.after]), [["leaf", "#7FBF5A"]]);
  assert.deepEqual(view.scene.assign, [{ object: "bunny", part: "nose", token: "crystal" }]);
  assert.deepEqual(starts(), ["apply_scene_edits.py scene-job.json", "export.py bunny tree"]);
  const glbChange = view.changes.find((c) => c.file === "models/bunny.glb");
  assert.equal(glbChange.binary, true);
  assert.ok(glbChange.bytesAfter > glbChange.bytesBefore);
  assert.deepEqual(view.changes.find((c) => c.file === "blender/clay.py"), { file: "blender/clay.py", role: "palette", added: 1, removed: 1 });
  assert.ok(fs.readFileSync(abs("models/cat.glb")).equals(before["models/cat.glb"]), "an object that was not affected is untouched");
  assert.match(fs.readFileSync(abs("blender/clay.py"), "utf8"), /"leaf": "#7FBF5A"/);
  assert.match(confirmer.seen[0].summary, /Blender/);
  // Undo: every file back.
  await engine.undo({ applyId: view.applyId });
  for (const [rel, bytes] of Object.entries(before)) assert.ok(fs.readFileSync(abs(rel)).equals(bytes), `${rel} restored`);
});

test("3D runs that must not import: gate A before Blender, Blender failures, gate B, cancelling, a DOM selection", { skip: !fs.existsSync(ORCHESTRATOR) && "agent-automation is not next to this skill" }, async () => {
  const { runs, abs, starts } = sceneRuns();
  await runs.settled();
  const untouched = fs.readFileSync(abs("blender/clay.py"));
  const outcome = async (text, mode = "") => withMode(mode, async () => {
    const { runId } = runs.submit(sceneBody(text));
    return waitFinal(runs, runId);
  });
  const added = await outcome('@edit blender/clay.py "    \\"cloud\\": \\"#F5F2EC\\",\\n" "    \\"cloud\\": \\"#F5F2EC\\",\\n    \\"moss\\": \\"#5C7A3A\\",\\n"');
  assert.equal(added.state, "rejected");
  assert.equal(added.reasons[0].code, "scene-palette-structure");
  assert.deepEqual(starts(), [], "Blender never started");
  const script = await outcome('@edit blender/export.py "import clay" "import os"\n@assign bunny nose crystal');
  assert.deepEqual([script.state, script.reasons[0].code, script.reasons[0].path], ["rejected", "outside-allowed-set", "blender/export.py"]);
  const applyFailed = await outcome("@assign bunny nose crystal", "apply-fail");
  assert.deepEqual([applyFailed.state, applyFailed.reasons[0].code], ["failed", "scene-apply-failed"]);
  assert.match(applyFailed.reasons[0].detail, /no Principled BSDF/);
  const exportFailed = await outcome("@assign bunny nose crystal", "export-fail");
  assert.deepEqual([exportFailed.state, exportFailed.reasons[0].code], ["failed", "scene-export-failed"]);
  assert.match(exportFailed.reasons[0].detail, /export failed on purpose/);
  const extra = await outcome("@assign bunny nose crystal", "export-extra");
  assert.deepEqual([extra.state, extra.reasons[0].code], ["rejected", "scene-output-unexpected"]);
  const incomplete = await outcome("@assign bunny nose crystal", "export-skip-model");
  assert.deepEqual([incomplete.state, incomplete.reasons[0].code], ["rejected", "scene-export-incomplete"]);
  // Cancelling while Blender runs ends its process group.
  await withMode("hang", async () => {
    const { runId } = runs.submit(sceneBody("@assign bunny nose crystal"));
    await waitState(runs, runId, "building");
    for (let i = 0; i < 200 && !runs.get(runId).scene; i += 1) await new Promise((resolve) => setTimeout(resolve, 25));
    await new Promise((resolve) => setTimeout(resolve, 300));
    runs.cancel(runId);
    const view = await waitFinal(runs, runId, 15000);
    assert.equal(view.state, "cancelled");
  });
  assert.ok(fs.readFileSync(abs("blender/clay.py")).equals(untouched), "the project never changed");
  // Requests about something else are refused before anything starts.
  assert.throws(() => runs.submit(sceneBody("x", { tag: "div" })), (e) => e.code === "scene-selection-invalid");
  assert.throws(() => runs.submit(sceneBody("x", { object: "dragon" })), (e) => e.code === "scene-selection-invalid");
});

test("the dev server: a scene-only binding with scene.write registers undo and AI routes; status says scope and Blender", async () => {
  const { project, configFile, config } = sceneProject({ write: { blender: "/nonexistent/Blender" } });
  writeRunnerFile(config.stateDir, runnerFileFor());
  const app = await createApp({ projectRoot: project, configFile, log: quiet });
  await extendWithWrites(app, { confirmer: testConfirmer() });
  assert.ok(app.routes.has("POST /undo"));
  assert.ok(app.routes.has("POST /agent/runs"));
  assert.equal(app.routes.has("POST /apply"), false, "no token writes");
  assert.deepEqual(app.readOnlyReasons.map((r) => r.code), ["no-token-system"]);
  assert.match(app.readOnlyReasons[0].message, /through AI requests/);
  const status = await app.agentRuns.settled();
  assert.equal(status.scope, "scene");
  assert.ok(status.reasons.some((r) => r.code === "scene-blender-missing"), JSON.stringify(status.reasons));
  const state = app.stateExtras();
  assert.equal(state.write, true);
  assert.deepEqual(state.undoStack, []);
});
