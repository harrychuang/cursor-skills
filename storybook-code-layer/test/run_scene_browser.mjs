#!/usr/bin/env node
// Scripted browser checks for 3D inspection (read-only), driven over CDP with
// trusted input. Needs a running Storybook whose project depends on three and
// has a scene binding:
//
//   CODE_LAYER_SCENE_URL=http://localhost:6006 \
//   CODE_LAYER_SCENE_STORY=object-bunny--inspect \
//   CODE_LAYER_SCENE_WORLD=library-world--scene \
//   node test/run_scene_browser.mjs [--headed] [--shots <directory>]
//
// The story named by CODE_LAYER_SCENE_STORY shows one object; the world story
// (optional) shows many, some of them several times. Nothing is written to the
// project: the checks only select, read and copy.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { click, delayMs, evaluate, inPreview, key, launchChrome, mouse, openPage, waitFor } from "./cdp.mjs";

const BASE = process.env.CODE_LAYER_SCENE_URL ?? "http://localhost:6006";
const STORY = process.env.CODE_LAYER_SCENE_STORY ?? "object-bunny--inspect";
const WORLD = process.env.CODE_LAYER_SCENE_WORLD ?? null;
const args = process.argv.slice(2);
const headed = args.includes("--headed");
const shots = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;
const SHIFT = 8;
const META = 4;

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

/** A story with the tool on, once its scene has drawn meshes. */
async function loadStory(storyId) {
  await page.send("Page.navigate", { url: `${BASE}/?path=/story/${storyId}&globals=codeLayer:!true` });
  await waitFor(
    () =>
      inPreview(
        page,
        `const r = w.__CODE_LAYER__; if (!r || !r.index || r.effective.state !== "active") return false;
         const views = r.debug.sceneViews(); if (views.length === 0) return false;
         let meshes = 0; views[0].scene.traverse((o) => { if (o.isMesh) meshes += 1; }); return meshes > 3 ? meshes : false;`,
      ),
    { timeout: 90000, label: `scene of ${storyId}` },
  );
  // Models keep loading for a moment after the first meshes appear.
  await delayMs(1500);
}

/** Page coordinates of the bounding-box center of a mesh under the first node called `name` (or matching `test`). */
function screenPointOf(name, { mesh = null, nth = 0 } = {}) {
  return inPreview(
    page,
    `const view = w.__CODE_LAYER__.debug.sceneViews()[0];
     const found = []; view.scene.traverse((o) => { if (o.name === ${JSON.stringify(name)}) found.push(o); });
     const node = found[${nth}]; if (!node) return null;
     let target = null; node.traverse((o) => { if (!target && o.isMesh && (${JSON.stringify(mesh)} === null || o.name === ${JSON.stringify(mesh)})) target = o; });
     if (!target) return null;
     const g = target.geometry; if (!g.boundingBox) g.computeBoundingBox();
     const V = view.camera.position.constructor;
     const c = new V((g.boundingBox.min.x + g.boundingBox.max.x) / 2, (g.boundingBox.min.y + g.boundingBox.max.y) / 2, (g.boundingBox.min.z + g.boundingBox.max.z) / 2).applyMatrix4(target.matrixWorld).project(view.camera);
     const r = view.canvas.getBoundingClientRect();
     const fr = document.getElementById("storybook-preview-iframe").getBoundingClientRect();
     return { x: fr.left + r.left + ((c.x + 1) / 2) * r.width, y: fr.top + r.top + ((1 - c.y) / 2) * r.height, count: found.length };`,
  );
}

/** The overlay's labels and boxes (inside its shadow root), in page coordinates. */
function overlay() {
  return inPreview(
    page,
    `const host = d.querySelector("[data-code-layer-chrome]"); if (!host || !host.shadowRoot) return null;
     const fr = document.getElementById("storybook-preview-iframe").getBoundingClientRect();
     const q = (s) => host.shadowRoot.querySelector(s);
     const box = (el) => { if (!el || el.style.display === "none") return null; const r = el.getBoundingClientRect(); return { left: fr.left + r.left, top: fr.top + r.top, width: r.width, height: r.height }; };
     const canvas = d.querySelector("canvas").getBoundingClientRect();
     return { hover: q(".hover-label")?.textContent ?? "", hoverShown: q(".hover-label")?.style.display === "flex",
       select: q(".select-label span")?.textContent ?? "", size: q(".select-label .size")?.textContent ?? "",
       selectBox: box(q(".box.select")), aiHidden: q('[data-code-layer-action="agent"]')?.hidden ?? null,
       canvas: { left: fr.left + canvas.left, top: fr.top + canvas.top, width: canvas.width, height: canvas.height } };`,
  );
}

const trace = () =>
  inPreview(
    page,
    `const t = w.__CODE_LAYER__.lastTrace; return t ? { label: t.label, componentId: t.componentId, rows: t.rows.length, scene: t.scene ?? null, descriptor: t.descriptor } : null;`,
  );

const panel = () =>
  evaluate(
    page,
    `(() => { const p = document.querySelector("[data-code-layer-panel]"); if (!p) return null;
      return { title: p.querySelector("[data-code-layer-title]")?.textContent ?? "", meta: p.querySelector("[data-code-layer-meta]")?.textContent ?? "",
        object: !!p.querySelector('[data-code-layer-section="scene-object"]'), materials: p.querySelectorAll("[data-code-layer-material]").length,
        shown: p.querySelectorAll("[data-code-layer-material-shown]").length, crumbs: [...p.querySelectorAll("[data-code-layer-crumb]")].map((c) => c.textContent),
        children: p.querySelectorAll("[data-code-layer-child]").length, aiDisabled: p.querySelector('[data-code-layer-action="agent"]')?.getAttribute("aria-disabled"),
        notice: p.querySelector('[data-code-layer-notice="read-only"]')?.textContent ?? "", note: p.querySelector("[data-code-layer-scene-note]")?.textContent ?? "" }; })()`,
  );

async function main() {
  const chrome = await launchChrome({ port: 0, headless: !headed, width: 1440, height: 900 });
  const errors = [];
  try {
    page = await openPage(chrome.port, "about:blank");
    page.on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    await check("server: scene-only index, read-only state, no write route", async () => {
      const index = await (await fetch(`${BASE}/__code-layer/index`)).json();
      const state = await (await fetch(`${BASE}/__code-layer/state`)).json();
      assert.ok(index.scene && index.scene.palette.entries.length > 0, "palette entries");
      assert.ok(index.scene.components.names.length > 0, "object names");
      assert.deepEqual(state.readOnly.reasons.map((r) => r.code), ["no-token-system"]);
      const apply = await fetch(`${BASE}/__code-layer/apply`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      assert.ok(apply.status >= 400, `POST /apply answered ${apply.status}`);
      return `${index.scene.palette.entries.length} palette entries, ${index.scene.components.names.length} objects, POST /apply → ${apply.status}`;
    });

    await loadStory(STORY);
    // The story's own DOM, to compare after every click and key press below.
    const storyDom = () => inPreview(page, `return d.getElementById("storybook-root").innerHTML;`);
    const domBefore = await storyDom();
    const objectName = await inPreview(page, `const v = w.__CODE_LAYER__.debug.sceneViews()[0]; const names = new Set(w.__CODE_LAYER__.index.scene.components.names); let n = null; v.scene.traverse((o) => { if (!n && names.has(o.name)) n = o.name; }); return n;`);
    const center = await screenPointOf(objectName);

    await check("hover: the outline names what a click selects (the object)", async () => {
      assert.ok(center, `a mesh of ${objectName}`);
      await mouse(page, "mouseMoved", center.x, center.y);
      const state = await waitFor(async () => {
        const o = await overlay();
        return o?.hoverShown && o.hover ? o : false;
      }, { label: "hover label" });
      assert.match(state.hover.toLowerCase(), new RegExp(objectName.replace(/[-_]/g, ".")));
      return state.hover;
    });

    await check("click: selects the object, traces it read-only, outline inside the canvas", async () => {
      await click(page, center.x, center.y);
      const t = await waitFor(async () => {
        const value = await trace();
        return value?.scene ? value : false;
      }, { label: "scene trace" });
      assert.equal(t.componentId, objectName);
      assert.equal(t.rows, 0, "no CSS rows");
      assert.equal(t.scene.engine, "three");
      assert.equal(t.scene.part, null);
      assert.ok(t.scene.dimensions && t.scene.dimensions.every((n) => n > 0), JSON.stringify(t.scene.dimensions));
      assert.ok(t.scene.materials.length > 0, "materials");
      const tokened = t.scene.materials.filter((m) => m.token && m.tokenValue && m.tokenFile && m.tokenLine);
      assert.ok(tokened.length > 0, `a material with a palette token: ${JSON.stringify(t.scene.materials.slice(0, 2))}`);
      const o = await overlay();
      assert.ok(o.selectBox, "selection box shown");
      assert.ok(o.selectBox.left >= o.canvas.left - 1 && o.selectBox.top >= o.canvas.top - 1, "box inside canvas (top-left)");
      assert.ok(o.selectBox.left + o.selectBox.width <= o.canvas.left + o.canvas.width + 1 && o.selectBox.top + o.selectBox.height <= o.canvas.top + o.canvas.height + 1, "box inside canvas (bottom-right)");
      assert.match(o.size, /×.*×/);
      assert.equal(o.aiHidden, true, "the label offers no AI control for a scene node");
      await shot("object-selected");
      return `${t.label} · ${o.size} · ${t.scene.materials.length} materials (${tokened.map((m) => m.token).join(", ")})`;
    });

    await check("panel: 3D sections, size in the meta line, AI not offered, read-only notice", async () => {
      const p = await waitFor(async () => {
        const value = await panel();
        return value?.object ? value : false;
      }, { label: "scene sections" });
      assert.ok(p.materials > 0);
      assert.match(p.meta, /×.*×/);
      assert.equal(p.aiDisabled, "true");
      assert.ok(p.notice.length > 0, "read-only notice");
      assert.ok(p.note.length > 0, "read-only note under the sections");
      assert.ok(p.crumbs.length >= 2, `breadcrumb reaches the canvas: ${p.crumbs.join(" › ")}`);
      return `${p.title} · ${p.meta} · ${p.materials} material rows · crumbs ${p.crumbs.join(" › ")}`;
    });

    await check("double-click goes one level in: a part of the object", async () => {
      await mouse(page, "mouseMoved", center.x, center.y);
      await mouse(page, "mousePressed", center.x, center.y, { clickCount: 1 });
      await mouse(page, "mouseReleased", center.x, center.y, { clickCount: 1 });
      await mouse(page, "mousePressed", center.x, center.y, { clickCount: 2 });
      await mouse(page, "mouseReleased", center.x, center.y, { clickCount: 2 });
      const t = await waitFor(async () => {
        const value = await trace();
        return value?.scene?.part ? value : false;
      }, { label: "part selected" });
      assert.equal(t.scene.component, objectName);
      assert.ok(t.label.includes("›"), t.label);
      return t.label;
    });

    await check("keyboard: Shift+Enter to the object, then to the canvas; Enter back in", async () => {
      await key(page, "Enter", { modifiers: SHIFT });
      let t = await waitFor(async () => {
        const value = await trace();
        return value?.scene && !value.scene.part ? value : false;
      }, { label: "object again" });
      const objectLabel = t.label;
      // Up through any grouping nodes until the canvas element is selected.
      for (let i = 0; i < 6 && t?.scene; i += 1) {
        await key(page, "Enter", { modifiers: SHIFT });
        await delayMs(150);
        t = await trace();
      }
      assert.ok(t && !t.scene, `an element is selected: ${t?.label}`);
      const canvasLabel = t.label;
      await key(page, "Enter");
      t = await waitFor(async () => {
        const value = await trace();
        return value?.scene ? value : false;
      }, { label: "into the scene" });
      return `${objectLabel} → ${canvasLabel} → ${t.label}`;
    });

    await check("copy reference: names the object, its size and each material's palette token", async () => {
      await click(page, center.x, center.y);
      await waitFor(async () => (await trace())?.scene?.component === objectName, { label: "object" });
      const text = await inPreview(page, `await w.__CODE_LAYER__.copyReference(); return w.__CODE_LAYER__.lastCopied;`);
      assert.match(text, /^\[Code Layer/);
      assert.ok(text.includes(objectName), text);
      assert.match(text, /:\d+\)/, "a palette line reference");
      return text.split("\n").slice(2, 6).join(" ⏎ ");
    });

    await check("restore: a cleared scene selection comes back from its descriptor", async () => {
      const before = await trace();
      await inPreview(page, `const r = w.__CODE_LAYER__; const desc = r.selectedDescriptor; r.clearSelection("cleared"); r.restoreFrom(desc, "restore"); return true;`);
      const after = await waitFor(async () => {
        const value = await trace();
        return value?.scene ? value : false;
      }, { label: "restored" });
      assert.equal(after.label, before.label);
      return after.label;
    });

    await check("Escape clears; the story's DOM is as before every click; no page errors", async () => {
      await key(page, "Escape");
      await waitFor(async () => (await trace()) === null, { label: "cleared" });
      assert.equal(await storyDom(), domBefore, "clicks while inspecting reached the story");
      assert.deepEqual(errors, []);
    });

    if (WORLD) {
      await loadStory(WORLD);
      await check("world: repeated objects resolve to the right occurrence", async () => {
        // Objects that appear more than once, largest on screen first.
        const names = await inPreview(
          page,
          `const v = w.__CODE_LAYER__.debug.sceneViews()[0]; const names = new Set(w.__CODE_LAYER__.index.scene.components.names); const count = new Map();
           v.scene.traverse((o) => { if (names.has(o.name)) count.set(o.name, (count.get(o.name) ?? 0) + 1); });
           return [...count].filter(([, n]) => n > 1).map(([name]) => name);`,
        );
        let picked = null;
        for (const name of names) {
          for (let nth = 1; nth < 4 && !picked; nth += 1) {
            const point = await screenPointOf(name, { nth });
            if (!point || point.x < 320 || point.y < 120 || point.x > 1100 || point.y > 560) continue;
            await click(page, point.x, point.y);
            await delayMs(300);
            const t = await trace();
            if (t?.scene?.component === name && t.descriptor.anchor.occurrence > 0) picked = t;
          }
          if (picked) break;
        }
        assert.ok(picked, `a second occurrence of one of ${names.join(", ")} selected`);
        const resolved = await inPreview(page, `const r = w.__CODE_LAYER__; return r.selected3d ? r.selected3d.node.uuid : null;`);
        await inPreview(page, `const r = w.__CODE_LAYER__; const desc = r.selectedDescriptor; r.clearSelection("cleared"); r.restoreFrom(desc, "restore"); return true;`);
        const again = await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; return r.selected3d ? r.selected3d.node.uuid : null;`), { label: "restored occurrence" });
        assert.equal(again, resolved, "the same node");
        // A scene that moves (the world turns by default): the outline follows it frame by frame.
        const first = (await overlay()).selectBox;
        await delayMs(800);
        const second = (await overlay()).selectBox;
        const moved = first && second && (Math.abs(first.left - second.left) > 0.5 || Math.abs(first.top - second.top) > 0.5 || Math.abs(first.width - second.width) > 0.5);
        const cameraStill = await inPreview(page, `const v = w.__CODE_LAYER__.debug.sceneViews()[0]; const a = v.camera.matrixWorld.elements.join(); await new Promise((r) => setTimeout(r, 300)); return a === v.camera.matrixWorld.elements.join();`);
        assert.ok(moved || cameraStill, "the scene moves but the outline stayed");
        await shot("world-selected");
        return `${picked.label} #${picked.descriptor.anchor.occurrence}${moved ? " · outline follows the moving scene" : ""}`;
      });

      await check("world: Cmd-click selects the mesh itself; a tinted color is reported beside its token", async () => {
        // Every on-screen mesh whose color is not its palette token's value, nearest the middle first.
        const candidates = await inPreview(
          page,
          `const v = w.__CODE_LAYER__.debug.sceneViews()[0]; const rule = new RegExp(w.__CODE_LAYER__.index.scene.materialToken);
           const palette = new Map(w.__CODE_LAYER__.index.scene.palette.entries.map((e) => [e.name, e.value])); const out = [];
           const r = v.canvas.getBoundingClientRect(); const fr = document.getElementById("storybook-preview-iframe").getBoundingClientRect();
           const V = v.camera.position.constructor;
           v.scene.traverse((o) => { if (!o.isMesh || !o.name || !o.material || Array.isArray(o.material)) return;
             const token = rule.exec(o.material.name)?.[1]; const value = token && palette.get(token);
             if (!value || "#" + o.material.color.getHexString().toUpperCase() === value.toUpperCase()) return;
             let shown = true; for (let n = o; n; n = n.parent) if (!n.visible) shown = false; if (!shown) return;
             const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
             const c = new V((g.boundingBox.min.x + g.boundingBox.max.x) / 2, (g.boundingBox.min.y + g.boundingBox.max.y) / 2, (g.boundingBox.min.z + g.boundingBox.max.z) / 2).applyMatrix4(o.matrixWorld).project(v.camera);
             const x = fr.left + r.left + ((c.x + 1) / 2) * r.width; const y = fr.top + r.top + ((1 - c.y) / 2) * r.height;
             if (Math.abs(c.x) < 0.9 && Math.abs(c.y) < 0.9 && c.z < 1) out.push({ uuid: o.uuid, name: o.name, x, y, d: Math.hypot(c.x, c.y) }); });
           return out.sort((a, b) => a.d - b.d).slice(0, 8);`,
        );
        if (candidates.length === 0) return "no tinted material on screen in this story (skipped)";
        for (const candidate of candidates) {
          await mouse(page, "mouseMoved", candidate.x, candidate.y);
          await mouse(page, "mousePressed", candidate.x, candidate.y, { modifiers: META });
          await mouse(page, "mouseReleased", candidate.x, candidate.y, { modifiers: META });
          await delayMs(300);
          const uuid = await inPreview(page, `return w.__CODE_LAYER__.selected3d?.node.uuid ?? null;`);
          if (uuid !== candidate.uuid) continue; // something in front of it
          const t = await trace();
          const tinted = t.scene.materials.find((m) => m.differs);
          assert.ok(tinted, JSON.stringify(t.scene.materials));
          const p = await waitFor(async () => {
            const value = await panel();
            return value?.shown > 0 ? value : false;
          }, { label: "a Shown row in the panel" });
          assert.ok(p.shown > 0);
          await shot("world-tinted");
          return `${t.label}: ${tinted.token} ${tinted.tokenValue} → shown ${tinted.shown}`;
        }
        return `the ${candidates.length} tinted meshes on screen are all behind others (skipped)`;
      });
    }
    assert.deepEqual(errors, [], "no page errors");
  } finally {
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
