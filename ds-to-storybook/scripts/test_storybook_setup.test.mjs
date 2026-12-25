// Covers what happens before the first component: the Node check, choosing the Storybook
// release, and the config the official CLI leaves behind. npm, npx, and node are stand-ins,
// so nothing is downloaded.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { planFigmaExportWiring } from "./lib/figma_export_wiring.mjs";
import { toClassicConfig } from "./lib/storybook_config_format.mjs";
import { resolveNewestStorybook, verifiedStorybookMajors } from "./lib/storybook_version.mjs";

const scripts = path.dirname(fileURLToPath(import.meta.url));
const posixOnly = { skip: process.platform === "win32" && "shell stand-ins need a POSIX shell" };
const newestMajor = Math.max(...verifiedStorybookMajors);

const cliMain = `import { defineMain } from '@storybook/react-vite/node';

export default defineMain({
  "stories": ["../src/**/*.mdx"],
  "addons": [
    "@storybook/addon-docs"
  ],
  "framework": "@storybook/react-vite"
});`;
const cliPreview = `import { definePreview } from '@storybook/react-vite'
import addonDocs from '@storybook/addon-docs';

export default definePreview({
  addons: [addonDocs()],
  parameters: {
    controls: { matchers: { date: /Date$/i } },
  },
});`;

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sb-setup-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(root, files) {
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), content);
  }
}

function command(dir, name, body) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
}

// --- check_node.sh -----------------------------------------------------------

function checkNode(t, { current, installed = [], managers = [], project = {} }) {
  const home = tempDir(t);
  const bin = path.join(home, "bin");
  fs.mkdirSync(bin);
  if (current) command(bin, "node", `echo v${current}`);
  for (const name of managers) command(bin, name, "exit 0");
  for (const version of installed) command(path.join(home, `.nvm/versions/node/v${version}/bin`), "node", `echo v${version}`);
  write(path.join(home, "app"), { "package.json": "{}", ...project });
  const result = spawnSync("/bin/sh", [path.join(scripts, "check_node.sh"), path.join(home, "app")], {
    encoding: "utf8",
    // Only the system tools the script needs; a real node or Homebrew must not leak in.
    env: { HOME: home, PATH: `${bin}:/usr/bin:/bin` },
  });
  return { ...result, home };
}

test("check_node accepts a new enough Node and stays short", posixOnly, (t) => {
  for (const current of ["22.18.0", "26.15.1"]) {
    const result = checkNode(t, { current });
    assert.equal(result.status, 0, result.stdout);
    assert.match(result.stdout, /Node status: ok/);
    assert.doesNotMatch(result.stdout, /Install/);
  }
});

test("check_node compares versions as numbers", posixOnly, (t) => {
  for (const current of ["9.11.2", "18.17.0", "22.9.0"]) {
    assert.equal(checkNode(t, { current }).status, 3, current);
  }
});

test("check_node prefers a Node that is already installed over installing one", posixOnly, (t) => {
  const { status, stdout, home } = checkNode(t, { current: "18.17.0", installed: ["20.19.5", "22.23.3", "24.2.0"] });
  assert.equal(status, 3);
  assert.ok(stdout.includes(`export PATH="${home}/.nvm/versions/node/v24.2.0/bin:$PATH"`), stdout);
  assert.doesNotMatch(stdout, /^Install/m);
});

test("check_node offers the command of the version manager it finds", posixOnly, (t) => {
  const missing = checkNode(t, { managers: ["fnm"] });
  assert.equal(missing.status, 2);
  assert.match(missing.stdout, /Install \(ask first\): fnm install --lts/);
  assert.match(checkNode(t, { managers: ["volta"] }).stdout, /volta install node@lts/);
});

test("check_node follows a usable project pin and flags one that is too old", posixOnly, (t) => {
  assert.match(checkNode(t, { managers: ["fnm"], project: { ".nvmrc": "v24\n" } }).stdout, /fnm install 24$/m);
  const old = checkNode(t, { managers: ["fnm"], project: { ".nvmrc": "18.20.3\n" } }).stdout;
  assert.match(old, /Project pin: 18\.20\.3 \(\.nvmrc\) is too old for Storybook/);
  assert.match(old, /fnm install --lts/);
});

// --- Storybook release -------------------------------------------------------

test("the newest release is used while its major is verified", () => {
  const latest = `${newestMajor}.4.2`;
  assert.deepEqual(resolveNewestStorybook(() => latest), { version: latest, latest });
});

test("an untested new major falls back to the newest verified release", () => {
  const latest = `${newestMajor + 1}.0.0`;
  const answers = { "storybook@latest": latest, [`storybook@^${newestMajor}.0.0`]: [`${newestMajor}.9.0`, `${newestMajor}.10.1`, `${newestMajor}.2.0`] };
  assert.deepEqual(resolveNewestStorybook((spec) => answers[spec]), { version: `${newestMajor}.10.1`, latest });
});

test("no answer from npm is reported, not guessed", () => {
  assert.deepEqual(resolveNewestStorybook(() => null), { version: null, latest: null });
});

test("the template installer moves every Storybook package to the newest release", posixOnly, (t) => {
  const root = tempDir(t);
  const version = `${newestMajor}.99.0`;
  command(path.join(root, "bin"), "npm", `echo '"${version}"'`);
  const install = (target, ...flags) => spawnSync(
    process.execPath,
    [path.join(scripts, "install_storybook_template.mjs"), path.join(root, target), "--name", "Shop", "--prefix", "shop", ...flags],
    { encoding: "utf8", env: { ...process.env, PATH: `${path.join(root, "bin")}:${process.env.PATH}` } },
  );
  const packageOf = (target) => JSON.parse(fs.readFileSync(path.join(root, target, "package.json"), "utf8"));

  const newest = install("newest");
  assert.equal(newest.status, 0, newest.stderr);
  const { devDependencies } = packageOf("newest");
  for (const name of ["storybook", "@storybook/react-vite", "@storybook/addon-docs"]) assert.equal(devDependencies[name], version);
  assert.notEqual(devDependencies["@storybook/icons"], version);
  assert.equal(fs.existsSync(path.join(root, "newest/package-lock.json")), false, "the old lockfile would pin the old release");

  assert.equal(install("bundled", "--storybook", "bundled").status, 0);
  assert.notEqual(packageOf("bundled").devDependencies.storybook, version);
  assert.ok(fs.existsSync(path.join(root, "bundled/package-lock.json")));

  command(path.join(root, "bin"), "npm", "exit 1");
  const offline = install("offline");
  assert.equal(offline.status, 0, offline.stderr);
  assert.match(offline.stdout, /Could not reach npm/);
  assert.ok(fs.existsSync(path.join(root, "offline/package-lock.json")));
});

// --- Config written by the official CLI --------------------------------------

test("generated factory configs become plain objects", () => {
  const main = toClassicConfig(cliMain, { typescript: true });
  assert.match(main, /^import type \{ StorybookConfig \} from "@storybook\/react-vite";/);
  assert.match(main, /const config: StorybookConfig = \{[\s\S]+\};\n\nexport default config;\n$/);

  assert.match(main, /^ {2}addons: \[$/m, "keys are bare so other installers find them");

  const preview = toClassicConfig(cliPreview, { typescript: true });
  assert.match(preview, /^import type \{ Preview \} from "@storybook\/react-vite";/);
  assert.doesNotMatch(preview, /addonDocs|addons/);
  assert.match(preview, /date: \/Date\$\/i/);

  assert.doesNotMatch(toClassicConfig(cliMain, { typescript: false }), /import|: StorybookConfig/);
  assert.equal(toClassicConfig(main, { typescript: true }), main, "a plain config is left alone");
  assert.throws(() => toClassicConfig("const x = defineMain({});\nexport { x as default };", { typescript: true }), /does not know/);
});

test("init_storybook asks for docs only, rewrites the config, and removes only its own samples", posixOnly, (t) => {
  const root = tempDir(t);
  const app = path.join(root, "app");
  write(app, { "package.json": "{}", "stories/mine.stories.ts": "keep" });
  write(root, { "main.ts": cliMain, "preview.tsx": cliPreview });
  command(path.join(root, "bin"), "npm", `echo '"${newestMajor}.3.0"'`);
  command(path.join(root, "bin"), "npx", `echo "$@" > "${root}/args"; mkdir -p .storybook src/stories; cp "${root}/main.ts" "${root}/preview.tsx" .storybook/; touch src/stories/Button.stories.ts`);
  const init = () => spawnSync(process.execPath, [path.join(scripts, "init_storybook.mjs"), app, "--package-manager", "pnpm"], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${path.join(root, "bin")}:${process.env.PATH}` },
  });

  const first = init();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(
    fs.readFileSync(path.join(root, "args"), "utf8").trim(),
    `--yes create-storybook@${newestMajor}.3.0 --yes --no-dev --features docs --package-manager pnpm`,
  );
  assert.doesNotMatch(fs.readFileSync(path.join(app, ".storybook/main.ts"), "utf8"), /defineMain/);
  assert.equal(fs.existsSync(path.join(app, "src/stories")), false);
  assert.equal(fs.readFileSync(path.join(app, "stories/mine.stories.ts"), "utf8"), "keep");

  const second = init();
  assert.equal(second.status, 1);
  assert.match(second.stderr, /already has Storybook/);
});

test("export wiring refuses factory configs and wraps other expressions whole", (t) => {
  const wire = (main) => {
    const productRoot = tempDir(t);
    write(productRoot, { ".storybook/main.ts": main });
    return planFigmaExportWiring({ productRoot, fullReview: true }).files[2].source;
  };
  assert.throws(() => wire(cliMain), /CSF factories[\s\S]*Nothing was changed/);
  assert.match(wire("const config = {};\nexport default config;\n"), /export default withFigmaExportMain\(config\);\n$/);
  for (const expression of ["config satisfies StorybookConfig", "merge(config)"]) {
    assert.match(wire(`const config = {};\nexport default ${expression};\n`), new RegExp(`const __sbfxStorybookMain = ${expression.replace(/[()]/g, "\\$&")};\\n\\nexport default withFigmaExportMain\\(__sbfxStorybookMain\\);`));
  }
  assert.throws(() => wire("export default function config() {}\n"), /default function\/class/);
});
