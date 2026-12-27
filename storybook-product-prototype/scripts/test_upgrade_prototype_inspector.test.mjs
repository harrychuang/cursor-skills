// install_prototype_inspector.mjs --upgrade: one command that installs the
// viewer, updates it when the project left it as shipped, and asks first when
// the project changed it. Also the all-or-nothing color bridge.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { hashShipped, normalizeShipped, shippedInspectorHashes } from "./shipped_inspector_files.mjs";

const scripts = path.dirname(fileURLToPath(import.meta.url));
const installer = path.join(scripts, "install_prototype_inspector.mjs");
const assets = path.join(scripts, "..", "assets", "prototype-inspector");
const bundled = (name) => fs.readFileSync(path.join(assets, name), "utf8");
const version = /flowCanvasVersion = "([^"]+)"/.exec(bundled("flow-canvas.js"))[1];
const colorNames = [...new Set([...bundled("prototype-inspector.css").matchAll(/var\(--sbt-([\w-]*-(?:color|shadow)-[\w-]+)/g)].map((match) => match[1]))];

const root = fs.mkdtempSync(path.join(os.tmpdir(), "inspector-upgrade-"));
after(() => fs.rmSync(root, { recursive: true, force: true }));

function project(tokens = "") {
  const dir = fs.mkdtempSync(path.join(root, "p-"));
  fs.mkdirSync(path.join(dir, ".storybook"));
  fs.writeFileSync(path.join(dir, ".storybook", "main.ts"), 'export default {\n  addons: [],\n  framework: { name: "@storybook/react-vite", options: {} },\n};\n');
  if (tokens) fs.writeFileSync(path.join(dir, "tokens.css"), `:root {\n${tokens}}\n`);
  return dir;
}
const upgrade = (dir, ...args) => spawnSync(process.execPath, [installer, "--project-root", dir, "--upgrade", ...args], { encoding: "utf8" });
const inspector = (dir, name) => path.join(dir, ".storybook", "prototype-inspector", name);
const read = (dir, name) => fs.readFileSync(inspector(dir, name), "utf8");
const append = (dir, name, text) => fs.appendFileSync(inspector(dir, name), text);
const tree = (dir) => Object.fromEntries(fs.readdirSync(dir, { recursive: true }).map(String).sort().filter((file) => fs.statSync(path.join(dir, file)).isFile()).map((file) => [file, fs.readFileSync(path.join(dir, file), "utf8")]));
const firstLine = (result) => result.stdout.split("\n")[0];

// An install from before the UI Flow had its own files.
function olderInstall({ edited }) {
  const dir = project("  --acme-sys-color-surface: #fff;\n");
  assert.equal(upgrade(dir).status, 0);
  for (const name of fs.readdirSync(assets).filter((file) => file.startsWith("flow-"))) fs.rmSync(inspector(dir, name));
  fs.writeFileSync(inspector(dir, "preview.js"), `export const embedded = true;${edited ? " // project change" : ""}\n`);
  return dir;
}

test("every bundled file is in the list of shipped versions", () => {
  for (const name of fs.readdirSync(assets)) {
    assert.ok(shippedInspectorHashes[name]?.includes(hashShipped(bundled(name))), `add ${hashShipped(bundled(name))} for ${name} to shipped_inspector_files.mjs`);
  }
});

test("a token prefix, line endings, and blank lines at the end are not project changes", () => {
  assert.equal(normalizeShipped("a: var(--acme-sys-x, 1);\r\n\n"), normalizeShipped("a: var(--sbt-sys-x, 1);\n"));
  assert.notEqual(normalizeShipped("a: var(--pi-sys-x);"), normalizeShipped("a: var(--sbt-sys-x);"));
});

test("nothing installed: installs, then says current, and a dry run writes nothing", () => {
  const dir = project();
  const before = tree(dir);
  assert.match(firstLine(upgrade(dir, "--dry-run")), /^UI Flow viewer: would install \(not installed -> /);
  assert.deepEqual(tree(dir), before);
  assert.match(firstLine(upgrade(dir)), /^UI Flow viewer: installed /);
  assert.equal(read(dir, "prototype-inspector.css"), bundled("prototype-inspector.css"));
  const installed = tree(dir);
  assert.equal(firstLine(upgrade(dir)), `UI Flow viewer: current (${version})`);
  assert.deepEqual(tree(dir), installed);
});

test("colors: a project that defines only some keeps the whole built-in palette", () => {
  const dir = project("  --acme-sys-color-surface: #fff;\n  --acme-sys-color-primary: #111;\n  --acme-sys-spacing-md: 12px;\n");
  assert.match(upgrade(dir).stdout, /onto the --acme-\* prefix, except the colors: the project defines 2 of the \d+ base colors/);
  const css = read(dir, "prototype-inspector.css");
  assert.doesNotMatch(css, /var\(--acme-(?:sys|ref)-(?:color|shadow)-/);
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /var\(--sbt-(?:sys|ref)-(?:color|shadow)-/);
  assert.match(css, /var\(--acme-sys-spacing-md, 12px\)/);
  assert.match(firstLine(upgrade(dir)), /current/);
});

test("colors: a project that defines every one gets them all", () => {
  const dir = project(colorNames.map((name) => `  --acme-${name}: red;\n`).join(""));
  upgrade(dir);
  assert.doesNotMatch(read(dir, "prototype-inspector.css").replace(/\/\*[\s\S]*?\*\//g, ""), /var\(--sbt-/);
});

test("colors: missing accents do not unbind the rest", () => {
  const base = colorNames.filter((name) => !/^(?:ref-color-|sys-color-annotation-)/.test(name));
  assert.ok(base.length < colorNames.length);
  const dir = project(base.map((name) => `  --acme-${name}: red;\n`).join(""));
  upgrade(dir);
  assert.match(read(dir, "prototype-inspector.css"), /var\(--acme-sys-color-surface, /);
});

test("colors: the default prefix follows the same rule", () => {
  const partial = project("  --sbt-sys-color-surface: #fff;\n");
  assert.match(upgrade(partial).stdout, /except the colors: the project defines 1 of the /);
  assert.match(read(partial, "prototype-inspector.css"), /var\(--pi-unbound-sys-color-surface, /);
  assert.match(firstLine(upgrade(partial)), /current/);
  const whole = project(colorNames.map((name) => `  --sbt-${name}: red;\n`).join(""));
  upgrade(whole);
  assert.equal(read(whole, "prototype-inspector.css"), bundled("prototype-inspector.css"));
});

test("the --token-prefix install follows the same color rule", () => {
  const dir = project("  --acme-sys-color-surface: #fff;\n");
  const result = spawnSync(process.execPath, [installer, "--project-root", dir, "--token-prefix", "acme"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(read(dir, "prototype-inspector.css"), /var\(--acme-sys-color-/);
});

test("an install with a partly bridged palette is repaired without asking", () => {
  const dir = project("  --acme-sys-color-surface: #fff;\n");
  upgrade(dir);
  fs.writeFileSync(inspector(dir, "prototype-inspector.css"), bundled("prototype-inspector.css").replace(/var\(--sbt-/g, "var(--acme-"));
  assert.equal(firstLine(upgrade(dir)), `UI Flow viewer: updated (${version}, files refreshed)`);
  assert.doesNotMatch(read(dir, "prototype-inspector.css"), /var\(--acme-sys-color-/);
});

test("an example prefix inside a comment is not taken for the project's", () => {
  const dir = project();
  upgrade(dir);
  assert.match(bundled("prototype-inspector.css"), /\/\*[\s\S]*var\(--md-sys[\s\S]*?\*\//);
  assert.match(firstLine(upgrade(dir)), /current/);
});

test("an older viewer the project changed: nothing is written until the person agrees, and the change is kept", () => {
  const dir = olderInstall({ edited: true });
  const before = tree(dir);
  const asked = upgrade(dir);
  assert.equal(asked.status, 3);
  assert.equal(firstLine(asked), `UI Flow viewer: needs approval (older than 2026-12-23 -> ${version})`);
  assert.match(asked.stdout, /^ {2}\.storybook\/prototype-inspector\/preview\.js$/m);
  assert.deepEqual(tree(dir), before);

  const agreed = upgrade(dir, "--replace-customized");
  assert.equal(agreed.status, 0, agreed.stderr);
  assert.equal(read(dir, "preview.js"), bundled("preview.js"));
  assert.match(fs.readFileSync(path.join(dir, ".storybook/prototype-inspector-backup/.storybook/prototype-inspector/preview.js"), "utf8"), /project change/);
  assert.match(firstLine(upgrade(dir)), /current/);
});

test("a change that git already holds needs no copy", () => {
  const dir = olderInstall({ edited: true });
  const git = (...args) => spawnSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args]);
  git("init", "-q"); git("add", "-A"); git("commit", "-qm", "base");
  assert.match(upgrade(dir, "--replace-customized").stdout, /in the project's git history/);
  assert.ok(!fs.existsSync(path.join(dir, ".storybook/prototype-inspector-backup")));
});

test("an older viewer as shipped is replaced without asking", () => {
  const dir = project();
  upgrade(dir);
  const fixture = path.join(scripts, "test_install_prototype_inspector.helper-v1.fixture.txt");
  fs.copyFileSync(fixture, path.join(dir, "src/pages/prototypes/prototypeFlowLayout.ts"));
  for (const name of fs.readdirSync(assets).filter((file) => file.startsWith("flow-"))) fs.rmSync(inspector(dir, name));
  const result = upgrade(dir);
  assert.equal(result.status, 0, result.stdout);
  assert.match(firstLine(result), /updated \(older than 2026-12-23 -> /);
  assert.match(firstLine(upgrade(dir)), /current/);
});

test("project changes outside the UI Flow stay while the UI Flow is updated", () => {
  const dir = project();
  upgrade(dir);
  append(dir, "manager.js", "\n// project change\n");
  assert.match(firstLine(upgrade(dir)), /current .*own changes/);
  fs.rmSync(inspector(dir, "flow-canvas.css"));
  const result = upgrade(dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(firstLine(result), /updated the UI Flow only/);
  assert.match(read(dir, "manager.js"), /project change/);
  assert.equal(read(dir, "flow-canvas.css"), bundled("flow-canvas.css"));
});

test("a changed UI Flow file or an edited older helper asks first", () => {
  const dir = project();
  upgrade(dir);
  append(dir, "flow-canvas.js", "\n// project change\n");
  assert.equal(upgrade(dir).status, 3);
  const other = project();
  upgrade(other);
  const helper = path.join(other, "src/pages/prototypes/prototypeFlowLayout.ts");
  fs.writeFileSync(helper, "export const mine = 1;\n");
  assert.equal(upgrade(other).status, 3);
  assert.equal(fs.readFileSync(helper, "utf8"), "export const mine = 1;\n");
});

test("flags that contradict --upgrade are refused", () => {
  const dir = project();
  for (const flag of ["--force", "--ui-flow-only", "--strip-flow-css"]) assert.equal(upgrade(dir, flag).status, 1, flag);
  assert.equal(spawnSync(process.execPath, [installer, "--project-root", dir, "--replace-customized"]).status, 1);
});
