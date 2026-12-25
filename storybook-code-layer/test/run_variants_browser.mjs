#!/usr/bin/env node
// Browser checks for switching a component's variant (template 1.17.0), on a copy of the Mini Shop example: the
// list for the selected component, the preview (it survives a render of the parent and ends with cancel, another
// selection and leaving Code Layer), apply, verification and undo for a JSX element and for a story's args,
// a value changed in Controls, and one place that renders several components. Every file it writes has its first
// bytes again at the end. No AI is involved and nothing is spent.
//
// Run it on a copy, never on the project itself. The binding needs `components.variants.files`:
//   CODE_LAYER_VARIANTS_PROJECT=<copy> CODE_LAYER_VARIANTS_URL=http://localhost:<port> \
//     node test/run_variants_browser.mjs [--headed] [--shots <directory>]
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { click, delayMs, evaluate, inPreview, launchChrome, openPage, waitFor } from "./cdp.mjs";

const BASE = process.env.CODE_LAYER_VARIANTS_URL ?? "http://localhost:6006";
const args = process.argv.slice(2);
const headed = args.includes("--headed");
const shots = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;
if (!process.env.CODE_LAYER_VARIANTS_PROJECT) {
  process.stdout.write("Set CODE_LAYER_VARIANTS_PROJECT to a copy of the Mini Shop example whose binding has components.variants.\n");
  process.exit(2);
}
const PROJECT = path.resolve(process.env.CODE_LAYER_VARIANTS_PROJECT);
const DIALOG = "src/components/product-options-dialog/ProductOptionsDialog.tsx";
const STORIES = "src/components/button/Button.stories.tsx";
const SEVERAL = "src/components/button/CodeLayerSeveral.stories.tsx";
const DIALOG_STORY = "components-overlays-product-options-dialog--default";
const CTA = ".shop-product-options-dialog__footer .shop-button";
const full = (file) => path.join(PROJECT, file);
const read = (file) => fs.readFileSync(full(file), "utf8");

function sourceHashes() {
  const files = fs.readdirSync(full("src"), { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
  return Object.fromEntries(files.map((e) => path.join(e.parentPath, e.name)).sort().map((f) => [path.relative(PROJECT, f), crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex")]));
}

let page = null;
const results = [];
const kept = new Map();
const inManager = (body) => evaluate(page, `(async () => { ${body} })()`);

async function shot(name) {
  if (!shots) return;
  fs.mkdirSync(shots, { recursive: true });
  const image = await page.send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from(image.data, "base64"));
}

async function check(name, fn) {
  try {
    const detail = await fn();
    results.push(true);
    process.stdout.write(`✔ ${name}${detail ? ` — ${detail}` : ""}\n`);
  } catch (error) {
    results.push(false);
    process.stdout.write(`✖ ${name}\n    ${error.message.split("\n").join("\n    ").slice(0, 1200)}\n`);
    // A failed check leaves nothing written for the next one.
    for (const [file, bytes] of kept) if (!fs.readFileSync(full(file)).equals(bytes)) fs.writeFileSync(full(file), bytes);
    await shot(`fail-${name.split(" ")[0]}`);
  }
}

async function seen(readIt, predicate, label, timeout = 8000) {
  let last;
  try {
    return await waitFor(async () => {
      last = await readIt();
      return last && predicate(last) ? last : null;
    }, { label, timeout });
  } catch (error) {
    throw new Error(`${error.message}\n last seen: ${JSON.stringify(last)?.slice(0, 1500)}`);
  }
}

const section = () =>
  inManager(`const s = document.querySelector('[data-code-layer-section="variants"]'); if (!s) return { state: null, props: {} };
    const props = Object.fromEntries([...s.querySelectorAll("[data-code-layer-variant-prop]")].map((e) => { const n = e.getAttribute("data-code-layer-variant-prop"); const c = e.querySelector("select, button");
      return [n, { value: e.dataset.value, blocked: e.dataset.blocked, inherits: e.dataset.default, staged: e.dataset.staged, disabled: c.disabled, options: c.tagName === "SELECT" ? [...c.options].map((o) => o.value) : null, reason: s.querySelector('[data-code-layer-variant-reason="' + n + '"]')?.textContent ?? null }]; }));
    return { state: s.dataset.state, component: s.dataset.component ?? null, props, place: s.querySelector("[data-code-layer-variant-place]")?.getAttribute("data-code-layer-variant-place") ?? null,
      same: s.querySelector("[data-code-layer-variant-same]")?.getAttribute("data-code-layer-variant-same") ?? null, sameText: s.querySelector("[data-code-layer-variant-same]")?.textContent ?? null,
      error: s.querySelector("[data-code-layer-variant-error]")?.getAttribute("data-code-layer-variant-error") ?? null, apply: s.querySelector('[data-code-layer-action="variant-apply"]')?.disabled ?? null };`);
const report = () => inManager(`const r = document.querySelector("[data-code-layer-variant-report]"); return r ? { state: r.getAttribute("data-code-layer-variant-report"), canvas: r.dataset.canvas, text: r.textContent } : null;`);

async function act(action) {
  const selector = `[data-code-layer-action="${action}"]`;
  const at = await waitFor(() => inManager(`const el = document.querySelector('${selector}'); if (!el || el.disabled) return null; el.scrollIntoView({ block: "nearest" }); const r = el.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;`), { label: `${action} enabled` });
  await click(page, at.x, at.y);
}
const choose = (prop, value) =>
  inManager(`const row = document.querySelector('[data-code-layer-variant-prop="${prop}"]'); const c = row.querySelector("select, button");
    if (c.tagName === "BUTTON") { c.click(); return true; }
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(c, ${JSON.stringify(value)}); c.dispatchEvent(new Event("change", { bubbles: true })); return true;`);

async function open(story, selector) {
  await page.send("Page.navigate", { url: `${BASE}/?path=/story/${story}&globals=codeLayer:!true` });
  await waitFor(() => inPreview(page, `const r = w.__CODE_LAYER__; return !!r && !!r.index && r.effective.state === "active" && r.storyId === ${JSON.stringify(story)} && !!d.querySelector(${JSON.stringify(selector)});`), { timeout: 45000, label: `${story} with Code Layer on` });
}
const select = (selector, nth = 0) => inPreview(page, `const el = d.querySelectorAll(${JSON.stringify(selector)})[${nth}]; w.__CODE_LAYER__.select(el, "panel"); return true;`);
const variantOf = (selector) => inPreview(page, `return [...d.querySelectorAll(${JSON.stringify(selector)})].map((e) => e.dataset.variant).join(",");`);
const canvasIs = (selector, value, timeout) => seen(() => variantOf(selector), (v) => v === value, `${selector} shows ${value}`, timeout);
/** A click on the product itself, as its own handler gets it (Code Layer keeps real clicks for selecting). */
const press = (selector, nth) => inPreview(page, `const el = d.querySelectorAll(${JSON.stringify(selector)})[${nth}]; el[Object.keys(el).find((k) => k.startsWith("__reactProps$"))].onClick({ preventDefault() {} }); return true;`);
const listed = (component, extra = () => true) => seen(section, (s) => s.state === "ready" && s.component === component && extra(s), `variants of ${component}`);

/** Preview, apply, verification and undo of one choice. */
async function roundTrip({ file, selector, from, to, expected, place }) {
  const before = read(file);
  await choose("variant", to);
  const staged = await listed("Button", (s) => s.place && s.apply === false);
  assert.match(staged.place, place);
  await canvasIs(selector, to);
  assert.equal(read(file), before, "a preview writes nothing");
  await act("variant-apply");
  await waitFor(() => read(file) !== before, { label: `${file} written` });
  assert.equal(read(file), expected(before), "exactly one value changed");
  const applied = await seen(report, (r) => r.state === "applied" && r.canvas !== "waiting", "the report", 20000);
  assert.equal(applied.canvas, "shown", applied.text);
  await canvasIs(selector, to);
  await listed("Button", (s) => s.props.variant.value === to && s.props.variant.staged === "false");
  await shot(`applied-${path.basename(file, ".tsx")}`);
  await act("variant-undo");
  await waitFor(() => read(file) === before, { label: `${file} restored` });
  const undone = await seen(report, (r) => r.state === "undone" && r.canvas !== "waiting", "the undo's report", 20000);
  assert.equal(undone.canvas, "shown", undone.text);
  await canvasIs(selector, from);
  await listed("Button", (s) => s.props.variant.value === from);
  await act("variant-report-dismiss");
  return `${staged.place}: ${from} → ${to} → ${from}`;
}

async function main() {
  const original = sourceHashes();
  assert.ok(!original[SEVERAL], `${SEVERAL} is left from an earlier run: remove it`);
  for (const file of [DIALOG, STORIES]) kept.set(file, fs.readFileSync(full(file)));
  const chrome = await launchChrome({ port: 0, headless: !headed, width: 1440, height: 1000 });
  const errors = [];
  try {
    page = await openPage(chrome.port, "about:blank");
    page.on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await open(DIALOG_STORY, CTA);

    await check("V1 the hook hears React, beside the one of React Refresh", async () => {
      const hook = await inPreview(page, `const s = w.__CODE_LAYER_REACT__; return { renderers: s.renderers.size, roots: s.roots.size, override: [...s.renderers.values()].some((r) => typeof r.overrideProps === "function") };`);
      assert.ok(hook.renderers > 0 && hook.roots > 0 && hook.override, JSON.stringify(hook));
      return JSON.stringify(hook);
    });
    if (!results[0]) throw new Error("React was not heard: nothing else can be checked");

    await check("V2 Button lists its options and switches with their values and defaults", async () => {
      await select(CTA);
      const s = await listed("Button");
      assert.deepEqual(Object.keys(s.props).sort(), ["disabled", "loading", "showLeadingIcon", "showTrailingIcon", "variant"]);
      assert.deepEqual(s.props.variant.options, ["with-icons", "text-only"]);
      assert.equal(s.props.variant.value, "text-only");
      assert.equal(s.props.showLeadingIcon.inherits, "true");
      assert.equal(s.props.loading.blocked, "value-expression");
      assert.ok(s.props.loading.disabled && s.props.loading.reason);
      await shot("list");
      return `loading: ${s.props.loading.reason}`;
    });

    await check("V3 a preview survives a render of its parent; cancel, another selection and leaving end it; no file changes", async () => {
      await choose("variant", "with-icons");
      await canvasIs(CTA, "with-icons");
      await listed("Button", (x) => x.place && x.apply === false);
      await shot("preview");
      await press(".shop-quantity-button", 1);
      await seen(() => inPreview(page, `return d.querySelector(".shop-product-options-dialog input").value;`), (v) => v === "2", "quantity 2");
      await delayMs(300);
      assert.equal(await variantOf(CTA), "with-icons");
      await act("variant-cancel");
      await canvasIs(CTA, "text-only");
      await choose("variant", "with-icons");
      await canvasIs(CTA, "with-icons");
      await select(".shop-quantity-button", 1);
      await canvasIs(CTA, "text-only");
      await select(CTA);
      await listed("Button");
      await choose("variant", "with-icons");
      await canvasIs(CTA, "with-icons");
      await inPreview(page, `w.__CODE_LAYER__.variants.stop(); return true;`);
      await canvasIs(CTA, "text-only");
      assert.deepEqual(sourceHashes(), original);
    });

    await check("V4 two uses in one file are told apart; a value the code decides is only shown", async () => {
      await select(".shop-quantity-button", 1);
      const plus = await listed("QuantityButton", (s) => s.props.variant.value === "plus");
      assert.deepEqual(Object.keys(plus.props).sort(), ["disabled", "variant"]);
      assert.equal(plus.props.disabled.blocked, "value-expression");
      await choose("variant", "minus");
      const staged = await listed("QuantityButton", (s) => s.place && s.apply === false);
      const line = Number(staged.place.split(":")[1]);
      const lines = read(DIALOG).split("\n");
      assert.ok(lines.slice(line - 5, line + 5).join("\n").includes('variant="plus"'), staged.place);
      await act("variant-cancel");
      return staged.place;
    });

    const inJsx = { file: DIALOG, selector: CTA, from: "text-only", to: "with-icons", place: /ProductOptionsDialog\.tsx:\d+$/, expected: (s) => s.replace('onClick={onSubmit} variant="text-only"', 'onClick={onSubmit} variant="with-icons"') };
    await check("V5 JSX: preview, apply, verification and undo", async () => {
      await select(CTA);
      await listed("Button");
      return roundTrip(inJsx);
    });

    await check("V6 the place is right again after the file moved under hot reload", async () => {
      const before = read(DIALOG);
      try {
        fs.writeFileSync(full(DIALOG), `// moved\n// moved\n// moved\n${before}`);
        await delayMs(1500);
        await select(CTA);
        await listed("Button", (s) => s.props.variant.blocked === "");
        return await roundTrip(inJsx);
      } finally {
        fs.writeFileSync(full(DIALOG), before);
      }
    });

    await check("V7 story args: only the current story's own value is replaced", async () => {
      await open("components-actions-button--text-only", ".shop-button");
      await select(".shop-button");
      await listed("Button");
      return roundTrip({ file: STORIES, selector: ".shop-button", from: "text-only", to: "with-icons", place: /Button\.stories\.tsx:\d+$/, expected: (s) => s.replace('args: { label: "Add to cart", variant: "text-only"', 'args: { label: "Add to cart", variant: "with-icons"') });
    });

    await check("V8 story args: a value from meta is added to the current story, meta stays", async () => {
      await open("components-actions-button--with-icons", ".shop-button");
      await select(".shop-button");
      await listed("Button");
      const meta = /const meta = \{[\s\S]*?\} satisfies/.exec(read(STORIES))[0];
      return roundTrip({
        file: STORIES, selector: ".shop-button", from: "with-icons", to: "text-only", place: /Button\.stories\.tsx:\d+$/,
        expected: () => {
          const now = read(STORIES);
          assert.ok(now.includes(meta), "meta is unchanged");
          const story = /export const WithIcons: Story = \{[\s\S]*?\n\};/.exec(now)[0];
          assert.match(story, /args: \{ variant: "text-only" \}/);
          return now;
        },
      });
    });

    await check("V9 a value changed in Controls cannot be applied until Controls are reset", async () => {
      await inPreview(page, `w.__STORYBOOK_ADDONS_CHANNEL__.emit("updateStoryArgs", { storyId: "components-actions-button--with-icons", updatedArgs: { variant: "text-only" } }); return true;`);
      await canvasIs(".shop-button", "text-only");
      await delayMs(500);
      await select(".shop-button");
      const s = await listed("Button", (x) => x.props.variant.disabled);
      assert.ok(s.props.variant.reason?.includes("Controls"), JSON.stringify(s.props.variant));
      await inPreview(page, `w.__STORYBOOK_ADDONS_CHANNEL__.emit("resetStoryArgs", { storyId: "components-actions-button--with-icons" }); return true;`);
      await canvasIs(".shop-button", "with-icons");
      return s.props.variant.reason;
    });

    await check("V10 one place that renders three components says so", async () => {
      fs.writeFileSync(full(SEVERAL), `import { Button } from "./Button";\nexport default { title: "Code Layer Check/Several" };\nexport const Several = { render: () => <div>{["a", "b", "c"].map((id) => <Button key={id} label={id} variant="text-only" />)}</div> };\n`);
      try {
        await waitFor(async () => (await (await fetch(`${BASE}/index.json`)).json()).entries["code-layer-check-several--several"], { label: "the added story", timeout: 15000 });
        await open("code-layer-check-several--several", ".shop-button");
        await select(".shop-button", 1);
        await listed("Button");
        await choose("variant", "with-icons");
        const s = await listed("Button", (x) => x.same !== null);
        assert.equal(s.same, "3");
        assert.ok(s.sameText.includes("3"), s.sameText);
        assert.equal(await variantOf(".shop-button"), "text-only,with-icons,text-only");
        await act("variant-cancel");
        return s.sameText;
      } finally {
        fs.rmSync(full(SEVERAL), { force: true });
      }
    });

    await check("V11 a canvas that does not show the applied value is reported, and undo still works", async () => {
      await open(DIALOG_STORY, CTA);
      await select(CTA);
      await listed("Button");
      const before = read(DIALOG);
      // The value the canvas waits for never comes, and the wait is shortened.
      await inPreview(page, `const v = w.__CODE_LAYER__.variants; const own = v.followWrite.bind(v); v.followWrite = (id, name, prop) => { delete v.followWrite; own(id, name, prop, "never"); v.follow.until = Date.now() + 500; }; return true;`);
      await choose("variant", "with-icons");
      await act("variant-apply");
      const missing = await seen(report, (r) => r.canvas === "not-shown", "the report");
      assert.notEqual(read(DIALOG), before);
      await act("variant-undo");
      await waitFor(() => read(DIALOG) === before, { label: "the file restored" });
      await seen(report, (r) => r.state === "undone" && r.canvas === "shown", "the undo's report");
      await act("variant-report-dismiss");
      return missing.text.slice(0, 90);
    });

    await check("V12 a React without the development data is said to be unsupported; the rest keeps working", async () => {
      await inPreview(page, `for (const r of w.__CODE_LAYER_REACT__.renderers.values()) r.overrideProps = undefined; return true;`);
      await select(CTA);
      await seen(section, (s) => s.state === "unsupported", "the note");
      assert.ok(await inManager(`return document.querySelectorAll("[data-code-layer-section]").length > 1 || !!document.querySelector("[data-code-layer-row]");`));
    });

    await check("V13 every source file has its first bytes; the page raised no error", async () => {
      assert.deepEqual(sourceHashes(), original);
      assert.deepEqual(errors, []);
    });
  } finally {
    await chrome.close();
    for (const [file, bytes] of kept) if (!fs.readFileSync(full(file)).equals(bytes)) fs.writeFileSync(full(file), bytes);
  }
  const failed = results.filter((ok) => !ok).length;
  process.stdout.write(`\n${results.length - failed} passed, ${failed} failed\n`);
  process.exitCode = failed ? 1 : 0;
}

await main();
