#!/usr/bin/env node
// Finds a project's component library and what it holds, for uiux-director's component guide
// (references/component-library.md). Only Node built-ins, no network; it writes nothing.
//
//   node component-library.mjs scan <project-root> [--json]
//   node component-library.mjs usages <project-root> <ComponentName> [--json]
//
// scan     the Storybook configuration and version, every story file (title, component, story
//          names), MDX docs, a component catalog (componentCatalog.ts), component specification
//          documents (design-system/components/*.md), component sources without a story, and a
//          fingerprint that changes when a story file, the catalog, or a specification changes.
// usages   the source files that import or render a component, with how often, stories and
//          tests left out: where the product composes it.
//
// Exit codes: 0 done, 1 wrong arguments or a project root that does not exist.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

// Folders that never hold the product's own components.
const SKIP_DIRS = new Set([
  "node_modules", ".git", ".hg", ".svn", "dist", "build", "out", "coverage", "storybook-static",
  ".next", ".nuxt", ".svelte-kit", ".turbo", ".cache", ".vercel", ".expo", "Pods", "DerivedData",
  "vendor", "tmp", "product-design",
]);
// Stop walking after this many files: a scan reads a product, not a disk.
export const FILE_LIMIT = 30000;
const STORY_FILE = /\.stories\.(?:[cm]?[jt]sx?|mdx|svelte|vue)$/;
const MDX_FILE = /\.mdx$/;
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|vue|svelte)$/;
const COMPONENT_FILE = /^[A-Z][A-Za-z0-9]*\.(?:tsx|jsx|vue|svelte)$/;
const TEST_FILE = /\.(?:test|spec|stories)\.[^.]+$|\.d\.ts$/;
const CATALOG_FILE = /^componentCatalog\.(?:[cm]?[jt]sx?)$/;
const COMPONENT_DIR = /(^|\/)(components?|ui)(\/|$)/i;

class UsageError extends Error {}

const toPosix = (relative) => relative.split(path.sep).join("/");
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");

// Every file under root, relative and in forward slashes, skipping SKIP_DIRS and hidden folders
// other than .storybook.
export function walk(root) {
  const files = [];
  const configDirs = [];
  let truncated = false;
  const visit = (dir) => {
    if (truncated) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === ".storybook") {
          configDirs.push(toPosix(path.relative(root, full)));
          continue;
        }
        if (SKIP_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
        visit(full);
      } else if (entry.isFile()) {
        if (files.length >= FILE_LIMIT) {
          truncated = true;
          return;
        }
        files.push(toPosix(path.relative(root, full)));
      }
    }
  };
  visit(root);
  return { files, configDirs, truncated };
}

function readText(root, relative) {
  try {
    return fs.readFileSync(path.join(root, relative), "utf8");
  } catch {
    return null;
  }
}

// ---------- Story files ----------

const quoted = String.raw`(["'\x60])((?:\\.|(?!\1).)*)\1`;

export function parseStory(text, file) {
  if (file.endsWith(".mdx")) {
    const meta = text.match(new RegExp(String.raw`<Meta[^>]*\btitle=` + quoted));
    const stories = [...text.matchAll(/<Story[^>]*\bname=["']([^"']+)["']/g)].map((m) => m[1]);
    return { file, title: meta ? meta[2] : null, component: null, stories };
  }
  const title = text.match(new RegExp(String.raw`\btitle:\s*` + quoted));
  const component = text.match(/\bcomponent:\s*([A-Z][\w.]*)/);
  const stories = [...text.matchAll(/^export\s+const\s+([A-Z]\w*)\b/gm)].map((m) => m[1]);
  return { file, title: title ? title[2] : null, component: component ? component[1] : null, stories };
}

// ---------- Component catalog ----------

function stringField(chunk, key) {
  const found = chunk.match(new RegExp(String.raw`\b${key}:\s*` + quoted));
  return found ? found[2].replace(/\\(["'\x60\\])/g, "$1") : null;
}

function arrayField(chunk, key) {
  const found = chunk.match(new RegExp(String.raw`\b${key}:\s*\[([\s\S]*?)\]`));
  if (!found) return [];
  return [...found[1].matchAll(new RegExp(quoted, "g"))].map((m) => m[2].replace(/\\(["'\x60\\])/g, "$1"));
}

// The text of the object literal that opens at `start`, up to its matching brace. Braces inside
// strings and comments do not count, so code after the last entry is never read as part of it.
function objectAt(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (char === "/" && text[i + 1] === "/") i = text.indexOf("\n", i) === -1 ? text.length : text.indexOf("\n", i);
    else if (char === "/" && text[i + 1] === "*") i = text.indexOf("*/", i + 2) === -1 ? text.length : text.indexOf("*/", i + 2) + 1;
    else if (char === '"' || char === "'" || char === "\x60") {
      for (i++; i < text.length && text[i] !== char; i++) if (text[i] === "\\") i++;
    } else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return text.slice(start, i + 1);
  }
  return text.slice(start);
}

// The catalog keeps `id` as the first field of each entry (storybook-tools' parsing contract).
export function parseCatalog(text) {
  const starts = [...text.matchAll(/\{\s*id:\s*["'\x60]/g)].map((m) => m.index);
  return starts.map((start) => {
    const chunk = objectAt(text, start);
    return {
      id: stringField(chunk, "id"),
      name: stringField(chunk, "name"),
      role: stringField(chunk, "compositionRole"),
      storyTitle: stringField(chunk, "storyTitle"),
      componentPath: stringField(chunk, "componentPath"),
      purpose: stringField(chunk, "purpose"),
      useWhen: arrayField(chunk, "useWhen"),
      avoidWhen: arrayField(chunk, "avoidWhen"),
      dependencies: arrayField(chunk, "dependencies"),
      usedBy: arrayField(chunk, "usedBy"),
    };
  });
}

// ---------- Storybook version ----------

function storybookVersion(root, configDirs) {
  const candidates = new Set(["package.json", ...configDirs.map((dir) => toPosix(path.join(path.dirname(dir), "package.json")))]);
  for (const file of candidates) {
    const text = readText(root, file);
    if (!text) continue;
    let pkg;
    try {
      pkg = JSON.parse(text);
    } catch {
      continue;
    }
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const name = ["storybook", "@storybook/react", "@storybook/react-vite", "@storybook/vue3", "@storybook/angular", "@storybook/svelte", "@storybook/web-components"].find(
      (dep) => deps[dep],
    );
    if (name) return { package: name, version: deps[name], file };
  }
  return null;
}

// ---------- Scan ----------

// `walked` is a result of walk(root) the caller already has, so that one walk serves several readers.
export function scanLibrary(root, { walked } = {}) {
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new UsageError(`No project folder at ${root}`);
  const { files, configDirs, truncated } = walked ?? walk(root);

  const storyFiles = files.filter((file) => STORY_FILE.test(file));
  const stories = storyFiles.map((file) => parseStory(readText(root, file) ?? "", file));
  const mdx = files.filter((file) => MDX_FILE.test(file) && !STORY_FILE.test(file));

  const catalogFile = files.find((file) => CATALOG_FILE.test(path.posix.basename(file)));
  const catalogText = catalogFile ? readText(root, catalogFile) : null;
  const catalog = catalogFile ? { file: catalogFile, entries: parseCatalog(catalogText ?? "") } : null;

  const specs = files.filter((file) => /(^|\/)design-system\/components\/[^/]+\.md$/.test(file) || /(^|\/)COMPONENT_INVENTORY\.md$/.test(file));

  // Component sources in a components or ui folder whose name no story file shares.
  const storied = new Set(storyFiles.map((file) => path.posix.basename(file).replace(STORY_FILE, "")));
  for (const story of stories) if (story.component) storied.add(story.component.split(".").pop());
  const componentFiles = files.filter((file) => COMPONENT_DIR.test(path.posix.dirname(file)) && COMPONENT_FILE.test(path.posix.basename(file)) && !TEST_FILE.test(file));
  const unstoried = [...new Set(componentFiles.map((file) => path.posix.basename(file).replace(/\.[^.]+$/, "")))].filter((name) => !storied.has(name)).sort();

  const storybook = configDirs.length > 0 || storyFiles.length > 0;
  const library = storybook ? "storybook" : componentFiles.length > 0 || catalog ? "components-only" : "none";

  let fingerprint = null;
  if (library !== "none") {
    const parts = [...storyFiles, ...(catalogFile ? [catalogFile] : []), ...specs]
      .sort()
      .map((file) => `${file}\0${sha256(readText(root, file) ?? "")}`);
    if (library === "components-only") parts.push(...componentFiles.slice().sort());
    fingerprint = sha256(parts.join("\n")).slice(0, 16);
  }

  return {
    root,
    library,
    storybook: storybook ? { configDirs, package: storybookVersion(root, configDirs) } : null,
    stories,
    storyCount: stories.reduce((sum, story) => sum + story.stories.length, 0),
    mdx,
    catalog,
    specs,
    components: componentFiles.length,
    unstoried,
    fingerprint,
    truncated,
  };
}

// ---------- Usages ----------

export function findUsages(root, name) {
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) throw new UsageError(`Not a component name: ${name}`);
  const { files } = walk(root);
  const importPattern = new RegExp(String.raw`import\s[^;]*\b${name}\b[^;]*from\s*["']([^"']+)["']`);
  const renderPattern = new RegExp(String.raw`<${name}(?=[\s/>])`, "g");
  const found = [];
  for (const file of files) {
    if (!SOURCE_FILE.test(file) || TEST_FILE.test(file)) continue;
    const text = readText(root, file);
    if (!text || !text.includes(name)) continue;
    const imported = text.match(importPattern);
    const renders = (text.match(renderPattern) ?? []).length;
    if (imported || renders > 0) found.push({ file, renders, from: imported ? imported[1] : null });
  }
  found.sort((a, b) => b.renders - a.renders || a.file.localeCompare(b.file));
  return { name, files: found };
}

// ---------- Output ----------

function formatScan(report) {
  const out = [`library: ${report.library}`];
  if (report.storybook) {
    const pkg = report.storybook.package;
    const where = report.storybook.configDirs.join(", ") || "no .storybook folder";
    out.push(`storybook: ${where}${pkg ? ` (${pkg.package} ${pkg.version}, ${pkg.file})` : " (no Storybook package in package.json)"}`);
  }
  if (report.stories.length > 0) {
    out.push(`stories: ${report.stories.length} files, ${report.storyCount} stories; mdx docs: ${report.mdx.length}`);
    for (const story of report.stories) {
      const title = story.title ?? `(autotitle) ${story.file.replace(STORY_FILE, "")}`;
      const component = story.component ? `  component ${story.component}` : "";
      const names = story.stories.length > 0 ? `  stories: ${story.stories.join(", ")}` : "";
      out.push(`  ${title}  ${story.file}${component}${names}`);
    }
  }
  if (report.catalog) {
    out.push(`catalog: ${report.catalog.file}, ${report.catalog.entries.length} entries`);
    for (const entry of report.catalog.entries) {
      const parts = [entry.id, entry.name, entry.role, entry.storyTitle].filter(Boolean).join("  ");
      out.push(`  ${parts}${entry.purpose ? ` — ${entry.purpose}` : ""}`);
      if (entry.useWhen.length > 0) out.push(`    use when: ${entry.useWhen.join(" | ")}`);
      if (entry.avoidWhen.length > 0) out.push(`    avoid when: ${entry.avoidWhen.join(" | ")}`);
      if (entry.dependencies.length > 0) out.push(`    made of: ${entry.dependencies.join(", ")}`);
    }
  } else if (report.library !== "none") {
    out.push("catalog: none");
  }
  if (report.specs.length > 0) {
    out.push(`specifications: ${report.specs.length}`);
    for (const spec of report.specs) out.push(`  ${spec}`);
  }
  if (report.library !== "none") {
    out.push(`component sources: ${report.components}; without a story: ${report.unstoried.length}${report.unstoried.length ? ` (${report.unstoried.join(", ")})` : ""}`);
  }
  if (report.truncated) out.push(`note: stopped after ${FILE_LIMIT.toLocaleString("en-US")} files; scan a package folder instead`);
  out.push(`fingerprint: ${report.fingerprint ?? "none"}`);
  return out.join("\n");
}

function formatUsages(report) {
  if (report.files.length === 0) return `${report.name}: no file outside stories and tests imports or renders it`;
  const out = [`${report.name}: used in ${report.files.length} file${report.files.length === 1 ? "" : "s"}`];
  for (const usage of report.files) out.push(`  ${usage.file}  ${usage.renders} render${usage.renders === 1 ? "" : "s"}${usage.from ? `  from ${usage.from}` : ""}`);
  return out.join("\n");
}

function main(argv) {
  const json = argv.includes("--json");
  const args = argv.filter((arg) => arg !== "--json");
  const [command, root, name] = args;
  if (command === "scan" && root && args.length === 2) {
    const report = scanLibrary(path.resolve(root));
    return json ? JSON.stringify(report, null, 2) : formatScan(report);
  }
  if (command === "usages" && root && name && args.length === 3) {
    if (!fs.existsSync(path.resolve(root))) throw new UsageError(`No project folder at ${root}`);
    const report = findUsages(path.resolve(root), name);
    return json ? JSON.stringify(report, null, 2) : formatUsages(report);
  }
  throw new UsageError("Usage: component-library.mjs scan <project-root> [--json] | usages <project-root> <ComponentName> [--json]");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.stdout.write(`${main(process.argv.slice(2))}\n`);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
