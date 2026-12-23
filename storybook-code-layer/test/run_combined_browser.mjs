#!/usr/bin/env node
// Browser checks for a binding with tokens and 3D writes (template 1.11.0): in
// one story, an element's token row is changed, applied and undone through the
// panel, and a placed 3D object is resized and undone; both selections offer
// the AI control; the two kinds of entry share one undo stack. Trusted input
// over CDP; no AI run is started.
//
// Run it on a copy of a project whose binding has tokens, scene.swap and agent, never on the project itself:
//   storybook dev -p <port> …   (in the copy; one instance, as always)
//   CODE_LAYER_COMBINED_PROJECT=<copy> CODE_LAYER_COMBINED_URL=http://localhost:<port> \
//     node test/run_combined_browser.mjs [--headed] [--shots <directory>]
//
// Environment (defaults fit 3d-storybook with a small token system added):
// CODE_LAYER_COMBINED_STORY (library-website--page), CODE_LAYER_COMBINED_ELEMENT
// (.lw-lead), CODE_LAYER_COMBINED_COMP_TOKEN (--lw-comp-lead-text-color: the
// token its color uses), CODE_LAYER_COMBINED_TOKEN_FILE (src/tokens/tokens-comp.css),
// CODE_LAYER_COMBINED_FROM (--lw-sys-color-on-surface-variant) and
// CODE_LAYER_COMBINED_TO (--lw-sys-color-primary) with their colors
// CODE_LAYER_COMBINED_FROM_RGB (rgb(107, 95, 88)) and CODE_LAYER_COMBINED_TO_RGB
// (rgb(61, 111, 180)); the object as in run_scene_resize_browser.mjs (star
// beside boxer, ['star', 0.85] in src/site/Landing.tsx, resized to 1.2).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { click, delayMs, evaluate, inPreview, launchChrome, mouse, openPage, waitFor } from "./cdp.mjs";

const env = (name, fallback) => process.env[`CODE_LAYER_COMBINED_${name}`] ?? fallback;
const BASE = env("URL", "http://localhost:6006");
const STORY = env("STORY", "library-website--page");
const ELEMENT = env("ELEMENT", ".lw-lead");
const COMP = env("COMP_TOKEN", "--lw-comp-lead-text-color");
const TOKEN_FILE = env("TOKEN_FILE", "src/tokens/tokens-comp.css");
const FROM = env("FROM", "--lw-sys-color-on-surface-variant");
const TO = env("TO", "--lw-sys-color-primary");
const FROM_RGB = env("FROM_RGB", "rgb(107, 95, 88)");
const TO_RGB = env("TO_RGB", "rgb(61, 111, 180)");
const OBJECT = env("OBJECT", "star");
const NEIGHBOR = env("NEIGHBOR", "boxer");
const PLACE_FILE = env("PLACE_FILE", "src/site/Landing.tsx");
const PLACE = env("PLACE", "['star', 0.85]");
const SIZE = env("SIZE", "1.2");
const args = process.argv.slice(2);
const headed = args.includes("--headed");
const shots = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;

const PROJECT = process.env.CODE_LAYER_COMBINED_PROJECT ? path.resolve(process.env.CODE_LAYER_COMBINED_PROJECT) : null;
if (!PROJECT) {
  process.stdout.write("Set CODE_LAYER_COMBINED_PROJECT to a copy of a project whose binding has tokens and scene.swap.\n");
  process.exit(2);
}
const BINDING = path.join(PROJECT, ".storybook", "code-layer", "code-layer.config.json");
const TOKENS = path.join(PROJECT, TOKEN_FILE);
const PLACED = path.join(PROJECT, PLACE_FILE);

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
  return inManager(`const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null; return { x: r.left + Math.min(r.width / 2, 120), y: r.top + Math.min(r.height / 2, 12) };`);
}

/** Open a collapsed part of the panel that holds the selector. */
async function reveal(selector) {
  const part = await inManager(`const el = document.querySelector(${JSON.stringify(selector)}); const closed = el ? el.closest('[data-code-layer-part][data-open="false"] > div[hidden]') : null; return closed ? closed.parentElement.getAttribute("data-code-layer-part") : null`);
  if (!part) return;
  const rect = await managerRect(`[data-code-layer-part="${part}"] [data-code-layer-action="toggle-${part}"]`);
  await click(page, rect.x, rect.y);
  await waitFor(() => inManager(`return document.querySelector('[data-code-layer-part="${part}"]').getAttribute("data-open") === "true"`), { label: `part ${part} open` });
}

/** Click once the target is enabled and has stayed in place for two measurements. */
async function clickSelector(selector, label = selector) {
  await waitFor(() => inManager(`const b = document.querySelector(${JSON.stringify(selector)}); return !!b && !b.disabled`), { label: `${label} enabled` });
  await reveal(selector);
  let last = null;
  const rect = await waitFor(async () => {
    const now = await managerRect(selector);
    const settled = now && last && now.x === last.x && now.y === last.y ? now : null;
    last = now;
    return settled;
  }, { label, interval: 120 });
  await click(page, rect.x, rect.y);
}

const clickAction = (action) => clickSelector(`[data-code-layer-action="${action}"]`, `action ${action}`);

/** The AI control: on the panel (data-ready) and on the canvas's selection label (shown or hidden). */
const aiControls = async () => ({
  panel: await inManager(`return document.querySelector('[data-code-layer-panel] [data-code-layer-action="agent"]')?.getAttribute("data-ready") ?? null`),
  canvas: await inPreview(page, `const host = d.querySelector("[data-code-layer-chrome]"); const b = host?.shadowRoot?.querySelector('[data-code-layer-action="agent"]'); return b ? !b.hidden : null;`),
});

const color = () => inPreview(page, `const el = d.querySelector(${JSON.stringify(ELEMENT)}); return el ? getComputedStyle(el).color : null;`);

const report = () =>
  inManager(`const r = document.querySelector("[data-code-layer-report]"); if (!r) return null; return { status: r.getAttribute("data-code-layer-report"), mode: r.getAttribute("data-code-layer-report-mode"), text: r.textContent.slice(0, 200) };`);

const swapReport = () =>
  inManager(`const r = document.querySelector("[data-code-layer-swap-report]"); if (!r) return null; return { state: r.getAttribute("data-code-layer-swap-report"), kind: r.getAttribute("data-kind"), text: r.textContent, actions: [...r.querySelectorAll("[data-code-layer-action]")].map((e) => e.getAttribute("data-code-layer-action")) };`);

const drafts = () => inManager(`return [...document.querySelectorAll("[data-code-layer-draft]")].map((e) => ({ id: e.getAttribute("data-code-layer-draft"), status: e.getAttribute("data-status"), to: e.getAttribute("data-to") }));`);

/** Select the element through the runtime and return its trace once its rows are there. */
async function selectElement() {
  await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; return !!(r && r.index && r.effective.state === "active" && d.querySelector(${JSON.stringify(ELEMENT)}))`), { timeout: 90000, label: `${ELEMENT} on an active story` });
  return inPreview(
    page,
    `const cl = w.__CODE_LAYER__; const el = d.querySelector(${JSON.stringify(ELEMENT)}); el.scrollIntoView({ block: "center" });
     const before = cl.lastTrace; cl.select(el, "panel");
     for (let i = 0; i < 100 && (cl.lastTrace === before || cl.selected !== el || !cl.lastTrace); i += 1) await new Promise((r) => setTimeout(r, 30));
     const t = cl.lastTrace; return cl.selected === el && t ? { label: t.label, scene: !!t.scene, rows: t.rows.map((row) => ({ id: row.id, text: JSON.stringify(row).includes(${JSON.stringify(COMP)}) })) } : null;`,
  );
}

const VIEW_OF = (name) => `const views = w.__CODE_LAYER__.debug.sceneViews();
  const has = (view, n) => { let found = false; view.scene.traverse((o) => { if (o.name === n) found = true; }); return found; };
  const view = views.find((v) => has(v, ${JSON.stringify(NEIGHBOR)}) && has(v, ${JSON.stringify(name)})) ?? null;`;

async function selectPlaced(name) {
  await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; if (!r || !r.index || r.effective.state !== "active") return false; ${VIEW_OF(name)} return !!view;`), { timeout: 90000, label: `${name} beside ${NEIGHBOR}` });
  const ok = await inPreview(page, `${VIEW_OF(name)} let node = null; view.scene.traverse((o) => { if (!node && o.name === ${JSON.stringify(name)}) node = o; });
    if (!node) return false; w.__CODE_LAYER__.select3d(node, view, "panel"); return true;`);
  assert.ok(ok, `${name} found`);
  return waitSeen(() => inPreview(page, `const t = w.__CODE_LAYER__.lastTrace; return t ? { label: t.label, scene: t.scene ? { component: t.scene.component, part: t.scene.part } : null } : null;`), (t) => t.scene?.component === name && !t.scene.part, `${name} selected`);
}

const sections = () => inManager(`return [...document.querySelectorAll("[data-code-layer-section]")].map((e) => e.getAttribute("data-code-layer-section"));`);

const sizeSection = () =>
  inManager(`const s = document.querySelector('[data-code-layer-section="scene-resize"]'); if (!s) return null; const q = (x) => s.querySelector(x);
    return { open: s.getAttribute("data-open"), checked: [...s.querySelectorAll("[data-code-layer-resize-candidate]")].filter((e) => e.getAttribute("aria-checked") === "true").map((e) => e.textContent),
      size: q("[data-code-layer-resize-size]")?.value ?? null, apply: q('[data-code-layer-action="resize-apply"]')?.disabled ?? null };`);

async function typeSize(text) {
  const rect = await waitFor(() => managerRect("[data-code-layer-resize-size]"), { label: "size field" });
  await click(page, rect.x, rect.y);
  await inManager(`const box = document.querySelector("[data-code-layer-resize-size]"); box.focus(); box.select(); document.execCommand("delete"); return true;`);
  await page.send("Input.insertText", { text });
  return waitSeen(sizeSection, (s) => s.size === text, `the field reads ${text}`);
}

/** The comp token's row: open its picker, search, and click the option. */
async function pickToken(rowId, search, token) {
  const rowSelector = `[data-code-layer-row="${rowId}"]`;
  const row = await waitFor(() => managerRect(rowSelector), { label: `row ${rowId}` });
  if (!(await inManager(`return !!document.querySelector('[data-code-layer-picker="${rowId}"]')`))) await click(page, row.x, row.y);
  await waitFor(() => managerRect(`[data-code-layer-picker="${rowId}"]`), { label: `picker ${rowId}` });
  await waitFor(() => inManager(`return document.querySelector('[data-code-layer-picker="${rowId}"]')?.getAttribute("data-probe") === "confirmed"`), { label: "probe confirmed", timeout: 20000 });
  await page.send("Input.insertText", { text: search });
  let last = -1;
  await waitFor(async () => {
    const now = await inManager(`const p = document.querySelector('[data-code-layer-picker="${rowId}"]'); return p && p.querySelector("input").value === ${JSON.stringify(search)} ? p.querySelectorAll("[data-token]").length : -2`);
    const settled = now >= 0 && now === last;
    last = now;
    return settled ? true : null;
  }, { interval: 120, label: `list filtered by "${search}"` });
  const option = await waitFor(() => managerRect(`[data-code-layer-picker="${rowId}"] [data-token="${token}"]`), { label: `option ${token}` });
  await mouse(page, "mouseMoved", option.x, option.y);
  await click(page, option.x, option.y);
}

// ---- the stage ----------------------------------------------------------------------

async function main() {
  const binding = JSON.parse(fs.readFileSync(BINDING, "utf8"));
  if (!binding.tokens || !binding.scene?.swap) throw new Error("the binding needs tokens and scene.swap");
  const tokensBefore = fs.readFileSync(TOKENS);
  const placedBefore = fs.readFileSync(PLACED);
  assert.ok(tokensBefore.toString("utf8").includes(`${COMP}: var(${FROM})`), `${TOKEN_FILE} binds ${COMP} to ${FROM}`);
  assert.ok(placedBefore.toString("utf8").includes(PLACE), `${PLACE_FILE} holds ${PLACE}`);
  const ownUndo = new Set((await get("/state")).undoStack.map((e) => e.applyId));
  const chrome = await launchChrome({ port: 0, headless: !headed, width: 1440, height: 900 });
  const errors = [];
  let rowId = null;
  try {
    page = await openPage(chrome.port, "about:blank");
    page.on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.send("Page.navigate", { url: `${BASE}/?path=/story/${STORY}&globals=codeLayer:!true` });

    await check("B1 the server: template 1.11.0, writes enabled, AI requests for both kinds", async () => {
      const sessionInfo = await get("/session");
      assert.deepEqual([sessionInfo.version, sessionInfo.capabilities.write], ["1.11.0", true]);
      const status = await waitSeen(() => get("/agent/status"), (s) => s.reasons.every((r) => r.code !== "checking"), "AI status settled", 30000);
      assert.deepEqual([status.scope, status.kinds, status.ready], ["both", { edit: true, swap: true }, true], JSON.stringify(status.reasons));
      assert.deepEqual(status.sceneReasons, []);
      return `scope ${status.scope}, kinds ${JSON.stringify(status.kinds)}`;
    });

    await check("B2 the element: its token row is listed and the AI control is offered on the panel and the canvas", async () => {
      const trace = await selectElement();
      assert.ok(trace && !trace.scene, JSON.stringify(trace));
      rowId = trace.rows.find((row) => row.text)?.id ?? null;
      assert.ok(rowId, `a row names ${COMP}: ${JSON.stringify(trace.rows)}`);
      const ai = await waitSeen(aiControls, (a) => a.panel === "true" && a.canvas === true, "AI control offered for the element");
      assert.equal(await color(), FROM_RGB);
      await shot("element");
      return `${trace.label}: row ${rowId}; AI ${JSON.stringify(ai)}`;
    });

    await check("B3 the token row is changed and applied through the panel: one line of the comp tier, the element redrawn", async () => {
      await pickToken(rowId, TO.replace(/^--[a-z]+-sys-color-/, ""), TO);
      await waitSeen(drafts, (list) => list.length === 1 && list[0].status === "previewing", "one previewing draft");
      await clickAction("apply");
      const done = await waitSeen(report, (r) => r.mode === "apply" && ["verified", "written-not-observable"].includes(r.status), "apply report", 30000);
      const expected = tokensBefore.toString("utf8").replace(`${COMP}: var(${FROM})`, `${COMP}: var(${TO})`);
      assert.equal(fs.readFileSync(TOKENS, "utf8"), expected);
      await waitSeen(color, (c) => c === TO_RGB, `the element drawn in ${TO_RGB}`);
      const top = (await get("/state")).undoStack.at(-1);
      assert.deepEqual([top.kind, top.source, top.files], ["apply", null, [TOKEN_FILE]]);
      await shot("token-applied");
      return `${done.status}; ${TOKEN_FILE}: ${COMP} → ${TO}`;
    });

    await check("B4 undo from the panel puts every byte of the token file back", async () => {
      await clickAction("undo");
      const done = await waitSeen(report, (r) => r.mode === "undo" && ["verified", "written-not-observable"].includes(r.status), "undo report", 30000);
      await waitFor(() => fs.readFileSync(TOKENS).equals(tokensBefore), { label: `${TOKEN_FILE} restored` });
      await waitSeen(color, (c) => c === FROM_RGB, `the element drawn in ${FROM_RGB} again`);
      return done.status;
    });

    await check("B5 the 3D object in the same story: Size and Swap sections, and the AI control offered", async () => {
      const selected = await selectPlaced(OBJECT);
      const list = await waitSeen(sections, (s) => s.includes("scene-resize") && s.includes("scene-swap"), "size and swap sections");
      const ai = await waitSeen(aiControls, (a) => a.panel === "true" && a.canvas === true, "AI control offered for the object");
      await shot("object");
      return `${selected.label}: ${list.filter((s) => s.startsWith("scene")).join(", ")}; AI ${JSON.stringify(ai)}`;
    });

    await check("B6 one stack: a token apply, then a resize through the panel; the newest entry is the resize", async () => {
      const applied = await post("/apply", { schemaVersion: 1, batchId: "combined-browser", indexRevision: "sha256:test", operations: [{ id: "op-1", type: "rebind-token", token: COMP, fromToken: FROM, toToken: TO, before: { value: `var(${FROM})` }, after: { value: `var(${TO})` } }] });
      assert.equal(applied.status, 200, JSON.stringify(applied.json));
      const section = await waitSeen(sizeSection, (s) => s.open !== null, "Size section");
      if (section.open !== "true") await clickAction("resize-toggle");
      await waitSeen(sizeSection, (s) => s.checked.length === 1 && s.size !== null, "a place chosen");
      await typeSize(SIZE);
      await clickAction("resize-apply");
      const expected = placedBefore.toString("utf8").replace(PLACE, PLACE.replace(/[\d.]+\]$/, `${SIZE}]`));
      await waitFor(() => fs.readFileSync(PLACED, "utf8") === expected, { label: `${PLACE_FILE} resized`, timeout: 15000 });
      await waitSeen(swapReport, (r) => r.state === "swapped" && r.kind === "resize", "resize report");
      const stack = (await get("/state")).undoStack.slice(-2);
      assert.deepEqual(stack.map((e) => [e.kind, e.source]), [["apply", null], ["agent-import", "resize"]]);
      assert.equal(stack[0].applyId, applied.json.applyId);
      await shot("resized");
      return stack.map((e) => `${e.applyId} (${e.source ?? e.kind})`).join(" → ");
    });

    await check("B7 undo the resize from its report, then the token apply: both files back byte for byte", async () => {
      await clickAction("swap-undo");
      await waitFor(() => fs.readFileSync(PLACED).equals(placedBefore), { label: `${PLACE_FILE} restored`, timeout: 15000 });
      await waitSeen(swapReport, (r) => r.state === "undone" && r.kind === "resize", "undone report");
      const top = (await get("/state")).undoStack.at(-1);
      assert.equal(top.kind, "apply");
      const undone = await post("/undo", { applyId: top.applyId });
      assert.equal(undone.status, 200, JSON.stringify(undone.json));
      assert.ok(fs.readFileSync(TOKENS).equals(tokensBefore));
      await waitSeen(color, (c) => c === FROM_RGB, `the element drawn in ${FROM_RGB} again`);
      await clickAction("swap-report-dismiss");
      return `stack back to ${(await get("/state")).undoStack.length} entr(ies)`;
    });

    await check("B8 no page errors", async () => {
      await delayMs(500);
      assert.deepEqual(errors, []);
    });
  } finally {
    // Undo what this run wrote if a check stopped before its undo.
    for (let i = 0; i < 3; i += 1) {
      const top = (await get("/state").catch(() => null))?.undoStack?.at(-1);
      if (!top || ownUndo.has(top.applyId)) break;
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
