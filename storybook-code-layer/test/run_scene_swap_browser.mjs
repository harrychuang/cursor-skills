#!/usr/bin/env node
// Browser checks for swapping a placed 3D object (template 1.8.0). A: a
// placed object is selected, "Swap for…" lists the other objects with their
// pictures and sizes, preselects the only place the story's code names it,
// prefills the size that keeps the front area, writes it, hot reload shows the
// new object and the selection follows it; undo puts the bytes back. B: the
// same swap asked of the AI waits as a diff; Discard writes nothing, Apply
// imports it, and the report's undo puts the bytes back. Trusted input over
// CDP. The agent is the fake runner and approvals come from the test stub
// (CODE_LAYER_TEST_CONFIRM): no claude or codex process is started.
//
// Run it on a copy of a project, never on the project itself:
//   CODE_LAYER_SCENE_PROJECT=<copy> node test/run_scene_swap_browser.mjs --setup
//     keeps the binding's bytes aside, adds the scene.swap that derive_binding.mjs
//     proposes, turns agent runs on, writes a runner file for the fake runner
//     and a stub that approves, and prints the variable Storybook needs.
//   CODE_LAYER_TEST_CONFIRM=<stub file> storybook dev -p <port> …   (one instance, as always)
//   CODE_LAYER_SCENE_PROJECT=<copy> CODE_LAYER_SCENE_URL=http://localhost:<port> \
//     node test/run_scene_swap_browser.mjs [--headed] [--shots <directory>]
//   CODE_LAYER_SCENE_PROJECT=<copy> node test/run_scene_swap_browser.mjs --teardown
//
// Environment: CODE_LAYER_SWAP_STORY (default library-website--page),
// CODE_LAYER_SWAP_FROM (star), CODE_LAYER_SWAP_TO (sheep), CODE_LAYER_SWAP_NEIGHBOR
// (boxer: another object of the same scene, to tell its canvas apart),
// CODE_LAYER_SWAP_FILE (src/site/Landing.tsx), CODE_LAYER_SWAP_PLACE (['star', 0.85]),
// CODE_LAYER_SWAP_SIZE (1.14: the prefilled size).
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { click, delayMs, evaluate, inPreview, key, launchChrome, openPage, waitFor } from "./cdp.mjs";
import { addon } from "./helpers.mjs";

const BASE = process.env.CODE_LAYER_SCENE_URL ?? "http://localhost:6006";
const STORY = process.env.CODE_LAYER_SWAP_STORY ?? "library-website--page";
const FROM = process.env.CODE_LAYER_SWAP_FROM ?? "star";
const TO = process.env.CODE_LAYER_SWAP_TO ?? "sheep";
const NEIGHBOR = process.env.CODE_LAYER_SWAP_NEIGHBOR ?? "boxer";
const FILE = process.env.CODE_LAYER_SWAP_FILE ?? "src/site/Landing.tsx";
const PLACE = process.env.CODE_LAYER_SWAP_PLACE ?? "['star', 0.85]";
const SIZE = process.env.CODE_LAYER_SWAP_SIZE ?? "1.14";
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
const TEST_DIR = () => path.join(STATE_DIR(), "test-scene-swap-browser");
const STUB = () => path.join(TEST_DIR(), "confirm.txt");
const BINDING_BACKUP = () => path.join(TEST_DIR(), "binding.json");
const RUNNERS_BACKUP = () => path.join(TEST_DIR(), "agent-runners.json");
const TARGET = path.join(PROJECT, FILE);

const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

// ---- setup and teardown --------------------------------------------------------

async function setup() {
  const { writeRunnerFile, RUNNER_FILE } = await addon("server/agent/runners.mjs");
  const { runnerFileFor } = await import("./agent_helpers.mjs");
  const { derive } = await import("../scripts/derive_binding.mjs");
  if (fs.existsSync(BINDING_BACKUP())) throw new Error(`${BINDING_BACKUP()} exists: an earlier --setup was not torn down; run --teardown first`);
  const proposal = await derive({ projectRoot: PROJECT });
  const swap = proposal.needsConfirmation.find((item) => item.key === "scene.swap")?.proposed;
  if (!swap) throw new Error(`derive_binding.mjs proposes no scene.swap for ${PROJECT}: ${proposal.notes.join(" / ")}`);
  fs.mkdirSync(TEST_DIR(), { recursive: true, mode: 0o700 });
  const bytes = fs.readFileSync(BINDING);
  fs.writeFileSync(BINDING_BACKUP(), bytes, { mode: 0o600 });
  const runners = path.join(STATE_DIR(), RUNNER_FILE);
  if (fs.existsSync(runners)) fs.copyFileSync(runners, RUNNERS_BACKUP());
  const binding = JSON.parse(bytes.toString("utf8"));
  binding.agent = { ...(binding.agent ?? {}), enabled: true, confirm: "native-dialog" };
  binding.scene.swap = swap;
  fs.writeFileSync(BINDING, `${JSON.stringify(binding, null, 2)}\n`);
  writeRunnerFile(STATE_DIR(), runnerFileFor());
  fs.writeFileSync(STUB(), "approve", { mode: 0o600 });
  process.stdout.write(`scene.swap from derive_binding.mjs:\n${JSON.stringify(swap, null, 2)}\n\nStart Storybook with:\n  CODE_LAYER_TEST_CONFIRM=${STUB()}\n`);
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

async function clickSelector(selector, label = selector) {
  await waitFor(() => inManager(`const b = document.querySelector(${JSON.stringify(selector)}); return !!b && !b.disabled`), { label: `${label} enabled` });
  const rect = await waitFor(() => managerRect(selector), { label });
  await click(page, rect.x, rect.y);
}

const clickAction = (action) => clickSelector(`[data-code-layer-action="${action}"]`, `action ${action}`);

/** The view (scene on screen) whose scene holds both `name` and the neighbor: the one the story's code places them in. */
const VIEW_OF = (name) => `const views = w.__CODE_LAYER__.debug.sceneViews();
  const has = (view, n) => { let found = false; view.scene.traverse((o) => { if (o.name === n) found = true; }); return found; };
  const view = views.find((v) => has(v, ${JSON.stringify(NEIGHBOR)}) && has(v, ${JSON.stringify(name)})) ?? null;`;

/** The story with the tool on, once the neighbor's scene has drawn `name`. */
async function sceneShows(name, timeout = 90000) {
  await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; if (!r || !r.index || r.effective.state !== "active") return false; ${VIEW_OF(name)} return !!view;`), { timeout, label: `${name} beside ${NEIGHBOR}` });
}

/** Select the placed object through the runtime (its picking is checked by the 3D inspection test). */
async function selectPlaced(name) {
  await sceneShows(name);
  const ok = await inPreview(page, `${VIEW_OF(name)} let node = null; view.scene.traverse((o) => { if (!node && o.name === ${JSON.stringify(name)}) node = o; });
    if (!node) return false; w.__CODE_LAYER__.select3d(node, view, "panel"); return true;`);
  assert.ok(ok, `${name} found`);
  return waitSeen(trace, (t) => t.scene?.component === name && !t.scene.part, `${name} selected`);
}

/** The selection, and whether it is in the scene that also holds the neighbor (the placed object's own scene). */
const trace = () =>
  inPreview(
    page,
    `const r = w.__CODE_LAYER__; const t = r.lastTrace; if (!t) return null; const sel = r.selected3d;
     let home = false; sel?.view.scene.traverse((o) => { if (o.name === ${JSON.stringify(NEIGHBOR)}) home = true; });
     return { label: t.label, storyId: t.storyId, home, scene: t.scene ? { component: t.scene.component, part: t.scene.part } : null };`,
  );

const swapSection = () =>
  inManager(`const s = document.querySelector('[data-code-layer-section="scene-swap"]'); if (!s) return null; const q = (x) => s.querySelector(x);
    return { open: s.getAttribute("data-open"), objects: [...s.querySelectorAll("[data-code-layer-swap-object]")].map((e) => ({ name: e.getAttribute("data-code-layer-swap-object"), selected: e.getAttribute("aria-selected"), img: !!e.querySelector("img[src^='data:image/']"), size: e.lastElementChild?.textContent ?? "" })),
      candidates: [...s.querySelectorAll("[data-code-layer-swap-candidate]")].map((e) => ({ at: e.getAttribute("data-code-layer-swap-candidate"), checked: e.getAttribute("aria-checked"), text: e.textContent })),
      size: q("[data-code-layer-swap-size]")?.value ?? null, summary: q("[data-code-layer-swap-summary]")?.textContent ?? null, matched: q("[data-code-layer-swap-matched]")?.textContent ?? null,
      blocked: q("[data-code-layer-swap-blocked]")?.textContent ?? null, error: q("[data-code-layer-swap-error]")?.textContent ?? null,
      swap: q('[data-code-layer-action="swap-apply"]')?.disabled ?? null, agent: q('[data-code-layer-action="swap-agent"]')?.disabled ?? null };`);

const swapReport = () =>
  inManager(`const r = document.querySelector("[data-code-layer-swap-report]"); if (!r) return null; return { state: r.getAttribute("data-code-layer-swap-report"), text: r.textContent, actions: [...r.querySelectorAll("[data-code-layer-action]")].map((e) => e.getAttribute("data-code-layer-action")) };`);

const dialog = () =>
  inManager(`const pop = document.querySelector('[data-code-layer-popover="agent"]'); const dlg = pop?.querySelector("[data-code-layer-agent-dialog]");
    const q = (s) => dlg?.querySelector(s) ?? null; const input = q("[data-code-layer-agent-input]");
    return { open: !!dlg && getComputedStyle(pop).opacity === "1", swap: q("[data-code-layer-agent-swap]")?.textContent ?? null, value: input ? input.value : null, placeholder: input?.placeholder ?? null,
      runId: q("[data-code-layer-agent-run]")?.getAttribute("data-code-layer-agent-run") ?? null, runState: q("[data-code-layer-agent-run]")?.getAttribute("data-state") ?? null };`);

const report = () =>
  inManager(`const r = document.querySelector("[data-code-layer-agent-report]"); if (!r) return null; const q = (s) => r.querySelector(s);
    return { state: r.getAttribute("data-code-layer-agent-report"), runId: r.getAttribute("data-run"), headline: q("[data-code-layer-agent-headline]")?.textContent ?? "",
      diff: [...r.querySelectorAll("[data-code-layer-agent-diff] > div")].map((e) => e.textContent), swap: q("[data-code-layer-agent-swap-line]")?.textContent ?? null,
      actions: [...r.querySelectorAll("[data-code-layer-action]")].map((e) => e.getAttribute("data-code-layer-action")), reasons: [...r.querySelectorAll("[data-code-layer-agent-reason]")].map((e) => e.getAttribute("data-code-layer-agent-reason")), all: r.textContent };`);

async function typeLines(lines) {
  const rect = await waitFor(() => managerRect("[data-code-layer-agent-input]"), { label: "request box" });
  await click(page, rect.x, rect.y);
  // A request that did not go through keeps its text in the box: start from an empty one.
  // (Deleting the selection as typing does, so React sees the change.)
  await inManager(`const box = document.querySelector("[data-code-layer-agent-input]"); box.focus(); box.select(); document.execCommand("delete"); return true;`);
  await waitSeen(dialog, (d) => d.value === "", "an empty box");
  for (let i = 0; i < lines.length; i += 1) {
    if (i > 0) {
      await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers: 8, text: "\r", unmodifiedText: "\r" });
      await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers: 8 });
    }
    await page.send("Input.insertText", { text: lines[i] });
  }
  await waitSeen(dialog, (d) => d.value === lines.join("\n"), "typed text in the box");
}

/** Open "Swap for…" and choose the target; returns what the section shows then. */
async function chooseTarget() {
  const section = await waitSeen(swapSection, (s) => s.open !== null, "Swap for… section");
  if (section.open !== "true") await clickAction("swap-toggle");
  await waitSeen(swapSection, (s) => s.objects.some((o) => o.name === TO), `${TO} listed`);
  await clickSelector(`[data-code-layer-swap-object="${TO}"]`, `${TO} option`);
  return waitSeen(swapSection, (s) => s.objects.find((o) => o.name === TO)?.selected === "true" && s.candidates.length > 0, `${TO} chosen and a place listed`);
}

async function finished(runId, timeout = 120000) {
  return waitSeen(() => get(`/agent/runs/${runId}`), (v) => v.final || v.state === "review", `run ${runId} waiting or finished`, timeout);
}

/** Ask the AI for the swap from the section; the fake runner edits the place and names the swap. */
async function askAgent(newPlace) {
  await chooseTarget();
  await clickAction("swap-agent");
  const opened = await waitSeen(dialog, (d) => d.open, "dialog open");
  assert.ok(opened.swap?.includes(FROM) && opened.swap.includes(TO), `the dialog names the swap: ${opened.swap}`);
  await typeLines([`Swap the ${FROM} for the ${TO}.`, `@edit ${FILE} "${PLACE}" "${newPlace}"`, `@swap ${FROM} ${TO}`, `@result done "The ${FROM} is now a ${TO}."`]);
  await key(page, "Enter");
  const seen = await waitSeen(dialog, (d) => d.runId, "a run");
  return seen.runId;
}

// ---- the stage ----------------------------------------------------------------------

async function main() {
  const binding = JSON.parse(fs.readFileSync(BINDING, "utf8"));
  if (!binding.scene?.swap || !binding.agent?.enabled) throw new Error("run --setup first (and start Storybook with CODE_LAYER_TEST_CONFIRM)");
  const original = fs.readFileSync(TARGET);
  assert.ok(original.toString("utf8").includes(PLACE), `${FILE} holds ${PLACE}`);
  const ownUndo = new Set((await get("/state")).undoStack.map((e) => e.applyId));
  const chrome = await launchChrome({ port: 0, headless: !headed, width: 1440, height: 900 });
  const errors = [];
  const runs = [];
  try {
    page = await openPage(chrome.port, "about:blank");
    page.on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    await check("W1 server: the object list with front sizes and previews; AI requests may swap", async () => {
      const objects = await get("/scene/objects");
      const status = await get("/agent/status");
      assert.equal(objects.typescript, true);
      const from = objects.objects.find((o) => o.name === FROM);
      const to = objects.objects.find((o) => o.name === TO);
      assert.ok(from?.size && to?.size && to.preview, JSON.stringify({ from, to }));
      assert.equal(status.ready, true, JSON.stringify(status));
      assert.equal(status.kinds?.swap, true, JSON.stringify(status.kinds));
      return `${objects.objects.length} objects; ${FROM} ${from.size.join("×")}, ${TO} ${to.size.join("×")}; kinds ${JSON.stringify(status.kinds)}`;
    });

    await page.send("Page.navigate", { url: `${BASE}/?path=/story/${STORY}&globals=codeLayer:!true` });

    await check("W2 the placed object is selected; Swap for… lists the others with pictures and sizes, not itself", async () => {
      await selectPlaced(FROM);
      await delayMs(800);
      const section = await waitSeen(swapSection, (s) => s.open !== null, "Swap for… section");
      if (section.open !== "true") await clickAction("swap-toggle");
      const shown = await waitSeen(swapSection, (s) => s.objects.length > 3 && s.objects.find((o) => o.name === TO)?.img, `${TO} with its picture`);
      assert.ok(!shown.objects.some((o) => o.name === FROM), "the selected object is not offered");
      assert.match(shown.objects.find((o) => o.name === TO).size, /\d/);
      await shot("swap-list");
      return `${shown.objects.length} objects; ${TO}: ${shown.objects.find((o) => o.name === TO).size}`;
    });

    await check("W3 choosing the target preselects the only place and prefills the size that keeps the front area", async () => {
      const chosen = await chooseTarget();
      const ready = await waitSeen(swapSection, (s) => s.size !== null && s.swap === false, "size and Swap ready");
      const checked = ready.candidates.filter((c) => c.checked === "true");
      assert.equal(checked.length, 1, JSON.stringify(ready.candidates));
      assert.ok(checked[0].text.includes(PLACE), checked[0].text);
      // Several places in the story's code: the one whose size number is the selected object's scale is preselected, and the panel says why.
      if (chosen.candidates.length > 1) assert.ok(ready.matched, `the reason for the preselection is shown: ${JSON.stringify(ready)}`);
      assert.equal(ready.size, SIZE);
      assert.ok(ready.summary?.includes(SIZE), ready.summary);
      await shot("swap-chosen");
      return `${chosen.candidates.length} places, ${checked[0].at} preselected; size ${ready.size}; ${ready.summary}`;
    });

    await check("W4 Swap writes the one place; hot reload shows the new object and the selection follows it", async () => {
      await clickAction("swap-apply");
      const expected = original.toString("utf8").replace(PLACE, PLACE.replace(FROM, TO).replace(/[\d.]+\]$/, `${SIZE}]`));
      await waitFor(() => fs.readFileSync(TARGET, "utf8") === expected, { label: `${FILE} swapped`, timeout: 15000 });
      const done = await waitSeen(swapReport, (r) => r.state === "swapped", "swap report");
      assert.ok(done.actions.includes("swap-undo"), JSON.stringify(done.actions));
      const followed = await waitSeen(trace, (t) => t.scene?.component === TO && t.home, `${TO} selected beside ${NEIGHBOR} after hot reload`, 20000);
      await shot("swapped");
      return `${done.text.slice(0, 120)} · selected ${followed.label}`;
    });

    await check("W5 undo from the report puts every byte back and the selection follows the old object", async () => {
      await clickAction("swap-undo");
      await waitFor(() => fs.readFileSync(TARGET).equals(original), { label: `${FILE} restored`, timeout: 15000 });
      await waitSeen(swapReport, (r) => r.state === "undone", "undone report");
      const back = await waitSeen(trace, (t) => t.scene?.component === FROM && t.home, `${FROM} selected again beside ${NEIGHBOR}`, 20000);
      await clickAction("swap-report-dismiss");
      return `bytes identical · selected ${back.label}`;
    });

    await check("W6 asked of the AI, the swap waits as a diff; Discard writes nothing", async () => {
      const runId = await askAgent(PLACE.replace(FROM, TO));
      runs.push(runId);
      const waiting = await finished(runId);
      assert.equal(waiting.state, "review", JSON.stringify(waiting).slice(0, 1500));
      const r = await waitSeen(report, (x) => x.state === "review" && x.diff.length > 0, "review report");
      assert.ok(r.diff.some((line) => line.startsWith("+") && line.includes(TO)), JSON.stringify(r.diff));
      assert.ok(r.diff.some((line) => line.startsWith("-") && line.includes(FROM)), JSON.stringify(r.diff));
      assert.ok(r.actions.includes("agent-apply") && r.actions.includes("agent-discard"), JSON.stringify(r.actions));
      assert.ok(fs.readFileSync(TARGET).equals(original), "nothing written while the diff waits");
      await shot("review");
      await clickAction("agent-discard");
      const discarded = await waitSeen(report, (x) => x.state === "discarded", "discarded report", 20000);
      assert.deepEqual(discarded.reasons, ["review-discarded"]);
      assert.ok(fs.readFileSync(TARGET).equals(original), "nothing written after Discard");
      await clickAction("agent-report-dismiss");
      return `${r.diff.filter((l) => /^[+-][^+-]/.test(l)).join(" | ")}`;
    });

    await check("W7 Apply imports the reviewed diff, the selection follows, and the report's undo puts the bytes back", async () => {
      await waitSeen(trace, (t) => t.scene?.component === FROM && t.home, `${FROM} still selected`);
      const runId = await askAgent(PLACE.replace(FROM, TO));
      runs.push(runId);
      await finished(runId);
      await waitSeen(report, (x) => x.state === "review", "review report");
      await clickAction("agent-apply");
      const imported = await waitSeen(() => get(`/agent/runs/${runId}`), (v) => v.final, `run ${runId} finished`, 60000);
      assert.equal(imported.state, "imported", JSON.stringify(imported).slice(0, 1500));
      assert.equal(fs.readFileSync(TARGET, "utf8"), original.toString("utf8").replace(PLACE, PLACE.replace(FROM, TO)));
      await waitSeen(trace, (t) => t.scene?.component === TO && t.home, `${TO} selected beside ${NEIGHBOR} after the import`, 20000);
      await shot("imported");
      await clickAction("agent-revert");
      await waitFor(() => fs.readFileSync(TARGET).equals(original), { label: `${FILE} restored`, timeout: 15000 });
      const back = await waitSeen(trace, (t) => t.scene?.component === FROM && t.home, `${FROM} selected again beside ${NEIGHBOR}`, 20000);
      return `imported ${imported.applyId}; undone; selected ${back.label}`;
    });

    await check("W8 no page errors", async () => {
      assert.deepEqual(errors, []);
    });
  } finally {
    // Undo what this run imported if a check stopped before its undo.
    const top = (await get("/state").catch(() => null))?.undoStack?.at(-1);
    if (top && !ownUndo.has(top.applyId) && !fs.readFileSync(TARGET).equals(original)) {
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
