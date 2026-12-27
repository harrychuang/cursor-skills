import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, relative, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const skillRoot = resolve(scriptDir, "..");
const installer = join(scriptDir, "install_storybook_template.mjs");

// The template started as a copy of one product. These words name that
// product's features or link to a specific Figma file.
const productWords =
  /portfolio|broker|main-force|realtime-quote|(?<![a-z])stock-|(?<![a-z])valuation|figma\.com\/(?:design|file)\/[a-z0-9]{22}/i;
const textExtensions = new Set([
  "", ".cjs", ".css", ".html", ".js", ".json", ".map", ".md", ".mdx", ".mjs", ".svg",
  ".ts", ".tsx", ".txt", ".vue", ".yaml", ".yml",
]);
const allowedBinaryExtensions = new Set([".png", ".woff2"]);

let workspace;
let copied;
let initialized;

function listFiles(root, current = root, found = []) {
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    const absolutePath = join(current, entry.name);
    if (entry.isDirectory()) {
      listFiles(root, absolutePath, found);
    } else {
      found.push(relative(root, absolutePath));
    }
  }
  return found.sort();
}

function install(target, args) {
  const result = spawnSync(process.execPath, [installer, target, "--storybook", "bundled", ...args], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return target;
}

function declaredTokens(root, prefix) {
  const declared = new Set();
  for (const layer of ["ref", "sys", "comp"]) {
    const source = readFileSync(join(root, `tokens/tokens-${layer}.css`), "utf8");
    const pattern = new RegExp(`(--${prefix}-(?:ref|sys|comp)-[a-z0-9-]+)\\s*:`, "g");
    for (const match of source.matchAll(pattern)) {
      declared.add(match[1]);
    }
  }
  return declared;
}

function undeclaredReferences(root, prefix) {
  const declared = declaredTokens(root, prefix);
  const missing = [];
  // Any mention counts, not only var(): foundation guides list token names as
  // plain strings, and a name nobody declared renders as an empty swatch.
  const pattern = new RegExp(
    `(?<![a-z0-9-])(?:--)?(?:${prefix}|\\$\\{[A-Za-z.]*[pP]refix\\})-(ref|sys|comp)-([a-z0-9]+(?:-[a-z0-9]+)*)(?![a-z0-9-]*[*<$\\{])`,
    "g",
  );
  const roots = ["src", "tokens", ".storybook", "design-system/components"];
  for (const directory of roots) {
    for (const file of listFiles(join(root, directory))) {
      const path = join(directory, file);
      if (path.includes("/vendor/") || ![".css", ".ts", ".tsx", ".js", ".md"].includes(extname(path))) {
        continue;
      }
      const source = readFileSync(join(root, path), "utf8");
      for (const match of source.matchAll(pattern)) {
        const token = `--${prefix}-${match[1]}-${match[2]}`;
        if (!declared.has(token)) {
          missing.push(`${path}: ${token}`);
        }
      }
    }
  }
  return [...new Set(missing)];
}

before(() => {
  workspace = mkdtempSync(join(tmpdir(), "storybook-template-content-"));
  copied = install(join(workspace, "copied"), ["--copy-only"]);
  initialized = install(join(workspace, "initialized"), [
    "--name",
    "Sample Product",
    "--prefix",
    "smp",
    "--keep-example",
  ]);
});

after(() => {
  rmSync(workspace, { recursive: true, force: true });
});

describe("bundled Storybook template content", () => {
  it("installs no content from another product", () => {
    const hits = [];
    for (const path of listFiles(copied)) {
      if (productWords.test(path)) {
        hits.push(`${path}: file name`);
        continue;
      }
      if (!textExtensions.has(extname(path).toLowerCase())) {
        if (!allowedBinaryExtensions.has(extname(path).toLowerCase())) {
          hits.push(`${path}: unexpected binary file`);
        }
        continue;
      }
      const lines = readFileSync(join(copied, path), "utf8").split("\n");
      const index = lines.findIndex((line) => productWords.test(line));
      if (index >= 0) {
        hits.push(`${path}:${index + 1}: ${lines[index].match(productWords)[0]}`);
      }
    }
    assert.deepEqual(hits, []);
  });

  it("ships the example card as its only component specification", () => {
    assert.deepEqual(listFiles(join(copied, "design-system/components")), [
      "example-card.md",
    ]);
  });

  it("leaves none of its own prefix behind when a project chooses another", () => {
    const left = ["src", "tokens", "design-system"].flatMap((directory) =>
      listFiles(join(initialized, directory))
        .map((file) => join(directory, file))
        .filter((path) => /(?<![a-z0-9])sbt-/.test(readFileSync(join(initialized, path), "utf8"))),
    );
    assert.deepEqual(left, []);
  });

  it("keeps template development records out of the install", () => {
    for (const path of ["openspec", "AGENTS.md", "CLAUDE.md"]) {
      assert.equal(existsSync(join(copied, path)), false, path);
    }
  });

  it("declares every token it references, before and after the prefix changes", () => {
    assert.deepEqual(undeclaredReferences(copied, "sbt"), []);
    assert.deepEqual(undeclaredReferences(initialized, "smp"), []);
  });

  it("points every catalog entry at an existing design-system document", async () => {
    const { componentCatalogEntries } = await import(
      pathToFileURL(join(copied, "src/storybook/componentCatalog.ts")).href
    );
    const missing = componentCatalogEntries
      .filter((entry) => !existsSync(join(copied, entry.designSystemDoc)))
      .map((entry) => `${entry.id}: ${entry.designSystemDoc}`);
    assert.ok(componentCatalogEntries.length > 0);
    assert.deepEqual(missing, []);
  });

  it("mentions no design-system document that it does not ship", () => {
    const missing = [];
    for (const path of listFiles(copied)) {
      if (path.includes("vendor/") || ![".md", ".ts", ".tsx", ".mjs"].includes(extname(path))) {
        continue;
      }
      const source = readFileSync(join(copied, path), "utf8");
      for (const match of source.matchAll(/(?<![\w/.<-])((?:docs\/)?design-system\/[\w./-]+\.(?:md|json|html))/g)) {
        if (!existsSync(join(copied, match[1]))) {
          missing.push(`${path}: ${match[1]}`);
        }
      }
    }
    assert.deepEqual([...new Set(missing)], []);
  });

  it("checks tokens, the catalog, and the importer without extra command-line tools", () => {
    // PATH holds node only, so a check that shells out to rg or git fails here.
    const bin = join(workspace, "bin");
    mkdirSync(bin);
    symlinkSync(process.execPath, join(bin, "node"));
    for (const script of [
      "check-token-inheritance.mjs",
      "check-storybook-catalog.mjs",
      "check-figma-plugin.mjs",
    ]) {
      const result = spawnSync(process.execPath, [join("scripts", script)], {
        cwd: initialized,
        encoding: "utf8",
        env: { ...process.env, PATH: bin },
      });
      assert.equal(result.status, 0, `${script}\n${result.stdout}${result.stderr}`);
    }
  });

  it("fails the importer check when the manifest names a missing file", () => {
    const project = join(workspace, "missing-importer-file");
    const importer = join(project, "figma/storybook-code-to-design");
    cpSync(join(initialized, "scripts"), join(project, "scripts"), { recursive: true });
    cpSync(join(initialized, "figma/storybook-code-to-design"), importer, { recursive: true });
    const { ui } = JSON.parse(readFileSync(join(importer, "manifest.json"), "utf8"));
    rmSync(join(importer, ui));
    const result = spawnSync(process.execPath, [join(project, "scripts/check-figma-plugin.mjs")], {
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp(`missing "ui" file: ${ui.replace(".", "\\.")}`));
  });
});

describe("bundled Storybook template packaging", () => {
  it("locks the figma-export addon version that it vendors", () => {
    // A stale entry makes npm resolve the addon's dependencies again, and that
    // resolution did not finish in new projects.
    const addon = ".storybook/vendor/figma-export-addon";
    const vendored = JSON.parse(readFileSync(join(copied, addon, "package.json"), "utf8"));
    const lock = JSON.parse(readFileSync(join(copied, "package-lock.json"), "utf8"));
    const locked = lock.packages[addon];
    for (const field of ["version", "dependencies", "devDependencies", "peerDependencies"]) {
      assert.deepEqual(locked[field], vendored[field], field);
    }
  });

  it("writes the same project settings that the template itself uses", async () => {
    // Settings the initializer forgets break the type check of every new
    // project and silently turn the feature off.
    const load = async (root) =>
      (await import(pathToFileURL(join(root, ".storybook/project.config.ts")).href))
        .storybookTemplateProjectConfig;
    const shape = (value) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape(value[key])]))
        : typeof value;
    assert.deepEqual(shape(await load(initialized)), shape(await load(copied)));

    const typeOf = (root) => {
      const source = readFileSync(join(root, ".storybook/project.config.ts"), "utf8");
      return source.slice(0, source.indexOf("export const storybookTemplateProjectConfig"));
    };
    assert.equal(typeOf(initialized), typeOf(copied));
  });

  it("styles the light theme on the attribute that Storybook sets", async () => {
    for (const root of [copied, initialized]) {
      const { storybookTemplateProjectConfig: config } = await import(
        pathToFileURL(join(root, ".storybook/project.config.ts")).href
      );
      // dataset.fooBar is written to the DOM as data-foo-bar.
      const attribute = `data-${config.storybook.themeDataAttribute.replace(
        /[A-Z]/g,
        (letter) => `-${letter.toLowerCase()}`,
      )}`;
      const css = readFileSync(join(root, "src/styles/storybook.css"), "utf8");
      assert.ok(css.includes(`:root[${attribute}="light"]`), attribute);
      // Inspector modes replace the story, so a decorator would not run there.
      const preview = readFileSync(join(root, ".storybook/preview.ts"), "utf8");
      const loaders = preview.slice(preview.indexOf("  loaders: ["), preview.indexOf("  globalTypes: {"));
      assert.match(loaders, /document\.documentElement\.dataset\[\s*storybookTemplateProjectConfig\.storybook\.themeDataAttribute/);
    }
  });

  it("ships the importer that the skill bundles", () => {
    const bundled = join(skillRoot, "assets/figma-plugin-code-to-design");
    const shipped = join(copied, "figma/storybook-code-to-design");
    const different = listFiles(shipped).filter(
      (file) => !readFileSync(join(shipped, file)).equals(readFileSync(join(bundled, file))),
    );
    assert.deepEqual(different, []);
  });
});

describe("Prototype Inspector copies", () => {
  it("stay byte-identical between the template and storybook-product-prototype", () => {
    const templateCopy = join(skillRoot, "storybook-template/.storybook/prototype-inspector");
    const skillCopy = resolve(skillRoot, "../storybook-product-prototype/assets/prototype-inspector");
    assert.deepEqual(listFiles(templateCopy), listFiles(skillCopy));
    const different = listFiles(templateCopy).filter(
      (file) =>
        !readFileSync(join(templateCopy, file)).equals(readFileSync(join(skillCopy, file))),
    );
    assert.deepEqual(different, []);
  });
});
