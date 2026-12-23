#!/usr/bin/env node
// Browser checks for resizing a placed 3D object (template 1.10.0). A placed
// object is selected; "Size" preselects the place the story's code names it
// and prefills its size number; a new size rewrites only that number, the hot
// reload draws the object at the new scale and the canvas keeps it selected;
// undo from the report puts every byte back. Trusted input over CDP; no AI.
//
// Run it on a copy of a project whose binding has scene.swap, never on the project itself:
//   storybook dev -p <port> …   (in the copy; one instance, as always)
//   CODE_LAYER_SCENE_PROJECT=<copy> CODE_LAYER_SCENE_URL=http://localhost:<port> \
//     node test/run_scene_resize_browser.mjs [--headed] [--shots <directory>]
//
// Environment: CODE_LAYER_RESIZE_STORY (default library-website--page),
// CODE_LAYER_RESIZE_OBJECT (star), CODE_LAYER_RESIZE_NEIGHBOR (boxer: another
// object of the same scene, to tell its canvas apart), CODE_LAYER_RESIZE_FILE
// (src/site/Landing.tsx), CODE_LAYER_RESIZE_PLACE (['star', 0.85]),
// CODE_LAYER_RESIZE_TO (1.2).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { click, delayMs, evaluate, inPreview, launchChrome, openPage, waitFor } from "./cdp.mjs";

const BASE = process.env.CODE_LAYER_SCENE_URL ?? "http://localhost:6006";
const STORY = process.env.CODE_LAYER_RESIZE_STORY ?? "library-website--page";
const OBJECT = process.env.CODE_LAYER_RESIZE_OBJECT ?? "star";
const NEIGHBOR = process.env.CODE_LAYER_RESIZE_NEIGHBOR ?? "boxer";
const FILE = process.env.CODE_LAYER_RESIZE_FILE ?? "src/site/Landing.tsx";
const PLACE = process.env.CODE_LAYER_RESIZE_PLACE ?? "['star', 0.85]";
const TO = process.env.CODE_LAYER_RESIZE_TO ?? "1.2";
const FROM = PLACE.match(/([\d.]+)\]$/)?.[1] ?? "";
const args = process.argv.slice(2);
const headed = args.includes("--headed");
const shots = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;

const PROJECT = process.env.CODE_LAYER_SCENE_PROJECT ? path.resolve(process.env.CODE_LAYER_SCENE_PROJECT) : null;
if (!PROJECT) {
  process.stdout.write("Set CODE_LAYER_SCENE_PROJECT to a copy of a project with a scene binding that has scene.swap.\n");
  process.exit(2);
}
const BINDING = path.join(PROJECT, ".storybook", "code-layer", "code-layer.config.json");
const TARGET = path.join(PROJECT, FILE);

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

/** Select the placed object through the runtime (its picking is checked by the 3D inspection test). */
async function selectPlaced(name) {
  await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; if (!r || !r.index || r.effective.state !== "active") return false; ${VIEW_OF(name)} return !!view;`), { timeout: 90000, label: `${name} beside ${NEIGHBOR}` });
  const ok = await inPreview(page, `${VIEW_OF(name)} let node = null; view.scene.traverse((o) => { if (!node && o.name === ${JSON.stringify(name)}) node = o; });
    if (!node) return false; w.__CODE_LAYER__.select3d(node, view, "panel"); return true;`);
  assert.ok(ok, `${name} found`);
  return waitSeen(trace, (t) => t.scene?.component === name && !t.scene.part, `${name} selected`);
}

/** The selection, its scale, whether it is in the neighbor's scene, and the drawn scale of the object there. */
const trace = () =>
  inPreview(
    page,
    `const r = w.__CODE_LAYER__; const t = r.lastTrace; if (!t) return null; const sel = r.selected3d;
     let home = false; sel?.view.scene.traverse((o) => { if (o.name === ${JSON.stringify(NEIGHBOR)}) home = true; });
     ${VIEW_OF(OBJECT)} let drawn = null; view?.scene.traverse((o) => { if (!drawn && o.name === ${JSON.stringify(OBJECT)}) drawn = o.scale.x; });
     return { label: t.label, home, drawn, scene: t.scene ? { component: t.scene.component, part: t.scene.part, scale: t.scene.scale } : null };`,
  );

const sizeSection = () =>
  inManager(`const s = document.querySelector('[data-code-layer-section="scene-resize"]'); if (!s) return null; const q = (x) => s.querySelector(x);
    const sections = [...document.querySelectorAll("[data-code-layer-section]")].map((e) => e.getAttribute("data-code-layer-section"));
    return { open: s.getAttribute("data-open"), before: sections.indexOf("scene-resize") < sections.indexOf("scene-swap"),
      candidates: [...s.querySelectorAll("[data-code-layer-resize-candidate]")].map((e) => ({ at: e.getAttribute("data-code-layer-resize-candidate"), checked: e.getAttribute("aria-checked"), size: e.getAttribute("data-size"), text: e.textContent })),
      size: q("[data-code-layer-resize-size]")?.value ?? null, summary: q("[data-code-layer-resize-summary]")?.textContent ?? null,
      blocked: q("[data-code-layer-resize-blocked]")?.textContent ?? null, error: q("[data-code-layer-resize-error]")?.textContent ?? null,
      apply: q('[data-code-layer-action="resize-apply"]')?.disabled ?? null, applyTitle: q('[data-code-layer-action="resize-apply"]')?.title ?? null };`);

const report = () =>
  inManager(`const r = document.querySelector("[data-code-layer-swap-report]"); if (!r) return null; return { state: r.getAttribute("data-code-layer-swap-report"), kind: r.getAttribute("data-kind"), text: r.textContent, actions: [...r.querySelectorAll("[data-code-layer-action]")].map((e) => e.getAttribute("data-code-layer-action")) };`);

/** Replace the size field's text the way typing does, so React sees it. */
async function typeSize(text) {
  const rect = await waitFor(() => managerRect("[data-code-layer-resize-size]"), { label: "size field" });
  await click(page, rect.x, rect.y);
  await inManager(`const box = document.querySelector("[data-code-layer-resize-size]"); box.focus(); box.select(); document.execCommand("delete"); return true;`);
  await page.send("Input.insertText", { text });
  return waitSeen(sizeSection, (s) => s.size === text, `the field reads ${text}`);
}

const near = (a, b) => typeof a === "number" && Math.abs(a - Number(b)) < 1e-3;

// ---- the stage ----------------------------------------------------------------------

async function main() {
  const binding = JSON.parse(fs.readFileSync(BINDING, "utf8"));
  if (!binding.scene?.swap) throw new Error("the binding has no scene.swap: the size section is shown with it");
  const original = fs.readFileSync(TARGET);
  assert.ok(original.toString("utf8").includes(PLACE), `${FILE} holds ${PLACE}`);
  const ownUndo = new Set((await get("/state")).undoStack.map((e) => e.applyId));
  const chrome = await launchChrome({ port: 0, headless: !headed, width: 1440, height: 900 });
  const errors = [];
  try {
    page = await openPage(chrome.port, "about:blank");
    page.on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.send("Page.navigate", { url: `${BASE}/?path=/story/${STORY}&globals=codeLayer:!true` });

    await check("R1 the placed object is selected; Size, above Swap for…, preselects its place and prefills its size number", async () => {
      const selected = await selectPlaced(OBJECT);
      await delayMs(800);
      const section = await waitSeen(sizeSection, (s) => s.open !== null, "Size section");
      assert.equal(section.before, true, "Size comes before Swap for…");
      if (section.open !== "true") await clickAction("resize-toggle");
      const ready = await waitSeen(sizeSection, (s) => s.candidates.some((c) => c.checked === "true") && s.size !== null, "a place chosen and its size shown");
      const checked = ready.candidates.filter((c) => c.checked === "true");
      assert.equal(checked.length, 1, JSON.stringify(ready.candidates));
      assert.ok(checked[0].text.includes(PLACE), checked[0].text);
      assert.equal(ready.size, FROM);
      assert.equal(ready.apply, true, "nothing to apply while the size is unchanged");
      assert.equal(ready.blocked, null, "no warning for the starting state");
      assert.ok(near(selected.scene.scale?.[0], FROM), `the object's scale is ${FROM}: ${JSON.stringify(selected.scene)}`);
      await shot("resize-open");
      return `${ready.candidates.length} place(s), ${checked[0].at} chosen; field ${ready.size}; Resize disabled: "${ready.applyTitle}"`;
    });

    await check("R2 a size out of range is refused under the field and nothing is written", async () => {
      const seen = await typeSize("0");
      const refused = await waitSeen(sizeSection, (s) => s.blocked && s.apply === true, "a refusal", 5000);
      assert.ok(fs.readFileSync(TARGET).equals(original));
      return `"${refused.blocked}" (${seen.size})`;
    });

    await check("R3 a new size shows the summary; Resize writes only that number, the object is drawn at it and stays selected", async () => {
      const typed = await typeSize(TO);
      const ready = await waitSeen(sizeSection, (s) => s.apply === false && s.summary, "Resize enabled with a summary");
      assert.ok(ready.summary.includes(FROM) && ready.summary.includes(TO), ready.summary);
      await shot("resize-ready");
      await clickAction("resize-apply");
      const expected = original.toString("utf8").replace(PLACE, PLACE.replace(/[\d.]+\]$/, `${TO}]`));
      await waitFor(() => fs.readFileSync(TARGET, "utf8") === expected, { label: `${FILE} resized`, timeout: 15000 });
      const done = await waitSeen(report, (r) => r.state === "swapped" && r.kind === "resize", "resize report");
      assert.ok(done.actions.includes("swap-undo"), JSON.stringify(done.actions));
      const kept = await waitSeen(trace, (t) => t.scene?.component === OBJECT && t.home && near(t.scene.scale?.[0], TO) && near(t.drawn, TO), `${OBJECT} selected at ${TO} after hot reload`, 20000);
      const state = await get("/state");
      const top = state.undoStack.at(-1);
      assert.deepEqual(top.resize, { object: OBJECT, from: Number(FROM), to: Number(TO) }, JSON.stringify(top));
      await shot("resized");
      return `${typed.summary} → ${done.text.slice(0, 120)} · selected ${kept.label} at ${kept.scene.scale.join("×")}`;
    });

    await check("R4 after the resize the field reads the new size and Resize waits for another change", async () => {
      const after = await waitSeen(sizeSection, (s) => s.size === TO && s.apply === true, `the field back at ${TO}`);
      return `field ${after.size}; place ${after.candidates.find((c) => c.checked === "true")?.size}`;
    });

    await check("R5 undo from the report puts every byte back; the object is drawn at its old size and stays selected", async () => {
      await clickAction("swap-undo");
      await waitFor(() => fs.readFileSync(TARGET).equals(original), { label: `${FILE} restored`, timeout: 15000 });
      const undone = await waitSeen(report, (r) => r.state === "undone" && r.kind === "resize", "undone report");
      const back = await waitSeen(trace, (t) => t.scene?.component === OBJECT && t.home && near(t.scene.scale?.[0], FROM) && near(t.drawn, FROM), `${OBJECT} selected at ${FROM} again`, 20000);
      const field = await waitSeen(sizeSection, (s) => s.size === FROM, `the field back at ${FROM}`);
      await shot("undone");
      await clickAction("swap-report-dismiss");
      return `bytes identical · ${undone.text.slice(0, 80)} · selected ${back.label}; field ${field.size}`;
    });

    await check("R6 no page errors", async () => {
      assert.deepEqual(errors, []);
    });
  } finally {
    // Undo what this run wrote if a check stopped before its undo.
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

main().catch((error) => {
  process.stdout.write(`✖ ${error.stack}\n`);
  process.exitCode = 1;
});
