#!/usr/bin/env node
// Browser checks for a binding with tokens and 3D writes (template 1.11.0; theme blocks 1.14.0): in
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
// CODE_LAYER_COMBINED_OTHER_STORY (unset: B9 is skipped) names a story that does not
// load the token file: a token draft made in the first story must say there that the
// token stylesheet is not loaded (1.12.0, a token file a component module imports).
// CODE_LAYER_COMBINED_SCOPE (:root) is the binding's tokens.scope, which B1 compares with
// the index; CODE_LAYER_COMBINED_OUTSIDE (unset: B10 is skipped) selects an element of the
// first story that uses the component token outside every scope element: its chain must
// say the token is undefined there (1.13.0).
// CODE_LAYER_COMBINED_THEME_CLASS (unset: B11–B13 are skipped) is the class that, added to the
// scope element of the first story's element, makes the theme CODE_LAYER_COMBINED_THEME (dark)
// active (1.14.0): its tokens.themes selector is the scope plus this class. The theme block
// overrides CODE_LAYER_COMBINED_THEME_TOKEN (--lw-sys-color-on-surface-variant: the system token
// the component token is bound to) with CODE_LAYER_COMBINED_THEME_FROM (--lw-ref-palette-neutral90),
// drawn CODE_LAYER_COMBINED_THEME_RGB (rgb(233, 225, 220)); B12 re-binds it there to
// CODE_LAYER_COMBINED_THEME_TO (--lw-ref-palette-primary40, CODE_LAYER_COMBINED_THEME_TO_RGB
// rgb(61, 111, 180)), and B13, without the theme, re-binds its base declaration to
// CODE_LAYER_COMBINED_BASE_TO (--lw-ref-palette-neutral10, CODE_LAYER_COMBINED_BASE_TO_RGB
// rgb(42, 36, 32)). The binding's sys tier must be writable.
// CODE_LAYER_COMBINED_ALIAS_ELEMENT (unset: B14–B17 are skipped) selects an element of the first story
// whose color references CODE_LAYER_COMBINED_ALIAS (--demo-accent), an alias declared on its scope
// element in CODE_LAYER_COMBINED_ALIAS_FILE (src/site/code-layer-demo/alias.css) as
// var(FROM, CODE_LAYER_COMBINED_ALIAS_FALLBACK) (#6b5f58) and used CODE_LAYER_COMBINED_ALIAS_USES (2)
// times (1.15.0). CODE_LAYER_COMBINED_ALIAS_OTHER selects another element that uses it; B15
// rewrites the alias to TO, whose value is CODE_LAYER_COMBINED_ALIAS_TO_VALUE (#3d6fb4); B16 needs
// THEME_CLASS. CODE_LAYER_COMBINED_ALIAS_CHAINED (unset: B17 is skipped) selects an element whose
// color references an alias of an alias.
// CODE_LAYER_COMBINED_LITERAL (unset: B18 is skipped) selects an element of the first story whose color is
// the literal CODE_LAYER_COMBINED_LITERAL_VALUE (#2a2420, drawn CODE_LAYER_COMBINED_LITERAL_RGB rgb(42, 36, 32))
// in CODE_LAYER_COMBINED_EDITS_FILE (src/site/code-layer-demo/edits.css); B18 replaces it by TO (1.16.0, on
// Storybook 11). CODE_LAYER_COMBINED_FLEX (unset: B19 and B20 are skipped) selects a flex container of the
// first story whose rule in that file declares `justify-content: center;` and no align-items: B19 replaces the
// keyword by flex-end, B20 adds `align-items: center`. B21 (the same token change staged again after an apply
// and an undo, in the same preview document) and B22 (a reverse apply after a hand edit of the token file)
// always run.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { click, delayMs, evaluate, inPreview, launchChrome, mouse, openPage, waitFor } from "./cdp.mjs";
import { sameKeyword } from "../template/code-layer/shared/layout.mjs";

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
const OTHER_STORY = env("OTHER_STORY", null);
const SCOPE = env("SCOPE", ":root");
const OUTSIDE = env("OUTSIDE", null);
const THEME_CLASS = env("THEME_CLASS", null);
const THEME = env("THEME", "dark");
const THEME_TOKEN = env("THEME_TOKEN", "--lw-sys-color-on-surface-variant");
const THEME_FROM = env("THEME_FROM", "--lw-ref-palette-neutral90");
const THEME_RGB = env("THEME_RGB", "rgb(233, 225, 220)");
const THEME_TO = env("THEME_TO", "--lw-ref-palette-primary40");
const THEME_TO_RGB = env("THEME_TO_RGB", "rgb(61, 111, 180)");
const BASE_TO = env("BASE_TO", "--lw-ref-palette-neutral10");
const BASE_TO_RGB = env("BASE_TO_RGB", "rgb(42, 36, 32)");
const ALIAS_ELEMENT = env("ALIAS_ELEMENT", null);
const ALIAS_OTHER = env("ALIAS_OTHER", null);
const ALIAS_CHAINED = env("ALIAS_CHAINED", null);
const ALIAS = env("ALIAS", "--demo-accent");
const ALIAS_FILE = env("ALIAS_FILE", "src/site/code-layer-demo/alias.css");
const ALIAS_FALLBACK = env("ALIAS_FALLBACK", "#6b5f58");
const ALIAS_TO_VALUE = env("ALIAS_TO_VALUE", "#3d6fb4");
const ALIAS_USES = Number(env("ALIAS_USES", "2"));
const LITERAL = env("LITERAL", null);
const LITERAL_VALUE = env("LITERAL_VALUE", "#2a2420");
const LITERAL_RGB = env("LITERAL_RGB", "rgb(42, 36, 32)");
const FLEX = env("FLEX", null);
const EDITS_FILE = env("EDITS_FILE", "src/site/code-layer-demo/edits.css");
const TEMPLATE_VERSION = JSON.parse(fs.readFileSync(new URL("../template/code-layer/package.json", import.meta.url), "utf8")).version;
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
  inManager(`const r = document.querySelector("[data-code-layer-report]"); if (!r) return null; return { status: r.getAttribute("data-code-layer-report"), mode: r.getAttribute("data-code-layer-report-mode"), error: r.getAttribute("data-code-layer-error"), actions: [...r.querySelectorAll("[data-code-layer-action]")].map((e) => e.getAttribute("data-code-layer-action")), text: r.textContent.slice(0, 300) };`);

const swapReport = () =>
  inManager(`const r = document.querySelector("[data-code-layer-swap-report]"); if (!r) return null; return { state: r.getAttribute("data-code-layer-swap-report"), kind: r.getAttribute("data-kind"), text: r.textContent, actions: [...r.querySelectorAll("[data-code-layer-action]")].map((e) => e.getAttribute("data-code-layer-action")) };`);

const drafts = () => inManager(`return [...document.querySelectorAll("[data-code-layer-draft]")].map((e) => ({ id: e.getAttribute("data-code-layer-draft"), status: e.getAttribute("data-status"), type: e.getAttribute("data-type"), to: e.getAttribute("data-to"), title: e.querySelector("[title]")?.getAttribute("title") ?? "" }));`);

/** Select a story the way a link in a story does; the manager keeps its drafts. */
async function selectStory(storyId) {
  await inPreview(page, `w.__STORYBOOK_ADDONS_CHANNEL__.emit("selectStory", { storyId: ${JSON.stringify(storyId)} }); return true;`);
  await waitFor(() => inManager(`return new URLSearchParams(location.search).get("path") === ${JSON.stringify(`/story/${storyId}`)}`), { label: `story ${storyId} selected` });
}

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
  // A click on a scope moves the focus off the search field.
  await inManager(`document.querySelector('[data-code-layer-picker="${rowId}"] input').focus(); return true;`);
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

/** The search text that finds a token in the picker: its name without the prefix, tier and group. */
const searchFor = (token) => token.replace(/^--[a-z]+-(?:ref|sys|comp)-(?:color-|palette-)?/, "");

/** Open the row's popover (its token list is there once the scope is known). */
async function openRow(rowId) {
  const row = await waitFor(() => managerRect(`[data-code-layer-row="${rowId}"]`), { label: `row ${rowId}` });
  if (!(await inManager(`return !!document.querySelector('[data-code-layer-picker="${rowId}"]')`))) await click(page, row.x, row.y);
  await waitFor(() => managerRect(`[data-code-layer-picker="${rowId}"]`), { label: `picker ${rowId}` });
}

/** Choose where the row's change is written; a system token asks to confirm first. */
async function chooseScope(scopeId) {
  const selector = `[data-code-layer-scope="${scopeId}"]`;
  const chosen = () => inManager(`return document.querySelector('${selector}')?.getAttribute("aria-checked") === "true"`);
  if (await chosen()) return;
  await clickSelector(selector, `scope ${scopeId}`);
  if (scopeId === "system-token") await clickAction("scope-confirm");
  await waitFor(chosen, { label: `scope ${scopeId} chosen` });
}

/** The note under the scopes that says which block the change is written in (1.14.0). */
const blockNote = () => inManager(`const n = document.querySelector("[data-code-layer-block]"); return n ? { block: n.getAttribute("data-code-layer-block"), text: n.textContent } : null;`);

/** The theme the element header names (1.14.0), and the trace's own reading. */
const headerTheme = async () => ({
  header: await inManager(`const e = document.querySelector("[data-code-layer-theme]"); return e ? { value: e.getAttribute("data-code-layer-theme"), text: e.textContent } : null;`),
  trace: await inPreview(page, `return w.__CODE_LAYER__.lastTrace?.theme ?? null;`),
});

/** Add or remove the theme class on the scope element of the first story's element. */
const setTheme = (on) =>
  inPreview(page, `const el = d.querySelector(${JSON.stringify(ELEMENT)})?.closest(${JSON.stringify(SCOPE)}); if (!el) return null; el.classList.toggle(${JSON.stringify(THEME_CLASS)}, ${on ? "true" : "false"}); return el.className;`);

/** Load a story's own preview URL in a fresh preview document, so a check does not depend on the ones before it. */
async function freshStory(storyId) {
  await inManager(`const w = document.getElementById("storybook-preview-iframe").contentWindow; const u = new URL(w.location.href); u.searchParams.set("id", ${JSON.stringify(storyId)}); w.location.replace(u.href); return true;`);
  await delayMs(500);
  await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; return !!(r && r.index && r.effective.state === "active")`), { timeout: 90000, label: `${storyId} active again` });
  // The panel restores the story's last selection once the runtime is active: select after that.
  await delayMs(2500);
}

/** Apply the one draft, check the file, undo, check every byte is back; returns the two report states. */
async function applyAndUndo(tokensBefore, expected, appliedRgb, backRgb) {
  await clickAction("apply");
  const applied = await waitSeen(report, (r) => r.mode === "apply" && ["verified", "written-not-observable"].includes(r.status), "apply report", 30000);
  assert.equal(fs.readFileSync(TOKENS, "utf8"), expected);
  await waitSeen(color, (c) => c === appliedRgb, `the element drawn in ${appliedRgb}`);
  await clickAction("undo");
  const undone = await waitSeen(report, (r) => r.mode === "undo" && ["verified", "written-not-observable"].includes(r.status), "undo report", 30000);
  await waitFor(() => fs.readFileSync(TOKENS).equals(tokensBefore), { label: `${TOKEN_FILE} restored` });
  await waitSeen(color, (c) => c === backRgb, `the element drawn in ${backRgb} again`);
  return `${applied.status}, undo ${undone.status}`;
}

/** Select any element through the runtime and return what its rows say. */
async function selectAt(selector) {
  await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; return !!(r && r.index && r.effective.state === "active" && d.querySelector(${JSON.stringify(selector)}))`), { timeout: 90000, label: `${selector} on an active story` });
  return inPreview(
    page,
    `const cl = w.__CODE_LAYER__; const el = d.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({ block: "center" });
     const before = cl.lastTrace; cl.select(el, "panel");
     for (let i = 0; i < 100 && (cl.lastTrace === before || cl.selected !== el || !cl.lastTrace); i += 1) await new Promise((r) => setTimeout(r, 30));
     const t = cl.lastTrace; if (cl.selected !== el || !t) return null;
     return { label: t.label, rows: t.rows.map((row) => ({ id: row.id, group: row.group, tokenName: row.tokenName, readOnly: row.readOnly, chain: row.chain.map((link) => [link.name, link.status, link.line]), scopes: row.scopes.map((sc) => sc.id), defaultScope: row.defaultScope })) };`,
  );
}

const colorAt = (selector) => inPreview(page, `const el = d.querySelector(${JSON.stringify(selector)}); return el ? getComputedStyle(el).color : null;`);

/** The alias and fallback notes under the scopes (1.15.0). */
const aliasNotes = () =>
  inManager(`const a = document.querySelector("[data-code-layer-alias]"); const f = document.querySelector("[data-code-layer-fallback]");
    return { alias: a ? { name: a.getAttribute("data-code-layer-alias"), text: a.textContent } : null, fallback: f ? f.textContent : null };`);

/** Apply the one draft, check `file`, undo, check every byte of it is back; `colorOf` reads the element checked. */
async function applyAndUndoIn(file, before, expected, colorOf, appliedRgb, backRgb) {
  await clickAction("apply");
  const applied = await waitSeen(report, (r) => r.mode === "apply" && ["verified", "written-not-observable"].includes(r.status), "apply report", 30000);
  assert.equal(fs.readFileSync(file, "utf8"), expected);
  await waitSeen(colorOf, (c) => c === appliedRgb, `the element drawn in ${appliedRgb}`);
  await clickAction("undo");
  const undone = await waitSeen(report, (r) => r.mode === "undo" && ["verified", "written-not-observable"].includes(r.status), "undo report", 30000);
  await waitFor(() => fs.readFileSync(file).equals(before), { label: `${path.relative(PROJECT, file)} restored` });
  await waitSeen(colorOf, (c) => c === backRgb, `the element drawn in ${backRgb} again`);
  return `${applied.status}, undo ${undone.status}`;
}

const lineOf = (text, needle, file = TOKEN_FILE) => {
  assert.equal(text.split(needle).length - 1, 1, `${needle} occurs once in ${file}`);
  return text.slice(0, text.indexOf(needle)).split("\n").length;
};

/** A computed property of the first element a selector finds in the preview. */
const computedAt = (selector, property) =>
  inPreview(page, `const el = d.querySelector(${JSON.stringify(selector)}); return el ? getComputedStyle(el).getPropertyValue(${JSON.stringify(property)}) : null;`);

/** A layout property's computed keyword, with flow-start and flow-end read as flex-start and flex-end (Chrome 159). */
async function keywordAt(selector, property) {
  const value = await computedAt(selector, property);
  return ["flex-start", "flex-end"].find((keyword) => sameKeyword(keyword, value)) ?? value;
}

/** Discard whatever an earlier check left staged, so a check starts from an empty changes list. */
async function clearDrafts() {
  if ((await drafts()).length === 0) return;
  await clickAction("discard");
  await waitSeen(drafts, (l) => l.length === 0, "no draft left");
}

/** Open a layout row's options and choose a keyword; returns whether the choice adds a declaration. */
async function chooseKeyword(rowId, keyword) {
  const box = `[data-code-layer-layout-options="${rowId}"]`;
  if (!(await inManager(`return !!document.querySelector('${box}')`))) await clickSelector(`[data-code-layer-row="${rowId}"]`, `row ${rowId}`);
  await waitFor(() => inManager(`return document.querySelector('${box}')?.getAttribute("data-probe") === "confirmed"`), { label: `options of ${rowId} confirmed`, timeout: 20000 });
  const adds = await inManager(`return document.querySelector('${box}').getAttribute("data-adds")`);
  await clickSelector(`${box} [data-keyword="${keyword}"]`, `option ${keyword}`);
  return adds === "true";
}

const settledReport = (mode) => (r) => r.mode === mode && ["verified", "written-not-observable"].includes(r.status);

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

    await check(`B1 the server: template ${TEMPLATE_VERSION}, writes enabled, AI requests for both kinds`, async () => {
      const sessionInfo = await get("/session");
      assert.deepEqual([sessionInfo.version, sessionInfo.capabilities.write], [TEMPLATE_VERSION, true]);
      const status = await waitSeen(() => get("/agent/status"), (s) => s.reasons.every((r) => r.code !== "checking"), "AI status settled", 30000);
      assert.deepEqual([status.scope, status.kinds, status.ready], ["both", { edit: true, swap: true }, true], JSON.stringify(status.reasons));
      assert.deepEqual(status.sceneReasons, []);
      const index = await get("/index");
      assert.equal(index.tokens.scope, SCOPE, "tokens.scope in the index");
      return `scope ${status.scope}, kinds ${JSON.stringify(status.kinds)}; tokens on ${index.tokens.scope}`;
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
      // The restored story module remounts the 3D page first, which can take longer than a stylesheet update.
      await waitSeen(color, (c) => c === FROM_RGB, `the element drawn in ${FROM_RGB} again`, 45000);
      await clickAction("swap-report-dismiss");
      return `stack back to ${(await get("/state")).undoStack.length} entr(ies)`;
    });

    if (OTHER_STORY) {
      await check("B9 a story that does not load the token file: the token draft says the token stylesheet is not loaded", async () => {
        // A fresh preview document first, so the check does not depend on the ones before it.
        await inManager(`document.getElementById("storybook-preview-iframe").contentWindow.location.reload(); return true;`);
        await delayMs(500);
        // The panel restores the story's last selection once the runtime is active: select after that.
        await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; return !!(r && r.index && r.effective.state === "active")`), { timeout: 90000, label: `${STORY} active again` });
        await delayMs(2500);
        const trace = await selectElement();
        const id = trace?.rows.find((row) => row.text)?.id ?? null;
        assert.ok(id, `a row names ${COMP}`);
        await pickToken(id, TO.replace(/^--[a-z]+-sys-color-/, ""), TO);
        await waitSeen(drafts, (list) => list.length === 1 && list[0].status === "previewing", "one previewing draft");
        // Another story in a fresh preview document: nothing it renders imports the token file.
        // Load the other story's own preview URL: a reload would first render the story in the iframe's address.
        await selectStory(OTHER_STORY);
        await inManager(`const w = document.getElementById("storybook-preview-iframe").contentWindow; const u = new URL(w.location.href); u.searchParams.set("id", ${JSON.stringify(OTHER_STORY)}); w.location.replace(u.href); return true;`);
        await delayMs(500);
        await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; return !!(r && r.index && r.effective.state === "active")`), { timeout: 90000, label: `${OTHER_STORY} active` });
        const sheet = await inPreview(page, `return [...d.querySelectorAll("style[data-vite-dev-id]")].some((s) => s.getAttribute("data-vite-dev-id").endsWith(${JSON.stringify(`/${TOKEN_FILE}`)}))`);
        assert.equal(sheet, false, `${TOKEN_FILE} is not loaded in ${OTHER_STORY}`);
        const waiting = await waitSeen(drafts, (list) => list.length === 1 && list[0].status === "pending-load", "the draft waits for its stylesheet", 30000);
        assert.match(waiting[0].title, /The token stylesheet is not loaded yet|token 樣式表尚未載入/);
        await shot("other-story");
        // Back in the story that imports it, the draft previews again; then it is removed and nothing was written.
        await selectStory(STORY);
        await waitSeen(drafts, (list) => list.length === 1 && list[0].status === "previewing", "the draft previews again", 30000);
        await clickAction("remove-draft");
        await waitSeen(drafts, (list) => list.length === 0, "no draft left");
        assert.ok(fs.readFileSync(TOKENS).equals(tokensBefore), `${TOKEN_FILE} untouched`);
        return `${OTHER_STORY}: ${waiting[0].status}, "${/The token stylesheet is not loaded yet|token 樣式表尚未載入/.exec(waiting[0].title)[0]}"`;
      });
    }

    if (OUTSIDE) {
      await check(`B10 an element outside every ${SCOPE} element: the component token is undefined there`, async () => {
        await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; return !!(r && r.index && r.effective.state === "active" && d.querySelector(${JSON.stringify(OUTSIDE)}))`), { timeout: 90000, label: `${OUTSIDE} on an active story` });
        const seen = await inPreview(
          page,
          `const cl = w.__CODE_LAYER__; const el = d.querySelector(${JSON.stringify(OUTSIDE)}); el.scrollIntoView({ block: "center" });
           const before = cl.lastTrace; cl.select(el, "panel");
           for (let i = 0; i < 100 && (cl.lastTrace === before || cl.selected !== el || !cl.lastTrace); i += 1) await new Promise((r) => setTimeout(r, 30));
           const t = cl.lastTrace; if (cl.selected !== el || !t) return null;
           const row = t.rows.find((r) => (r.chain ?? []).some((link) => link.name === ${JSON.stringify(COMP)}));
           return { inScope: !!el.closest(${JSON.stringify(SCOPE)}), chain: row ? row.chain.map((link) => [link.name, link.status]) : null };`,
        );
        assert.ok(seen, `${OUTSIDE} selected`);
        assert.equal(seen.inScope, false, `${OUTSIDE} is outside every ${SCOPE} element`);
        assert.ok(seen.chain, `a row of ${OUTSIDE} shows the chain of ${COMP}`);
        assert.deepEqual(seen.chain[0], [COMP, "undefined"], JSON.stringify(seen.chain));
        return `${OUTSIDE}: ${COMP} ${seen.chain[0][1]}`;
      });
    }

    if (THEME_CLASS) {
      const text = tokensBefore.toString("utf8");
      await check(`B11 the ${THEME} theme on the scope element: the header names it; the component token is written in the base block, which ${THEME} inherits`, async () => {
        await freshStory(STORY);
        assert.ok(await setTheme(true), `${ELEMENT} has a ${SCOPE} element`);
        const trace = await selectElement();
        const id = trace?.rows.find((row) => row.text)?.id ?? null;
        assert.ok(id, `a row names ${COMP}`);
        const seen = await waitSeen(headerTheme, (h) => h.header?.value === THEME, `the header names ${THEME}`);
        assert.deepEqual(seen.trace, { active: [THEME] });
        assert.match(seen.header.text, new RegExp(`(?:Theme: |主題：)${THEME}`));
        assert.equal(await color(), THEME_RGB, `${THEME_TOKEN} is drawn from the ${THEME} block`);
        await openRow(id);
        await chooseScope("component-token");
        const note = await waitSeen(blockNote, (n) => n.block === "base", "the base block note");
        assert.ok(note.text.includes(THEME), note.text);
        await pickToken(id, searchFor(TO), TO);
        const list = await waitSeen(drafts, (l) => l.length === 1 && l[0].status === "previewing", "one previewing draft");
        assert.equal(list[0].id, `token:${COMP}`);
        const line = lineOf(text, `${COMP}: var(${FROM})`);
        const result = await applyAndUndo(tokensBefore, text.replace(`${COMP}: var(${FROM})`, `${COMP}: var(${TO})`), TO_RGB, THEME_RGB);
        await shot("theme-base");
        return `header "${seen.header.text.trim()}"; note "${note.text}"; line ${line}; ${result}`;
      });

      await check(`B12 the ${THEME} theme: a system token its block overrides is written in that block only`, async () => {
        const trace = await selectElement();
        const id = trace?.rows.find((row) => row.text)?.id ?? null;
        await openRow(id);
        await chooseScope("system-token");
        const note = await waitSeen(blockNote, (n) => n.block === THEME, `the ${THEME} block note`);
        await pickToken(id, searchFor(THEME_TO), THEME_TO);
        const list = await waitSeen(drafts, (l) => l.length === 1 && l[0].status === "previewing", "one previewing draft");
        assert.equal(list[0].id, `token:${THEME_TOKEN}@${THEME}`);
        const needle = `${THEME_TOKEN}: var(${THEME_FROM})`;
        const line = lineOf(text, needle);
        await shot("theme-block");
        const result = await applyAndUndo(tokensBefore, text.replace(needle, `${THEME_TOKEN}: var(${THEME_TO})`), THEME_TO_RGB, THEME_RGB);
        return `note "${note.text}"; draft ${list[0].id}; line ${line}; ${result}`;
      });

      await check(`B13 without the theme: the system token is written in the base block, which every theme overrides; the component token's note names ${THEME}`, async () => {
        await setTheme(false);
        const trace = await selectElement();
        const id = trace?.rows.find((row) => row.text)?.id ?? null;
        const seen = await waitSeen(headerTheme, (h) => h.header?.value === "base", "the header names the base");
        assert.deepEqual(seen.trace, { active: [] });
        assert.equal(await color(), FROM_RGB);
        await openRow(id);
        await chooseScope("system-token");
        const note = await waitSeen(blockNote, (n) => n.block === "base", "the base block note");
        assert.equal(note.text.includes(THEME), false, `${THEME} overrides the token: ${note.text}`);
        await pickToken(id, searchFor(BASE_TO), BASE_TO);
        const list = await waitSeen(drafts, (l) => l.length === 1 && l[0].status === "previewing", "one previewing draft");
        assert.equal(list[0].id, `token:${THEME_TOKEN}`);
        const base = new RegExp(`${THEME_TOKEN}: var\\((--[\\w-]+)\\)`).exec(text);
        assert.ok(base && base[1] !== THEME_FROM, `the base block declares ${THEME_TOKEN} first`);
        const result = await applyAndUndo(tokensBefore, text.replace(base[0], `${THEME_TOKEN}: var(${BASE_TO})`), BASE_TO_RGB, FROM_RGB);
        // The component token, which no theme overrides: its note names the themes that change with the base block.
        const again = await selectElement();
        const compRow = again?.rows.find((row) => row.text)?.id ?? null;
        await openRow(compRow);
        await chooseScope("component-token");
        const compNote = await waitSeen(blockNote, (n) => n.block === "base" && n.text.includes(THEME), `the base block note names ${THEME}`);
        assert.ok(fs.readFileSync(TOKENS).equals(tokensBefore), `${TOKEN_FILE} untouched`);
        return `header "${seen.header.text.trim()}"; note "${note.text}"; line ${lineOf(text, base[0])}; ${result}; component token: "${compNote.text}"`;
      });
    }

    if (ALIAS_ELEMENT) {
      const aliasPath = path.join(PROJECT, ALIAS_FILE);
      const aliasBefore = fs.readFileSync(aliasPath);
      const aliasText = aliasBefore.toString("utf8");
      const declared = `${ALIAS}: var(${FROM}, ${ALIAS_FALLBACK});`;
      const rewritten = `${ALIAS}: var(${TO}, ${ALIAS_TO_VALUE});`;
      assert.equal(aliasText.split(declared).length - 1, 1, `${ALIAS_FILE} declares ${declared} once`);
      const aliasLine = aliasText.slice(0, aliasText.indexOf(declared)).split("\n").length;
      const colorRow = (trace) => trace?.rows.find((row) => row.group === "color") ?? null;
      let aliasRowId = null;

      await check(`B14 a row through the alias ${ALIAS}: its token, the chain from the alias, the alias scope by default and no declaration scope`, async () => {
        // A fresh preview document, so the check does not depend on the theme checks before it.
        await freshStory(STORY);
        if (THEME_CLASS) await setTheme(false);
        const trace = await selectAt(ALIAS_ELEMENT);
        const row = colorRow(trace);
        assert.ok(row, `${ALIAS_ELEMENT} has a color row: ${JSON.stringify(trace?.rows.map((r) => r.id))}`);
        aliasRowId = row.id;
        assert.equal(row.readOnly, null, JSON.stringify(row.readOnly));
        assert.equal(row.tokenName, FROM);
        assert.deepEqual(row.chain[0], [ALIAS, "alias", aliasLine]);
        assert.equal(row.chain[1][0], FROM);
        assert.deepEqual([row.scopes, row.defaultScope], [["alias", "system-token"], "alias"]);
        assert.equal(await colorAt(ALIAS_ELEMENT), FROM_RGB);
        await openRow(aliasRowId);
        const notes = await waitSeen(aliasNotes, (n) => n.alias && n.fallback, "the alias and fallback notes");
        assert.equal(notes.alias.name, ALIAS);
        for (const part of [ALIAS, ALIAS_FILE, String(ALIAS_USES), ...(THEME_CLASS ? [THEME] : [])]) assert.ok(notes.alias.text.includes(part), `the alias note names ${part}: ${notes.alias.text}`);
        assert.ok(notes.fallback.includes(ALIAS_FALLBACK), notes.fallback);
        await shot("alias-row");
        return `chain ${row.chain.map((l) => `${l[0]}(${l[1]})`).join(" → ")}; scopes ${row.scopes.join(", ")}; "${notes.alias.text}"; "${notes.fallback}"`;
      });

      await check(`B15 the alias rewritten to ${TO}: the preview rewrites the alias rule, only that line is written with the fallback ${ALIAS_TO_VALUE}, undo restores every byte`, async () => {
        await pickToken(aliasRowId, searchFor(TO), TO);
        const list = await waitSeen(drafts, (l) => l.length === 1 && l[0].status === "previewing", "one previewing draft");
        assert.ok(!list[0].id.startsWith("token:"), `a declaration draft: ${list[0].id}`);
        const previewed = await inPreview(page, `for (const s of d.styleSheets) { let rules; try { rules = s.cssRules; } catch { continue; } for (const r of rules) if (r.selectorText === ".lw-alias-host") return r.style.getPropertyValue(${JSON.stringify(ALIAS)}).trim(); } return null;`);
        assert.equal(previewed, `var(${TO}, ${ALIAS_TO_VALUE})`);
        await waitSeen(() => colorAt(ALIAS_ELEMENT), (c) => c === TO_RGB, "the element previews the new color");
        if (ALIAS_OTHER) await waitSeen(() => colorAt(ALIAS_OTHER), (c) => c === TO_RGB, "the other element that uses the alias previews it too");
        await shot("alias-preview");
        const expected = aliasText.replace(declared, rewritten);
        const result = await applyAndUndoIn(aliasPath, aliasBefore, expected, () => colorAt(ALIAS_ELEMENT), TO_RGB, FROM_RGB);
        assert.ok(fs.readFileSync(TOKENS).equals(tokensBefore), `${TOKEN_FILE} untouched`);
        return `draft ${list[0].id}; preview "${previewed}"; line ${aliasLine}: ${rewritten}; ${result}`;
      });

      if (THEME_CLASS) {
        await check(`B16 the ${THEME} theme through the alias: the system token is written in the ${THEME} block only`, async () => {
          await setTheme(true);
          const trace = await selectAt(ALIAS_ELEMENT);
          const row = colorRow(trace);
          assert.equal(await colorAt(ALIAS_ELEMENT), THEME_RGB, `${ALIAS} resolves through the ${THEME} block`);
          await openRow(row.id);
          await chooseScope("system-token");
          const note = await waitSeen(blockNote, (n) => n.block === THEME, `the ${THEME} block note`);
          await pickToken(row.id, searchFor(THEME_TO), THEME_TO);
          const list = await waitSeen(drafts, (l) => l.length === 1 && l[0].status === "previewing", "one previewing draft");
          assert.equal(list[0].id, `token:${FROM}@${THEME}`);
          const text = tokensBefore.toString("utf8");
          const needle = `${FROM}: var(${THEME_FROM})`;
          const result = await applyAndUndoIn(TOKENS, tokensBefore, text.replace(needle, `${FROM}: var(${THEME_TO})`), () => colorAt(ALIAS_ELEMENT), THEME_TO_RGB, THEME_RGB);
          assert.ok(fs.readFileSync(aliasPath).equals(aliasBefore), `${ALIAS_FILE} untouched`);
          await setTheme(false);
          return `note "${note.text}"; draft ${list[0].id}; line ${lineOf(text, needle)}; ${result}`;
        });
      }

      if (ALIAS_CHAINED) {
        await check("B17 an alias of an alias: the row is read-only with the reason alias-of-alias", async () => {
          const trace = await selectAt(ALIAS_CHAINED);
          const row = colorRow(trace);
          assert.deepEqual(row?.readOnly?.reason, "alias-of-alias", JSON.stringify(row));
          return `${row.id}: ${row.readOnly.reason} (${row.readOnly.detail})`;
        });
      }
    }

    const editsPath = path.join(PROJECT, EDITS_FILE);
    if (LITERAL) {
      await check(`B18 a literal replaced by ${TO}: only its line of ${EDITS_FILE} is written, verified, and undo restores every byte`, async () => {
        await freshStory(STORY);
        await clearDrafts();
        if (THEME_CLASS) await setTheme(false);
        const before = fs.readFileSync(editsPath);
        const text = before.toString("utf8");
        const declared = `color: ${LITERAL_VALUE};`;
        const line = lineOf(text, declared, EDITS_FILE);
        const trace = await selectAt(LITERAL);
        const row = trace?.rows.find((r) => r.group === "color") ?? null;
        assert.ok(row && !row.readOnly, `${LITERAL} has an editable color row: ${JSON.stringify(row)}`);
        assert.equal(await colorAt(LITERAL), LITERAL_RGB);
        await pickToken(row.id, searchFor(TO), TO);
        const list = await waitSeen(drafts, (l) => l.length === 1 && l[0].status === "previewing", "one previewing draft");
        assert.equal(list[0].type, "tokenize-literal");
        await waitSeen(() => colorAt(LITERAL), (c) => c === TO_RGB, "the literal previews the token");
        await shot("literal-preview");
        const result = await applyAndUndoIn(editsPath, before, text.replace(declared, `color: var(${TO});`), () => colorAt(LITERAL), TO_RGB, LITERAL_RGB);
        assert.equal(result, "verified, undo verified");
        assert.ok(fs.readFileSync(TOKENS).equals(tokensBefore), `${TOKEN_FILE} untouched`);
        return `${list[0].id}: line ${line} ${declared} → color: var(${TO}); ${result}`;
      });
    }

    if (FLEX) {
      await check(`B19 a layout keyword replaced: justify-content: center of ${FLEX} becomes flex-end, only that line is written, verified, and undo restores every byte`, async () => {
        await freshStory(STORY);
        await clearDrafts();
        const before = fs.readFileSync(editsPath);
        const text = before.toString("utf8");
        const declared = "justify-content: center;";
        const line = lineOf(text, declared, EDITS_FILE);
        assert.equal(text.includes("align-items"), false, `${EDITS_FILE} declares no align-items`);
        const trace = await selectAt(FLEX);
        const ids = trace?.rows.map((r) => r.id) ?? [];
        assert.ok(ids.includes("justifyContent") && ids.includes("alignItems"), JSON.stringify(ids));
        assert.equal(await keywordAt(FLEX, "justify-content"), "center");
        assert.equal(await chooseKeyword("justifyContent", "flex-end"), false, "a declared row replaces its keyword");
        const list = await waitSeen(drafts, (l) => l.length === 1 && l[0].status === "previewing", "one previewing draft");
        assert.equal(list[0].type, "set-keyword");
        await waitSeen(() => keywordAt(FLEX, "justify-content"), (v) => v === "flex-end", "the keyword previews");
        const result = await applyAndUndoIn(editsPath, before, text.replace(declared, "justify-content: flex-end;"), () => keywordAt(FLEX, "justify-content"), "flex-end", "center");
        assert.equal(result, "verified, undo verified");
        return `${list[0].id}: line ${line} ${declared} → justify-content: flex-end; ${result}`;
      });

      await check(`B20 a layout declaration added: align-items: center is one new line in the rule of ${FLEX}, verified, and undo restores every byte`, async () => {
        const before = fs.readFileSync(editsPath);
        const lines = before.toString("utf8").split("\n");
        await selectAt(FLEX);
        assert.equal(await keywordAt(FLEX, "align-items"), "normal");
        assert.equal(await chooseKeyword("alignItems", "center"), true, "a row nothing declares adds a line");
        const list = await waitSeen(drafts, (l) => l.length === 1 && l[0].status === "previewing", "one previewing draft");
        assert.equal(list[0].type, "add-declaration");
        await waitSeen(() => keywordAt(FLEX, "align-items"), (v) => v === "center", "the added line previews");
        await clickAction("apply");
        const applied = await waitSeen(report, settledReport("apply"), "apply report", 30000);
        const after = fs.readFileSync(editsPath, "utf8").split("\n");
        const at = after.findIndex((l, i) => l !== lines[i]);
        assert.equal(after.length, lines.length + 1, "one line more");
        assert.equal(after[at].trim(), "align-items: center;");
        assert.deepEqual([...after.slice(0, at), ...after.slice(at + 1)], lines, "nothing else changed");
        await waitSeen(() => keywordAt(FLEX, "align-items"), (v) => v === "center", "drawn with the added line");
        await clickAction("undo");
        const undone = await waitSeen(report, settledReport("undo"), "undo report", 30000);
        await waitFor(() => fs.readFileSync(editsPath).equals(before), { label: `${EDITS_FILE} restored` });
        await waitSeen(() => keywordAt(FLEX, "align-items"), (v) => v === "normal", "drawn without it again");
        assert.deepEqual([applied.status, undone.status], ["verified", "verified"]);
        return `${list[0].id}: line ${at + 1} "${after[at]}"; ${applied.status}, undo ${undone.status}`;
      });
    }

    await check("B21 the same token change staged again after an apply and an undo, in the same preview document: it is previewed", async () => {
      // One fresh preview document for the whole check: the change is applied, undone and staged again in it.
      await freshStory(STORY);
      await clearDrafts();
      if (THEME_CLASS) await setTheme(false);
      const stage = async () => {
        const trace = await selectElement();
        const id = trace?.rows.find((row) => row.text)?.id ?? null;
        assert.ok(id, `a row names ${COMP}`);
        await openRow(id);
        await chooseScope("component-token");
        await pickToken(id, searchFor(TO), TO);
      };
      await stage();
      const first = await waitSeen(drafts, (l) => l.length === 1 && l[0].status === "previewing", "one previewing draft");
      assert.equal(first[0].id, `token:${COMP}`);
      const text = tokensBefore.toString("utf8");
      const result = await applyAndUndo(tokensBefore, text.replace(`${COMP}: var(${FROM})`, `${COMP}: var(${TO})`), TO_RGB, FROM_RGB);
      await stage();
      const again = await waitSeen(drafts, (l) => l.length === 1 && l[0].id === `token:${COMP}` && l[0].status === "previewing", "the change staged again is previewing");
      await waitSeen(color, (c) => c === TO_RGB, `the element previews ${TO_RGB}`);
      await shot("staged-again");
      await clickAction("remove-draft");
      await waitSeen(drafts, (l) => l.length === 0, "no draft left");
      await waitSeen(color, (c) => c === FROM_RGB, `the element drawn in ${FROM_RGB} again`);
      assert.ok(fs.readFileSync(TOKENS).equals(tokensBefore), `${TOKEN_FILE} untouched`);
      return `${result}; staged again: ${again[0].id} ${again[0].status}`;
    });

    await check("B22 a reverse apply after a hand edit: undo is refused as undo-conflict, the reverse apply puts back only the re-bound reference and keeps the edit", async () => {
      await clearDrafts();
      const trace = await selectElement();
      const id = trace?.rows.find((row) => row.text)?.id ?? null;
      assert.ok(id, `a row names ${COMP}`);
      await openRow(id);
      await chooseScope("component-token");
      await pickToken(id, searchFor(TO), TO);
      await waitSeen(drafts, (l) => l.length === 1 && l[0].status === "previewing", "one previewing draft");
      await clickAction("apply");
      const applied = await waitSeen(report, settledReport("apply"), "apply report", 30000);
      const text = tokensBefore.toString("utf8");
      const appliedText = text.replace(`${COMP}: var(${FROM})`, `${COMP}: var(${TO})`);
      assert.equal(fs.readFileSync(TOKENS, "utf8"), appliedText);
      await waitSeen(color, (c) => c === TO_RGB, `the element drawn in ${TO_RGB}`);
      const EDIT = "\n/* edited by hand after the apply */\n";
      let offered = [];
      try {
        fs.writeFileSync(TOKENS, appliedText + EDIT);
        await delayMs(800);
        await clickAction("undo");
        const refused = await waitSeen(report, (r) => r.error === "undo-conflict", "undo refused", 30000);
        offered = refused.actions;
        assert.ok(offered.includes("reverse") && offered.includes("skip"), JSON.stringify(offered));
        assert.equal(fs.readFileSync(TOKENS, "utf8"), appliedText + EDIT, "the refusal wrote nothing");
        await shot("undo-refused");
        await clickAction("reverse");
        const reversed = await waitSeen(report, (r) => r.mode === "undo" && r.status === "verified" && r.error === "", "reverse apply verified", 30000);
        assert.match(reversed.text, /Undone by a reverse apply|以反向套用還原/);
        assert.equal(fs.readFileSync(TOKENS, "utf8"), text + EDIT, "only the re-bound reference went back; the hand edit is kept");
        await waitSeen(color, (c) => c === FROM_RGB, `the element drawn in ${FROM_RGB} again`);
        assert.equal((await get("/state")).undoStack.filter((e) => !ownUndo.has(e.applyId)).length, 0, "no entry of this run is left");
      } finally {
        const now = fs.readFileSync(TOKENS, "utf8");
        if (now.endsWith(EDIT)) fs.writeFileSync(TOKENS, now.slice(0, -EDIT.length));
      }
      await waitFor(() => fs.readFileSync(TOKENS).equals(tokensBefore), { label: `${TOKEN_FILE} as it was` });
      return `${applied.status}; undo refused as undo-conflict, offering ${offered.join(", ")}; reverse verified; the hand edit was kept`;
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
