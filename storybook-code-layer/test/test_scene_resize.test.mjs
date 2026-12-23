// Resizing a placed 3D object, server side: planResize rewrites only the size
// number of one located place, the engine writes it as one undoable entry
// (source "resize"), and the dev server registers POST /scene/resize with a
// scene.swap binding. Uses the swap fixture and the test project's own
// `typescript` package.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { quiet } from "./agent_helpers.mjs";
import { addon, writeFiles } from "./helpers.mjs";
import { PLACES_TS, VILLAGE_TSX, swapProject } from "./scene_fixture.mjs";

const { findCandidates, locate, planResize } = await addon("server/scene-swap.mjs");
const { createSceneEngine } = await addon("server/scene-engine.mjs");
const { createApp } = await addon("server/app.mjs");
const { extendWithWrites } = await addon("server/write-routes.mjs");

const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const read = (file) => fs.readFileSync(file, "utf8");
const pick = (c) => ({ file: c.file, start: c.start, end: c.end, hash: c.hash });

/** The three places the fixture's story gives the sheep: the PARADE entry, the JSX element, the places.ts entry. */
function places(project) {
  const { config, ts, graph } = project;
  const found = locate({ config, ts, graph, storyFile: "src/Village.stories.tsx", object: "sheep" }).candidates;
  assert.equal(found.length, 3);
  return found;
}

test("planResize: only the size number changes (the spec's example table)", () => {
  const project = swapProject();
  const { config, ts } = project;
  const [parade, jsx, place] = places(project);

  const one = planResize({ config, ts, body: { object: "sheep", candidate: pick(parade), size: 1.5 } });
  assert.equal(one.before, "export const PARADE: [string, number][] = [['tree', 1.05], ['sheep', 0.95], [\"star\", 0.85]];");
  assert.equal(one.after, "export const PARADE: [string, number][] = [['tree', 1.05], ['sheep', 1.5], [\"star\", 0.85]];");
  assert.equal(one.newBytes.toString("utf8"), VILLAGE_TSX.replace("['sheep', 0.95]", "['sheep', 1.5]"), "every other byte is kept");
  assert.equal(one.line, 6);
  assert.deepEqual([one.from, one.to], [0.95, 1.5]);

  const two = planResize({ config, ts, body: { object: "sheep", candidate: pick(jsx), size: 2 } });
  assert.equal(two.after, '<Thing name="sheep" scale={2} />');
  assert.equal(two.newBytes.toString("utf8"), VILLAGE_TSX.replace('<Thing name="sheep" scale={1.5} />', '<Thing name="sheep" scale={2} />'));

  const three = planResize({ config, ts, body: { object: "sheep", candidate: pick(place), size: 1.23456 } });
  assert.equal(three.after, '{ id: 2, name: "sheep", scale: 1.235 },');
  assert.equal(three.newBytes.toString("utf8"), PLACES_TS.replace("scale: 0.8 }", "scale: 1.235 }"));
  assert.deepEqual([three.from, three.to], [0.8, 1.235]);
});

test("planResize: refusals write nothing and say why", () => {
  const project = swapProject();
  const { config, ts, abs } = project;
  const [parade] = places(project);
  const refuse = (body, code) => assert.throws(() => planResize({ config, ts, body }), { code }, JSON.stringify(body));
  refuse({ object: "sheep", candidate: pick(parade), size: 0.95 }, "schema-invalid");
  refuse({ object: "sheep", candidate: pick(parade), size: 0 }, "schema-invalid");
  refuse({ object: "sheep", candidate: pick(parade), size: 101 }, "schema-invalid");
  refuse({ object: "sheep", candidate: pick(parade), size: Number.NaN }, "schema-invalid");
  refuse({ object: "sheep", candidate: pick(parade) }, "schema-invalid");
  refuse({ object: "sheep", candidate: pick(parade), size: 1, to: "star" }, "schema-invalid");
  refuse({ object: "unicorn", candidate: pick(parade), size: 1 }, "swap-target-invalid");
  refuse({ object: "sheep", candidate: { ...pick(parade), start: parade.start + 1 }, size: 1 }, "stale-file");
  refuse({ object: "sheep", candidate: { ...pick(parade), file: "/etc/hosts" }, size: 1 }, "schema-invalid");
  refuse({ object: "sheep", candidate: { ...pick(parade), file: "models/manifest.json" }, size: 1 }, "read-only");
  refuse({ object: "sheep", candidate: { ...pick(parade), file: "../outside.ts" }, size: 1 }, "read-only");
  assert.throws(() => planResize({ config, ts: null, body: {} }), { code: "swap-needs-typescript" });

  // A place without a size number.
  const text = "export const TICKER = [`sheep`, 'tree'];\n";
  fs.writeFileSync(abs("src/Ticker.ts"), text);
  const [found] = findCandidates(ts, abs("src/Ticker.ts"), text, "sheep");
  refuse({ object: "sheep", candidate: { file: "src/Ticker.ts", start: found.start, end: found.end, hash: sha256(Buffer.from(text)) }, size: 1 }, "swap-size-invalid");

  // The file changed after it was located.
  fs.appendFileSync(abs("src/Village.tsx"), "// edited\n");
  refuse({ object: "sheep", candidate: pick(parade), size: 1 }, "stale-file");
});

test("applyResize: one undoable entry (source resize), byte-exact undo, a changed file refused", async () => {
  const project = swapProject();
  const { config, ts, abs } = project;
  const engine = createSceneEngine({ config, log: quiet });
  assert.deepEqual(engine.readOnly, []);
  const before = fs.readFileSync(abs("src/Village.tsx"));
  const [parade] = places(project);
  const plan = planResize({ config, ts, body: { object: "sheep", candidate: pick(parade), size: 1.5 } });
  const applied = await engine.applyResize(plan, { object: "sheep", from: plan.from, to: plan.to });
  assert.equal(applied.ok, true);
  assert.equal(applied.file, "src/Village.tsx");
  assert.equal(applied.line, 6);
  assert.match(applied.after, /\['sheep', 1\.5\]/);
  assert.equal(read(abs("src/Village.tsx")), VILLAGE_TSX.replace("['sheep', 0.95]", "['sheep', 1.5]"));
  const [entry] = engine.state().undoStack;
  assert.equal(entry.applyId, applied.applyId);
  assert.equal(entry.source, "resize");
  assert.deepEqual(entry.resize, { object: "sheep", from: 0.95, to: 1.5 });
  assert.equal(entry.swap, null);
  // A second engine (a restart) still knows the entry.
  assert.deepEqual(createSceneEngine({ config, log: quiet }).state().undoStack[0].resize, { object: "sheep", from: 0.95, to: 1.5 });
  // The same plan again: the file is no longer what it was located in.
  await assert.rejects(engine.applyResize(plan, { object: "sheep", from: 0.95, to: 1.5 }), { code: "stale-file" });
  await engine.undo({ applyId: applied.applyId });
  assert.ok(fs.readFileSync(abs("src/Village.tsx")).equals(before), "undo restores the bytes");
  assert.deepEqual(engine.state().undoStack, []);
  // A plan for a file outside the writable set (forged past planResize) is refused by the engine.
  const outside = { ...plan, abs: abs("models/manifest.json"), rel: "models/manifest.json", beforeBytes: fs.readFileSync(abs("models/manifest.json")) };
  await assert.rejects(engine.applyResize(outside, { object: "sheep", from: 0.95, to: 1.5 }), { code: "read-only" });
});

test("the dev server: POST /scene/resize with a scene.swap binding; none without one", async () => {
  const project = swapProject();
  const { project: root, configFile, graph, abs } = project;
  const app = await createApp({ projectRoot: root, configFile, log: quiet, graph });
  await extendWithWrites(app, {});
  assert.ok(app.routes.has("POST /scene/resize"));
  const call = (route, args = {}) => app.routes.get(route).handler(args);
  const located = await call("POST /scene/locate", { body: { storyFile: "src/Village.stories.tsx", object: "sheep" } });
  const [, jsx] = located.candidates;
  assert.throws(() => call("POST /scene/resize", { body: { object: "sheep", candidate: pick(jsx), size: 2, extra: 1 } }), { code: "schema-invalid" });
  const resized = await call("POST /scene/resize", { body: { object: "sheep", candidate: pick(jsx), size: 2 } });
  assert.equal(resized.ok, true);
  assert.match(read(abs("src/Village.tsx")), /<Thing name="sheep" scale=\{2\} \/>/);
  const state = app.stateExtras();
  assert.equal(state.undoStack[0].source, "resize");
  assert.deepEqual(state.undoStack[0].resize, { object: "sheep", from: 1.5, to: 2 });
  await call("POST /undo", { body: { applyId: resized.applyId } });
  assert.equal(read(abs("src/Village.tsx")), VILLAGE_TSX);

  // The same project without scene.swap: no resize route.
  const other = swapProject();
  const binding = JSON.parse(read(other.configFile));
  delete binding.scene.swap;
  writeFiles(other.project, { ".storybook/code-layer/code-layer.config.json": JSON.stringify(binding, null, 2) });
  const plain = await createApp({ projectRoot: other.project, configFile: other.configFile, log: quiet, graph: other.graph });
  await extendWithWrites(plain, {});
  assert.equal(plain.routes.has("POST /scene/resize"), false);
  assert.equal(path.basename(other.configFile), "code-layer.config.json");
});
