// Component variants over the dev API: the binding, where a prop is written, what an apply changes, its undo.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { addon, makeWorkspace } from "./helpers.mjs";
import { DIALOG, startVariants, variantConfig } from "./variant_fixture.mjs";

const { resolveConfig } = await addon("server/config.mjs");
const { createBuilds, locator } = await addon("server/plugin.mjs");

const dialog = "/src/components/dialog/Dialog.tsx";
const stories = "/src/components/button/Button.stories.tsx";
const storyFile = "./src/components/button/Button.stories.tsx";
const hash = (text) => crypto.createHash("sha256").update(text).digest("hex");

/** A request about the element whose line in the dialog holds `needle`. */
const inDialog = (api, needle, values, component = "Button") => ({ storyId: "components-dialog--open", storyFile: null, candidates: [{ component, frame: api.frame(dialog, needle), values }] });
const inStory = (story, values, frame = null) => ({ storyId: `components-button--${story}`, storyFile, candidates: [{ component: "Button", frame, values }] });
const propOf = (result, name) => result.json.props.find((p) => p.name === name);

async function withApi(run, options) {
  const api = await startVariants(options);
  try {
    await run(api);
  } finally {
    await api.close();
  }
}

/** Inspect, apply one choice, and return the file's text before and after. */
async function change(api, request, prop, to, file) {
  const seen = await api.post("/variants/inspect", request);
  assert.equal(seen.status, 200, JSON.stringify(seen.json));
  const before = api.read(file);
  const result = await api.post("/variants/apply", { ...request, prop, to, fileHash: seen.json.fileHash });
  return { seen, result, before, after: api.read(file) };
}

// ---- the binding -----------------------------------------------------------------------

// spectra-scenario: code-layer-component-variants / Binding without the setting
test("without components.variants there are no variant routes and the index says so", async () => {
  await withApi(
    async (api) => {
      const request = inDialog(api, 'variant="plus"', { variant: "plus" }, "QuantityButton");
      assert.equal((await api.post("/variants/inspect", request)).status, 404);
      assert.equal((await api.post("/variants/apply", request)).status, 404);
      assert.equal(api.config.components.variants, undefined);
      const index = await (await fetch(`${api.base}/index`)).json();
      assert.equal(index.components.variants, false);
    },
    { config: {} },
  );
});

// spectra-scenario: code-layer-component-variants / Binding without tokens
test("the setting needs tokens and 1 to 20 patterns inside the project", async () => {
  const { raw, projectRoot } = await makeWorkspace({ config: variantConfig() });
  const refused = (change, pattern) => assert.throws(() => resolveConfig({ ...raw, ...change }, { projectRoot }), pattern);
  refused({ tokens: undefined, scene: {} }, /config\.components\.variants needs tokens/);
  const variants = (value) => ({ components: { ...raw.components, variants: value } });
  refused(variants({ files: [] }), /config\.components\.variants\.files must list 1 to 20/);
  refused(variants({ files: Array(21).fill("src/*.tsx") }), /1 to 20/);
  refused(variants({ files: ["../other/*.tsx"] }), /relative to the project root/);
  refused(variants({ files: ["src/*.tsx"], extra: 1 }), /extra/);
  refused(variants({}), /files/);
  assert.deepEqual(resolveConfig({ ...raw, ...variants({ files: ["src/*.tsx"] }) }, { projectRoot }).components.variants, { files: ["src/*.tsx"] });
});

// ---- finding the place -----------------------------------------------------------------

// spectra-scenario: code-layer-component-variants / Several uses in one file
test("the selected one of two uses in a file is found, with its choices and what each would change", async () => {
  await withApi(async (api) => {
    const { status, json } = await api.post("/variants/inspect", inDialog(api, '<QuantityButton variant="plus"', { variant: "plus" }, "QuantityButton"));
    assert.equal(status, 200);
    assert.equal(json.component, "QuantityButton");
    assert.equal(json.fileHash, hash(DIALOG));
    const [variant] = json.props;
    assert.deepEqual(variant, {
      name: "variant",
      kind: "options",
      options: ["minus", "plus"],
      defaultValue: null,
      value: "plus",
      blocked: null,
      place: { file: "sb/src/components/dialog/Dialog.tsx", line: 8, kind: "jsx" },
      changes: [{ to: "minus", before: '<QuantityButton variant="plus" />', after: '<QuantityButton variant="minus" />' }],
    });
  });
});

// spectra-scenario: code-layer-component-variants / Place does not match
test("another component, another value, a wrong line and an unknown module are refused, never guessed", async () => {
  await withApi(async (api) => {
    const right = inDialog(api, 'variant="plus"', { variant: "plus" }, "QuantityButton");
    const wrong = async (candidate) => api.post("/variants/inspect", { ...right, candidates: [{ ...right.candidates[0], ...candidate }] });
    const named = await wrong({ component: "Button" });
    assert.deepEqual([named.status, named.json.error?.code], [422, "variant-not-found"]);
    const line = await wrong({ frame: { url: dialog, line: 1, column: 1 } });
    assert.deepEqual([line.status, line.json.error?.code], [422, "variant-not-found"]);
    const valued = await wrong({ values: { variant: "minus" } });
    assert.equal(propOf(valued, "variant").blocked, "variant-not-found");
    const applied = await api.post("/variants/apply", { ...right, candidates: [{ ...right.candidates[0], values: { variant: "minus" } }], prop: "variant", to: "plus", fileHash: hash(DIALOG) });
    assert.deepEqual([applied.status, applied.json.error?.code], [422, "variant-not-found"]);
    const unknown = await wrong({ frame: { url: "/src/gone.tsx", line: 1, column: 1 } });
    assert.deepEqual([unknown.status, unknown.json.component, unknown.json.props], [200, null, []]);
    const gone = await api.post("/variants/apply", { ...right, candidates: [{ ...right.candidates[0], frame: { url: "/src/gone.tsx", line: 1, column: 1 } }], prop: "variant", to: "minus", fileHash: hash(DIALOG) });
    assert.deepEqual([gone.status, gone.json.error?.code], [422, "variant-not-found"]);
    assert.equal(api.read(dialog), DIALOG);
  });
});

test("the nearest component inside the component roots is the one offered; one outside them is passed over", async () => {
  const page = `import { Button } from "../components/button/Button";
import { Dialog } from "../components/dialog/Dialog";
export function Wrap({ open }: { open?: boolean }) { return <b>{String(open)}</b>; }
export const Page = () => <Wrap open><Button label="x" /></Wrap>;
`;
  await withApi(
    async (api) => {
      const at = (needle) => api.frame("/src/pages/Page.tsx", needle);
      const wrap = { component: "Wrap", frame: { ...at("<Wrap open"), column: at("<Wrap open").column }, values: { open: true } };
      const only = await api.post("/variants/inspect", { storyId: "a--b", storyFile: null, candidates: [wrap] });
      assert.deepEqual([only.json.component, only.json.props], [null, []]);
      const line = at("<Button label=");
      const both = await api.post("/variants/inspect", { storyId: "a--b", storyFile: null, candidates: [wrap, { component: "Button", frame: line, values: {} }] });
      assert.deepEqual([both.json.component, both.json.candidate], ["Button", 1]);
    },
    { files: { "sb/src/pages/Page.tsx": page } },
  );
});

// spectra-scenario: code-layer-component-variants / Value from an expression
// spectra-scenario: code-layer-component-variants / Value from a spread
test("a value the code decides, one a spread can decide, and a file outside the setting are listed with the reason", async () => {
  await withApi(async (api) => {
    const minus = await api.post("/variants/inspect", inDialog(api, 'variant="minus"', { variant: "minus", disabled: true }, "QuantityButton"));
    assert.deepEqual([propOf(minus, "disabled").blocked, propOf(minus, "disabled").value, propOf(minus, "disabled").changes], ["value-expression", true, []]);
    assert.equal(propOf(minus, "variant").blocked, null);
    const after = await api.post("/variants/inspect", inDialog(api, 'label="Spread"', { variant: "text-only" }));
    assert.equal(propOf(after, "variant").blocked, "value-spread");
    const unset = await api.post("/variants/inspect", inDialog(api, 'label="Maybe"', {}));
    assert.deepEqual(unset.json.props.map((p) => p.blocked), Array(4).fill("value-spread"));
    const refused = await api.post("/variants/apply", { ...inDialog(api, 'label="Maybe"', {}), prop: "variant", to: "text-only", fileHash: hash(DIALOG) });
    assert.deepEqual([refused.status, refused.json.error.code], [422, "variant-target-invalid"]);
  });
  await withApi(
    async (api) => {
      const outside = await api.post("/variants/inspect", inDialog(api, 'label="Add"', { variant: "text-only" }));
      assert.deepEqual([propOf(outside, "variant").blocked, propOf(outside, "variant").place.line], ["outside-files", 9]);
    },
    { config: { components: { roots: ["src/components"], classPrefixes: ["t-"], variants: { files: ["src/pages/*.tsx"] } } } },
  );
});

// ---- writing ---------------------------------------------------------------------------

// spectra-scenario: code-layer-component-variants / Apply a JSX value / source forms
// spectra-scenario: code-layer-component-variants / Undo
test("each way a value is written changes that value only, and undo gives the same bytes back", async () => {
  const cases = [
    ['label="Add"', { variant: "text-only" }, "variant", "with-icons", '<Button label="Add" variant="with-icons" />'],
    ['label="Braces"', { variant: "text-only" }, "variant", "with-icons", "<Button label=\"Braces\" variant={'with-icons'} />"],
    ['label="Bare"', {}, "variant", "text-only", '<Button label="Bare" variant="text-only" />'],
    ['label="Bare"', {}, "disabled", true, '<Button label="Bare" disabled />'],
    ['label="Off"', { disabled: true }, "disabled", false, '<Button label="Off" disabled={false} />'],
    ['label="On"', { disabled: false }, "disabled", true, '<Button label="On" disabled />'],
  ];
  await withApi(async (api) => {
    for (const [needle, values, prop, to, line] of cases) {
      const { seen, result, before, after } = await change(api, inDialog(api, needle, values), prop, to, dialog);
      assert.equal(result.status, 200, JSON.stringify(result.json));
      const was = before.split("\n");
      const changed = after.split("\n").flatMap((text, i) => (text === was[i] ? [] : [text.trim()]));
      assert.deepEqual([changed, after.split("\n").length], [[line], was.length]);
      // What was shown before applying is what was written.
      assert.equal(propOf(seen, prop).changes.find((c) => c.to === to).after, line);
      assert.deepEqual([result.json.after, result.json.line], [line, was.findIndex((text) => text.includes(needle)) + 1]);
      const state = api.app.stateExtras().undoStack.at(-1);
      assert.deepEqual([state.source, state.variant], ["variant", { component: "Button", prop, from: values[prop] ?? null, to }]);
      const undone = await api.post("/undo", { applyId: result.json.applyId });
      assert.equal(undone.status, 200, JSON.stringify(undone.json));
      assert.equal(api.read(dialog), before);
    }
  });
});

test("an attribute is added on its own line where the element is written that way", async () => {
  await withApi(async (api) => {
    const frame = { url: dialog, line: DIALOG.split("\n").findIndex((l) => l.trim() === "<Button") + 1, column: 7 };
    const request = { storyId: "a--b", storyFile: null, candidates: [{ component: "Button", frame, values: { loading: true } }] };
    const { after } = await change(api, request, "variant", "text-only", dialog);
    assert.equal(after, DIALOG.replace("        loading\n", '        loading\n        variant="text-only"\n'));
  });
});

// spectra-scenario: code-layer-component-variants / File changed after inspection
// spectra-scenario: code-layer-component-variants / Value outside the type
// spectra-scenario: code-layer-component-variants / AI run in progress
test("a changed file, a value outside the type, no change at all and a running AI request write nothing", async () => {
  await withApi(async (api) => {
    const request = inDialog(api, 'label="Add"', { variant: "text-only" });
    const body = { ...request, prop: "variant", to: "with-icons", fileHash: hash(DIALOG) };
    const code = async (extra) => (await api.post("/variants/apply", { ...body, ...extra })).json.error?.code;
    assert.equal(await code({ to: "outlined" }), "variant-target-invalid");
    assert.equal(await code({ to: true }), "variant-target-invalid");
    assert.equal(await code({ prop: "label", to: "x" }), "variant-target-invalid");
    assert.equal(await code({ to: "text-only" }), "no-op");
    assert.equal(await code({ fileHash: "0".repeat(64) }), "stale-file");
    assert.equal(await code({ fileHash: "x" }), "schema-invalid");
    assert.equal(await code({ extra: 1 }), "schema-invalid");
    await api.app.engine.lockForAgent("run-1");
    assert.equal(await code({}), "agent-run-active");
    api.app.engine.unlockAgent("run-1");
    assert.equal(api.read(dialog), DIALOG);

    // Edited on disk while the canvas still runs what was there: the place is out of date, whatever is asked.
    fs.writeFileSync(`${api.projectRoot}${dialog}`, `// a line\n${DIALOG}`);
    assert.equal(await code({}), "stale-file");
    const seen = await api.post("/variants/inspect", request);
    assert.deepEqual([seen.status, seen.json.error.code], [409, "variant-place-outdated"]);
    assert.equal(api.read(dialog), `// a line\n${DIALOG}`);
  });
});

test("a result that parses worse is refused", async () => {
  const { loadTypeScript } = await addon("server/scene-swap.mjs");
  const { createVariants } = await addon("server/component-variants.mjs");
  await withApi(async (api) => {
    const ts = loadTypeScript(api.projectRoot);
    // The parser reports an error for the text the change would give.
    const picky = new Proxy(ts, {
      get: (target, key) =>
        key === "createSourceFile"
          ? (file, text, ...rest) => {
              const source = target.createSourceFile(file, text, ...rest);
              if (text.includes('label="Add" variant="with-icons"')) source.parseDiagnostics = [{}];
              return source;
            }
          : target[key],
    });
    const variants = createVariants({ config: api.config, ts: picky, graph: api.app.graph });
    const request = inDialog(api, 'label="Add"', { variant: "text-only" });
    await assert.rejects(variants.plan({ ...request, prop: "variant", to: "with-icons", fileHash: hash(DIALOG) }), { code: "variant-syntax" });
  });
});

test("without the project's typescript the reason is given", async () => {
  const { createVariants } = await addon("server/component-variants.mjs");
  await withApi(async (api) => {
    const variants = createVariants({ config: api.config, ts: null, graph: api.app.graph });
    await assert.rejects(variants.inspect(inDialog(api, 'label="Add"', {})), { code: "variant-needs-typescript" });
  });
});

// ---- a story's args --------------------------------------------------------------------

// spectra-scenario: code-layer-component-variants / Story rendered from arguments
// spectra-scenario: code-layer-component-variants / Story inherits the value from meta
test("a story's own value is replaced; one that comes from the meta, or no args at all, is added to that story only", async () => {
  await withApi(async (api) => {
    const own = await change(api, inStory("text-only", { variant: "text-only" }), "variant", "with-icons", stories);
    assert.deepEqual(propOf(own.seen, "variant").place, { file: "sb/src/components/button/Button.stories.tsx", line: 18, kind: "story-args" });
    assert.equal(own.after, own.before.replace('"text-only", // the quiet one', '"with-icons", // the quiet one'));
    await api.post("/undo", { applyId: own.result.json.applyId });

    // The canvas renders the file's current text again (hot reload), as it would after an undo.
    const inherited = await change(api, inStory("with-icons", { variant: "with-icons" }), "variant", "text-only", stories);
    assert.equal(inherited.after, inherited.before.replace('args: { label: "Icons" },', 'args: { label: "Icons", variant: "text-only" },'));
    await api.post("/undo", { applyId: inherited.result.json.applyId });

    const bare = await change(api, inStory("bare", { variant: "with-icons" }), "variant", "text-only", stories);
    assert.equal(bare.after, bare.before.replace("Bare: Story = {}", 'Bare: Story = { args: { variant: "text-only" } }'));
    await api.post("/undo", { applyId: bare.result.json.applyId });

    const added = await change(api, inStory("text-only", { variant: "text-only" }), "disabled", true, stories);
    assert.equal(added.after, added.before.replace('// the quiet one\n', "// the quiet one\n    disabled: true,\n"));
    assert.match(added.after, /args: \{ label: "Add", variant: "with-icons" \},\n\};\nexport default meta/);
  });
});

test("inside a story's own render, its spread arguments lead to args and an attribute after them to itself", async () => {
  await withApi(async (api) => {
    const spread = await change(api, inStory("rendered", { variant: "with-icons" }, api.frame(stories, "<Button {...args} />")), "variant", "text-only", stories);
    assert.equal(propOf(spread.seen, "variant").place.kind, "story-args");
    assert.equal(spread.after, spread.before.replace('args: { label: "Framed" }', 'args: { label: "Framed", variant: "text-only" }'));
    await api.post("/undo", { applyId: spread.result.json.applyId });
    const own = await change(api, inStory("rendered", { variant: "text-only" }, api.frame(stories, '<Button {...args} variant="text-only"')), "variant", "with-icons", stories);
    assert.equal(propOf(own.seen, "variant").place.kind, "jsx");
    assert.equal(own.after, own.before.replace('{...args} variant="text-only"', '{...args} variant="with-icons"'));
  });
});

test("a value a story computes, one that is not on screen, and a story that is not in the file are not changed", async () => {
  await withApi(async (api) => {
    const computed = await api.post("/variants/inspect", inStory("computed", { variant: "text-only" }));
    assert.equal(propOf(computed, "variant").blocked, "value-expression");
    const other = await api.post("/variants/inspect", inStory("text-only", { variant: "with-icons" }));
    assert.equal(propOf(other, "variant").blocked, "variant-not-found");
    const missing = await api.post("/variants/inspect", inStory("nowhere", { variant: "with-icons" }));
    assert.equal(propOf(missing, "variant").blocked, "variant-not-found");
  });
});

test("stories written with meta.story()", async () => {
  const factory = "/src/components/button/Factory.stories.tsx";
  await withApi(async (api) => {
    const ask = (story, values) => ({ storyId: `x--${story}`, storyFile: `.${factory}`, candidates: [{ component: "Button", frame: null, values }] });
    const plain = await change(api, ask("plain", {}), "variant", "text-only", factory);
    assert.equal(plain.after, plain.before.replace("meta.story();", 'meta.story({ args: { variant: "text-only" } });'));
    await api.post("/undo", { applyId: plain.result.json.applyId });
    const dense = await change(api, ask("dense", { variant: "text-only" }), "variant", "with-icons", factory);
    assert.equal(dense.after, dense.before.replace("variant: 'text-only'", "variant: 'with-icons'"));
  });
});

// ---- positions in running modules -------------------------------------------------------

test("a position is mapped through the running module's source map; one from an older build is out of date", async () => {
  // Generated line 2, column 4 (0-based) comes from source line 3, column 6.
  const module = { file: "/p/src/A.tsx", lastHMRTimestamp: 0, transformResult: { map: { version: 3, sources: ["A.tsx"], sourcesContent: ["text"], names: [], mappings: ";IAEM" } } };
  const seen = [];
  const server = { config: { base: "/" }, environments: { client: { moduleGraph: { getModuleByUrl: async (url) => (seen.push(url), url === "/src/A.tsx" ? module : undefined) } } } };
  const locate = locator(server);
  assert.deepEqual(await locate({ url: "http://localhost:6006/src/A.tsx", line: 2, column: 9 }), { file: "/p/src/A.tsx", line: 3, column: 6, source: "text" });
  assert.equal(await locate({ url: "http://localhost:6006/src/B.tsx", line: 2, column: 9 }), null);
  module.lastHMRTimestamp = 42;
  assert.deepEqual(await locate({ url: "/src/A.tsx", line: 2, column: 9 }), { file: "/p/src/A.tsx", outdated: true });
  assert.equal((await locate({ url: "/src/A.tsx?t=42", line: 2, column: 9 })).line, 3);
  assert.equal(seen.at(-1), "/src/A.tsx");
});

test("two hot updates of the same text are one build; another text is not", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "code-layer-builds-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "A.tsx");
  const builds = createBuilds();
  const save = (text, timestamp) => {
    fs.writeFileSync(file, text);
    builds.record({ file, timestamp });
  };
  save("one", 100);
  save("one", 105);
  assert.equal(builds.same(file, 100, 105), true);
  // The first text of the page was never recorded: nothing says it is the same.
  assert.equal(builds.same(file, 0, 105), false);
  save("two", 110);
  assert.equal(builds.same(file, 105, 110), false);
  const module = { file, lastHMRTimestamp: 105, transformResult: { map: { version: 3, sources: ["A.tsx"], sourcesContent: ["one"], names: [], mappings: ";IAEM" } } };
  const locate = locator({ config: { base: "/" }, moduleGraph: { getModuleByUrl: async () => module } }, builds);
  assert.equal((await locate({ url: "/src/A.tsx?t=100", line: 2, column: 9 })).line, 3);
  module.lastHMRTimestamp = 110;
  assert.equal((await locate({ url: "/src/A.tsx?t=100", line: 2, column: 9 })).outdated, true);
});
