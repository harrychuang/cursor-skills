#!/usr/bin/env node
// Browser checks for AI edits of 3D objects (template 1.7.0): a part of an
// object is selected, a request gives it another palette token's material,
// Blender applies it in the copy and runs the project's export, the import
// reloads the preview, and undo puts every byte back. Trusted input over CDP.
// The agent is the fake runner (test/fixtures/fake-runner.mjs) and approvals
// come from the test stub (CODE_LAYER_TEST_CONFIRM): no claude or codex
// process is started and nothing is spent. Blender itself does run.
//
// Run it on a copy of a project, never on the project itself:
//   CODE_LAYER_SCENE_PROJECT=<copy> node test/run_scene_agent_browser.mjs --setup
//     keeps the binding's bytes aside, turns agent runs on, adds the scene.write
//     that derive_binding.mjs proposes, writes a runner file for the fake runner
//     and a stub that approves, and prints the variable Storybook needs.
//   CODE_LAYER_TEST_CONFIRM=<stub file> storybook dev -p <port> …   (one instance, as always)
//   CODE_LAYER_SCENE_PROJECT=<copy> CODE_LAYER_SCENE_URL=http://localhost:<port> \
//     node test/run_scene_agent_browser.mjs [--headed] [--shots <directory>]
//   CODE_LAYER_SCENE_PROJECT=<copy> node test/run_scene_agent_browser.mjs --teardown
//
// Environment: CODE_LAYER_SCENE_STORY (default object-bunny--inspect),
// CODE_LAYER_SCENE_OBJECT (bunny), CODE_LAYER_SCENE_PART (nose),
// CODE_LAYER_SCENE_TOKEN (crystal): the token the part is given.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { click, delayMs, evaluate, inPreview, key, launchChrome, mouse, openPage, waitFor } from "./cdp.mjs";
import { addon } from "./helpers.mjs";

const BASE = process.env.CODE_LAYER_SCENE_URL ?? "http://localhost:6006";
const STORY = process.env.CODE_LAYER_SCENE_STORY ?? "object-bunny--inspect";
const OBJECT = process.env.CODE_LAYER_SCENE_OBJECT ?? "bunny";
const PART = process.env.CODE_LAYER_SCENE_PART ?? "nose";
const TOKEN = process.env.CODE_LAYER_SCENE_TOKEN ?? "crystal";
const args = process.argv.slice(2);
const headed = args.includes("--headed");
const shots = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;

const PROJECT = process.env.CODE_LAYER_SCENE_PROJECT ? path.resolve(process.env.CODE_LAYER_SCENE_PROJECT) : null;
if (!PROJECT) {
  process.stdout.write("Set CODE_LAYER_SCENE_PROJECT to a copy of a project with a scene binding.\n");
  process.exit(2);
}
const BINDING = path.join(PROJECT, ".storybook", "code-layer", "code-layer.config.json");
const STATE_DIR = () => path.resolve(PROJECT, JSON.parse(fs.readFileSync(BINDING, "utf8")).stateDir);
const TEST_DIR = () => path.join(STATE_DIR(), "test-scene-agent-browser");
const STUB = () => path.join(TEST_DIR(), "confirm.txt");
const BINDING_BACKUP = () => path.join(TEST_DIR(), "binding.json");
const RUNNERS_BACKUP = () => path.join(TEST_DIR(), "agent-runners.json");

const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

// ---- setup and teardown --------------------------------------------------------

async function setup() {
  const { writeRunnerFile, RUNNER_FILE } = await addon("server/agent/runners.mjs");
  const { runnerFileFor } = await import("./agent_helpers.mjs");
  const { derive } = await import("../scripts/derive_binding.mjs");
  if (fs.existsSync(BINDING_BACKUP())) throw new Error(`${BINDING_BACKUP()} exists: an earlier --setup was not torn down; run --teardown first`);
  const proposal = await derive({ projectRoot: PROJECT });
  const write = proposal.needsConfirmation.find((item) => item.key === "scene.write")?.proposed;
  if (!write) throw new Error(`derive_binding.mjs proposes no scene.write for ${PROJECT}: ${proposal.notes.join(" / ")}`);
  fs.mkdirSync(TEST_DIR(), { recursive: true, mode: 0o700 });
  const bytes = fs.readFileSync(BINDING);
  fs.writeFileSync(BINDING_BACKUP(), bytes, { mode: 0o600 });
  const runners = path.join(STATE_DIR(), RUNNER_FILE);
  if (fs.existsSync(runners)) fs.copyFileSync(runners, RUNNERS_BACKUP());
  const binding = JSON.parse(bytes.toString("utf8"));
  binding.agent = { enabled: true, confirm: "native-dialog" };
  binding.scene.write = write;
  fs.writeFileSync(BINDING, `${JSON.stringify(binding, null, 2)}\n`);
  writeRunnerFile(STATE_DIR(), runnerFileFor());
  fs.writeFileSync(STUB(), "approve", { mode: 0o600 });
  process.stdout.write(`scene.write from derive_binding.mjs:\n${JSON.stringify(write, null, 2)}\n\nStart Storybook with:\n  CODE_LAYER_TEST_CONFIRM=${STUB()}\n`);
}

async function teardown() {
  const { RUNNER_FILE } = await addon("server/agent/runners.mjs");
  if (!fs.existsSync(BINDING_BACKUP())) throw new Error("no --setup to tear down");
  fs.writeFileSync(BINDING, fs.readFileSync(BINDING_BACKUP()));
  const runners = path.join(STATE_DIR(), RUNNER_FILE);
  if (fs.existsSync(RUNNERS_BACKUP())) fs.copyFileSync(RUNNERS_BACKUP(), runners);
  else fs.rmSync(runners, { force: true });
  fs.rmSync(TEST_DIR(), { recursive: true, force: true });
  process.stdout.write("The binding's bytes are back and the runner file and stub are gone. Restart Storybook without CODE_LAYER_TEST_CONFIRM.\n");
}

// ---- helpers -------------------------------------------------------------------------

const same = { origin: new URL(BASE).origin };
let session = null;
const get = async (route) => (await fetch(`${BASE}/__code-layer${route}`, { headers: same })).json();
async function post(route, body) {
  session ??= (await get("/session")).session;
  const response = await fetch(`${BASE}/__code-layer${route}`, { method: "POST", headers: { ...same, "Content-Type": "application/json", "x-code-layer-session": session }, body: JSON.stringify(body) });
  return { status: response.status, json: await response.json().catch(() => null) };
}

const results = [];
let page = null;

async function check(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - started });
    process.stdout.write(`✔ ${name}${detail ? ` — ${detail}` : ""}\n`);
  } catch (error) {
    results.push({ name, ok: false, ms: Date.now() - started, error: error.message });
    process.stdout.write(`✖ ${name}\n    ${error.message.split("\n").join("\n    ")}\n`);
    await shot(`fail-${name.split(" ")[0]}`);
  }
}

async function shot(name) {
  if (!shots || !page) return;
  fs.mkdirSync(shots, { recursive: true });
  const image = await page.send("Page.captureScreenshot", { format: "png" });
  const file = path.join(shots, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(image.data, "base64"));
  process.stdout.write(`    (screenshot: ${file})\n`);
}

const inManager = (body) => evaluate(page, `(async () => { ${body} })()`);

async function waitSeen(read, predicate, label, timeout = 15000) {
  let seen;
  try {
    return await waitFor(async () => {
      seen = await read();
      return seen && predicate(seen) ? seen : null;
    }, { label, timeout });
  } catch (error) {
    throw new Error(`${error.message}\n last seen: ${JSON.stringify(seen)?.slice(0, 1500)}`);
  }
}

async function managerRect(selector) {
  return inManager(`const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({ block: "nearest" }); const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null; return { x: r.left + Math.min(r.width / 2, 120), y: r.top + Math.min(r.height / 2, 12) };`);
}

async function clickAction(action) {
  const selector = `[data-code-layer-action="${action}"]`;
  await waitFor(() => inManager(`const b = document.querySelector(${JSON.stringify(selector)}); return !!b && !b.disabled`), { label: `action ${action} enabled` });
  const rect = await waitFor(() => managerRect(selector), { label: `action ${action}` });
  await click(page, rect.x, rect.y);
}

/** The story with the tool on, once its scene has drawn the object's meshes. */
async function sceneReady() {
  await waitFor(
    () =>
      inPreview(
        page,
        `const r = w.__CODE_LAYER__; if (!r || !r.index || r.effective.state !== "active") return false;
         const views = r.debug.sceneViews(); if (views.length === 0) return false;
         let found = false; views[0].scene.traverse((o) => { if (o.name === ${JSON.stringify(PART)}) found = true; }); return found;`,
      ),
    { timeout: 90000, label: `scene of ${STORY}` },
  );
  await delayMs(1500);
}

/** Page coordinates of the center of the part's mesh under the object. */
const partPoint = () =>
  inPreview(
    page,
    `const view = w.__CODE_LAYER__.debug.sceneViews()[0];
     let object = null; view.scene.traverse((o) => { if (!object && o.name === ${JSON.stringify(OBJECT)}) object = o; });
     let target = null; object?.traverse((o) => { if (!target && o.isMesh && (o.name === ${JSON.stringify(PART)} || o.parent?.name === ${JSON.stringify(PART)})) target = o; });
     if (!target) return null;
     const g = target.geometry; if (!g.boundingBox) g.computeBoundingBox();
     const V = view.camera.position.constructor;
     const c = new V((g.boundingBox.min.x + g.boundingBox.max.x) / 2, (g.boundingBox.min.y + g.boundingBox.max.y) / 2, (g.boundingBox.min.z + g.boundingBox.max.z) / 2).applyMatrix4(target.matrixWorld).project(view.camera);
     const r = view.canvas.getBoundingClientRect(); const fr = document.getElementById("storybook-preview-iframe").getBoundingClientRect();
     return { x: fr.left + r.left + ((c.x + 1) / 2) * r.width, y: fr.top + r.top + ((1 - c.y) / 2) * r.height };`,
  );

const trace = () =>
  inPreview(page, `const t = w.__CODE_LAYER__.lastTrace; return t ? { label: t.label, componentId: t.componentId, scene: t.scene ? { component: t.scene.component, part: t.scene.part, materials: t.scene.materials.map((m) => ({ name: m.name, token: m.token, tokenValue: m.tokenValue })) } : null } : null;`);

/** Click the part (the object is selected), then double-click it (one level in: the part). */
async function selectPart() {
  const point = await waitFor(partPoint, { label: `${OBJECT} › ${PART} on screen` });
  await click(page, point.x, point.y);
  await waitSeen(trace, (t) => t.scene?.component === OBJECT && !t.scene.part, `${OBJECT} selected`);
  await mouse(page, "mouseMoved", point.x, point.y);
  await mouse(page, "mousePressed", point.x, point.y, { clickCount: 1 });
  await mouse(page, "mouseReleased", point.x, point.y, { clickCount: 1 });
  await mouse(page, "mousePressed", point.x, point.y, { clickCount: 2 });
  await mouse(page, "mouseReleased", point.x, point.y, { clickCount: 2 });
  return waitSeen(trace, (t) => t.scene?.part === PART, `${OBJECT} › ${PART} selected`);
}

const headerAgent = () =>
  inManager(`const b = document.querySelector('[data-code-layer-panel] [data-code-layer-action="agent"]'); if (!b) return null; const r = b.getBoundingClientRect();
    return { ready: b.getAttribute("data-ready"), disabled: b.getAttribute("aria-disabled"), title: b.getAttribute("title"), x: r.left + r.width / 2, y: r.top + r.height / 2 };`);

const dialog = () =>
  inManager(`const pop = document.querySelector('[data-code-layer-popover="agent"]'); const dlg = pop?.querySelector("[data-code-layer-agent-dialog]");
    const q = (s) => dlg?.querySelector(s) ?? null; const input = q("[data-code-layer-agent-input]");
    return { open: !!dlg && getComputedStyle(pop).opacity === "1", element: q("[data-code-layer-agent-element]")?.textContent ?? null, value: input ? input.value : null,
      placeholder: input?.placeholder ?? null, runId: q("[data-code-layer-agent-run]")?.getAttribute("data-code-layer-agent-run") ?? null,
      runState: q("[data-code-layer-agent-run]")?.getAttribute("data-state") ?? null, stateText: q("[data-code-layer-agent-state]")?.textContent ?? null };`);

const report = () =>
  inManager(`const r = document.querySelector("[data-code-layer-agent-report]"); if (!r) return null; const q = (s) => r.querySelector(s);
    return { state: r.getAttribute("data-code-layer-agent-report"), runId: r.getAttribute("data-run"), headline: q("[data-code-layer-agent-headline]")?.textContent ?? "",
      files: [...r.querySelectorAll("[data-code-layer-agent-file]")].map((e) => [e.getAttribute("data-code-layer-agent-file"), e.textContent]),
      rows: [...r.querySelectorAll("[data-code-layer-agent-row]")].map((e) => [e.getAttribute("data-code-layer-agent-row"), e.textContent]),
      actions: [...r.querySelectorAll("[data-code-layer-action]")].map((e) => e.getAttribute("data-code-layer-action")),
      reloaded: q("[data-code-layer-agent-reloaded]")?.textContent ?? null, all: r.textContent };`);

async function typeLines(lines) {
  const rect = await waitFor(() => managerRect("[data-code-layer-agent-input]"), { label: "request box" });
  await click(page, rect.x, rect.y);
  for (let i = 0; i < lines.length; i += 1) {
    if (i > 0) {
      await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers: 8, text: "\r", unmodifiedText: "\r" });
      await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers: 8 });
    }
    await page.send("Input.insertText", { text: lines[i] });
  }
  await waitSeen(dialog, (d) => d.value === lines.join("\n"), "typed text in the box");
}

/** The files a 3D import may change, with their hashes. */
function sceneFiles(write) {
  const files = [write.source.replace("{object}", OBJECT), ...write.outputs.map((o) => o.replace("{object}", OBJECT))];
  const palette = JSON.parse(fs.readFileSync(BINDING, "utf8")).scene.palette.source;
  return Object.fromEntries([palette, ...files].map((rel) => [rel, sha(path.join(PROJECT, rel))]));
}

// ---- the stage ----------------------------------------------------------------------

async function main() {
  const binding = JSON.parse(fs.readFileSync(BINDING, "utf8"));
  if (!binding.scene?.write || !binding.agent?.enabled) throw new Error("run --setup first (and start Storybook with CODE_LAYER_TEST_CONFIRM)");
  const before = sceneFiles(binding.scene.write);
  const ownUndo = new Set((await get("/state")).undoStack.map((e) => e.applyId));
  const chrome = await launchChrome({ port: 0, headless: !headed, width: 1440, height: 900 });
  const errors = [];
  let runId = null;
  let originalToken = null;
  try {
    page = await openPage(chrome.port, "about:blank");
    page.on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    await check("S1 server: AI requests are for 3D objects, Blender is found, CSS writes stay off", async () => {
      const status = await get("/agent/status");
      const state = await get("/state");
      assert.equal(status.scope, "scene");
      assert.equal(status.ready, true, JSON.stringify(status));
      assert.deepEqual(state.readOnly.reasons.map((r) => r.code), ["no-token-system"]);
      const apply = await post("/apply", {});
      assert.ok(apply.status >= 400, `POST /apply answered ${apply.status}`);
      return `scope ${status.scope}, ready, POST /apply → ${apply.status}`;
    });

    await page.send("Page.navigate", { url: `${BASE}/?path=/story/${STORY}&globals=codeLayer:!true` });
    await sceneReady();

    await check("S2 a part of a listed object can be asked about; its materials name palette tokens", async () => {
      const t = await selectPart();
      originalToken = t.scene.materials[0]?.token;
      assert.ok(originalToken, JSON.stringify(t.scene.materials));
      assert.notEqual(originalToken, TOKEN, `the part already uses ${TOKEN}`);
      const button = await waitSeen(headerAgent, (b) => b.ready === "true", "AI control ready for a 3D part");
      assert.equal(button.disabled, "false");
      await shot("part-selected");
      return `${t.label}: ${t.scene.materials.map((m) => `${m.name} → ${m.token}`).join(", ")}`;
    });

    await check("S3 the dialog names the part and asks in 3D terms; the request is approved outside the page", async () => {
      const button = await headerAgent();
      await click(page, button.x, button.y);
      const opened = await waitSeen(dialog, (d) => d.open, "dialog open");
      assert.ok(opened.element?.includes(PART), `dialog names ${PART}: ${opened.element}`);
      assert.ok(opened.placeholder && /nose|color|colour|material|purple|pink/i.test(opened.placeholder), `3D placeholder: ${opened.placeholder}`);
      await typeLines([`Give the ${PART} the ${TOKEN} material.`, `@assign ${OBJECT} ${PART} ${TOKEN}`, `@result done "The ${PART} now uses ${TOKEN}."`]);
      await key(page, "Enter");
      const seen = await waitSeen(dialog, (d) => d.runId, "a run");
      runId = seen.runId;
      return `run ${runId}`;
    });

    await check("S4 the run passes through building (Blender in the copy) and is imported", async () => {
      assert.ok(runId, "no run");
      const states = new Set();
      const view = await waitSeen(
        async () => {
          const v = await get(`/agent/runs/${runId}`);
          if (v?.state) states.add(v.state);
          return v;
        },
        (v) => ["imported", "failed", "rejected", "cancelled", "denied"].includes(v.state),
        `run ${runId} finished`,
        300000,
      );
      assert.equal(view.state, "imported", JSON.stringify(view).slice(0, 1500));
      assert.ok(states.has("building"), `states seen: ${[...states].join(", ")}`);
      assert.equal(view.scope, "scene");
      assert.deepEqual(view.scene.assign.map((a) => [a.object, a.part, a.token]), [[OBJECT, PART, TOKEN]]);
      assert.deepEqual(view.scene.affected, [OBJECT]);
      return `${[...states].join(" → ")}; ${view.changes.map((c) => c.file).join(", ")}`;
    });

    await check("S5 the report lists the assignment, the regenerated model and binary files; the preview reloads with the new material", async () => {
      const r = await waitSeen(report, (x) => x.state === "imported", "imported report", 30000);
      assert.ok(r.all.includes(TOKEN), r.all);
      assert.ok(r.files.some(([file]) => file.endsWith(`${OBJECT}.glb`)), JSON.stringify(r.files));
      assert.ok(r.actions.includes("agent-revert"), JSON.stringify(r.actions));
      await sceneReady();
      const t = (await trace())?.scene?.part === PART ? await trace() : await selectPart();
      await waitSeen(async () => ((await trace())?.scene?.part === PART ? trace() : selectPart()), (x) => x.scene.materials.some((m) => m.token === TOKEN), `${PART} shows ${TOKEN}`, 30000);
      await shot("imported");
      return `${r.headline} · ${r.files.length} files · ${t.label}`;
    });

    await check("S6 undo from the report puts every byte back and the preview shows the old material", async () => {
      await clickAction("agent-revert");
      const reverted = await waitSeen(report, (x) => !x.actions.includes("agent-revert") && x.reloaded !== null, "reverted report", 60000);
      assert.match(reverted.reloaded, /as it was/, reverted.reloaded);
      const after = sceneFiles(binding.scene.write);
      assert.deepEqual(after, before, "every file byte for byte");
      await sceneReady();
      await waitSeen(async () => ((await trace())?.scene?.part === PART ? trace() : selectPart()), (x) => x.scene.materials.some((m) => m.token === originalToken), `${PART} shows ${originalToken} again`, 30000);
      await shot("reverted");
      return `${Object.keys(after).length} files identical`;
    });

    await check("S7 a canvas element (not a 3D node) is not offered to AI in a 3D binding; no page errors", async () => {
      await key(page, "Escape");
      const canvas = await inPreview(page, `const c = d.querySelector("canvas"); const fr = f.getBoundingClientRect(); const r = c.getBoundingClientRect(); return { x: fr.left + r.left + 4, y: fr.top + r.top + 4 };`);
      // Select the canvas element itself through the runtime: its corner may be empty space.
      await inPreview(page, `w.__CODE_LAYER__.select(d.querySelector("canvas"), "panel"); return true;`);
      await waitSeen(trace, (t) => t && !t.scene, "canvas element selected");
      const button = await waitSeen(headerAgent, (b) => b.ready !== "true", "AI not offered");
      assert.ok(canvas);
      assert.deepEqual(errors, []);
      return button.title;
    });
  } finally {
    // Undo this run's import if a check stopped before the report's undo.
    const top = (await get("/state").catch(() => null))?.undoStack?.at(-1);
    if (top && !ownUndo.has(top.applyId) && runId) {
      const response = await post("/undo", { applyId: top.applyId });
      process.stdout.write(`(cleanup: undo ${top.applyId} → ${response.status})\n`);
    }
    page?.close();
    await chrome.close();
  }
  const failed = results.filter((r) => !r.ok);
  process.stdout.write(`\n${results.length - failed.length}/${results.length} passed${errors.length ? `; page errors: ${errors.join(" | ")}` : ""}\n`);
  process.exitCode = failed.length ? 1 : 0;
}

const run = args.includes("--setup") ? setup : args.includes("--teardown") ? teardown : main;
run().catch((error) => {
  process.stdout.write(`✖ ${error.stack}\n`);
  process.exitCode = 1;
});
