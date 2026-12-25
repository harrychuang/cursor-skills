// What a component's props allow, read from its types (server/component-props.mjs).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { addon, makeWorkspace, testProject } from "./helpers.mjs";
import { FILES, variantConfig } from "./variant_fixture.mjs";

const { createPropsReader } = await addon("server/component-props.mjs");
const { loadTypeScript } = await addon("server/scene-swap.mjs");
const ts = loadTypeScript(testProject());

const EXTRA = `import { forwardRef, type ButtonHTMLAttributes } from "react";
export const Chip = forwardRef<ButtonHTMLAttributes & { size?: "sm" | "md" | "lg" | null; mixed?: "a" | 1; open: string | boolean; pressed?: boolean }>((props, ref) => {
  const { size = "md", pressed = true } = props;
  return <span data-size={size}>{String(pressed)}</span>;
});
export const uses = <Chip open mixed={1} />;
`;

async function reader(files = {}) {
  const made = await makeWorkspace({ files: { ...FILES, "sb/src/components/chip/Chip.tsx": EXTRA, ...files }, config: variantConfig() });
  const props = createPropsReader({ config: made.config, ts });
  const at = (file) => path.join(made.projectRoot, "src/components", file);
  /** The component a tag of that name uses in a file. */
  const read = (file, tag, roots = [at(file)]) => {
    const program = props.program(roots);
    let found = null;
    const visit = (node) => {
      if (!found && (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText() === tag) found = node.tagName;
      ts.forEachChild(node, visit);
    };
    visit(program.getSourceFile(at(file)));
    return props.component(program, found);
  };
  return { ...made, props, at, read };
}

// spectra-scenario: code-layer-component-variants / Component with options and switches / Mini Shop components
test("string choices and switches are listed with their defaults; text, numbers, nodes, functions and inherited attributes are not", async () => {
  const { read } = await reader();
  const button = read("dialog/Dialog.tsx", "Button");
  assert.equal(button.inRoots, true);
  assert.deepEqual(button.props, [
    { name: "variant", kind: "options", options: ["with-icons", "text-only"], defaultValue: "with-icons" },
    { name: "loading", kind: "boolean", defaultValue: false },
    { name: "showLeadingIcon", kind: "boolean", defaultValue: null },
    { name: "disabled", kind: "boolean", defaultValue: null },
  ]);
  // Behind memo(), and without defaults.
  assert.deepEqual(read("dialog/Dialog.tsx", "QuantityButton").props, [
    { name: "variant", kind: "options", options: ["minus", "plus"], defaultValue: null },
    { name: "disabled", kind: "boolean", defaultValue: null },
  ]);
});

test("forwardRef, defaults destructured in the body, null in a choice; mixed kinds are left out", async () => {
  const { read } = await reader();
  const chip = read("chip/Chip.tsx", "Chip");
  assert.deepEqual(chip.props, [
    { name: "size", kind: "options", options: ["sm", "md", "lg"], defaultValue: "md" },
    { name: "pressed", kind: "boolean", defaultValue: true },
    { name: "disabled", kind: "boolean", defaultValue: null },
  ]);
});

test("the types are read again only when a file they come from changed", async () => {
  const { props, read, at } = await reader();
  read("dialog/Dialog.tsx", "Button");
  read("dialog/Dialog.tsx", "QuantityButton");
  assert.equal(props.builds, 1);
  const file = at("button/Button.tsx");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace('"text-only";', '"text-only" | "outlined";'));
  assert.deepEqual(read("dialog/Dialog.tsx", "Button").props[0].options, ["with-icons", "text-only", "outlined"]);
  assert.equal(props.builds, 2);
});

test("a tsconfig that only lists references gives the options of the one with JSX; no tsconfig works too", async () => {
  const app = FILES["sb/tsconfig.json"];
  for (const files of [{ "sb/tsconfig.json": '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }\n', "sb/tsconfig.app.json": app }, { "sb/tsconfig.json": null }]) {
    const { read } = await reader(files);
    assert.deepEqual(read("dialog/Dialog.tsx", "Button").props.map((p) => p.name), ["variant", "loading", "showLeadingIcon", "disabled"]);
  }
});
