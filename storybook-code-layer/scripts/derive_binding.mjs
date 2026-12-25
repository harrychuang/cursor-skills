#!/usr/bin/env node
// Propose a project binding (code-layer.config.json) for a Storybook project,
// with the evidence behind every value. Read-only: it starts no process, makes
// no network request, and writes nothing — except with --write, which
// validates a binding a person has confirmed and creates the file (and
// refuses when the project already has one).
//
//   node scripts/derive_binding.mjs --project-root <storybook root> [--json]
//   node scripts/derive_binding.mjs --project-root <storybook root> --write <confirmed-binding.json> [--json]
//
// What the evidence does not settle is listed under "needs confirmation"
// instead of being guessed: which token directory is the source of truth, the
// workspace root, the state directory, and any check command.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { DERIVE_USAGE, parseDeriveArgs } from "./lib/cli_args.mjs";
import { TEMPLATE_DIR, sha256, writeAtomic } from "./lib/files.mjs";
import { BINDING_NAME, CONFIG_DIR_NAME, INSTALL_DIR_NAME, error, isInside, locateProject, posixRelative, validateBinding, warning } from "./lib/plan.mjs";

const SKIP_DIRS = new Set(["node_modules", "storybook-static", "dist", "build", "coverage", ".git", ".cache", ".code-layer", INSTALL_DIR_NAME]);
const SOURCE_EXTENSIONS = new Set([".tsx", ".jsx", ".vue", ".svelte", ".ts", ".js"]);
const DOC_NAMES = ["CLAUDE.md", "AGENTS.md", "README.md"];
const MAX_FILES = 4000;

/** Plain folder names a project's .gitignore lists (build output, copies): not the project's sources. */
function ignoredDirs(project) {
  const names = new Set();
  for (const line of read(path.join(project, ".gitignore")).split("\n")) {
    const entry = line.trim().replace(/^\//, "").replace(/\/$/, "");
    if (entry && !entry.startsWith("#") && !entry.startsWith("!") && /^[\w.-]+$/.test(entry)) names.add(entry);
  }
  return names;
}

function walk(root, maxDepth, accept, skip = null) {
  const out = [];
  const visit = (dir, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (out.length >= MAX_FILES) return;
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || skip?.has(entry.name) || (entry.name.startsWith(".") && entry.name !== CONFIG_DIR_NAME)) continue;
        if (depth < maxDepth) visit(full, depth + 1);
      } else if (entry.isFile() && accept(full)) out.push(full);
    }
  };
  visit(root, 0);
  return out;
}

const read = (file) => {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
};

/** Token declarations of a stylesheet: counts per prefix and per tier. */
function tokenCounts(text) {
  const prefixes = new Map();
  const tiers = { ref: 0, sys: 0, comp: 0 };
  for (const match of text.matchAll(/(?:^|[\s;{])--([a-z][a-z0-9]*)-(ref|sys|comp)-[a-z0-9-]+\s*:/g)) {
    prefixes.set(match[1], (prefixes.get(match[1]) ?? 0) + 1);
    tiers[match[2]] += 1;
  }
  return { prefixes, tiers, total: tiers.ref + tiers.sys + tiers.comp };
}

function importsOf(file, text) {
  const out = [];
  for (const match of text.matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']/g)) {
    if (/^[a-z]+:|^\/\//i.test(match[1])) continue;
    out.push(path.resolve(path.dirname(file), match[1]));
  }
  return out;
}

/** Stylesheets that only import tier files: an entry and its tiers in import order. */
function findEntries(cssFiles) {
  const entries = [];
  for (const file of cssFiles) {
    const text = read(file);
    const imported = importsOf(file, text).filter((target) => fs.existsSync(target));
    if (imported.length < 2) continue;
    const tiers = imported.map((target) => {
      const counts = tokenCounts(read(target));
      const tier = Object.entries(counts.tiers).sort((a, b) => b[1] - a[1])[0];
      return { file: target, tier: tier[1] > 0 ? tier[0] : null, declarations: counts.total, prefixes: counts.prefixes };
    });
    if (tiers.some((t) => t.tier === null)) continue;
    if (new Set(tiers.map((t) => t.tier)).size !== tiers.length) continue;
    entries.push({ file, dir: path.dirname(file), tiers });
  }
  return entries;
}

/** The top-level rules of a stylesheet: their selector (whitespace collapsed) and body; at-rules included by their prelude. */
function topLevelRules(text) {
  const rules = [];
  const css = text.replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0;
  let start = 0;
  let prelude = "";
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === "{") {
      if (depth === 0) {
        prelude = css.slice(start, i).trim();
        start = i + 1;
      }
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        rules.push({ selector: prelude.replace(/\s+/g, " "), body: css.slice(start, i) });
        start = i + 1;
      }
      if (depth < 0) return [];
    } else if (ch === ";" && depth === 0) {
      start = i + 1;
    }
  }
  return rules;
}

const TIER_ORDER = ["ref", "sys", "comp"];
// The scopes a binding accepts (template server/config.mjs SCOPE_PATTERN, since 1.13.0).
const SCOPE_PATTERN = /^(?::root|[a-zA-Z][a-zA-Z0-9-]*(?:[.#][A-Za-z_-][\w-]*)*|(?:[.#][A-Za-z_-][\w-]*)+)$/;

// Theme names a binding accepts (template server/config.mjs THEME_NAME_PATTERN, since 1.14.0).
const THEME_LIMIT = 8;
const ADDED_SIMPLE = /^(?:[.#][A-Za-z_-][\w-]*)+$/;

/**
 * How the token files lay out their top-level rules (since 1.14.0). `base` is the first rule's
 * selector when every file starts with the same one and it is :root or a valid scope; `themes` are
 * the later rules that are the base selector plus classes or ids, in file order, each at most once
 * per file; `stray` are the later rules that are not (another selector, a descendant selector, an
 * at-rule, a second base rule, a repeated theme).
 */
function tokenRuleShape(files) {
  const firsts = new Set();
  const byFile = files.map((file) => ({ file, rules: topLevelRules(read(file)) }));
  for (const { rules } of byFile) firsts.add(rules[0]?.selector ?? null);
  const [first] = firsts;
  const base = firsts.size === 1 && first && SCOPE_PATTERN.test(first) ? first : null;
  if (!base) return { base: null, themes: [], stray: [] };
  const themes = [];
  const stray = [];
  for (const { file, rules } of byFile) {
    const seen = new Set();
    for (const rule of rules.slice(1)) {
      const added = rule.selector.startsWith(base) ? rule.selector.slice(base.length) : "";
      if (!added || !ADDED_SIMPLE.test(added) || seen.has(rule.selector)) {
        stray.push({ file, selector: rule.selector });
        continue;
      }
      seen.add(rule.selector);
      const known = themes.find((t) => t.selector === rule.selector);
      if (known) known.files.push(file);
      else themes.push({ selector: rule.selector, added, files: [file] });
    }
  }
  return { base, themes, stray };
}

/** The selector the token files share as their first top-level rule, when it is a scope other than :root. */
function sharedScope(files) {
  const { base } = tokenRuleShape(files);
  return base && base !== ":root" ? base : null;
}

/**
 * A theme's name from its selector: the last class (else id) the theme adds to the scope, without
 * the scope's own class and `--` in front, lowercased, other characters made hyphens, unique.
 */
function themeName(base, added, taken) {
  const parts = [...added.matchAll(/([.#])([A-Za-z_-][\w-]*)/g)];
  const classes = parts.filter((m) => m[1] === ".");
  let raw = (classes.at(-1) ?? parts.at(-1))[2];
  const scopeClass = [...base.matchAll(/\.([A-Za-z_-][\w-]*)/g)].at(-1)?.[1];
  if (scopeClass && raw.startsWith(`${scopeClass}--`) && raw.length > scopeClass.length + 2) raw = raw.slice(scopeClass.length + 2);
  let name = raw.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^[^a-z]+/, "").replace(/-+$/, "").slice(0, 32).replace(/-+$/, "");
  if (!name) name = "theme";
  let unique = name;
  for (let n = 2; taken.has(unique); n += 1) unique = `${name.slice(0, 32 - String(n).length - 1).replace(/-+$/, "")}-${n}`;
  taken.add(unique);
  return unique;
}

/**
 * Since 1.12.0: stylesheets inside the project that import nothing and hold at least two tiers of
 * one prefix in a top-level `:root` rule, each a single token file whose tiers are told apart by
 * the prefix. Since 1.13.0 the rule may be on another scope selector when it is the file's only
 * top-level rule; since 1.14.0 when it is the first, later (theme) rules not counted. Tier files of
 * a multi-file entry are not candidates.
 */
function findSingleFiles(cssFiles, exclude) {
  const singles = [];
  for (const file of cssFiles) {
    if (exclude.has(file)) continue;
    const text = read(file);
    if (/@import\b/.test(text)) continue;
    const rules = topLevelRules(text);
    // Since 1.14.0 the scope rule is the first one, and later (theme) rules do not count.
    const scoped = !rules.some((rule) => rule.selector === ":root") && rules.length > 0 && SCOPE_PATTERN.test(rules[0].selector);
    const body = (scoped ? rules.slice(0, 1) : rules.filter((rule) => rule.selector === ":root")).map((rule) => rule.body).join("\n");
    if (!body) continue;
    const byTier = Object.fromEntries(TIER_ORDER.map((tier) => [tier, new Map()]));
    for (const match of body.matchAll(/(?:^|[\s;{])--([a-z][a-z0-9]*)-(ref|sys|comp)-[a-z0-9-]+\s*:/g)) {
      byTier[match[2]].set(match[1], (byTier[match[2]].get(match[1]) ?? 0) + 1);
    }
    const prefixes = new Set(TIER_ORDER.flatMap((tier) => [...byTier[tier].keys()]));
    const qualifying = [...prefixes]
      .map((prefix) => ({ prefix, tiers: TIER_ORDER.filter((tier) => byTier[tier].has(prefix)), total: TIER_ORDER.reduce((sum, tier) => sum + (byTier[tier].get(prefix) ?? 0), 0) }))
      .filter((p) => p.tiers.length >= 2)
      .sort((a, b) => b.total - a.total);
    if (qualifying.length === 0) continue;
    const tiers = qualifying[0].tiers.map((tier) => ({ file, tier, declarations: [...byTier[tier].values()].reduce((a, b) => a + b, 0), prefixes: byTier[tier] }));
    singles.push({ file, dir: path.dirname(file), tiers, single: true });
  }
  return singles;
}

/** Project modules that import a stylesheet by a relative path (resolved, so `../tokens/all.css` from two folders differ). */
function importersOf(file, sourceFiles) {
  return sourceFiles.filter((source) =>
    [...read(source).matchAll(/(?:^|[\s;])import\s+(?:[^'"]*?\s+from\s+)?["']([^"']+\.css)(?:\?[^"']*)?["']/g)].some((match) => match[1].startsWith(".") && path.resolve(path.dirname(source), match[1]) === file),
  );
}

const sameBytes = (a, b) => {
  try {
    return fs.readFileSync(a).equals(fs.readFileSync(b));
  } catch {
    return false;
  }
};

function projectConfigFacts(configDir) {
  const file = fs.readdirSync(configDir).find((name) => /^project\.config\.(ts|js|mjs|cjs|json)$/.test(name));
  if (!file) return null;
  const text = read(path.join(configDir, file));
  const prefix = /["']?tokenPrefix["']?\s*:\s*["']([a-z][a-z0-9-]*)["']/.exec(text)?.[1] ?? null;
  const list = /["']?componentClassPrefixes["']?\s*:\s*\[([^\]]*)\]/.exec(text)?.[1] ?? null;
  const classPrefixes = list === null ? null : [...list.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
  const stories = /["']?stories["']?\s*:\s*\[([^\]]*)\]/.exec(text)?.[1] ?? null;
  return { file: `${CONFIG_DIR_NAME}/${file}`, tokenPrefix: prefix, classPrefixes, stories: stories === null ? null : [...stories.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]) };
}

function commonAncestor(a, b) {
  const pa = path.resolve(a).split(path.sep);
  const pb = path.resolve(b).split(path.sep);
  const out = [];
  for (let i = 0; i < Math.min(pa.length, pb.length) && pa[i] === pb[i]; i += 1) out.push(pa[i]);
  return out.join(path.sep) || path.sep;
}

function deviceOf(target) {
  for (let dir = target; ; dir = path.dirname(dir)) {
    try {
      return fs.statSync(dir).dev;
    } catch {
      if (dir === path.dirname(dir)) return null;
    }
  }
}

const kebab = (text) => String(text ?? "").toLowerCase().replace(/^@[^/]+\//, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);

/**
 * Stylesheets the preview loads: CSS files its configuration files import, and
 * everything those import in turn with @import. Only these (and files inside
 * the project) can be the project's tokens: a stylesheet in a sibling folder
 * that nothing loads belongs to another project.
 */
function previewStylesheets(previewFiles) {
  const found = new Set();
  const queue = [];
  for (const preview of previewFiles) {
    for (const match of read(preview).matchAll(/(?:^|[\s;])import\s+(?:[^'"]*?\s+from\s+)?["']([^"']+\.css)(?:\?[^"']*)?["']/g)) {
      if (/^[a-z]+:|^\/\//i.test(match[1]) || !match[1].startsWith(".")) continue;
      queue.push(path.resolve(path.dirname(preview), match[1]));
    }
  }
  while (queue.length > 0) {
    const file = queue.shift();
    if (found.has(file) || !fs.existsSync(file)) continue;
    found.add(file);
    queue.push(...importsOf(file, read(file)));
  }
  return found;
}

const MODEL_EXTENSIONS = new Set([".glb", ".gltf"]);
const PALETTE_EXTENSIONS = new Set([".py", ".json", ".js", ".mjs", ".cjs", ".ts", ".css", ".yaml", ".yml", ".toml"]);
const MIN_PALETTE_COLORS = 8;

/** Material names of a GLB or glTF file (its JSON chunk); [] when it cannot be read. */
function materialNames(file) {
  try {
    let json;
    if (file.toLowerCase().endsWith(".gltf")) json = JSON.parse(read(file));
    else {
      const fd = fs.openSync(file, "r");
      try {
        const header = Buffer.alloc(20);
        fs.readSync(fd, header, 0, 20, 0);
        if (header.readUInt32LE(0) !== 0x46546c67 || header.readUInt32LE(16) !== 0x4e4f534a) return [];
        const length = header.readUInt32LE(12);
        if (length > 16 * 1024 * 1024) return [];
        const chunk = Buffer.alloc(length);
        fs.readSync(fd, chunk, 0, length, 20);
        json = JSON.parse(chunk.toString("utf8"));
      } finally {
        fs.closeSync(fd);
      }
    }
    return (json.materials ?? []).map((m) => m?.name).filter((name) => typeof name === "string" && name !== "");
  } catch {
    return [];
  }
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The scene part of a proposal for a project that depends on three: a palette
 * file, the rule that turns a material name into a token name, and the list of
 * object names, each from evidence and each put to the person to confirm.
 */
async function deriveScene({ project, packageJson, rel, evidence, needsConfirmation, notes }) {
  const version = packageJson.dependencies?.three ?? packageJson.devDependencies?.three ?? null;
  if (!version) return null;
  evidence.push({ key: "scene", value: "3D inspection", evidence: `package.json depends on three@${version}: 3D objects in the stories can be selected and inspected (read-only)` });
  const { parsePalette } = await import(pathToFileURL(path.join(TEMPLATE_DIR, "server", "scene-index.mjs")).href);
  const scene = {};
  const ignored = ignoredDirs(project);

  // ---- material names in the project's models -> the token rule
  const models = walk(project, 5, (file) => MODEL_EXTENSIONS.has(path.extname(file).toLowerCase()), ignored).slice(0, 400);
  const materials = new Set();
  for (const model of models) for (const name of materialNames(model)) materials.add(name);
  let tokenSuffixes = new Set();
  if (materials.size >= 3) {
    const prefixes = new Map();
    for (const name of materials) {
      const prefix = /^([A-Za-z][A-Za-z0-9]*[-_.:])./.exec(name)?.[1];
      if (prefix) prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1);
    }
    const [prefix, count] = [...prefixes].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    if (prefix && count >= 3 && count / materials.size >= 0.6) {
      scene.materialToken = `^${escapeRegExp(prefix)}(.+)$`;
      tokenSuffixes = new Set([...materials].filter((name) => name.startsWith(prefix)).map((name) => name.slice(prefix.length)));
      const samples = [...materials].filter((name) => name.startsWith(prefix)).slice(0, 6);
      evidence.push({ key: "scene.materialToken", value: scene.materialToken, evidence: `${count} of the ${materials.size} material names in ${models.length} model file(s) start with "${prefix}": ${samples.join(", ")}${count > samples.length ? ", …" : ""}` });
      needsConfirmation.push({ key: "scene.materialToken", question: `Material names look like "${prefix}<name>". Is the part after "${prefix}" the name of the color token (palette entry) the material uses?`, proposed: scene.materialToken, facts: { materials: materials.size, matching: count, samples } });
    } else {
      notes.push(`${materials.size} material names were found in the models, but no shared prefix names a token; scene.materialToken is not proposed`);
    }
  } else if (models.length > 0) {
    notes.push(`the ${models.length} model file(s) name fewer than 3 materials; scene.materialToken is not proposed`);
  }

  // ---- palette candidates: files with at least MIN_PALETTE_COLORS distinct named hex colors
  const candidates = [];
  const files = walk(project, 4, (file) => PALETTE_EXTENSIONS.has(path.extname(file).toLowerCase()) && !/\.stories\.[a-z]+$/.test(file) && !isInside(file, path.join(project, CONFIG_DIR_NAME)), ignored);
  for (const file of files) {
    let size = 0;
    try {
      size = fs.statSync(file).size;
    } catch {
      continue;
    }
    if (size > 512 * 1024) continue;
    const text = read(file);
    // Named blocks (NAME = { ... } / const NAME = { ... }) first: a file may hold several dictionaries.
    const blocks = [...new Set([...text.matchAll(/^[ \t]*(?:export\s+)?(?:const\s+|let\s+|var\s+)?([A-Za-z_$][\w$]*)\s*(?::[^=\n]*)?=\s*\{/gm)].map((m) => m[1]))];
    const coverage = (entries) => (tokenSuffixes.size > 0 ? [...tokenSuffixes].filter((name) => entries.some((e) => e.name === name)).length : null);
    const options = [...blocks.map((block) => ({ block, entries: parsePalette(text, block).entries })), { block: null, entries: parsePalette(text).entries }]
      .filter((o) => o.entries.length >= MIN_PALETTE_COLORS)
      .map((o) => ({ ...o, covered: coverage(o.entries) }));
    // Most token names covered; then a named block over the whole file (it is the palette, not
    // everything that happens to be a color); then the most colors.
    const best = options.sort((a, b) => (b.covered ?? 0) - (a.covered ?? 0) || Number(b.block !== null) - Number(a.block !== null) || b.entries.length - a.entries.length)[0];
    if (!best) continue;
    candidates.push({ source: rel(file), block: best.block, colors: best.entries.length, covered: best.covered });
  }
  candidates.sort((a, b) => (b.covered ?? 0) - (a.covered ?? 0) || b.colors - a.colors);
  const chosen = candidates[0] && (tokenSuffixes.size === 0 || (candidates[0].covered ?? 0) / tokenSuffixes.size >= 0.5) ? candidates[0] : null;
  if (chosen) {
    scene.palette = { source: chosen.source, ...(chosen.block ? { block: chosen.block } : {}) };
    evidence.push({ key: "scene.palette", value: scene.palette, evidence: `${chosen.colors} named hex colors${chosen.block ? ` in the block ${chosen.block}` : ""}${chosen.covered !== null ? `; ${chosen.covered} of the ${tokenSuffixes.size} token names from the material names are among them` : ""}` });
  }
  if (candidates.length > 0) {
    needsConfirmation.push({
      key: "scene.palette",
      question: "Which file holds the named colors the 3D materials use? Its entries become the tokens shown for each material. Leave it out if there is none.",
      proposed: scene.palette ?? null,
      options: candidates.slice(0, 6).map((c) => ({ source: c.source, ...(c.block ? { block: c.block } : {}) })),
      facts: { candidates: candidates.slice(0, 6) },
    });
  }

  // ---- object list: a JSON file whose top-level keys are the model file names
  const modelNames = new Set(models.map((file) => path.basename(file).replace(/\.(glb|gltf)$/i, "")));
  if (modelNames.size >= 3) {
    const lists = [];
    for (const file of walk(project, 4, (f) => f.endsWith(".json") && !f.endsWith("package.json") && !f.endsWith("tsconfig.json"), ignored)) {
      try {
        const parsed = JSON.parse(read(file));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
        const keys = Object.keys(parsed);
        const matching = keys.filter((key) => modelNames.has(key)).length;
        if (keys.length >= 3 && matching / keys.length >= 0.8) lists.push({ source: rel(file), keys: keys.length, matching, besideModels: models.some((m) => path.dirname(m) === path.dirname(file)) });
      } catch {
        // not JSON: not a list
      }
    }
    lists.sort((a, b) => b.matching - a.matching || Number(b.besideModels) - Number(a.besideModels));
    if (lists.length > 0) {
      scene.components = { source: lists[0].source };
      evidence.push({ key: "scene.components", value: scene.components, evidence: `${lists[0].matching} of its ${lists[0].keys} top-level keys are model file names (${modelNames.size} models): a node with one of these names is an object (component root), the nodes under it are its parts` });
      needsConfirmation.push({ key: "scene.components", question: "Which list names the 3D objects? A node with one of these names is selected first; its parts are one level in.", proposed: scene.components, options: lists.map((l) => ({ source: l.source })), facts: { lists } });
    }
  }
  return scene;
}

/**
 * Inspect a Storybook project and propose a binding.
 * Returns { ok, result: "proposed" | "refused", projectRoot, binding, evidence, needsConfirmation, candidates, notes, issues }.
 */
export async function derive({ projectRoot }) {
  const project = path.resolve(projectRoot);
  const issues = [];
  const evidence = [];
  const needsConfirmation = [];
  const notes = [];
  const candidates = { checks: [], postApply: [] };
  const base = { projectRoot: project, binding: null, evidence, needsConfirmation, candidates, notes, issues };
  const rel = (target) => posixRelative(project, target) || ".";
  const where = locateProject(project);
  issues.push(...where.issues);
  if (issues.some((i) => i.severity === "error")) return { ok: false, result: "refused", ...base };
  const bindingFile = path.join(where.installDir, BINDING_NAME);
  if (fs.existsSync(bindingFile)) notes.push(`${rel(bindingFile)} already exists: this proposal is for comparison only; --write will not replace it`);

  const configFacts = projectConfigFacts(where.configDir);
  let packageJson = {};
  try {
    packageJson = JSON.parse(read(path.join(project, "package.json")));
  } catch {
    packageJson = {};
  }
  const projectId = kebab(packageJson.name) || kebab(path.basename(project)) || "storybook";
  const parent = path.dirname(project);
  const isCss = (file) => file.endsWith(".css");
  const insideCss = walk(project, 5, isCss);
  const outsideCss = fs
    .readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && !SKIP_DIRS.has(entry.name) && !entry.name.startsWith(".") && path.join(parent, entry.name) !== project)
    .flatMap((entry) => walk(path.join(parent, entry.name), 2, isCss));

  // ---- tokens ------------------------------------------------------------------------
  // Only token entries related to this Storybook: inside it, loaded by its preview, or the
  // same-structure counterpart (source of truth) of an entry inside it. Sibling folders of
  // the parent are searched for that counterpart only, never as a fallback: they may hold
  // other projects.
  const inside = findEntries(insideCss);
  const outside = findEntries(outsideCss);
  const loaded = previewStylesheets(where.previewFiles);
  const previewText = where.previewFiles.map(read).join("\n");
  const importedByPreview = (entry) => loaded.has(entry.file) || where.previewFiles.some((preview) => previewText.includes(posixRelative(path.dirname(preview), entry.file)));
  const loadedOutside = findEntries([...loaded].filter((file) => !isInside(file, project)));
  const servedEntry = inside.find(importedByPreview) ?? inside[0] ?? null;
  const twinOf = (entry) => outside.find((o) => path.basename(o.file) === path.basename(entry.file) && o.tiers.length === entry.tiers.length && o.tiers.every((t, i) => path.basename(t.file) === path.basename(entry.tiers[i].file)));
  const twin = servedEntry ? twinOf(servedEntry) ?? null : null;
  // Since 1.12.0 a single file may hold every tier, told apart by the prefix; ranked after the
  // multi-file entries. Its importers are project modules (a component or a page may load it
  // rather than the preview).
  const entryFiles = new Set(inside.flatMap((e) => [e.file, ...e.tiers.map((t) => t.file)]));
  const singleCandidates = findSingleFiles(insideCss, entryFiles);
  const projectSources = singleCandidates.length > 0 ? walk(project, 6, (file) => SOURCE_EXTENSIONS.has(path.extname(file)) && !isInside(file, where.configDir)) : [];
  for (const single of singleCandidates) single.importers = importersOf(single.file, projectSources);
  const singles = [...singleCandidates].sort((a, b) => Number(importedByPreview(b)) - Number(importedByPreview(a)) || Number(b.importers.length > 0) - Number(a.importers.length > 0));
  const sourceEntry = twin ?? servedEntry ?? loadedOutside[0] ?? singles[0] ?? null;
  const mirrorEntry = twin ? servedEntry : null;
  if (!sourceEntry) {
    const scene = await deriveScene({ project, packageJson, rel, evidence, needsConfirmation, notes });
    if (!scene) {
      issues.push(error("token-entry-not-found", "no stylesheet was found that imports tier files declaring --<prefix>-ref-*, --<prefix>-sys-* and --<prefix>-comp-* custom properties, or that declares at least two of those tiers in one top-level :root rule; Code Layer needs a token entry file"));
      return { ok: false, result: "refused", ...base };
    }
    return sceneOnlyProposal({ project, projectId, packageJson, scene, rel, bindingFile, base, evidence, needsConfirmation, issues, notes });
  }

  const prefixCounts = new Map();
  for (const tier of sourceEntry.tiers) for (const [prefix, count] of tier.prefixes) prefixCounts.set(prefix, (prefixCounts.get(prefix) ?? 0) + count);
  const [prefix, prefixCount] = [...prefixCounts].sort((a, b) => b[1] - a[1])[0];
  evidence.push({ key: "tokens.prefix", value: prefix, evidence: `${prefixCount} declarations named --${prefix}-(ref|sys|comp)-* in ${[...new Set(sourceEntry.tiers.map((t) => rel(t.file)))].join(", ")}${configFacts?.tokenPrefix ? `; ${configFacts.file} says tokenPrefix "${configFacts.tokenPrefix}"` : ""}` });
  if (configFacts?.tokenPrefix && configFacts.tokenPrefix !== prefix) {
    needsConfirmation.push({ key: "tokens.prefix", question: `The token files use the prefix "${prefix}" but ${configFacts.file} says "${configFacts.tokenPrefix}". Which is right?`, proposed: prefix, options: [prefix, configFacts.tokenPrefix] });
  }
  // Since 1.13.0: the selector the tokens are declared on, when every token file's first rule shares one other than :root.
  // Since 1.14.0: later rules that are that selector plus classes or ids are theme blocks.
  const tokenFiles = [...new Set(sourceEntry.tiers.map((t) => t.file))];
  const shape = tokenRuleShape(tokenFiles);
  const scope = sharedScope(tokenFiles);
  const fileList = tokenFiles.map(rel).join(", ");
  if (scope) {
    evidence.push({ key: "tokens.scope", value: scope, evidence: `the ${shape.themes.length + shape.stray.length > 0 ? "first" : "one"} top-level rule of ${fileList} is ${scope}: tokens are read and written there, and an element outside every ${scope} element sees them undefined` });
  } else if (!shape.base) {
    const other = tokenFiles.filter((file) => topLevelRules(read(file)).some((rule) => rule.selector !== ":root"));
    if (other.length > 0) notes.push(`${other.map(rel).join(", ")} ${other.length === 1 ? "has" : "have"} top-level rules other than one :root (or one shared scope selector): token editing stays off until each token file has exactly one top-level rule on the scope`);
  }
  let themes = null;
  if (shape.base && shape.stray.length > 0) {
    const listed = shape.stray.map((r) => `${r.selector} (${rel(r.file)})`).join(", ");
    notes.push(`after the ${shape.base} rule, ${listed} ${shape.stray.length === 1 ? "is not a theme block" : "are not theme blocks"} of ${shape.base} (a theme is ${shape.base} plus classes or ids, once per file): tokens.themes is left out, and token editing stays off until ${shape.stray.length === 1 ? "it is" : "they are"} removed or made theme blocks`);
  } else if (shape.themes.length > THEME_LIMIT) {
    notes.push(`${fileList} ${tokenFiles.length === 1 ? "has" : "have"} ${shape.themes.length} theme blocks after the ${shape.base} rule; a binding lists at most ${THEME_LIMIT}: tokens.themes is left out, and token editing stays off until there are ${THEME_LIMIT} or fewer`);
  } else if (shape.themes.length > 0) {
    const taken = new Set();
    themes = shape.themes.map((t) => ({ name: themeName(shape.base, t.added, taken), selector: t.selector }));
    evidence.push({ key: "tokens.themes", value: themes, evidence: `after the ${shape.base} rule, ${fileList} ${tokenFiles.length === 1 ? "has" : "have"} ${themes.length === 1 ? "one rule" : `${themes.length} rules`} that add${themes.length === 1 ? "s" : ""} classes or ids to it: ${shape.themes.map((t, i) => `${t.selector} → "${themes[i].name}"`).join(", ")}. Each is a theme: while the ${shape.base} element also matches it, its declarations win and a change to a token it sets is written there; rename a theme if its name does not say what it is` });
  }
  if (sourceEntry.single) {
    const names = sourceEntry.tiers.map((t) => t.tier);
    const tierList = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    const byPreview = importedByPreview(sourceEntry);
    const importers = sourceEntry.importers.map(rel);
    const loadedBy = importers.length > 0 ? `imported by ${importers.join(", ")}${byPreview ? " and by the preview" : ", not by the preview: only stories that render one of these load it"}` : byPreview ? "imported by the preview" : "nothing in the project imports it: no story loads it";
    evidence.push({ key: "tokens.entry", value: rel(sourceEntry.file), evidence: `holds the ${tierList} tiers in one ${scope ?? ":root"} rule, told apart by the prefix (the tiers name no source file); ${loadedBy}` });
    for (const tier of sourceEntry.tiers) evidence.push({ key: `tokens.tiers.${tier.tier}`, value: rel(tier.file), evidence: `${tier.prefixes.get(prefix) ?? 0} declarations named --${prefix}-${tier.tier}-* in ${rel(tier.file)}` });
  } else {
    const tierOrder = sourceEntry.tiers.map((t) => t.tier).join(" → ");
    evidence.push({ key: "tokens.entry", value: rel(sourceEntry.file), evidence: `imports ${sourceEntry.tiers.length} tier files in this order: ${tierOrder}${servedEntry && importedByPreview(servedEntry) ? `; ${rel(servedEntry.file)} is imported by the preview` : ""}` });
    for (const tier of sourceEntry.tiers) evidence.push({ key: `tokens.tiers.${tier.tier}`, value: rel(tier.file), evidence: `${tier.declarations} declarations, mostly --${prefix}-${tier.tier}-*` });
  }
  evidence.push({ key: "tokens.tiers.writable", value: "comp only", evidence: "the default: a component token is the narrowest place to re-bind. Set writable: true on the sys tier to allow system-token edits; the ref tier can never be writable" });

  if (twin && mirrorEntry) {
    const pairs = sourceEntry.tiers.map((t, i) => [t.file, mirrorEntry.tiers[i].file]).concat([[sourceEntry.file, mirrorEntry.file]]);
    const identical = pairs.every(([a, b]) => sameBytes(a, b));
    needsConfirmation.push({
      key: "tokens.sourceOfTruth",
      question: `Token files exist in two directories${identical ? " with identical content" : " and their content differs"}: ${rel(sourceEntry.dir)} and ${rel(mirrorEntry.dir)}. Which one do people edit (the source of truth), and which one is the copy the dev server serves (the mirror)? Every apply writes the source first and then the mirror; a wrong direction makes the copy the truth.`,
      proposed: { source: rel(sourceEntry.dir), mirror: rel(mirrorEntry.dir) },
      options: [
        { source: rel(sourceEntry.dir), mirror: rel(mirrorEntry.dir) },
        { source: rel(mirrorEntry.dir), mirror: rel(sourceEntry.dir) },
      ],
      facts: { identical, servedByPreview: rel(mirrorEntry.dir), reason: `${rel(mirrorEntry.dir)} is inside the Storybook project and is what the preview imports, so it is proposed as the mirror` },
    });
    if (!identical) issues.push(warning("mirror-differs", `${rel(sourceEntry.dir)} and ${rel(mirrorEntry.dir)} differ: Code Layer refuses every apply until source and mirror are identical`));
  }
  const candidatesInside = inside.filter((e) => e !== servedEntry && e !== sourceEntry);
  const candidatesLoaded = loadedOutside.filter((e) => e !== sourceEntry && e.file !== twin?.file);
  const candidatesSingle = singles.filter((e) => e !== sourceEntry);
  if (candidatesInside.length + candidatesLoaded.length + candidatesSingle.length > 0) {
    needsConfirmation.push({ key: "tokens.entry", question: "More than one token entry file was found. Is the proposed one the right one?", proposed: rel(sourceEntry.file), options: [sourceEntry, ...candidatesInside, ...candidatesLoaded, ...candidatesSingle].map((e) => rel(e.file)) });
  }

  // ---- components --------------------------------------------------------------------
  const sources = walk(project, 6, (file) => SOURCE_EXTENSIONS.has(path.extname(file)) && !/\.stories\.[a-z]+$/.test(file) && !isInside(file, where.configDir));
  const componentDirs = new Set();
  for (const file of sources) if (/data-component\s*=/.test(read(file))) componentDirs.add(path.dirname(file));
  const rootOf = (dir) => (fs.readdirSync(dir).some((name) => name.endsWith(".css")) ? path.dirname(dir) : dir);
  let roots = [...new Set([...componentDirs].map(rootOf))].filter((root) => root !== project && isInside(root, project));
  roots = roots.filter((root) => !roots.some((other) => other !== root && isInside(root, other))).sort();
  const componentIds = [...componentDirs].map((dir) => path.basename(dir)).sort();
  if (roots.length > 0) {
    evidence.push({ key: "components.roots", value: roots.map(rel), evidence: `${componentDirs.size} component folder(s) whose markup sets data-component: ${componentIds.slice(0, 8).join(", ")}${componentIds.length > 8 ? ", …" : ""}` });
    if (roots.length > 1) {
      const perRoot = Object.fromEntries(roots.map((root) => [rel(root), [...componentDirs].filter((dir) => isInside(dir, root)).map((dir) => path.basename(dir)).sort()]));
      needsConfirmation.push({ key: "components.roots", question: "Markup with a data-component attribute was found under more than one directory. Every stylesheet under a listed root becomes editable. Which of these directories hold components you want to edit with Code Layer (as opposed to pages, prototypes or examples)?", proposed: roots.map(rel), options: roots.map(rel), facts: { perRoot } });
    }
  } else {
    const stories = configFacts?.stories ?? [...read(where.mainFile).matchAll(/stories\s*:\s*\[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/["']([^"']+)["']/g)].map((s) => s[1]));
    const guess = [...new Set(stories.map((glob) => path.resolve(where.configDir, glob.split("*")[0])).filter((dir) => fs.existsSync(dir) && isInside(dir, project) && dir !== project))];
    roots = guess;
    needsConfirmation.push({ key: "components.roots", question: "No component markup with a data-component attribute was found. Which directories hold the component stylesheets?", proposed: roots.map(rel), facts: { storiesGlobs: stories } });
    if (roots.length === 0) issues.push(error("component-roots-not-found", "no component root could be proposed: neither data-component markup nor a stories glob pointing inside the project was found"));
  }
  const componentCss = roots.flatMap((root) => walk(root, 4, isCss));
  const classCounts = new Map();
  let classTotal = 0;
  for (const file of componentCss) {
    for (const match of read(file).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.([a-zA-Z][\w]*?-)[\w-]*(?=[\s,{:.>+~[)])/g)) {
      classCounts.set(match[1], (classCounts.get(match[1]) ?? 0) + 1);
      classTotal += 1;
    }
  }
  let classPrefixes = configFacts?.classPrefixes ?? null;
  if (classPrefixes && classPrefixes.length > 0) {
    const covered = classPrefixes.reduce((sum, p) => sum + (classCounts.get(p) ?? 0), 0);
    evidence.push({ key: "components.classPrefixes", value: classPrefixes, evidence: `${configFacts.file} lists componentClassPrefixes; ${covered} of ${classTotal} class selectors in the component stylesheets start with one of them` });
  } else {
    const ranked = [...classCounts].sort((a, b) => b[1] - a[1]);
    classPrefixes = ranked.filter(([, count]) => count / Math.max(1, classTotal) >= 0.1).map(([p]) => p);
    if (classPrefixes.length === 0) classPrefixes = ranked.slice(0, 1).map(([p]) => p);
    needsConfirmation.push({ key: "components.classPrefixes", question: "No project configuration lists the component class prefixes; these were inferred from the class selectors of the component stylesheets. Are they right?", proposed: classPrefixes, facts: { counts: Object.fromEntries(ranked.slice(0, 6)), total: classTotal } });
  }

  // Stylesheets inside the project that declare token-named properties without being tier files.
  const tierFiles = new Set([sourceEntry.file, ...sourceEntry.tiers.map((t) => t.file), ...(mirrorEntry ? [mirrorEntry.file, ...mirrorEntry.tiers.map((t) => t.file)] : []), ...entryFiles, ...singles.map((e) => e.file)]);
  const readonlySources = [];
  for (const file of insideCss) {
    if (tierFiles.has(file) || roots.some((root) => isInside(file, root))) continue;
    const count = tokenCounts(read(file)).prefixes.get(prefix) ?? 0;
    if (count > 0) {
      readonlySources.push(file);
      evidence.push({ key: "tokens.readonlySources", value: rel(file), evidence: `declares ${count} --${prefix}-(ref|sys|comp)-* properties and is not a tier file: names from it show up in token chains, are never written and never offered as targets` });
    }
  }

  // ---- workspace root, state directory -------------------------------------------------
  const workspaceRoot = isInside(sourceEntry.dir, project) ? project : commonAncestor(project, sourceEntry.dir);
  // Beside the project, one folder per project: sibling projects never share a lock or a journal.
  const stateDir = workspaceRoot === project ? path.join(path.dirname(project), ".code-layer", projectId) : path.join(workspaceRoot, ".code-layer");
  needsConfirmation.push({
    key: "workspaceRoot",
    question: "Paths in reports and in the object reference are shown relative to the workspace root. Is this the folder you think of as the project?",
    proposed: rel(workspaceRoot),
    facts: { absolute: workspaceRoot, reason: workspaceRoot === project ? "the token files are inside the Storybook project" : "the nearest folder that contains both the Storybook project and the token source" },
  });
  const writableFiles = [sourceEntry.tiers.find((t) => t.tier === "comp")?.file, ...componentCss.slice(0, 3)].filter(Boolean);
  const sameVolume = writableFiles.every((file) => deviceOf(file) === deviceOf(stateDir));
  needsConfirmation.push({
    key: "stateDir",
    question: "Code Layer keeps its journal and backups in the state directory. It must be outside the Storybook project (or the dev server would serve it) and on the same volume as the files it writes. Is this location acceptable? Consider adding it to .gitignore.",
    proposed: rel(stateDir),
    facts: { absolute: stateDir, outsideStorybookRoot: !isInside(stateDir, project), sameVolumeAsWritableFiles: sameVolume, exists: fs.existsSync(stateDir) },
  });

  // ---- governance --------------------------------------------------------------------
  let componentSpecsDir = null;
  const specsBesideTokens = path.join(path.dirname(sourceEntry.dir), "design-system", "components");
  const specFacts = (dir) => {
    const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".md")).map((name) => name.slice(0, -3)) : [];
    return { files: names.length, matching: names.filter((name) => componentIds.includes(name)).length };
  };
  if (fs.existsSync(specsBesideTokens) && !isInside(specsBesideTokens, project)) {
    const facts = specFacts(specsBesideTokens);
    if (facts.matching > 0) {
      componentSpecsDir = specsBesideTokens;
      evidence.push({ key: "governance.componentSpecsDir", value: rel(specsBesideTokens), evidence: `beside the token source; ${facts.matching} of its ${facts.files} .md files are named after a component (${componentIds.length} components found): their Token Contract rows are rewritten together with the token` });
    } else {
      notes.push(`${rel(specsBesideTokens)} exists but none of its ${facts.files} .md files is named after a component; it is not proposed as the specification directory`);
    }
  }
  const specsInside = path.join(project, "design-system", "components");
  if (fs.existsSync(specsInside)) {
    const facts = specFacts(specsInside);
    notes.push(`${rel(specsInside)} is inside the Storybook project (${facts.matching} of ${facts.files} files match a component): it looks like material left by a project template and is not used as the specification directory`);
  }

  // ---- candidates: checks and post-apply commands (never adopted) ------------------------
  for (const [name, command] of Object.entries(packageJson.scripts ?? {})) {
    if (!/token/i.test(name) && !/token/i.test(String(command))) continue;
    const script = /^node\s+(\S+\.(?:m?js|cjs))\s*$/.exec(String(command))?.[1] ?? null;
    const absolute = script ? path.resolve(project, script) : null;
    candidates.checks.push({
      source: `package.json script "${name}"`,
      command: String(command),
      ...(absolute && fs.existsSync(absolute)
        ? { entry: { id: kebab(name), command: "node", args: [absolute], cwd: "{candidateRoot}", appliesTo: "tokens", timeoutMs: 60000, sha256: sha256(absolute) }, confirm: "It must read the token files relative to its working directory: Code Layer runs it inside a copy of the workspace that holds the proposed token files, before anything is written." }
        : { confirm: "Not a plain `node <script>` command: write the check entry by hand if it can run against a copy of the token files." }),
    });
  }
  const docs = [project, workspaceRoot].flatMap((dir) => DOC_NAMES.map((name) => path.join(dir, name))).filter((file, i, all) => all.indexOf(file) === i && fs.existsSync(file));
  for (const doc of docs) {
    for (const line of read(doc).split("\n")) {
      const command = /^\s*(?:[$>]\s*)?(node\s+\S+.*)$/.exec(line)?.[1]?.trim();
      if (!command) continue;
      if (/audit[_-]?tokens|check[_-]?tokens|token[_-]?audit/i.test(command)) candidates.checks.push({ source: rel(doc), command, confirm: "Outside the project: give the script's absolute path and record its sha256 in the check entry." });
      else if (/generate[_-]/i.test(command)) candidates.postApply.push({ source: rel(doc), command, confirm: "Listed only. A post-apply command needs an id, the paths it writes (outside the Storybook project) and a working directory." });
    }
  }
  needsConfirmation.push({
    key: "checks",
    question: candidates.checks.length > 0 ? "Which of the candidate commands should gate token changes? None is adopted automatically. Without a check, a token change is written without any audit." : "No check command was found. Without one, a token change is written without any audit. Is there a token audit to add?",
    proposed: [],
    options: candidates.checks.map((c) => c.command),
  });
  if (candidates.postApply.length > 0) {
    needsConfirmation.push({ key: "postApply", question: "The project's documentation lists commands that regenerate derived files. Should any of them run after each apply? None is adopted automatically.", proposed: [], options: candidates.postApply.map((c) => c.command) });
  }

  deriveVariants({ project, packageJson, roots, rel, evidence, needsConfirmation, notes });

  // ---- scene (a project that also renders three.js) ---------------------------------------
  const scene = await deriveScene({ project, packageJson, rel, evidence, needsConfirmation, notes });
  if (scene) {
    // Since 1.11.0 a binding with tokens may also write 3D objects: proposed from the same evidence as for a
    // scene-only project, and left out of the binding like there.
    await deriveSceneWrite({ project, packageJson, scene, rel, evidence, needsConfirmation, notes });
    deriveSceneSwap({ project, scene, rel, evidence, needsConfirmation, notes });
  }

  // ---- the draft -----------------------------------------------------------------------
  evidence.push({ key: "projectId", value: projectId, evidence: packageJson.name ? `from the package name "${packageJson.name}"` : "from the folder name" });
  // A single token file: the tiers name no source (they live in the entry, since 1.12.0).
  const tierEntry = (tier, i) => (sourceEntry.single ? { tier: tier.tier, writable: tier.tier === "comp" } : { tier: tier.tier, source: rel(tier.file), ...(mirrorEntry ? { mirror: rel(mirrorEntry.tiers[i].file) } : {}), writable: tier.tier === "comp" });
  const binding = {
    schemaVersion: 1,
    projectId,
    apiPath: "/__code-layer",
    workspaceRoot: rel(workspaceRoot),
    stateDir: rel(stateDir),
    tokens: {
      prefix,
      ...(scope ? { scope } : {}),
      ...(themes ? { themes } : {}),
      entry: { source: rel(sourceEntry.file), ...(mirrorEntry ? { mirror: rel(mirrorEntry.file) } : {}) },
      tiers: sourceEntry.tiers.map(tierEntry),
      readonlySources: readonlySources.map(rel),
    },
    components: { roots: roots.map(rel), classPrefixes },
    checks: [],
    ...(componentSpecsDir ? { governance: { componentSpecsDir: rel(componentSpecsDir) } } : {}),
    ...(scene ? { scene } : {}),
  };
  const validated = await validateBinding({ projectRoot: project, bindingFile, text: JSON.stringify(binding) });
  issues.push(...validated.issues);
  const ok = !issues.some((i) => i.severity === "error");
  return { ok, result: ok ? "proposed" : "refused", ...base, binding };
}

/** A project with no token system that renders three.js: a binding for 3D inspection only. */
const BLENDER_CANDIDATES = [
  "/Applications/Blender.app/Contents/MacOS/Blender",
  "/opt/homebrew/bin/blender",
  "/usr/local/bin/blender",
  "/usr/bin/blender",
  "/snap/bin/blender",
];
const PREVIEW_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"];

/** The words of a package.json script with plain quoting; null when it uses other shell syntax (pipes, &&, $, redirects, backticks). */
function scriptWords(command) {
  const words = [];
  let word = null;
  let quote = null;
  for (const ch of command) {
    if (quote) {
      if (ch === quote) quote = null;
      else word = (word ?? "") + ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      word = word ?? "";
    } else if (/\s/.test(ch)) {
      if (word !== null) words.push(word);
      word = null;
    } else if (/[|&;<>$`\\(){}*?]/.test(ch)) {
      return null;
    } else {
      word = (word ?? "") + ch;
    }
  }
  if (quote) return null;
  if (word !== null) words.push(word);
  return words;
}

const executable = (file) => {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

/** The Blender executable on this machine: the script's own absolute path, a usual install location, or one on PATH. */
function findBlender(fromScript) {
  if (fromScript && path.isAbsolute(fromScript) && executable(fromScript)) return { path: fromScript, evidence: "the path in the export script" };
  for (const candidate of BLENDER_CANDIDATES) if (executable(candidate)) return { path: candidate, evidence: "a usual install location" };
  for (const dir of (process.env.PATH ?? "").split(path.delimiter).filter((d) => path.isAbsolute(d))) {
    const candidate = path.join(dir, process.platform === "win32" ? "blender.exe" : "blender");
    if (executable(candidate)) return { path: candidate, evidence: "found on PATH" };
  }
  return null;
}

/** The folder holding the most files named <object><ext>; null unless it holds at least 3 and 80% of the objects. */
function perObjectFolder(files, objects, extensions) {
  const byDir = new Map();
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (!extensions.includes(ext)) continue;
    const name = path.basename(file, path.extname(file));
    if (!objects.has(name)) continue;
    const key = `${path.dirname(file)}\0${ext}`;
    byDir.set(key, (byDir.get(key) ?? 0) + 1);
  }
  const [key, count] = [...byDir].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  if (!key || count < 3 || count / objects.size < 0.8) return null;
  const [dir, ext] = key.split("\0");
  return { dir, ext, count };
}

/**
 * `scene.write` for a proposal with a scene (scene-only, or with tokens since 1.11.0): AI edits of 3D objects. Proposed only from evidence
 * (a .blend source per object, a package.json script that runs Blender with an export script,
 * a Blender executable on this machine) and never put into the binding: it is added, with the
 * agent key, only when the person asks for AI edits of 3D objects and agrees to what they cost.
 */
async function deriveSceneWrite({ project, packageJson, scene, rel, evidence, needsConfirmation, notes }) {
  if (!scene?.palette || !scene?.components || !scene?.materialToken) return false;
  const { materialAffix } = await import(pathToFileURL(path.join(TEMPLATE_DIR, "server", "config.mjs")).href);
  if (!materialAffix(scene.materialToken)) {
    notes.push(`scene.write is not proposed: the material rule ${scene.materialToken} does not name a token's material as prefix + name + suffix`);
    return false;
  }
  let objects;
  try {
    objects = new Set(Object.keys(JSON.parse(read(path.join(project, scene.components.source)))));
  } catch {
    return false;
  }
  const ignored = ignoredDirs(project);
  const files = walk(project, 5, (file) => [".blend", ".glb", ...PREVIEW_EXTENSIONS].includes(path.extname(file).toLowerCase()), ignored);
  const sources = perObjectFolder(files, objects, [".blend"]);
  if (!sources) {
    if (files.some((f) => f.toLowerCase().endsWith(".blend"))) notes.push("scene.write is not proposed: no folder holds a .blend file for most of the listed objects");
    return false;
  }
  const models = perObjectFolder(files, objects, [".glb"]);
  if (!models) return false;

  // ---- the export: a package.json script that runs Blender with a Python script
  const exports = [];
  for (const [name, command] of Object.entries(packageJson.scripts ?? {})) {
    if (typeof command !== "string") continue;
    const words = scriptWords(command);
    const at = words?.findIndex((word) => /^blender(\.exe)?$/i.test(path.basename(word))) ?? -1;
    if (at < 0) continue;
    const args = words.slice(at + 1);
    const script = args.findIndex((arg, i) => (arg === "-P" || arg === "--python") && args[i + 1]?.endsWith(".py"));
    if (script < 0) continue;
    const file = path.resolve(project, args[script + 1]);
    if (!isInside(file, project) || !fs.existsSync(file)) continue;
    exports.push({ name, command, executable: words[at], args, script: rel(file) });
  }
  exports.sort((a, b) => Number(/export/i.test(b.name + b.script)) - Number(/export/i.test(a.name + a.script)));
  const chosen = exports[0];
  if (!chosen) {
    notes.push(`scene.write is not proposed: ${sources.count} objects have a .blend source in ${rel(sources.dir)}, but no package.json script runs Blender with an export script`);
    return false;
  }
  if (chosen.args.includes("-y") || chosen.args.includes("--enable-autoexec")) {
    notes.push(`scene.write is not proposed: the script "${chosen.name}" enables scripts embedded in .blend files, which a run in a copy must not do`);
    return false;
  }
  const blender = findBlender(chosen.executable);
  if (!blender) {
    notes.push(`scene.write is not proposed: the script "${chosen.name}" runs Blender, but no Blender executable was found on this machine`);
    return false;
  }
  const separator = chosen.args.indexOf("--");
  const before = (separator < 0 ? chosen.args : chosen.args.slice(0, separator)).filter((arg) => arg !== "-b" && arg !== "--background" && arg !== "--factory-startup" && arg !== "--disable-autoexec" && arg !== "-666");
  const after = separator < 0 ? [] : chosen.args.slice(separator + 1);
  const added = ["-b", "--factory-startup", "--disable-autoexec"].filter((arg) => !chosen.args.includes(arg) && !(arg === "-b" && chosen.args.includes("--background")) && !(arg === "--disable-autoexec" && chosen.args.includes("-666")));
  const args = ["-b", "--factory-startup", "--disable-autoexec", ...before, "--", ...after, "{objects}"];

  const outputs = [`${rel(models.dir)}/{object}.glb`, scene.components.source];
  const previews = perObjectFolder(files, objects, PREVIEW_EXTENSIONS);
  if (previews) outputs.push(`${rel(previews.dir)}/{object}${previews.ext}`);
  const write = { blender: blender.path, source: `${rel(sources.dir)}/{object}.blend`, export: { args }, outputs };

  evidence.push({
    key: "scene.write",
    value: write,
    evidence: `${sources.count} of the ${objects.size} objects have a .blend source in ${rel(sources.dir)}; the script "${chosen.name}" runs Blender with ${chosen.script}; Blender: ${blender.path} (${blender.evidence}); ${models.count} models in ${rel(models.dir)}${previews ? `, ${previews.count} pictures in ${rel(previews.dir)}` : ""}`,
  });
  needsConfirmation.push({
    key: "scene.write",
    question: `AI requests can also change 3D objects: Code Layer recolors palette entries or gives a part another token's material in the objects' .blend sources, in a copy of the workspace, then runs "${chosen.name}" there for the affected objects and imports the result as one undoable change. This is left out of the binding: add it, together with the agent key, only if AI edits of 3D objects are wanted. Does the export regenerate exactly these outputs, and may it run with the arguments shown?`,
    proposed: write,
    facts: {
      script: { name: chosen.name, command: chosen.command },
      argumentsAdded: added,
      why: "-b runs without a window; --factory-startup loads no user preferences or add-ons (remove it if the export needs an add-on); --disable-autoexec keeps scripts embedded in the copied .blend files from running; {objects} becomes the affected object names",
      sources: { folder: rel(sources.dir), matching: sources.count, objects: objects.size },
      outputsNote: `${scene.components.source} is listed because exports often rewrite it; its object names must stay the same`,
      timeoutMs: "15 minutes by default (export.timeoutMs); each request affects at most 12 objects by default (maxObjects)",
    },
  });
  return true;
}

const CODE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mts", ".mjs"];

/** The project's typescript package, or null: the code is parsed with it. */
function typescriptOf(project) {
  try {
    return createRequire(path.join(project, "package.json")).resolve("typescript");
  } catch {
    return null;
  }
}

/** The code files in the project's src, app and stories folders, and patterns that cover them. */
function codeOf(project, accepted) {
  const ignored = ignoredDirs(project);
  const folders = ["src", "app", "stories"].filter((dir) => fs.existsSync(path.join(project, dir)) && fs.statSync(path.join(project, dir)).isDirectory());
  const code = folders.flatMap((dir) => walk(path.join(project, dir), 8, (file) => accepted.includes(path.extname(file).toLowerCase()), ignored));
  const extensions = accepted.filter((ext) => code.some((file) => file.toLowerCase().endsWith(ext))).map((ext) => ext.slice(1));
  const used = folders.filter((dir) => code.some((file) => isInside(file, path.join(project, dir))));
  return { code, used, files: used.map((dir) => `${dir}/**/*.${extensions.length > 1 ? `{${extensions.join(",")}}` : extensions[0]}`) };
}

/** The major version of the React the project has installed; of the range it asks for when it is not installed. Null without React. */
function reactMajor(project, packageJson) {
  const range = packageJson.dependencies?.react ?? packageJson.devDependencies?.react ?? packageJson.peerDependencies?.react;
  if (!range) return null;
  let version = range;
  try {
    version = JSON.parse(read(createRequire(path.join(project, "package.json")).resolve("react/package.json"))).version ?? range;
  } catch {
    version = range;
  }
  return Number(/\d+/.exec(version)?.[0] ?? 0);
}

/** A choice between two or more strings, as a prop's type or as a named type. */
const STRING_CHOICE = /[:=]\s*\|?\s*(["'])[\w -]+\1\s*\|\s*(["'])[\w -]+\2/;

/**
 * `components.variants` (since 1.17.0): switching a component's variant in the inspector. Proposed for a React 19
 * project (its development data names the place a component was rendered from) with typescript and at least one
 * component that has a choice between strings; never put in the binding.
 */
function deriveVariants({ project, packageJson, roots, rel, evidence, needsConfirmation, notes }) {
  const react = reactMajor(project, packageJson);
  if (react === null) return;
  const no = (why) => void notes.push(`components.variants is not proposed: ${why}`);
  if (react < 19) return no(`switching variants needs React 19 or later, and this project has React ${react}`);
  const typescript = typescriptOf(project);
  if (!typescript) return no("the project has no typescript package to read the components' types with");
  const { code, used, files } = codeOf(project, [".ts", ".tsx"]);
  const choices = code.filter((file) => roots.some((root) => isInside(file, root)) && !/\.(stories|test|spec)\.tsx?$/.test(file) && STRING_CHOICE.test(read(file)));
  if (choices.length === 0) return no("no component under components.roots has a property whose type is a choice between strings");
  const variants = { files };
  evidence.push({ key: "components.variants", value: variants, evidence: `React ${react}; typescript at ${rel(typescript)}; ${choices.length} file(s) under the component roots with a choice between strings: ${choices.slice(0, 5).map(rel).join(", ")}${choices.length > 5 ? ", …" : ""}` });
  needsConfirmation.push({
    key: "components.variants",
    question: "The variant of a selected component (a property that is a choice between strings, or a switch) can be changed in the inspector: Code Layer finds the one place in the code that sets it, previews the choice, and on Apply writes that one value there (undoable). In a story it writes only the current story's args. This is left out of the binding: add it only if switching variants is wanted. May the .ts and .tsx files these patterns match be changed this way?",
    proposed: variants,
    facts: { codeFiles: code.length, folders: used, react, typescript: rel(typescript), componentsWithChoices: choices.map(rel) },
  });
}

/**
 * `scene.swap` for a proposal with a scene (scene-only, or with tokens since 1.11.0): swapping a placed object for another listed one. Proposed when the
 * project has an object list, its own typescript package (the code is parsed with it) and a source folder;
 * with a picture per object and a three-number size per entry, the preview and size settings come along.
 */
function deriveSceneSwap({ project, scene, rel, evidence, needsConfirmation, notes }) {
  if (!scene?.components) return false;
  const typescript = typescriptOf(project);
  if (!typescript) {
    notes.push("scene.swap is not proposed: the project has no typescript package to read the stories' code with");
    return false;
  }
  const ignored = ignoredDirs(project);
  const { code, used, files } = codeOf(project, CODE_EXTENSIONS);
  if (code.length === 0) {
    notes.push("scene.swap is not proposed: no src, app or stories folder holds code");
    return false;
  }
  const swap = { files };

  let objects = null;
  let entries = null;
  try {
    entries = scene.components.source ? JSON.parse(read(path.join(project, scene.components.source))) : null;
    objects = new Set(entries ? Object.keys(entries) : scene.components.names);
  } catch {
    objects = new Set(scene.components.names ?? []);
  }
  const pictures = perObjectFolder(walk(project, 5, (file) => PREVIEW_EXTENSIONS.includes(path.extname(file).toLowerCase()), ignored), objects, PREVIEW_EXTENSIONS);
  if (pictures) swap.preview = `${rel(pictures.dir)}/{object}${pictures.ext}`;
  // A key whose value is three numbers for most entries: the object's size (Blender's order: x, y, z with z up).
  let sizeKey = null;
  if (entries && typeof entries === "object" && !Array.isArray(entries)) {
    const values = Object.values(entries).filter((v) => v && typeof v === "object");
    const keys = new Set(values.flatMap((v) => Object.keys(v)));
    for (const key of keys) {
      const count = values.filter((v) => Array.isArray(v[key]) && v[key].length === 3 && v[key].every((n) => typeof n === "number" && Number.isFinite(n))).length;
      if (values.length >= 3 && count / values.length >= 0.8) {
        sizeKey = { key, count, of: values.length };
        break;
      }
    }
  }
  if (sizeKey) swap.size = { key: sizeKey.key, width: 0, height: 2 };

  evidence.push({
    key: "scene.swap",
    value: swap,
    evidence: `${code.length} code files in ${used.join(", ")}; typescript at ${rel(typescript)}${pictures ? `; ${pictures.count} pictures in ${rel(pictures.dir)}` : ""}${sizeKey ? `; ${sizeKey.count} of ${sizeKey.of} objects in ${scene.components.source} have "${sizeKey.key}" as three numbers` : ""}`,
  });
  needsConfirmation.push({
    key: "scene.swap",
    question: `A placed 3D object can be swapped for another listed object: Code Layer finds where the story's code names it (a string equal to the object's name, in the files the story imports), and either writes the new name and size there at once (undoable), or, with the agent key, hands it to the AI, whose diff is shown before it is written. This is left out of the binding: add it only if swapping objects is wanted. May the stories' code in these files be changed this way${swap.size ? `, and is "${sizeKey.key}" width at index 0 and height at index 2 (x, y, z with z up; use 1 for height when y is up)` : ""}?`,
    proposed: swap,
    facts: { codeFiles: code.length, folders: used, typescript: rel(typescript), preview: swap.preview ?? null, size: sizeKey, maxLines: "an AI swap may change at most 30 lines by default (maxLines)" },
  });
  return true;
}

async function sceneOnlyProposal({ project, projectId, packageJson, scene, rel, bindingFile, base, evidence, needsConfirmation, issues, notes }) {
  const writable = await deriveSceneWrite({ project, packageJson, scene, rel, evidence, needsConfirmation, notes });
  deriveSceneSwap({ project, scene, rel, evidence, needsConfirmation, notes });
  notes.push(
    writable
      ? "no token entry related to this Storybook was found (inside it, loaded by its preview, or mirrored from outside): the proposal has no tokens. 3D objects can be inspected; with scene.write (proposed under needs confirmation, left out of the binding) and the agent key, AI requests can change them"
      : "no token entry related to this Storybook was found (inside it, loaded by its preview, or mirrored from outside): the proposal has no tokens. 3D objects can be inspected, nothing can be written",
  );
  const stateDir = path.join(path.dirname(project), ".code-layer", projectId);
  needsConfirmation.push({
    key: "stateDir",
    question: `Code Layer keeps its journal and backups in the state directory. It must be outside the Storybook project (or the dev server would serve it). ${writable ? "With scene.write, the backups of every imported 3D change (sources, models, pictures) are kept there." : "A scene-only binding writes nothing there today."} Is this location acceptable?`,
    proposed: rel(stateDir),
    facts: { absolute: stateDir, outsideStorybookRoot: !isInside(stateDir, project), exists: fs.existsSync(stateDir) },
  });
  evidence.push({ key: "projectId", value: projectId, evidence: packageJson.name ? `from the package name "${packageJson.name}"` : "from the folder name" });
  evidence.push({ key: "workspaceRoot", value: ".", evidence: "no file outside the Storybook project is referred to" });
  const binding = { schemaVersion: 1, projectId, apiPath: "/__code-layer", workspaceRoot: ".", stateDir: rel(stateDir), scene };
  const validated = await validateBinding({ projectRoot: project, bindingFile, text: JSON.stringify(binding) });
  issues.push(...validated.issues);
  const ok = !issues.some((i) => i.severity === "error");
  return { ok, result: ok ? "proposed" : "refused", ...base, binding };
}

/** Validate a confirmed binding and create the project's binding file. Never replaces an existing one. */
export async function writeBinding({ projectRoot, from }) {
  const project = path.resolve(projectRoot);
  const issues = [];
  const base = { projectRoot: project, issues, written: [] };
  const where = locateProject(project);
  issues.push(...where.issues);
  if (issues.some((i) => i.severity === "error")) return { ok: false, result: "refused", ...base };
  const bindingFile = path.join(where.installDir, BINDING_NAME);
  const relative = posixRelative(project, bindingFile);
  if (fs.existsSync(bindingFile)) {
    issues.push(error("binding-exists", `${relative} already exists and is the project's: it is not replaced. Edit it by hand, or remove it yourself first`, { path: relative }));
    return { ok: false, result: "refused", ...base };
  }
  const source = path.resolve(from);
  if (!fs.existsSync(source)) {
    issues.push(error("binding-missing", `${source} does not exist`, { path: source }));
    return { ok: false, result: "refused", ...base };
  }
  const text = fs.readFileSync(source, "utf8");
  const validated = await validateBinding({ projectRoot: project, bindingFile, text });
  issues.push(...validated.issues);
  if (issues.some((i) => i.severity === "error")) return { ok: false, result: "refused", ...base };
  writeAtomic(bindingFile, text);
  return { ok: true, result: "written", ...base, written: [relative] };
}

function formatText(outcome) {
  const lines = [`storybook-code-layer · binding ${outcome.result} · ${outcome.projectRoot}`];
  if (outcome.binding) {
    lines.push("", "Proposed binding (code-layer.config.json):", JSON.stringify(outcome.binding, null, 2));
    lines.push("", "Evidence:");
    for (const item of outcome.evidence) lines.push(`  ${item.key} = ${JSON.stringify(item.value)}`, `      ${item.evidence}`);
    lines.push("", `Needs your confirmation (${outcome.needsConfirmation.length}):`);
    for (const item of outcome.needsConfirmation) {
      lines.push(`  ${item.key}: ${item.question}`, `      proposed: ${JSON.stringify(item.proposed)}`);
      if (item.options?.length) lines.push(`      options: ${item.options.map((o) => JSON.stringify(o)).join(" | ")}`);
      if (item.facts) lines.push(`      facts: ${JSON.stringify(item.facts)}`);
    }
    const listed = [...outcome.candidates.checks.map((c) => ["check", c]), ...outcome.candidates.postApply.map((c) => ["post-apply", c])];
    if (listed.length > 0) {
      lines.push("", "Candidates (listed only, not adopted):");
      for (const [kind, c] of listed) lines.push(`  ${kind}: ${c.command}   (${c.source})`, `      ${c.confirm}`, ...(c.entry ? [`      entry: ${JSON.stringify(c.entry)}`] : []));
    }
  }
  if (outcome.notes?.length) lines.push("", "Notes:", ...outcome.notes.map((note) => `  ${note}`));
  if (outcome.written?.length) lines.push("", `Wrote ${outcome.written.join(", ")}. It is the project's file from now on.`);
  if (outcome.issues.length > 0) {
    lines.push("", `Issues (${outcome.issues.length}):`);
    for (const issue of outcome.issues) lines.push(`  ${issue.severity.padEnd(7)} ${issue.code}: ${issue.message}`);
  }
  lines.push("", `result: ${outcome.result}`);
  if (outcome.result === "proposed") lines.push("Nothing was written. Go through the items above with the person who owns the project, save the confirmed binding to a file, then run this script again with --write <file>.");
  return `${lines.join("\n")}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const argv = process.argv.slice(2);
  const parsed = parseDeriveArgs(argv);
  const wantsJson = argv.includes("--json");
  let outcome;
  if (!parsed.ok) outcome = { ok: false, result: "usage", projectRoot: null, issues: [error(parsed.error.code, parsed.error.message, parsed.error.flag ? { flag: parsed.error.flag } : {})] };
  else if (parsed.options.help) {
    process.stdout.write(`${DERIVE_USAGE}\n`);
    process.exit(0);
  } else {
    try {
      outcome = parsed.options.write ? await writeBinding({ projectRoot: parsed.options.projectRoot, from: parsed.options.write }) : await derive({ projectRoot: parsed.options.projectRoot });
    } catch (cause) {
      outcome = { ok: false, result: "failed", projectRoot: path.resolve(parsed.options.projectRoot), issues: [error("unexpected-error", cause.stack ?? cause.message)] };
    }
  }
  if (wantsJson) process.stdout.write(`${JSON.stringify(outcome, null, 2)}\n`);
  else {
    process.stdout.write(formatText({ evidence: [], needsConfirmation: [], candidates: { checks: [], postApply: [] }, notes: [], ...outcome }));
    if (outcome.result === "usage") process.stdout.write(`${DERIVE_USAGE}\n`);
  }
  // Not process.exit(): stdout to a pipe is asynchronous on macOS and would be cut at 8 KiB.
  process.exitCode = outcome.ok ? 0 : outcome.result === "usage" ? 2 : 1;
}
