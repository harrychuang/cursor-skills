// What the binding's `scene` key points at, read for the index: the palette
// (named hex colors, each with its line) and the list of object names. Both are
// read-only facts the preview uses to name the token of a 3D material and to
// tell a component root from a part. Nothing here writes.
import fs from "node:fs";

import { relativePosix } from "./paths.mjs";

/**
 * One named color per match, in three spellings:
 *   "leaf": "#93CF6B"   (JSON, Python, JS with quoted keys)
 *   leaf: "#93CF6B"     (JS object, YAML)
 *   --leaf: #93CF6B     (CSS custom properties)
 * The name may not start with a digit; the value is 3, 4, 6 or 8 hex digits.
 */
export const ENTRY = /(?:^|[\s,{;(])(?:["']([A-Za-z_][\w.-]*)["']|(?:--)?([A-Za-z_][\w.-]*))\s*[:=]\s*["']?(#(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3,4}))(?![0-9A-Fa-f])/g;

/** The first {...}, [...] or (...) block after `name` (assignment or key), as [start, end) offsets; null when absent. */
export function blockRange(text, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const head = new RegExp(`(?:^|[^\\w$.-])["']?${escaped}["']?\\s*(?::[^=\\n]*)?[:=]\\s*`, "m").exec(text);
  if (!head) return null;
  let at = head.index + head[0].length;
  const open = text[at];
  const close = { "{": "}", "[": "]", "(": ")" }[open];
  if (!close) return null;
  let depth = 0;
  let quote = null;
  for (let i = at; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if ((ch === "#" && (text[i + 1] === " " || text[i + 1] === "\t")) || (ch === "/" && text[i + 1] === "/")) {
      // A line comment (Python "# ", JS "//"): it may hold an apostrophe or a brace.
      const end = text.indexOf("\n", i);
      i = end === -1 ? text.length : end;
    } else if (ch === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 1;
    } else if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) return [at, i + 1];
    }
  }
  return null;
}

const lineAt = (text, offset) => {
  let line = 1;
  for (let i = 0; i < offset; i += 1) if (text.charCodeAt(i) === 10) line += 1;
  return line;
};

/** Named colors of a palette text. Duplicated names keep the first; `block` limits the search. */
export function parsePalette(text, block = null) {
  let start = 0;
  let end = text.length;
  if (block) {
    const range = blockRange(text, block);
    if (!range) return { entries: [], problem: `block "${block}" was not found` };
    [start, end] = range;
  }
  const part = text.slice(start, end);
  const entries = [];
  const seen = new Set();
  for (const match of part.matchAll(ENTRY)) {
    const name = match[1] ?? match[2];
    if (seen.has(name)) continue;
    seen.add(name);
    const offset = start + match.index + match[0].indexOf(name);
    entries.push({ name, value: match[3].toUpperCase(), line: lineAt(text, offset) });
  }
  return { entries, problem: entries.length === 0 ? "no named hex colors were found" : null };
}

/** Object names: the top-level keys of a JSON file, or the binding's list. */
function componentNames(components) {
  if (!components) return { names: [], problem: null };
  if (components.names) return { names: [...components.names], problem: null };
  try {
    const parsed = JSON.parse(fs.readFileSync(components.source, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { names: [], problem: "not a JSON object" };
    return { names: Object.keys(parsed), problem: null };
  } catch (error) {
    return { names: [], problem: error.message };
  }
}

/** Files the scene index depends on (for the index fingerprint). */
export function sceneFiles(config) {
  const scene = config.scene;
  if (!scene) return [];
  return [scene.palette?.source, scene.components?.source].filter(Boolean);
}

/** The `scene` part of GET /index, or null without a scene key. */
export function buildSceneIndex(config) {
  const scene = config.scene;
  if (!scene) return null;
  const problems = [];
  let palette = [];
  if (scene.palette) {
    try {
      const parsed = parsePalette(fs.readFileSync(scene.palette.source, "utf8"), scene.palette.block);
      palette = parsed.entries;
      if (parsed.problem) problems.push(`palette: ${parsed.problem}`);
    } catch (error) {
      problems.push(`palette: ${error.message}`);
    }
  }
  const components = componentNames(scene.components);
  if (components.problem) problems.push(`components: ${components.problem}`);
  return {
    palette: {
      file: scene.palette ? relativePosix(config.workspaceRoot, scene.palette.source) : null,
      block: scene.palette?.block ?? null,
      entries: palette,
    },
    materialToken: scene.materialToken,
    components: {
      file: scene.components?.source ? relativePosix(config.workspaceRoot, scene.components.source) : null,
      names: components.names,
    },
    units: scene.units,
    problems,
  };
}
