// Swapping a placed 3D object for another, server side: the scene.swap
// binding, the locator (the story's module graph, then string literals that
// name the object), a direct swap and its undo, the AI swap's request, result
// and gate S, the review (Apply or Discard), and the dev-server routes. Uses
// the test project's own `typescript` package; starts no real agent.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { ORCHESTRATOR, quiet, runnerFileFor, testConfirmer, waitFinal, waitState } from "./agent_helpers.mjs";
import { addon, tempDir } from "./helpers.mjs";
import { PLACES_TS, SWAP, VILLAGE_TSX, swapProject } from "./scene_fixture.mjs";

const { resolveConfig } = await addon("server/config.mjs");
const { expandBraces, swapFiles, loadTypeScript, findCandidates, locate, planSwap, judgeSwapRun, swapObjects, previewImage, unifiedDiff, importCount, swapAllowedFiles } = await addon("server/scene-swap.mjs");
const { createSceneEngine } = await addon("server/scene-engine.mjs");
const { createWorkCopy } = await addon("server/agent/workcopy.mjs");
const { readResult, requestMarkdown } = await addon("server/agent/request-file.mjs");
const { buildContract } = await addon("server/agent/contract.mjs");
const { confirmationSummary } = await addon("server/agent/confirm.mjs");
const { createAgentRuns } = await addon("server/agent/runs.mjs");
const { writeRunnerFile } = await addon("server/agent/runners.mjs");
const { createApp } = await addon("server/app.mjs");
const { extendWithWrites } = await addon("server/write-routes.mjs");

const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const skipRuns = { skip: !fs.existsSync(ORCHESTRATOR) && "agent-automation is not next to this skill" };

const read = (file) => fs.readFileSync(file, "utf8");

// ---- binding -------------------------------------------------------------------------------

test("the binding: scene.swap with files, preview and size; refusals", () => {
  const { config, project, configFile, binding } = swapProject();
  assert.deepEqual(config.scene.swap.files, ["src/**/*.{ts,tsx}"]);
  assert.equal(config.scene.swap.preview, path.join(project, "previews/{object}.png"));
  assert.deepEqual(config.scene.swap.size, { key: "size", width: 0, height: 2 });
  assert.equal(config.scene.swap.maxLines, 30);
  assert.equal(config.scene.write, null);
  const refuse = (scene, pattern) => assert.throws(() => resolveConfig({ ...binding, scene }, { projectRoot: project, configFile }), pattern);
  const scene = binding.scene;
  refuse({ ...scene, components: undefined }, /scene\.swap needs scene\.components/);
  refuse({ ...scene, swap: { ...SWAP, files: [] } }, /1 to 20 path patterns/);
  refuse({ ...scene, swap: { ...SWAP, files: ["../elsewhere/*.ts"] } }, /relative to the project root/);
  refuse({ ...scene, swap: { ...SWAP, files: ["/abs/*.ts"] } }, /relative to the project root/);
  refuse({ ...scene, swap: { ...SWAP, maxLines: 0 } }, /maxLines must be an integer from 1 to 200/);
  refuse({ ...scene, swap: { ...SWAP, preview: "previews/sheep.png" } }, /one \{object\}/);
  refuse({ ...scene, swap: { ...SWAP, preview: "previews/{object}.svg" } }, /png, jpg or webp/);
  refuse({ ...scene, swap: { ...SWAP, preview: "../elsewhere/{object}.png" } }, /inside|workspace/);
  refuse({ ...scene, swap: { ...SWAP, size: { width: 0, height: 2 } } }, /size\.key must be a property name/);
  refuse({ ...scene, swap: { ...SWAP, size: { key: "size", width: 16, height: 2 } } }, /index from 0 to 15/);
  refuse({ ...scene, swap: { ...SWAP, extra: true } }, /extra/);
  // Since 1.11.0 a binding with tokens may also have scene.swap (test_combined_binding covers the rest).
  const tokens = { prefix: "md", entry: { source: "tokens/index.css" }, tiers: [{ tier: "ref", source: "tokens/ref.css", writable: false }] };
  const combined = resolveConfig({ ...binding, tokens, components: { roots: ["src"], classPrefixes: ["md-"] } }, { projectRoot: project, configFile });
  assert.ok(combined.tokens && combined.scene.swap, "tokens and scene.swap together");
});

test("which files: brace globs, the files they match now, never node_modules or the state directory", () => {
  const { config, abs } = swapProject();
  assert.deepEqual(expandBraces("src/**/*.{ts,tsx}"), ["src/**/*.ts", "src/**/*.tsx"]);
  assert.deepEqual(expandBraces("a/{b,c}/{d,e}.ts"), ["a/b/d.ts", "a/b/e.ts", "a/c/d.ts", "a/c/e.ts"]);
  assert.deepEqual(swapFiles(config), ["src/Other.tsx", "src/Thing.tsx", "src/Village.stories.tsx", "src/Village.tsx", "src/places.ts"].map(abs));
});

// ---- locating ----------------------------------------------------------------------------

test("findCandidates: array entries, object literals and JSX attributes; not types, keys, comparisons, lookups or comments", () => {
  const { ts, abs } = swapProject();
  const found = findCandidates(ts, abs("src/Village.tsx"), VILLAGE_TSX, "sheep");
  assert.deepEqual(found.map((c) => [c.line, c.text, c.size?.value ?? null]), [
    [6, "export const PARADE: [string, number][] = [['tree', 1.05], ['sheep', 0.95], [\"star\", 0.85]];", 0.95],
    [13, '<Thing name="sheep" scale={1.5} />', 1.5],
  ]);
  for (const c of found) assert.match(VILLAGE_TSX.slice(c.start, c.end), /^['"]sheep['"]$/);
  assert.deepEqual(findCandidates(ts, abs("src/places.ts"), PLACES_TS, "sheep").map((c) => [c.line, c.size.value]), [[3, 0.8]]);
  const more = 'import sheep from "sheep";\nconst a = require("sheep");\nswitch (x) { case "sheep": break; }\nconst b = `sheep`;\nconst c = x !== "sheep";\nc.part("sheep").scale.y = 2;\nc.glow("sheep", "#fff");\nplace("sheep", 1.2);\n';
  assert.deepEqual(findCandidates(ts, abs("src/more.ts"), more, "sheep").map((c) => [c.line, c.size]), [[4, null], [8, null]], "method arguments name parts; a plain call may place");
  assert.equal(importCount(ts, abs("src/more.ts"), more), 2);
});

test("locate: the story's module graph decides which files are searched", () => {
  const { config, ts, graph } = swapProject();
  const located = locate({ config, ts, graph, storyFile: "./src/Village.stories.tsx", object: "sheep" });
  assert.equal(located.problem, null);
  assert.deepEqual(located.files, ["src/Village.stories.tsx", "src/Village.tsx", "src/places.ts", "src/Thing.tsx"]);
  assert.deepEqual(located.candidates.map((c) => [c.file, c.line, c.size?.value]), [["src/Village.tsx", 6, 0.95], ["src/Village.tsx", 13, 1.5], ["src/places.ts", 3, 0.8]]);
  assert.ok(located.candidates.every((c) => c.hash === sha256(fs.readFileSync(path.join(config.workspaceRoot, c.file)))));
  assert.ok(!located.files.includes("src/Other.tsx"), "a file the story does not import is not searched");
  assert.deepEqual(swapAllowedFiles(located), ["src/Village.tsx", "src/places.ts", "src/Village.stories.tsx", "src/Thing.tsx"]);
  assert.equal(locate({ config, ts, graph, storyFile: "src/Village.stories.tsx", object: "pine" }).problem, "swap-not-found");
  assert.equal(locate({ config, ts, graph, storyFile: "src/Unknown.stories.tsx", object: "sheep" }).problem, "swap-story-file-unknown");
  assert.equal(locate({ config, ts, graph, storyFile: "../outside.stories.tsx", object: "sheep" }).problem, "swap-story-file-unknown");
  assert.equal(locate({ config, ts, graph: null, storyFile: "src/Village.stories.tsx", object: "sheep" }).problem, "swap-story-file-unknown");
  assert.equal(locate({ config, ts: null, graph, storyFile: "src/Village.stories.tsx", object: "sheep" }).problem, "swap-needs-typescript");
  assert.throws(() => locate({ config, ts, graph, storyFile: "src/Village.stories.tsx", object: "../sheep" }), { code: "schema-invalid" });
  const { ts: none } = swapProject({ typescript: false });
  assert.equal(none, null, "a project without typescript has none");
});

// ---- a direct swap -----------------------------------------------------------------------

test("planSwap: the name and, when asked, the size; quotes kept; stale, unknown and outside refused", () => {
  const { config, ts, graph, abs } = swapProject();
  const [parade, jsx, place] = locate({ config, ts, graph, storyFile: "src/Village.stories.tsx", object: "sheep" }).candidates;
  const pick = (c) => ({ file: c.file, start: c.start, end: c.end, hash: c.hash });
  const one = planSwap({ config, ts, body: { object: "sheep", to: "star", candidate: pick(parade), size: 0.71 } });
  assert.equal(one.before, "export const PARADE: [string, number][] = [['tree', 1.05], ['sheep', 0.95], [\"star\", 0.85]];");
  assert.equal(one.after, "export const PARADE: [string, number][] = [['tree', 1.05], ['star', 0.71], [\"star\", 0.85]];");
  assert.equal(one.line, 6);
  assert.equal(one.newBytes.toString("utf8"), VILLAGE_TSX.replace("['sheep', 0.95]", "['star', 0.71]"));
  const two = planSwap({ config, ts, body: { object: "sheep", to: "tree", candidate: pick(jsx) } });
  assert.equal(two.after, '<Thing name="tree" scale={1.5} />', "no size: the number stays");
  assert.equal(planSwap({ config, ts, body: { object: "sheep", to: "pine", candidate: pick(place), size: 1.23456 } }).after, '{ id: 2, name: "pine", scale: 1.235 },');
  const refuse = (body, code) => assert.throws(() => planSwap({ config, ts, body }), { code });
  refuse({ object: "sheep", to: "unicorn", candidate: pick(parade) }, "swap-target-invalid");
  refuse({ object: "sheep", to: "sheep", candidate: pick(parade) }, "swap-target-invalid");
  refuse({ object: "sheep", to: "star", candidate: pick(parade), size: 0 }, "schema-invalid");
  refuse({ object: "sheep", to: "star", candidate: pick(parade), size: 101 }, "schema-invalid");
  refuse({ object: "sheep", to: "star", candidate: { ...pick(parade), start: parade.start + 1 } }, "stale-file");
  refuse({ object: "sheep", to: "star", candidate: pick(parade), extra: 1 }, "schema-invalid");
  refuse({ object: "sheep", to: "star", candidate: { ...pick(parade), file: "/etc/hosts" } }, "schema-invalid");
  refuse({ object: "sheep", to: "star", candidate: { ...pick(parade), file: "models/manifest.json" } }, "read-only");
  refuse({ object: "sheep", to: "star", candidate: { ...pick(parade), file: "../outside.ts" } }, "read-only");
  fs.appendFileSync(abs("src/Village.tsx"), "// edited\n");
  refuse({ object: "sheep", to: "star", candidate: pick(parade) }, "stale-file");
  assert.throws(() => planSwap({ config, ts: null, body: {} }), { code: "swap-needs-typescript" });
});

test("planSwap: backticks kept, a size where there is none refused", () => {
  const { config, ts, abs } = swapProject();
  const text = "export const TICKER = [`sheep`, 'tree'];\n";
  fs.writeFileSync(abs("src/Ticker.ts"), text);
  const [found] = findCandidates(ts, abs("src/Ticker.ts"), text, "sheep");
  assert.equal(found.size, null);
  const candidate = { file: "src/Ticker.ts", start: found.start, end: found.end, hash: sha256(Buffer.from(text)) };
  assert.equal(planSwap({ config, ts, body: { object: "sheep", to: "star", candidate } }).after, "export const TICKER = [`star`, 'tree'];");
  assert.throws(() => planSwap({ config, ts, body: { object: "sheep", to: "star", candidate, size: 1 } }), { code: "swap-size-invalid" });
  assert.throws(() => planSwap({ config, ts, body: { object: "sheep", to: "st'ar", candidate } }), { code: "schema-invalid" }, "a name with a quote is not a name");
});

test("a swap interrupted before its commit is put back when the engine starts again", () => {
  const { config, abs } = swapProject();
  const engine = createSceneEngine({ config, log: quiet });
  const target = abs("src/Village.tsx");
  const original = fs.readFileSync(target);
  // Written, but the commit was never recorded.
  const written = Buffer.from(VILLAGE_TSX.replace("'sheep', 0.95", "'star', 0.71"));
  const hash = (bytes) => `sha256:${sha256(bytes)}`;
  engine.journal.append({ type: "pending", applyId: "swap-crash", kind: "agent-import", source: "swap", swap: { object: "sheep", to: "star" }, files: [{ path: target, rel: "src/Village.tsx", role: "swap-source", beforeHash: hash(original), afterHash: hash(written), backup: engine.journal.backup("swap-crash", 0, original) }] });
  fs.writeFileSync(target, written);
  fs.rmSync(path.join(config.stateDir, "lock.json"), { force: true });
  const next = createSceneEngine({ config, log: quiet });
  assert.deepEqual(next.readOnly, []);
  assert.ok(fs.readFileSync(target).equals(original));
  assert.deepEqual(next.state().undoStack, []);
});

test("applySwap: one undoable entry, byte-exact undo, a changed file refused", async () => {
  const { config, ts, graph, abs } = swapProject();
  const engine = createSceneEngine({ config, log: quiet });
  assert.deepEqual(engine.readOnly, []);
  const before = fs.readFileSync(abs("src/Village.tsx"));
  const [parade] = locate({ config, ts, graph, storyFile: "src/Village.stories.tsx", object: "sheep" }).candidates;
  const body = { object: "sheep", to: "star", candidate: { file: parade.file, start: parade.start, end: parade.end, hash: parade.hash }, size: 0.71 };
  const plan = planSwap({ config, ts, body });
  const applied = await engine.applySwap(plan, { object: "sheep", to: "star" });
  assert.equal(applied.ok, true);
  assert.equal(applied.file, "src/Village.tsx");
  assert.match(applied.after, /\['star', 0\.71\]/);
  assert.match(read(abs("src/Village.tsx")), /\['star', 0\.71\]/);
  const state = engine.state();
  assert.equal(state.undoStack.length, 1);
  assert.equal(state.undoStack[0].applyId, applied.applyId);
  assert.equal(state.undoStack[0].source, "swap");
  assert.deepEqual(state.undoStack[0].swap, { object: "sheep", to: "star" });
  // A second engine (a restart) still knows the entry.
  assert.equal(createSceneEngine({ config, log: quiet }).state().undoStack[0].applyId, applied.applyId);
  // The same plan again: the file is no longer what it was located in.
  await assert.rejects(engine.applySwap(plan, { object: "sheep", to: "star" }), { code: "stale-file" });
  await engine.undo({ applyId: applied.applyId });
  assert.ok(fs.readFileSync(abs("src/Village.tsx")).equals(before), "undo restores the bytes");
  assert.deepEqual(engine.state().undoStack, []);
  // A plan for a file outside the writable set (forged past planSwap) is refused by the engine.
  const outside = { ...plan, abs: abs("models/manifest.json"), rel: "models/manifest.json", beforeBytes: fs.readFileSync(abs("models/manifest.json")) };
  await assert.rejects(engine.applySwap(outside, { object: "sheep", to: "star" }), { code: "read-only" });
});

// ---- the AI swap: request, result, gate ---------------------------------------------------

test("the swap request, result and confirmation", () => {
  const ws = tempDir("code-layer-swap-result-");
  fs.mkdirSync(path.join(ws, ".code-layer-agent"));
  const swap = { object: "sheep", to: "star", allowed: ["src/Village.tsx", "src/places.ts"], candidates: [{ file: "src/Village.tsx", line: 6, text: "['sheep', 0.95]", size: 0.95 }], objects: [{ name: "sheep", size: [0.681, 0.779] }, { name: "star", size: [1, 0.955] }], maxLines: 30 };
  const element = { label: "Village › sheep", storyId: "village--default" };
  const markdown = requestMarkdown({ runId: "r-1", text: "Swap it for the star", reference: "ref", element, allowed: { paths: swap.allowed, narrowedTo: null }, followUp: null, scene: null, swap });
  assert.match(markdown, /^# Code Layer request r-1/);
  assert.match(markdown, /the designer chose `star`/);
  assert.match(markdown, /- `src\/places\.ts`/);
  assert.match(markdown, /at most 30 lines/);
  assert.match(markdown, /`src\/Village\.tsx` line 6 \(size 0\.95\)/);
  assert.match(markdown, /`star` 1×0\.955/);
  assert.match(markdown, /"swap": \{\n\s+"from": "sheep",\n\s+"to": "star"/);
  const write = (extra) => fs.writeFileSync(path.join(ws, ".code-layer-agent/result.json"), JSON.stringify({ runId: "r-1", status: "done", summary: "s", question: null, ...extra }));
  write({ swap: { from: "sheep", to: "star" } });
  assert.deepEqual(readResult(ws, "r-1", { swap: true }).result.swap, { from: "sheep", to: "star" });
  assert.equal(readResult(ws, "r-1").reason, "result-malformed", "a DOM result has no swap");
  write({});
  assert.equal(readResult(ws, "r-1", { swap: true }).reason, "result-malformed", "a done swap names the swap");
  write({ swap: { from: "sheep", to: "../star" } });
  assert.equal(readResult(ws, "r-1", { swap: true }).reason, "result-malformed");
  write({ swap: { from: "sheep" } });
  assert.equal(readResult(ws, "r-1", { swap: true }).reason, "result-malformed");
  fs.writeFileSync(path.join(ws, ".code-layer-agent/result.json"), JSON.stringify({ runId: "r-1", status: "needs-decision", summary: "s", question: "Which sheep?" }));
  assert.equal(readResult(ws, "r-1", { swap: true }).result.status, "needs-decision");
  const contract = buildContract({ runnerFile: runnerFileFor(), runId: "r-1", timeoutMs: 1000, swap: true });
  const args = contract.tasks["code-layer-edit"].verification[0].args;
  assert.ok(args.includes("--swap") && !args.includes("--scene"));
  for (const locale of ["zh-Hant", "en"]) {
    const summary = confirmationSummary({ locale, projectId: "p", element: "Village › sheep", runner: "Claude Code", allowed: swap.allowed, text: "star", scene: { swap: true } });
    assert.match(summary, /src\/Village\.tsx, src\/places\.ts/);
    assert.doesNotMatch(summary, /Blender/);
  }
  assert.match(confirmationSummary({ locale: "en", projectId: "p", element: "e", runner: "r", allowed: ["a"], text: "t", scene: { swap: true } }), /Apply/);
});

/** A work copy as a run makes it. */
function copyOf(config, name = "run") {
  const dir = path.join(config.stateDir, "agent", name);
  fs.mkdirSync(dir, { recursive: true });
  return createWorkCopy({ workspaceRoot: config.workspaceRoot, target: path.join(dir, "work"), stateDir: config.stateDir, exclude: [], maxFiles: 1000, maxBytes: 1e8 });
}

const editCopy = (copy, rel, from, to) => {
  const file = path.join(copy.root, rel);
  const text = read(file);
  assert.ok(text.includes(from), `${rel} contains ${from}`);
  fs.writeFileSync(file, text.replace(from, to));
};

test("gate S: allowed files, a listed target that appears in an added line, no new imports, few lines, same syntax, same base", () => {
  const { config, ts, abs } = swapProject({ swap: { maxLines: 4 } });
  const allowed = ["src/Village.tsx", "src/places.ts"];
  const judge = (copy, swap = { from: "sheep", to: "star" }) => judgeSwapRun({ config, ts, copyRoot: copy.root, snapshot: copy.snapshot, allowed, swap });
  const codes = (result) => result.violations.map((v) => v.code);

  let copy = copyOf(config, "ok");
  editCopy(copy, "src/Village.tsx", "['sheep', 0.95]", "['Star', 0.71]");
  const ok = judge(copy);
  assert.equal(ok.ok, true, JSON.stringify(ok.violations));
  assert.deepEqual(ok.changes, [{ path: "src/Village.tsx", role: "swap-source" }]);
  assert.deepEqual(ok.lines, { added: 1, removed: 1 });
  assert.ok(ok.diff.includes("-export const PARADE: [string, number][] = [['tree', 1.05], ['sheep', 0.95], [\"star\", 0.85]];"));
  assert.ok(ok.diff.includes("+export const PARADE: [string, number][] = [['tree', 1.05], ['Star', 0.71], [\"star\", 0.85]];"), "the name may differ in case");

  copy = copyOf(config, "nothing");
  assert.deepEqual(codes(judge(copy)), ["no-changes"]);

  copy = copyOf(config, "outside");
  editCopy(copy, "src/Other.tsx", "'sheep'", "'star'");
  assert.deepEqual(codes(judge(copy)), ["outside-allowed-set"]);

  copy = copyOf(config, "created");
  fs.writeFileSync(path.join(copy.root, "src/New.tsx"), "export {};\n");
  assert.deepEqual(codes(judge(copy)), ["file-created"]);

  copy = copyOf(config, "deleted");
  fs.rmSync(path.join(copy.root, "src/places.ts"));
  assert.deepEqual(codes(judge(copy)), ["file-deleted"]);

  copy = copyOf(config, "unknown");
  editCopy(copy, "src/Village.tsx", "'sheep', 0.95", "'unicorn', 0.95");
  assert.deepEqual(codes(judge(copy, { from: "sheep", to: "unicorn" })), ["swap-target-invalid"]);
  assert.deepEqual(codes(judge(copy, null)), ["swap-target-invalid"]);

  copy = copyOf(config, "missing");
  editCopy(copy, "src/Village.tsx", "'sheep', 0.95", "'tree', 0.95");
  assert.deepEqual(codes(judge(copy)), ["swap-target-missing"], "the result says star, the diff puts tree");

  copy = copyOf(config, "import");
  editCopy(copy, "src/Village.tsx", 'import { Thing } from "./Thing";', 'import { Thing } from "./Thing";\nimport { star } from "./star";');
  editCopy(copy, "src/Village.tsx", "'sheep', 0.95", "'star', 0.95");
  assert.deepEqual(codes(judge(copy)), ["swap-new-import"]);

  copy = copyOf(config, "require");
  editCopy(copy, "src/Village.tsx", "'sheep', 0.95", "require('star'), 0.95");
  assert.deepEqual(codes(judge(copy)), ["swap-new-import"]);

  copy = copyOf(config, "syntax");
  editCopy(copy, "src/Village.tsx", "['sheep', 0.95]", "['star', 0.95");
  assert.ok(codes(judge(copy)).includes("swap-syntax"));

  copy = copyOf(config, "lines");
  editCopy(copy, "src/Village.tsx", "['sheep', 0.95]", "['star', 0.95]");
  editCopy(copy, "src/places.ts", "export const places = [", "// one\n// two\n// three\nexport const places = [");
  assert.deepEqual(codes(judge(copy)), ["swap-too-many-lines"]);

  copy = copyOf(config, "stale");
  editCopy(copy, "src/Village.tsx", "['sheep', 0.95]", "['star', 0.95]");
  fs.appendFileSync(abs("src/Village.tsx"), "// edited in the project\n");
  assert.deepEqual(codes(judge(copy)), ["stale-base"]);
});

test("unifiedDiff: context lines and the changed lines", () => {
  const before = "a\nb\nc\nd\ne\nf\ng\n";
  const after = "a\nb\nc\nD\ne\nf\ng\n";
  assert.deepEqual(unifiedDiff("x.ts", before, after), ["--- x.ts", "+++ x.ts", "@@ -1 +1 @@", " a", " b", " c", "-d", "+D", " e", " f", " g"]);
});

// ---- the picker --------------------------------------------------------------------------

test("swapObjects and previewImage: names with their front size, previews only for listed names", () => {
  const { config } = swapProject();
  assert.deepEqual(swapObjects(config), [
    { name: "pine", size: null, preview: true },
    { name: "sheep", size: [0.681, 0.779], preview: true },
    { name: "star", size: [1, 0.955], preview: true },
    { name: "tree", size: [1, 2], preview: true },
  ]);
  const image = previewImage(config, "sheep");
  assert.equal(image.type, "image/png");
  assert.equal(Buffer.from(image.data, "base64").toString(), "PNG sheep");
  assert.throws(() => previewImage(config, "pine"), { code: "not-found" }, "no file");
  assert.throws(() => previewImage(config, "unicorn"), { code: "not-found" });
  assert.throws(() => previewImage(config, "../sheep"), { code: "not-found" });
  const { config: bare } = swapProject({ swap: { preview: undefined, size: undefined } });
  assert.deepEqual(swapObjects(bare)[1], { name: "sheep", size: null, preview: false });
  assert.throws(() => previewImage(bare, "sheep"), { code: "not-found" });
});

// ---- whole AI swaps: fake runner, review -----------------------------------------------------

function swapRuns(options = {}) {
  const made = swapProject(options);
  writeRunnerFile(made.config.stateDir, runnerFileFor());
  const engine = createSceneEngine({ config: made.config, log: quiet });
  const confirmer = testConfirmer();
  const runs = createAgentRuns({ config: made.config, engine, postcss: null, log: quiet, confirmer, graph: made.graph, reviewTimeoutMs: options.reviewTimeoutMs });
  return { ...made, engine, runs, confirmer };
}

const swapBody = (text, { object = "sheep", to = "star", storyFile = "src/Village.stories.tsx" } = {}) => ({
  text,
  reference: `[Code Layer reference v2]\n3D object: ${object} · type: Group`,
  element: { label: `Village › ${object}`, storyId: "village--default", descriptor: { storyId: "village--default", anchor: { component: object, variant: null, occurrence: 0 }, path: [{ tag: "3d:Group", key: object, index: 0 }], signature: { tag: "3d:Group", classes: [] }, label: `Village › ${object}` } },
  locale: "en",
  kind: "swap",
  swap: { storyFile, ...(to ? { to } : {}) },
});

const PARADE_EDIT = "@edit src/Village.tsx \"['sheep', 0.95]\" \"['star', 0.71]\"\n@swap sheep star";

test("an AI swap: gate S, the diff waits for Apply, then one undoable import", skipRuns, async () => {
  const { runs, engine, abs, confirmer } = swapRuns();
  const status = await runs.settled();
  assert.equal(status.ready, true, JSON.stringify(status.reasons));
  assert.deepEqual(status.kinds, { edit: false, swap: true });
  const before = fs.readFileSync(abs("src/Village.tsx"));
  const { runId } = runs.submit(swapBody(`Swap the sheep for the star.\n${PARADE_EDIT}`));
  const review = await waitState(runs, runId, "review");
  assert.equal(review.kind, "swap");
  assert.deepEqual(review.swap, { object: "sheep", to: "star", files: ["src/Village.tsx", "src/places.ts", "src/Village.stories.tsx", "src/Thing.tsx"] });
  assert.deepEqual(review.review.lines, { added: 1, removed: 1 });
  assert.ok(review.review.diff.some((line) => line.startsWith("+") && line.includes("['star', 0.71]")));
  assert.ok(Date.parse(review.reviewUntil) > Date.now());
  assert.ok(fs.readFileSync(abs("src/Village.tsx")).equals(before), "nothing is written while the diff waits");
  assert.match(confirmer.seen[0].summary, /src\/Village\.tsx/);
  await assert.rejects(async () => engine.undo({ applyId: "x" }), { code: "agent-run-active" }, "the project stays locked while the diff waits");
  runs.decide(runId, "apply");
  const view = await waitFinal(runs, runId);
  assert.equal(view.state, "imported", JSON.stringify(view.reasons));
  assert.match(read(abs("src/Village.tsx")), /\['star', 0\.71\]/);
  assert.throws(() => runs.decide(runId, "apply"), { code: "agent-not-in-review" });
  await engine.undo({ applyId: view.applyId });
  assert.ok(fs.readFileSync(abs("src/Village.tsx")).equals(before));
});

test("an AI swap: Discard, cancel during review, and the review timeout write nothing", skipRuns, async () => {
  const { runs, abs, engine } = swapRuns({ reviewTimeoutMs: 400 });
  await runs.settled();
  const before = fs.readFileSync(abs("src/Village.tsx"));
  let { runId } = runs.submit(swapBody(`Star please.\n${PARADE_EDIT}`));
  await waitState(runs, runId, "review");
  runs.decide(runId, "discard");
  let view = await waitFinal(runs, runId);
  assert.equal(view.state, "discarded");
  assert.deepEqual(view.reasons.map((r) => r.code), ["review-discarded"]);
  ({ runId } = runs.submit(swapBody(`Star please.\n${PARADE_EDIT}`)));
  await waitState(runs, runId, "review");
  runs.cancel(runId);
  view = await waitFinal(runs, runId);
  assert.equal(view.state, "discarded");
  ({ runId } = runs.submit(swapBody(`Star please.\n${PARADE_EDIT}`)));
  view = await waitFinal(runs, runId);
  assert.equal(view.state, "discarded");
  assert.deepEqual(view.reasons.map((r) => r.code), ["review-timeout"]);
  assert.ok(fs.readFileSync(abs("src/Village.tsx")).equals(before));
  assert.deepEqual(engine.state().undoStack, []);
});

test("an AI swap: gate S rejections, a file changed while the agent works, and submit refusals", skipRuns, async () => {
  const { runs, abs } = swapRuns();
  await runs.settled();
  const reject = async (text, code) => {
    const { runId } = runs.submit(swapBody(text));
    const view = await waitFinal(runs, runId);
    assert.equal(view.state, "rejected", `${code}: ${view.state} ${JSON.stringify(view.reasons)}`);
    assert.ok(view.reasons.some((r) => r.code === code), JSON.stringify(view.reasons));
  };
  await reject('@edit src/Other.tsx "\'sheep\'" "\'star\'"\n@swap sheep star', "outside-allowed-set");
  await reject(`@edit src/Village.tsx "import { Thing } from \\"./Thing\\";" "import { Thing } from \\"./Thing\\";\\nimport x from \\"./x\\";"\n${PARADE_EDIT}`, "swap-new-import");
  await reject(`@append src/places.ts "${"// line\\n".repeat(31)}"\n${PARADE_EDIT}`, "swap-too-many-lines");
  await reject('@edit src/Village.tsx "[\'sheep\', 0.95]" "[\'tree\', 0.95]"\n@swap sheep star', "swap-target-missing");
  const { runId } = runs.submit(swapBody(`@sleep 1500\n${PARADE_EDIT}`));
  await waitState(runs, runId, "running");
  fs.appendFileSync(abs("src/Village.tsx"), "// edited in the project\n");
  const stale = await waitFinal(runs, runId);
  assert.equal(stale.state, "rejected");
  assert.deepEqual(stale.reasons.map((r) => r.code), ["stale-base"]);
  // Refused before anything starts.
  assert.throws(() => runs.submit(swapBody("x", { to: "unicorn" })), { code: "swap-target-invalid" });
  assert.throws(() => runs.submit(swapBody("x", { to: "sheep" })), { code: "swap-target-invalid" });
  assert.throws(() => runs.submit(swapBody("x", { storyFile: "src/Gone.stories.tsx" })), { code: "swap-story-file-unknown" });
  assert.throws(() => runs.submit(swapBody("x", { object: "unicorn" })), { code: "scene-selection-invalid" });
  assert.throws(() => runs.submit({ ...swapBody("x"), kind: "edit", swap: undefined }), { code: "scene-edit-unavailable" });
  assert.throws(() => runs.submit({ ...swapBody("x"), swap: { storyFile: "a", extra: 1 } }), { code: "schema-invalid" });
});

test("an AI swap: a file changed while the diff waits is not overwritten by Apply", skipRuns, async () => {
  const { runs, abs, engine } = swapRuns();
  await runs.settled();
  const { runId } = runs.submit(swapBody(`Star please.\n${PARADE_EDIT}`));
  await waitState(runs, runId, "review");
  fs.appendFileSync(abs("src/Village.tsx"), "// edited in the project\n");
  const edited = fs.readFileSync(abs("src/Village.tsx"));
  runs.decide(runId, "apply");
  const view = await waitFinal(runs, runId);
  assert.notEqual(view.state, "imported");
  assert.ok(view.reasons.some((r) => r.code === "stale-base"), JSON.stringify(view.reasons));
  assert.ok(fs.readFileSync(abs("src/Village.tsx")).equals(edited), "the person's edit stays");
  assert.deepEqual(engine.state().undoStack, []);
});

test("an AI swap with no typescript package is refused before it starts", skipRuns, async () => {
  const { runs } = swapRuns({ typescript: false });
  await runs.settled();
  assert.throws(() => runs.submit(swapBody("x")), { code: "swap-needs-typescript" });
});

// ---- the dev server ------------------------------------------------------------------------

test("the dev server: a swap-only binding registers the swap routes, undo and AI routes", async () => {
  const { project, configFile, config, graph, abs } = swapProject();
  writeRunnerFile(config.stateDir, runnerFileFor());
  const app = await createApp({ projectRoot: project, configFile, log: quiet, graph });
  await extendWithWrites(app, { confirmer: testConfirmer() });
  for (const route of ["GET /scene/objects", "GET /scene/preview/:object", "POST /scene/locate", "POST /scene/swap", "POST /undo", "POST /agent/runs", "POST /agent/runs/:id/apply", "POST /agent/runs/:id/discard"]) assert.ok(app.routes.has(route), route);
  assert.equal(app.routes.has("POST /apply"), false, "no token writes");
  assert.match(app.readOnlyReasons[0].message, /swaps/);
  const call = (route, args = {}) => app.routes.get(route).handler(args);
  const objects = await call("GET /scene/objects");
  assert.equal(objects.typescript, true);
  assert.equal(objects.maxLines, 30);
  assert.deepEqual(objects.objects.find((o) => o.name === "star"), { name: "star", size: [1, 0.955], preview: true });
  assert.equal((await call("GET /scene/preview/:object", { params: { object: "star" } })).type, "image/png");
  const located = await call("POST /scene/locate", { body: { storyFile: "src/Village.stories.tsx", object: "sheep" } });
  assert.equal(located.candidates.length, 3);
  assert.throws(() => call("POST /scene/locate", { body: { storyFile: "src/Village.stories.tsx", object: "sheep", extra: 1 } }), { code: "schema-invalid" });
  const [parade] = located.candidates;
  const swapped = await call("POST /scene/swap", { body: { object: "sheep", to: "star", candidate: { file: parade.file, start: parade.start, end: parade.end, hash: parade.hash }, size: 0.71 } });
  assert.equal(swapped.ok, true);
  assert.match(read(abs("src/Village.tsx")), /\['star', 0\.71\]/);
  const state = app.stateExtras();
  assert.equal(state.write, true);
  assert.equal(state.undoStack[0].source, "swap");
  await call("POST /undo", { body: { applyId: swapped.applyId } });
  assert.equal(read(abs("src/Village.tsx")), VILLAGE_TSX);
  const status = await app.agentRuns.settled();
  assert.deepEqual(status.kinds, { edit: false, swap: true });
});
