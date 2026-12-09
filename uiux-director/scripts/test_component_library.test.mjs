// Tests for component-library.mjs: finding a project's component library and what it holds.
// Run with: node --test uiux-director/scripts/test_component_library.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";
import { findUsages, parseCatalog, parseStory, scanLibrary } from "./component-library.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "component-library.mjs");

const TEMPORARY = [];
after(() => {
  for (const folder of TEMPORARY) fs.rmSync(folder, { recursive: true, force: true });
});
function project(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "component-library-"));
  TEMPORARY.push(root);
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  return root;
}

const BUTTON_STORY = `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";

const meta = {
  title: "Components/Actions/Button",
  component: Button,
  args: { children: "去結帳" },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Filled: Story = {};
export const Tonal: Story = { args: { variant: "tonal" } };
`;

const CATALOG = `export type ComponentStorybookCategory = "Actions";
type ComponentCatalogSeed = {
  /** kebab-case identifier */
  id: string;
};
const componentCatalogSeed = [
  {
    id: "button",
    name: "Button",
    category: "Actions",
    compositionRole: "action",
    storyTitle: "Components/Actions/Button",
    componentPath: "src/components/button",
    purpose:
      "Primary and tonal actions, one primary per region.",
    useWhen: [
      "A region needs its main action.",
      "A secondary action sits beside it.",
    ],
    avoidWhen: ["Inline links inside a list row."],
    keywords: ["button", "action"],
  },
  {
    id: "cart-summary",
    name: "Cart Summary",
    compositionRole: "composite",
    storyTitle: "Components/Commerce/Cart Summary",
    componentPath: "src/components/cart-summary",
    purpose: "Subtotal, free-shipping gap, and the checkout button.",
    useWhen: ["The cart's bottom region."],
    dependencies: ["button"],
    keywords: ["cart", "summary"],
  },
] as const;
`;

const STORYBOOK_PROJECT = {
  "package.json": JSON.stringify({ name: "mini-shop", devDependencies: { storybook: "^8.4.0", "@storybook/react-vite": "^8.4.0" } }),
  ".storybook/main.ts": "export default { stories: ['../src/**/*.stories.tsx'] };\n",
  "src/components/button/Button.tsx": "export function Button() { return null; }\n",
  "src/components/button/Button.stories.tsx": BUTTON_STORY,
  "src/components/price-tag/PriceTag.tsx": "export function PriceTag() { return null; }\n",
  "src/storybook/componentCatalog.ts": CATALOG,
  "design-system/components/button.md": "# Button\n",
  "src/docs/Intro.mdx": "# Intro\n",
  "src/pages/cart/CartPage.tsx": 'import { Button } from "../../components/button/Button";\nexport const CartPage = () => (<div><Button>去結帳</Button><Button variant="tonal" /></div>);\n',
  "src/pages/cart/CartPage.test.tsx": 'import { Button } from "../../components/button/Button";\n<Button />;\n',
  "node_modules/some-kit/src/components/Fancy.stories.tsx": "export default { title: 'Vendor/Fancy' };\nexport const Default = {};\n",
};

test("parseStory reads the title, the component, and the story names", () => {
  assert.deepEqual(parseStory(BUTTON_STORY, "Button.stories.tsx"), {
    file: "Button.stories.tsx",
    title: "Components/Actions/Button",
    component: "Button",
    stories: ["Filled", "Tonal"],
  });
  assert.deepEqual(parseStory('<Meta title="Docs/Intro" />\n<Story name="Basic" />\n', "Intro.stories.mdx").stories, ["Basic"]);
  assert.equal(parseStory("export const Default = {};\n", "Card.stories.tsx").title, null, "an autotitled story has no title");
});

test("parseCatalog reads each entry, a purpose on its own line, and the arrays", () => {
  const entries = parseCatalog(CATALOG);
  assert.equal(entries.length, 2, "the type declaration is not an entry");
  assert.equal(entries[0].id, "button");
  assert.equal(entries[0].purpose, "Primary and tonal actions, one primary per region.");
  assert.deepEqual(entries[0].useWhen, ["A region needs its main action.", "A secondary action sits beside it."]);
  assert.deepEqual(entries[0].avoidWhen, ["Inline links inside a list row."]);
  assert.equal(entries[1].role, "composite");
  assert.deepEqual(entries[1].dependencies, ["button"]);
});

test("parseCatalog reads an entry only up to its closing brace", () => {
  const text = `const componentCatalogSeed = [
  {
    id: "example-card",
    name: "Example Card", // a comment with a brace }
    purpose: "Card with { braces } in its text.",
  },
] as const;
const toEntry = (entry) => ({
  storyTitle: \`Components/\${entry.category}/\${entry.name}\`,
});
`;
  const [entry] = parseCatalog(text);
  assert.equal(entry.purpose, "Card with { braces } in its text.");
  assert.equal(entry.storyTitle, null, "a title built later in the file is not the entry's");
});

test("scan: a Storybook project", () => {
  const root = project(STORYBOOK_PROJECT);
  const report = scanLibrary(root);
  assert.equal(report.library, "storybook");
  assert.deepEqual(report.storybook.configDirs, [".storybook"]);
  assert.equal(report.storybook.package.package, "storybook");
  assert.equal(report.stories.length, 1, "stories under node_modules are not the product's");
  assert.equal(report.storyCount, 2);
  assert.deepEqual(report.mdx, ["src/docs/Intro.mdx"]);
  assert.equal(report.catalog.file, "src/storybook/componentCatalog.ts");
  assert.deepEqual(report.specs, ["design-system/components/button.md"]);
  assert.deepEqual(report.unstoried, ["PriceTag"], "Button has a story; PriceTag does not");
  assert.match(report.fingerprint, /^[0-9a-f]{16}$/);
});

test("scan: the fingerprint follows the stories, the catalog, and the specifications, and nothing else", () => {
  const root = project(STORYBOOK_PROJECT);
  const first = scanLibrary(root).fingerprint;
  fs.writeFileSync(path.join(root, "src/pages/cart/CartPage.tsx"), "export const CartPage = () => null;\n");
  assert.equal(scanLibrary(root).fingerprint, first, "a screen changing is not the library changing");
  fs.appendFileSync(path.join(root, "src/components/button/Button.stories.tsx"), "export const Disabled: Story = {};\n");
  const second = scanLibrary(root).fingerprint;
  assert.notEqual(second, first);
  fs.appendFileSync(path.join(root, "src/storybook/componentCatalog.ts"), "\n");
  assert.notEqual(scanLibrary(root).fingerprint, second);
});

test("scan: components without Storybook, and a project without either", () => {
  const componentsOnly = scanLibrary(project({ "src/components/Card.tsx": "export const Card = () => null;\n", "src/App.tsx": "" }));
  assert.equal(componentsOnly.library, "components-only");
  assert.equal(componentsOnly.storybook, null);
  assert.deepEqual(componentsOnly.unstoried, ["Card"]);
  assert.match(componentsOnly.fingerprint, /^[0-9a-f]{16}$/);
  const none = scanLibrary(project({ "src/main.ts": "console.log(1);\n", "README.md": "# app\n" }));
  assert.equal(none.library, "none");
  assert.equal(none.fingerprint, null);
});

test("usages: the screens that render a component, stories and tests left out", () => {
  const root = project(STORYBOOK_PROJECT);
  const report = findUsages(root, "Button");
  assert.deepEqual(
    report.files.map((usage) => [usage.file, usage.renders]),
    [["src/pages/cart/CartPage.tsx", 2]],
  );
  assert.equal(report.files[0].from, "../../components/button/Button");
  assert.throws(() => findUsages(root, "not a name"), /Not a component name/);
});

test("the command line prints the scan and refuses wrong arguments", () => {
  const root = project(STORYBOOK_PROJECT);
  const scan = spawnSync(process.execPath, [SCRIPT, "scan", root], { encoding: "utf8" });
  assert.equal(scan.status, 0, scan.stderr);
  assert.match(scan.stdout, /^library: storybook$/m);
  assert.match(scan.stdout, /^ {2}Components\/Actions\/Button {2}src\/components\/button\/Button\.stories\.tsx {2}component Button {2}stories: Filled, Tonal$/m);
  assert.match(scan.stdout, /^ {4}use when: A region needs its main action\. \| A secondary action sits beside it\.$/m);
  assert.match(scan.stdout, /^fingerprint: [0-9a-f]{16}$/m);
  const json = JSON.parse(spawnSync(process.execPath, [SCRIPT, "scan", root, "--json"], { encoding: "utf8" }).stdout);
  assert.equal(json.library, "storybook");
  const usages = spawnSync(process.execPath, [SCRIPT, "usages", root, "Button"], { encoding: "utf8" });
  assert.match(usages.stdout, /^Button: used in 1 file$/m);
  const wrong = spawnSync(process.execPath, [SCRIPT, "scan"], { encoding: "utf8" });
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /^Usage:/);
  const missing = spawnSync(process.execPath, [SCRIPT, "scan", path.join(root, "nope")], { encoding: "utf8" });
  assert.equal(missing.status, 1);
});
