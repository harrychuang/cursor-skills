// Project binding: .storybook/code-layer/code-layer.config.json
// Relative paths resolve against the Storybook project root.
import fs from "node:fs";
import path from "node:path";

import { API_BASE } from "../shared/api-contract.mjs";
import { isInside, relativePosix } from "./paths.mjs";

export const CONFIG_FILE_NAME = "code-layer.config.json";

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.code = "config-invalid";
  }
}

const DEFAULT_LIMITS = {
  maxOperations: 50,
  maxApplyBodyBytes: 262144,
  maxOtherBodyBytes: 16384,
  maxStringLength: 512,
  // An AI request: the person's text, and the object reference sent with it as context.
  maxAgentTextChars: 2000,
  maxAgentReferenceBytes: 16384,
};

export const AGENT_CONFIRM_MODES = ["native-dialog", "terminal-code", "off"];
const AGENT_DEFAULTS = { maxFiles: 20000, maxBytes: 500 * 1024 * 1024, timeoutMs: 300000 };
const SCENE_WRITE_DEFAULTS = { exportTimeoutMs: 900000, maxObjects: 12 };
const SCENE_SWAP_DEFAULTS = { maxLines: 30 };

export const LOCALES = ["zh-Hant", "en"];
/** A token scope (since 1.13.0): `:root`, or an optional element name followed by classes and ids. */
export const SCOPE_PATTERN = /^(?::root|[a-zA-Z][a-zA-Z0-9-]*(?:[.#][A-Za-z_-][\w-]*)*|(?:[.#][A-Za-z_-][\w-]*)+)$/;
// A theme block (since 1.14.0): a compound selector on the scope element itself, with at least one class or id.
export const THEME_SELECTOR_PATTERN = /^(?:[a-zA-Z][a-zA-Z0-9-]*|:root)?(?:[.#][A-Za-z_-][\w-]*)+$/;
export const THEME_NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
export const DEFAULT_PAIRING = { containerSuffix: "-container-color", contentSuffix: "-text-color" };

function requireType(value, type, where) {
  const ok = type === "array" ? Array.isArray(value) : typeof value === type && value !== null;
  if (!ok) throw new ConfigError(`${where} must be ${type}`);
  return value;
}

function onlyKeys(object, allowed, where) {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) throw new ConfigError(`${where} has unknown key "${key}"`);
  }
}

export function configPathFor(configDir) {
  return path.join(configDir, "code-layer", CONFIG_FILE_NAME);
}

export function loadConfig({ projectRoot, configFile }) {
  const raw = JSON.parse(fs.readFileSync(configFile, "utf8"));
  return resolveConfig(raw, { projectRoot, configFile });
}

export function resolveConfig(raw, { projectRoot, configFile = null }) {
  requireType(raw, "object", "config");
  onlyKeys(raw, ["schemaVersion", "projectId", "apiPath", "workspaceRoot", "stateDir", "locale", "tokens", "components", "checks", "governance", "postApply", "limits", "agent", "scene"], "config");
  if (raw.schemaVersion !== 1) throw new ConfigError("config.schemaVersion must be 1");
  requireType(raw.projectId, "string", "config.projectId");
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(raw.projectId)) throw new ConfigError("config.projectId must be kebab-case");
  if ((raw.apiPath ?? API_BASE) !== API_BASE) throw new ConfigError(`config.apiPath must be ${API_BASE}`);
  const abs = (value, where) => path.resolve(projectRoot, requireType(value, "string", where));

  // A binding describes a CSS token system, a 3D scene, or both. Without tokens
  // the server only inspects (read-only, reason "no-token-system").
  if (raw.tokens === undefined && raw.scene === undefined) {
    throw new ConfigError("config needs tokens (a CSS token system), scene (3D inspection), or both");
  }
  const scene = resolveScene(raw.scene, abs);
  const hasTokens = raw.tokens !== undefined;
  const tokens = hasTokens ? requireType(raw.tokens, "object", "config.tokens") : null;
  // Since 1.11.0 tokens and 3D writes (scene.write, scene.swap) may share one
  // binding: an AI request follows what is selected, an element or a 3D object.
  if (tokens) {
    onlyKeys(tokens, ["prefix", "scope", "themes", "entry", "tiers", "readonlySources"], "config.tokens");
    requireType(tokens.prefix, "string", "config.tokens.prefix");
    requireType(tokens.entry, "object", "config.tokens.entry");
    // Since 1.13.0 the tokens may be declared on a selector other than :root. Only
    // a compound of an element name, classes and ids: written the same way by
    // postcss, the declaration scanner and the browser's CSSOM, so all three
    // compare it as a string.
    if (tokens.scope !== undefined && (typeof tokens.scope !== "string" || !SCOPE_PATTERN.test(tokens.scope))) {
      throw new ConfigError("config.tokens.scope must be :root or one compound selector of an element name, classes and ids");
    }
    // Since 1.14.0 theme blocks of the token files: each a compound selector that
    // the scope element itself matches when the theme is active.
    if (tokens.themes !== undefined) {
      if (!Array.isArray(tokens.themes) || tokens.themes.length < 1 || tokens.themes.length > 8) {
        throw new ConfigError("config.tokens.themes must list 1 to 8 themes");
      }
      const names = new Set();
      const selectors = new Set([tokens.scope ?? ":root"]);
      tokens.themes.forEach((theme, i) => {
        const where = `config.tokens.themes[${i}]`;
        requireType(theme, "object", where);
        onlyKeys(theme, ["name", "selector"], where);
        if (typeof theme.name !== "string" || !THEME_NAME_PATTERN.test(theme.name)) throw new ConfigError(`${where}.name must be lowercase letters, digits and hyphens, starting with a letter`);
        if (typeof theme.selector !== "string" || !THEME_SELECTOR_PATTERN.test(theme.selector)) throw new ConfigError(`${where}.selector must be one compound selector of classes and ids (optionally after an element name or :root)`);
        if (theme.selector === (tokens.scope ?? ":root")) throw new ConfigError(`${where}.selector is the scope`);
        if (names.has(theme.name)) throw new ConfigError(`${where}.name is used twice`);
        if (selectors.has(theme.selector)) throw new ConfigError(`${where}.selector is used twice`);
        names.add(theme.name);
        selectors.add(theme.selector);
      });
    }
  }
  const entry = tokens ? tokens.entry : null;
  const rawTiers = tokens ? requireType(tokens.tiers, "array", "config.tokens.tiers") : [];
  // Since 1.12.0 the three tiers may live in the entry file itself: then no tier
  // names a source, and each token's tier is read from its name prefix.
  const withSource = rawTiers.filter((tier) => tier !== null && typeof tier === "object" && tier.source !== undefined).length;
  if (withSource > 0 && withSource < rawTiers.length) {
    throw new ConfigError("config.tokens.tiers: every tier names its own source file, or none does");
  }
  const singleFile = rawTiers.length > 0 && withSource === 0;
  const entrySource = entry && singleFile ? abs(entry.source, "config.tokens.entry.source") : null;
  const entryMirror = entry && singleFile && entry.mirror ? abs(entry.mirror, "config.tokens.entry.mirror") : null;
  const tiers = rawTiers.map((tier, index) => {
    const where = `config.tokens.tiers[${index}]`;
    requireType(tier, "object", where);
    onlyKeys(tier, ["tier", "source", "mirror", "writable"], where);
    if (!["ref", "sys", "comp"].includes(tier.tier)) throw new ConfigError(`${where}.tier must be ref, sys or comp`);
    if (singleFile && tier.mirror !== undefined) throw new ConfigError(`${where}: a tier without source is mirrored by tokens.entry.mirror`);
    return {
      tier: tier.tier,
      source: singleFile ? entrySource : abs(tier.source, `${where}.source`),
      mirror: singleFile ? entryMirror : tier.mirror ? abs(tier.mirror, `${where}.mirror`) : null,
      writable: tier.writable === true,
    };
  });
  // comp and sys may be opened for re-binding; the reference tier holds raw values and is never written.
  if (tiers.some((t) => t.writable && t.tier === "ref")) {
    throw new ConfigError("the ref tier cannot be writable: reference tokens hold raw values");
  }
  if (raw.locale !== undefined && !LOCALES.includes(raw.locale)) {
    throw new ConfigError(`config.locale must be one of ${LOCALES.join(", ")}`);
  }

  // Component stylesheets belong to the token system: optional without one.
  const components = requireType(raw.components ?? (hasTokens ? undefined : { roots: [] }), "object", "config.components");
  onlyKeys(components, ["roots", "classPrefixes", "variants"], "config.components");
  const variants = resolveVariants(components.variants, hasTokens);

  const checks = requireType(raw.checks ?? [], "array", "config.checks").map((check, index) => {
    const where = `config.checks[${index}]`;
    requireType(check, "object", where);
    onlyKeys(check, ["id", "command", "args", "cwd", "appliesTo", "timeoutMs", "sha256"], where);
    requireType(check.id, "string", `${where}.id`);
    requireType(check.command, "string", `${where}.command`);
    requireType(check.args ?? [], "array", `${where}.args`);
    if (check.appliesTo !== "tokens") throw new ConfigError(`${where}.appliesTo must be "tokens"`);
    return {
      id: check.id,
      command: check.command,
      args: (check.args ?? []).map(String),
      cwd: check.cwd ?? "{candidateRoot}",
      appliesTo: check.appliesTo,
      timeoutMs: Number.isInteger(check.timeoutMs) ? check.timeoutMs : 60000,
      sha256: check.sha256 ?? null,
    };
  });

  const governanceRaw = requireType(raw.governance ?? {}, "object", "config.governance");
  onlyKeys(governanceRaw, ["componentSpecsDir", "pairing", "proseScan"], "config.governance");
  const pairingRaw = requireType(governanceRaw.pairing ?? {}, "object", "config.governance.pairing");
  onlyKeys(pairingRaw, ["containerSuffix", "contentSuffix"], "config.governance.pairing");
  const suffix = (value, fallback, where) => {
    if (value === undefined) return fallback;
    requireType(value, "string", where);
    if (!/^-[a-z0-9-]+$/.test(value)) throw new ConfigError(`${where} must start with "-" and use lower-case letters, digits and "-"`);
    return value;
  };
  if (governanceRaw.proseScan !== undefined && typeof governanceRaw.proseScan !== "boolean") {
    throw new ConfigError("config.governance.proseScan must be boolean");
  }
  const governance = {
    componentSpecsDir: governanceRaw.componentSpecsDir === undefined ? null : abs(governanceRaw.componentSpecsDir, "config.governance.componentSpecsDir"),
    pairing: {
      containerSuffix: suffix(pairingRaw.containerSuffix, DEFAULT_PAIRING.containerSuffix, "config.governance.pairing.containerSuffix"),
      contentSuffix: suffix(pairingRaw.contentSuffix, DEFAULT_PAIRING.contentSuffix, "config.governance.pairing.contentSuffix"),
    },
    proseScan: governanceRaw.proseScan ?? true,
  };

  const postApplyIds = new Set();
  const postApply = requireType(raw.postApply ?? [], "array", "config.postApply").map((entry, index) => {
    const where = `config.postApply[${index}]`;
    requireType(entry, "object", where);
    onlyKeys(entry, ["id", "command", "args", "cwd", "timeoutMs", "writes"], where);
    requireType(entry.id, "string", `${where}.id`);
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(entry.id)) throw new ConfigError(`${where}.id must be kebab-case`);
    if (postApplyIds.has(entry.id)) throw new ConfigError(`${where}.id is duplicated`);
    postApplyIds.add(entry.id);
    requireType(entry.command, "string", `${where}.command`);
    requireType(entry.args ?? [], "array", `${where}.args`);
    // Every command says what it writes, so one that would write inside the
    // Storybook root (and reload the page) can be refused at start.
    if (entry.writes === undefined) throw new ConfigError(`${where}.writes is required: list the paths this command writes`);
    requireType(entry.writes, "array", `${where}.writes`);
    if (entry.timeoutMs !== undefined && (!Number.isInteger(entry.timeoutMs) || entry.timeoutMs <= 0)) {
      throw new ConfigError(`${where}.timeoutMs must be a positive integer`);
    }
    return {
      id: entry.id,
      command: entry.command,
      args: (entry.args ?? []).map(String),
      cwd: entry.cwd === undefined ? projectRoot : abs(entry.cwd, `${where}.cwd`),
      timeoutMs: entry.timeoutMs ?? 120000,
      writes: entry.writes.map((p, i) => abs(p, `${where}.writes[${i}]`)),
    };
  });

  const agent = resolveAgent(raw.agent);
  const workspaceRoot = abs(raw.workspaceRoot ?? ".", "config.workspaceRoot");
  if (scene?.write) {
    // A run works on a copy of the workspace: everything it reads or regenerates must be inside it.
    const inside = (file, where) => {
      if (!isInside(workspaceRoot, file)) throw new ConfigError(`${where} must be inside the workspace root`);
      return relativePosix(workspaceRoot, file);
    };
    inside(scene.palette.source, "config.scene.palette.source");
    if (scene.components.source) inside(scene.components.source, "config.scene.components.source");
    scene.write.rel = {
      source: inside(scene.write.source, "config.scene.write.source"),
      outputs: scene.write.outputs.map((file, i) => inside(file, `config.scene.write.outputs[${i}]`)),
    };
  }
  if (scene?.swap) {
    // Swaps write the project's own source files: the globs must not reach outside the workspace.
    for (const [i, glob] of scene.swap.files.entries()) {
      if (!isInside(workspaceRoot, path.resolve(projectRoot, glob.replace(/[*?{].*$/, "")))) throw new ConfigError(`config.scene.swap.files[${i}] must stay inside the workspace root`);
    }
    if (scene.swap.preview && !isInside(workspaceRoot, scene.swap.preview)) throw new ConfigError("config.scene.swap.preview must be inside the workspace root");
  }

  return {
    configFile,
    projectRoot,
    projectId: raw.projectId,
    apiPath: API_BASE,
    workspaceRoot,
    stateDir: abs(requireType(raw.stateDir, "string", "config.stateDir"), "config.stateDir"),
    locale: raw.locale ?? null,
    tokens: tokens
      ? {
          prefix: tokens.prefix,
          scope: tokens.scope ?? ":root",
          themes: (tokens.themes ?? []).map((theme) => ({ name: theme.name, selector: theme.selector })),
          entry: {
            source: abs(entry.source, "config.tokens.entry.source"),
            mirror: entry.mirror ? abs(entry.mirror, "config.tokens.entry.mirror") : null,
          },
          tiers,
          layout: singleFile ? "single-file" : "tier-files",
          readonlySources: requireType(tokens.readonlySources ?? [], "array", "config.tokens.readonlySources").map((p, i) =>
            abs(p, `config.tokens.readonlySources[${i}]`),
          ),
        }
      : null,
    scene,
    components: {
      roots: requireType(components.roots, "array", "config.components.roots").map((p, i) => abs(p, `config.components.roots[${i}]`)),
      classPrefixes: requireType(components.classPrefixes ?? [], "array", "config.components.classPrefixes"),
      ...(variants ? { variants } : {}),
    },
    checks,
    governance,
    postApply,
    agent,
    limits: { ...DEFAULT_LIMITS, ...(raw.limits ?? {}) },
  };
}

/**
 * The optional `scene` key: how 3D objects in the stories map to the project's
 * sources. Every key is optional; `{}` still turns on nothing more than the
 * zero-configuration inspection that runs anyway. Returns null when absent.
 *   palette:       { source, block? } a file of named hex colors; block limits it to the
 *                  first brace-delimited block after that name (e.g. a Python dict PALETTE)
 *   materialToken: a regular expression whose first capture group is the token name
 *   components:    { source } a JSON file whose top-level keys are object names, or { names }
 *   units:         shown after dimensions (e.g. "m")
 *   write:         AI edits of 3D objects (see resolveSceneWrite)
 *   swap:          swapping an object for another listed one (see resolveSceneSwap)
 */
function resolveScene(raw, abs) {
  if (raw === undefined) return null;
  requireType(raw, "object", "config.scene");
  onlyKeys(raw, ["palette", "materialToken", "components", "units", "write", "swap"], "config.scene");
  let palette = null;
  if (raw.palette !== undefined) {
    requireType(raw.palette, "object", "config.scene.palette");
    onlyKeys(raw.palette, ["source", "block"], "config.scene.palette");
    if (raw.palette.block !== undefined && (typeof raw.palette.block !== "string" || !/^[A-Za-z_$][\w$.-]*$/.test(raw.palette.block))) {
      throw new ConfigError("config.scene.palette.block must be a name (letters, digits, _ . -)");
    }
    palette = { source: abs(raw.palette.source, "config.scene.palette.source"), block: raw.palette.block ?? null };
  }
  let materialToken = null;
  if (raw.materialToken !== undefined) {
    requireType(raw.materialToken, "string", "config.scene.materialToken");
    let pattern;
    try {
      pattern = new RegExp(raw.materialToken);
    } catch (error) {
      throw new ConfigError(`config.scene.materialToken is not a regular expression: ${error.message}`);
    }
    // One capture group at least: it is the token name.
    if (new RegExp(`${pattern.source}|`).exec("").length < 2) throw new ConfigError("config.scene.materialToken needs a capture group: the token name");
    materialToken = raw.materialToken;
  }
  let components = null;
  if (raw.components !== undefined) {
    requireType(raw.components, "object", "config.scene.components");
    onlyKeys(raw.components, ["source", "names"], "config.scene.components");
    if ((raw.components.source === undefined) === (raw.components.names === undefined)) {
      throw new ConfigError("config.scene.components needs exactly one of source (a JSON file) or names (a list)");
    }
    if (raw.components.names !== undefined) {
      requireType(raw.components.names, "array", "config.scene.components.names");
      if (!raw.components.names.every((name) => typeof name === "string" && name !== "")) throw new ConfigError("config.scene.components.names must be non-empty strings");
    }
    components = {
      source: raw.components.source === undefined ? null : abs(raw.components.source, "config.scene.components.source"),
      names: raw.components.names ?? null,
    };
  }
  if (raw.units !== undefined && (typeof raw.units !== "string" || raw.units.length > 8)) throw new ConfigError("config.scene.units must be a short string");
  const scene = { palette, materialToken, components, units: raw.units ?? null, write: null, swap: null };
  scene.write = resolveSceneWrite(raw.write, abs, scene);
  scene.swap = resolveSceneSwap(raw.swap, abs, scene);
  return scene;
}

/** 1 to 20 path patterns relative to the project root (`**`, `*`, `?`, `{a,b}`). */
function resolvePatterns(raw, where) {
  const files = requireType(raw, "array", where);
  if (files.length === 0 || files.length > 20) throw new ConfigError(`${where} must list 1 to 20 path patterns`);
  for (const [i, glob] of files.entries()) {
    if (typeof glob !== "string" || glob === "" || glob.startsWith("/") || glob.includes("\0") || glob.split("/").includes("..")) {
      throw new ConfigError(`${where}[${i}] must be a path pattern relative to the project root`);
    }
  }
  return [...files];
}

/**
 * The optional `components.variants` key (since 1.17.0): switching a React
 * component's string options and booleans where the source uses it.
 *   files: path patterns of the source files that may be searched and written
 * The token engine writes them, so the binding needs a token system.
 */
function resolveVariants(raw, hasTokens) {
  if (raw === undefined) return null;
  requireType(raw, "object", "config.components.variants");
  onlyKeys(raw, ["files"], "config.components.variants");
  if (!hasTokens) throw new ConfigError("config.components.variants needs tokens: variants are written by the token system's engine");
  return { files: resolvePatterns(raw.files, "config.components.variants.files") };
}

/**
 * The optional `scene.swap` key: swapping a placed object for another listed
 * one, by changing the name where the story's code places it.
 *   files:    globs relative to the project root (`**`, `*`, `?`, `{a,b}`) of the source
 *             files that may place objects; only these are searched and written
 *   preview:  optional image of an object, with {object} (png, jpg or webp)
 *   size:     optional { key, width, height }: the components file's entries hold a
 *             numeric array under `key`; width and height are indexes into it
 *   maxLines: how many lines an AI swap may add and remove in all (default 30)
 */
function resolveSceneSwap(raw, abs, scene) {
  if (raw === undefined) return null;
  requireType(raw, "object", "config.scene.swap");
  onlyKeys(raw, ["files", "preview", "size", "maxLines"], "config.scene.swap");
  if (!scene.components) throw new ConfigError("config.scene.swap needs scene.components: the objects a placed one can be swapped for");
  const files = resolvePatterns(raw.files, "config.scene.swap.files");
  let preview = null;
  if (raw.preview !== undefined) {
    requireType(raw.preview, "string", "config.scene.swap.preview");
    const placeholders = raw.preview.match(/\{[^}]*\}/g) ?? [];
    if (raw.preview === "" || path.isAbsolute(raw.preview) || placeholders.length !== 1 || placeholders[0] !== "{object}") {
      throw new ConfigError("config.scene.swap.preview must be a path relative to the project root with one {object}");
    }
    if (!/\.(png|jpe?g|webp)$/i.test(raw.preview)) throw new ConfigError("config.scene.swap.preview must name a png, jpg or webp image");
    preview = abs(raw.preview, "config.scene.swap.preview");
  }
  let size = null;
  if (raw.size !== undefined) {
    requireType(raw.size, "object", "config.scene.swap.size");
    onlyKeys(raw.size, ["key", "width", "height"], "config.scene.swap.size");
    if (typeof raw.size.key !== "string" || raw.size.key === "") throw new ConfigError("config.scene.swap.size.key must be a property name");
    for (const axis of ["width", "height"]) {
      if (!Number.isInteger(raw.size[axis]) || raw.size[axis] < 0 || raw.size[axis] > 15) throw new ConfigError(`config.scene.swap.size.${axis} must be an index from 0 to 15`);
    }
    size = { key: raw.size.key, width: raw.size.width, height: raw.size.height };
  }
  let maxLines = SCENE_SWAP_DEFAULTS.maxLines;
  if (raw.maxLines !== undefined) {
    if (!Number.isInteger(raw.maxLines) || raw.maxLines < 1 || raw.maxLines > 200) throw new ConfigError("config.scene.swap.maxLines must be an integer from 1 to 200");
    maxLines = raw.maxLines;
  }
  return { files, preview, size, maxLines };
}

/**
 * `^prefix(.+)suffix$` with literal prefix and suffix: how a token's material
 * is named, so a part can be given a token's material. Null for any other pattern.
 */
export function materialAffix(pattern) {
  const literal = String.raw`(?:\\[^A-Za-z0-9]|[^\\()[\]{}.*+?^$|])*`;
  const match = new RegExp(String.raw`^\^(${literal})\((?:\.\+|\[\^[^\]\\]+\]\+)\)(${literal})\$$`).exec(pattern ?? "");
  if (!match) return null;
  const unescape = (text) => text.replace(/\\(.)/g, "$1");
  return { prefix: unescape(match[1]), suffix: unescape(match[2]) };
}

/**
 * The optional `scene.write` key: AI edits of 3D objects. Code Layer applies
 * them to the objects' Blender sources in a copy of the workspace, then runs
 * the project's own export there.
 *   blender:    absolute path of the Blender executable
 *   source:     the source file of an object, with {object} (e.g. blender/source/{object}.blend)
 *   export:     { args, timeoutMs? } Blender arguments of the project's export; the element
 *               {objects} becomes the affected object names; must run in the background and
 *               with embedded scripts disabled
 *   outputs:    files the export regenerates; {object} marks one per object (one must be its .glb)
 *   maxObjects: how many objects one request may affect (each is exported and rendered again)
 */
function resolveSceneWrite(raw, abs, scene) {
  if (raw === undefined) return null;
  requireType(raw, "object", "config.scene.write");
  onlyKeys(raw, ["blender", "source", "export", "outputs", "maxObjects"], "config.scene.write");
  if (!scene.palette || !scene.components || !scene.materialToken) {
    throw new ConfigError("config.scene.write needs scene.palette, scene.components and scene.materialToken");
  }
  const affix = materialAffix(scene.materialToken);
  if (!affix) {
    throw new ConfigError("config.scene.write needs config.scene.materialToken of the form ^prefix(.+)suffix$ with literal text around the group, so the material of a token can be named");
  }
  if (typeof raw.blender !== "string" || !path.isAbsolute(raw.blender)) {
    throw new ConfigError("config.scene.write.blender must be the absolute path of the Blender executable");
  }
  const template = (value, where, needsObject) => {
    requireType(value, "string", where);
    if (value === "" || path.isAbsolute(value) || value.includes("\0")) throw new ConfigError(`${where} must be a path relative to the project root`);
    const placeholders = value.match(/\{[^}]*\}/g) ?? [];
    if (placeholders.some((p) => p !== "{object}") || placeholders.length > 1) throw new ConfigError(`${where} may contain only one placeholder, {object}`);
    if (needsObject && placeholders.length === 0) throw new ConfigError(`${where} must contain {object}`);
    return abs(value, where);
  };
  const source = template(raw.source, "config.scene.write.source", true);
  if (!source.endsWith(".blend")) throw new ConfigError("config.scene.write.source must name a .blend file");
  requireType(raw.export, "object", "config.scene.write.export");
  onlyKeys(raw.export, ["args", "timeoutMs"], "config.scene.write.export");
  const args = requireType(raw.export.args, "array", "config.scene.write.export.args");
  if (args.length > 64 || !args.every((arg) => typeof arg === "string" && arg.length > 0 && arg.length <= 1000)) {
    throw new ConfigError("config.scene.write.export.args must be 1 to 64 non-empty strings");
  }
  if (args.filter((arg) => arg === "{objects}").length !== 1 || args.some((arg) => arg !== "{objects}" && arg.includes("{objects}"))) {
    throw new ConfigError("config.scene.write.export.args must contain the element {objects} once, by itself");
  }
  if (!args.includes("-b") && !args.includes("--background")) throw new ConfigError("config.scene.write.export.args must contain -b: Blender runs without its window");
  if (!args.includes("--disable-autoexec") && !args.includes("-666")) {
    throw new ConfigError("config.scene.write.export.args must contain --disable-autoexec: scripts embedded in the copy's .blend files must not run");
  }
  if (args.includes("-y") || args.includes("--enable-autoexec")) throw new ConfigError("config.scene.write.export.args must not enable embedded scripts");
  const positive = (value, fallback, where, max = Infinity) => {
    if (value === undefined) return fallback;
    if (!Number.isInteger(value) || value <= 0 || value > max) throw new ConfigError(`${where} must be a positive integer${Number.isFinite(max) ? ` up to ${max}` : ""}`);
    return value;
  };
  const outputsRaw = requireType(raw.outputs, "array", "config.scene.write.outputs");
  if (outputsRaw.length === 0 || outputsRaw.length > 16) throw new ConfigError("config.scene.write.outputs must list 1 to 16 files");
  const outputs = outputsRaw.map((value, i) => template(value, `config.scene.write.outputs[${i}]`, false));
  if (!outputs.some((file) => file.includes("{object}") && /\.glb$/i.test(file))) {
    throw new ConfigError("config.scene.write.outputs must include the model of each object: a .glb path with {object}");
  }
  return {
    blender: raw.blender,
    source,
    exportArgs: [...args],
    exportTimeoutMs: positive(raw.export.timeoutMs, SCENE_WRITE_DEFAULTS.exportTimeoutMs, "config.scene.write.export.timeoutMs"),
    outputs,
    maxObjects: positive(raw.maxObjects, SCENE_WRITE_DEFAULTS.maxObjects, "config.scene.write.maxObjects", 200),
    affix,
  };
}

/**
 * The optional `agent` key: whether this project allows AI runs at all, and the
 * policy for them. Absent or `enabled: false` means no AI runs; the machine
 * also needs a runner file (see server/agent/runners.mjs) before any run starts.
 */
function resolveAgent(raw) {
  if (raw === undefined) return { enabled: false, confirm: null, allowedGlobs: null, workcopy: { exclude: [], maxFiles: AGENT_DEFAULTS.maxFiles, maxBytes: AGENT_DEFAULTS.maxBytes }, timeoutMs: AGENT_DEFAULTS.timeoutMs };
  requireType(raw, "object", "config.agent");
  onlyKeys(raw, ["enabled", "confirm", "allowedGlobs", "workcopy", "timeoutMs"], "config.agent");
  if (typeof raw.enabled !== "boolean") throw new ConfigError("config.agent.enabled must be true or false");
  if (raw.confirm !== undefined && !AGENT_CONFIRM_MODES.includes(raw.confirm)) {
    throw new ConfigError(`config.agent.confirm must be one of ${AGENT_CONFIRM_MODES.join(", ")}`);
  }
  let allowedGlobs = null;
  if (raw.allowedGlobs !== undefined) {
    requireType(raw.allowedGlobs, "array", "config.agent.allowedGlobs");
    allowedGlobs = raw.allowedGlobs.map((glob, i) => {
      if (typeof glob !== "string" || glob === "" || glob.startsWith("/") || glob.split("/").includes("..")) {
        throw new ConfigError(`config.agent.allowedGlobs[${i}] must be a path pattern relative to the workspace root`);
      }
      return glob;
    });
  }
  const workcopyRaw = requireType(raw.workcopy ?? {}, "object", "config.agent.workcopy");
  onlyKeys(workcopyRaw, ["exclude", "maxFiles", "maxBytes"], "config.agent.workcopy");
  const positive = (value, fallback, where) => {
    if (value === undefined) return fallback;
    if (!Number.isInteger(value) || value <= 0) throw new ConfigError(`${where} must be a positive integer`);
    return value;
  };
  const exclude = requireType(workcopyRaw.exclude ?? [], "array", "config.agent.workcopy.exclude").map((entry, i) => {
    if (typeof entry !== "string" || entry === "" || entry.startsWith("/") || entry.split("/").includes("..")) {
      throw new ConfigError(`config.agent.workcopy.exclude[${i}] must be a path relative to the workspace root`);
    }
    return entry.replace(/\/+$/, "");
  });
  return {
    enabled: raw.enabled,
    confirm: raw.confirm ?? null,
    allowedGlobs,
    workcopy: {
      exclude,
      maxFiles: positive(workcopyRaw.maxFiles, AGENT_DEFAULTS.maxFiles, "config.agent.workcopy.maxFiles"),
      maxBytes: positive(workcopyRaw.maxBytes, AGENT_DEFAULTS.maxBytes, "config.agent.workcopy.maxBytes"),
    },
    timeoutMs: positive(raw.timeoutMs, AGENT_DEFAULTS.timeoutMs, "config.agent.timeoutMs"),
  };
}
