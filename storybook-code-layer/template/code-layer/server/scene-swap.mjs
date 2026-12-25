// Swapping a placed 3D object for another listed one (`scene.swap`).
//
// Where an object is placed is the story's own code: a name string in an
// array, an object literal or a JSX attribute. The locator follows the dev
// server's module graph from the story's file, parses every file it may
// search with the project's own TypeScript, and lists the string literals
// whose text is the object's name, with the size number next to them.
//
// A direct swap (no AI) replaces one such literal and that number, and a
// direct resize only that number, after checking that the file is unchanged
// since it was located and that the result parses no worse. An AI swap is judged on its work copy: only the
// allowed files changed, within the line limit, with no new imports and no
// new syntax errors.
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { ApiError } from "../shared/api-contract.mjs";
import { lineChanges } from "./line-diff.mjs";
import { globToRegExp } from "./agent/scope-gate.mjs";
import { diffWorkCopy } from "./agent/workcopy.mjs";
import { isInside, relativePosix } from "./paths.mjs";
import { OBJECT_NAME, objectNames } from "./scene-edits.mjs";

/** How many modules the locator follows from a story's file. */
export const MAX_MODULES = 200;
/** How many files an AI swap may change at most (the story's files, candidate files first). */
export const MAX_SWAP_FILES = 20;
/** Lines of unified diff a review shows. */
export const MAX_REVIEW_LINES = 400;
const SIZE_MIN = 0.01;
const SIZE_MAX = 100;
const PREVIEW_TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

// ---- which files ------------------------------------------------------------------------

/** `src/**\/*.{ts,tsx}` → `src/**\/*.ts`, `src/**\/*.tsx`. */
export function expandBraces(glob) {
  const match = /\{([^{}]*)\}/.exec(glob);
  if (!match) return [glob];
  return match[1].split(",").flatMap((alt) => expandBraces(glob.slice(0, match.index) + alt + glob.slice(match.index + match[0].length)));
}

/** (absolute path) → whether `globs` (by default `scene.swap.files`) allow it: inside the workspace, outside node_modules, matching a glob. */
export function swapMatcher(config, globs = config.scene.swap.files) {
  const patterns = globs.flatMap(expandBraces).map(globToRegExp);
  return (abs) => {
    if (!isInside(config.workspaceRoot, abs)) return false;
    const rel = relativePosix(config.projectRoot, abs);
    if (rel.startsWith("../") || rel.split("/").includes("node_modules")) return false;
    return patterns.some((re) => re.test(rel));
  };
}

/** Every existing file the globs match now (the swap part of the writable set). */
export function swapFiles(config, { maxEntries = 50000, globs = config.scene.swap.files } = {}) {
  const match = swapMatcher(config, globs);
  const bases = new Set(
    globs.flatMap(expandBraces).map((glob) => {
      const segments = glob.split("/");
      const wild = segments.findIndex((segment) => /[*?]/.test(segment));
      return path.resolve(config.projectRoot, (wild === -1 ? segments.slice(0, -1) : segments.slice(0, wild)).join("/"));
    }),
  );
  const found = new Set();
  let visited = 0;
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      visited += 1;
      if (visited > maxEntries) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
        walk(full);
      } else if (entry.isFile() && match(full)) found.add(full);
    }
  };
  for (const base of bases) if (!isInside(config.stateDir, base)) walk(base);
  return [...found].sort();
}

// ---- TypeScript -------------------------------------------------------------------------

const typescripts = new Map();

/** The project's own `typescript` package, or null. */
export function loadTypeScript(projectRoot) {
  if (typescripts.has(projectRoot)) return typescripts.get(projectRoot);
  let ts = null;
  try {
    ts = createRequire(path.join(projectRoot, "package.json"))("typescript");
    if (typeof ts?.createSourceFile !== "function") ts = null;
  } catch {
    ts = null;
  }
  typescripts.set(projectRoot, ts);
  return ts;
}

function scriptKind(ts, file) {
  const kinds = { ".ts": ts.ScriptKind.TS, ".mts": ts.ScriptKind.TS, ".cts": ts.ScriptKind.TS, ".tsx": ts.ScriptKind.TSX, ".js": ts.ScriptKind.JS, ".mjs": ts.ScriptKind.JS, ".cjs": ts.ScriptKind.JS, ".jsx": ts.ScriptKind.JSX };
  return kinds[path.extname(file).toLowerCase()] ?? ts.ScriptKind.TSX;
}

export function parse(ts, file, text) {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
}

/** How many syntax errors the file has (TypeScript's parser; no type checking). */
export function syntaxErrors(ts, file, text) {
  const source = parse(ts, file, text);
  if (Array.isArray(source.parseDiagnostics)) return source.parseDiagnostics.length;
  return ts.transpileModule(text, { fileName: file, reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit?.Preserve ?? 1 } }).diagnostics?.length ?? 0;
}

/** Import and export declarations with a module, `import()` and `require()` calls. */
export function importCount(ts, file, text) {
  const source = parse(ts, file, text);
  let count = 0;
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isImportEqualsDeclaration(node)) count += 1;
    else if (ts.isExportDeclaration(node) && node.moduleSpecifier) count += 1;
    else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require"))) count += 1;
    else if (ts.isImportTypeNode?.(node)) count += 1;
    ts.forEachChild(node, visit);
  };
  visit(source);
  return count;
}

// ---- locating ---------------------------------------------------------------------------

const COMPARISONS = new Set(["EqualsEqualsEqualsToken", "ExclamationEqualsEqualsToken", "EqualsEqualsToken", "ExclamationEqualsToken"]);

/** Whether a string literal can be where an object is placed (not a type, a key, a module, a comparison, a lookup or a method argument). */
function placementLiteral(ts, node) {
  const parent = node.parent;
  if (!parent) return false;
  if (ts.isLiteralTypeNode(parent)) return false;
  if ("name" in parent && parent.name === node) return false;
  if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isExternalModuleReference(parent)) return false;
  if (ts.isCallExpression(parent) && (parent.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(parent.expression) && parent.expression.text === "require"))) return false;
  if (ts.isElementAccessExpression(parent) && parent.argumentExpression === node) return false;
  // A method's argument (`c.part('star')`, `c.glow('star', …)`) names a part or looks something up; it places nothing.
  if (ts.isCallExpression(parent) && parent.arguments.includes(node) && (ts.isPropertyAccessExpression(parent.expression) || ts.isElementAccessExpression(parent.expression))) return false;
  if (ts.isCaseClause(parent)) return false;
  if (ts.isBinaryExpression(parent) && COMPARISONS.has(ts.SyntaxKind[parent.operatorToken.kind])) return false;
  return true;
}

function propertyName(ts, name) {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
  return null;
}

/** The size number next to a placement literal: { start, end, value } or null. */
function sizeNumber(ts, source, node) {
  const span = (n) => ({ start: n.getStart(source), end: n.getEnd(), value: Number(n.text) });
  const parent = node.parent;
  if (ts.isArrayLiteralExpression(parent)) {
    const next = parent.elements[parent.elements.indexOf(node) + 1];
    return next && ts.isNumericLiteral(next) ? span(next) : null;
  }
  if (ts.isPropertyAssignment(parent) && parent.initializer === node && ts.isObjectLiteralExpression(parent.parent)) {
    const scale = parent.parent.properties.find((p) => ts.isPropertyAssignment(p) && propertyName(ts, p.name) === "scale");
    return scale && ts.isNumericLiteral(scale.initializer) ? span(scale.initializer) : null;
  }
  const attribute = ts.isJsxExpression(parent) ? parent.parent : parent;
  if (attribute && ts.isJsxAttribute(attribute) && ts.isJsxAttributes(attribute.parent)) {
    const scale = attribute.parent.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(source) === "scale");
    const value = scale?.initializer && ts.isJsxExpression(scale.initializer) ? scale.initializer.expression : null;
    return value && ts.isNumericLiteral(value) ? span(value) : null;
  }
  return null;
}

/** Every placement literal of `name` in one file's text. */
export function findCandidates(ts, file, text, name) {
  const source = parse(ts, file, text);
  const found = [];
  const visit = (node) => {
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text === name && placementLiteral(ts, node)) {
      const start = node.getStart(source);
      const { line } = source.getLineAndCharacterOfPosition(start);
      const lineStart = ts.getPositionOfLineAndCharacter(source, line, 0);
      const lineEnd = text.indexOf("\n", start);
      const lineText = text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd).replace(/\r$/, "").trim();
      found.push({ start, end: node.getEnd(), line: line + 1, text: lineText.length > 240 ? `${lineText.slice(0, 239)}…` : lineText, size: sizeNumber(ts, source, node) });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/**
 * The files a story uses that swaps may search and change, breadth first from
 * the story's file through the module graph. graph.imports(abs) → absolute
 * paths of what that module imports, or null when it is not in the graph.
 */
export function storyFiles({ config, graph, storyFile }) {
  if (typeof storyFile !== "string" || storyFile === "" || storyFile.length > 500 || storyFile.includes("\0")) return { problem: "swap-story-file-unknown" };
  const start = path.resolve(config.projectRoot, storyFile.split("?")[0]);
  if (!isInside(config.workspaceRoot, start) || !graph || graph.imports(start) === null) return { problem: "swap-story-file-unknown" };
  const match = swapMatcher(config);
  const seen = new Set([start]);
  const queue = [start];
  const files = [];
  while (queue.length > 0) {
    const file = queue.shift();
    if (match(file) && fs.existsSync(file)) files.push(file);
    for (const dep of graph.imports(file) ?? []) {
      const clean = dep.split("?")[0];
      if (seen.size >= MAX_MODULES || seen.has(clean) || !isInside(config.workspaceRoot, clean) || clean.split(path.sep).includes("node_modules")) continue;
      seen.add(clean);
      queue.push(clean);
    }
  }
  return { files };
}

/** The listed object names, as a Set. */
export function listedNames(config) {
  return new Set(objectNames(config, config.workspaceRoot));
}

/**
 * Where the story places `object`: { candidates, files } or { problem }.
 * Candidate: { file (workspace-relative), start, end, line, text, hash, size }.
 */
export function locate({ config, ts, graph, storyFile, object }) {
  if (!ts) return { problem: "swap-needs-typescript", candidates: [], files: [] };
  if (typeof object !== "string" || !OBJECT_NAME.test(object)) throw new ApiError("schema-invalid", "object must be an object name");
  const story = storyFiles({ config, graph, storyFile });
  if (story.problem) return { problem: story.problem, candidates: [], files: [] };
  const candidates = [];
  for (const abs of story.files) {
    const bytes = fs.readFileSync(abs);
    const text = bytes.toString("utf8");
    if (!text.includes(object)) continue;
    const hash = sha256(bytes);
    const file = relativePosix(config.workspaceRoot, abs);
    for (const found of findCandidates(ts, abs, text, object)) candidates.push({ file, hash, ...found });
  }
  const files = story.files.map((abs) => relativePosix(config.workspaceRoot, abs));
  return { problem: candidates.length ? null : "swap-not-found", candidates, files };
}

/** Files an AI swap may change: the story's files, candidate files first, at most MAX_SWAP_FILES. */
export function swapAllowedFiles(located) {
  const first = [...new Set(located.candidates.map((c) => c.file))];
  return [...first, ...located.files.filter((file) => !first.includes(file))].slice(0, MAX_SWAP_FILES);
}

// ---- a direct swap or resize ------------------------------------------------------------

/** "0.85", never an exponent; at most three decimals. */
export function formatSize(value) {
  return String(Number(value.toFixed(3)));
}

/** `{ file, start, end, hash }`: a place as locate() gave it. */
function candidateBody(c, fail) {
  if (!c || typeof c !== "object" || Array.isArray(c) || Object.keys(c).some((key) => !["file", "start", "end", "hash"].includes(key))) fail("candidate must be { file, start, end, hash }");
  if (typeof c.file !== "string" || c.file === "" || c.file.length > 500 || c.file.includes("\0") || path.isAbsolute(c.file)) fail("candidate.file must be a workspace-relative path");
  if (!Number.isInteger(c.start) || !Number.isInteger(c.end) || c.start < 0 || c.end <= c.start) fail("candidate.start and end must be offsets");
  if (typeof c.hash !== "string" || !/^[0-9a-f]{64}$/.test(c.hash)) fail("candidate.hash must be a SHA-256");
}

const validSize = (value) => typeof value === "number" && Number.isFinite(value) && value >= SIZE_MIN && value <= SIZE_MAX;

function requestBody(body, keys) {
  const fail = (message) => {
    throw new ApiError("schema-invalid", message);
  };
  if (!body || typeof body !== "object" || Array.isArray(body)) fail("body must be an object");
  for (const key of Object.keys(body)) if (!keys.includes(key)) fail(`body has unknown key "${key}"`);
  if (typeof body.object !== "string" || !OBJECT_NAME.test(body.object)) fail("object must be an object name");
  candidateBody(body.candidate, fail);
  return fail;
}

function swapBody(body) {
  const fail = requestBody(body, ["object", "to", "candidate", "size"]);
  if (typeof body.to !== "string" || !OBJECT_NAME.test(body.to)) fail("to must be an object name");
  if (body.size !== undefined && !validSize(body.size)) fail(`size must be a number from ${SIZE_MIN} to ${SIZE_MAX}`);
  return body;
}

function resizeBody(body) {
  const fail = requestBody(body, ["object", "candidate", "size"]);
  if (!validSize(body.size)) fail(`size must be a number from ${SIZE_MIN} to ${SIZE_MAX}`);
  return body;
}

/**
 * The located place a direct write is for, as it is now: { abs, text, beforeBytes, found }.
 * Refuses with read-only (a file scene.swap.files does not allow) or stale-file.
 */
function placeNow({ config, ts, object, candidate }) {
  const abs = path.resolve(config.workspaceRoot, candidate.file);
  if (!swapMatcher(config)(abs)) throw new ApiError("read-only", `${candidate.file} is not one of the files config.scene.swap.files allows`, { file: candidate.file });
  const beforeBytes = fs.readFileSync(abs);
  const stale = () => new ApiError("stale-file", `${candidate.file} changed after the object was located; locate it again`, { file: candidate.file });
  if (sha256(beforeBytes) !== candidate.hash) throw stale();
  const text = beforeBytes.toString("utf8");
  const found = findCandidates(ts, abs, text, object).find((c) => c.start === candidate.start && c.end === candidate.end);
  if (!found) throw stale();
  return { abs, text, beforeBytes, found };
}

/** The bytes after replacing `spans` in the place's file: refused with swap-syntax when it would parse worse. */
function placePlan({ ts, rel, place, spans, what }) {
  const { abs, text, beforeBytes, found } = place;
  let after = text;
  for (const span of [...spans].sort((a, b) => b.start - a.start)) after = after.slice(0, span.start) + span.text + after.slice(span.end);
  if (syntaxErrors(ts, abs, after) > syntaxErrors(ts, abs, text)) throw new ApiError("swap-syntax", `the ${what} file would not parse as before`);
  const lineOf = (value) => {
    const startOfLine = value.lastIndexOf("\n", found.start - 1) + 1;
    const endOfLine = value.indexOf("\n", found.start);
    return value.slice(startOfLine, endOfLine === -1 ? value.length : endOfLine).replace(/\r$/, "").trim();
  };
  return { abs, rel, beforeBytes, newBytes: Buffer.from(after, "utf8"), line: found.line, before: lineOf(text), after: lineOf(after) };
}

/**
 * The bytes a direct swap would write: { abs, rel, beforeBytes, newBytes, line, before, after }.
 * Refuses with stale-file, swap-target-invalid, swap-size-invalid or swap-syntax.
 */
export function planSwap({ config, ts, body, names = listedNames(config) }) {
  if (!ts) throw new ApiError("swap-needs-typescript", "swapping objects needs the project's typescript package");
  const request = swapBody(body);
  if (!names.has(request.object)) throw new ApiError("swap-target-invalid", `${request.object} is not in the binding's object list`);
  if (!names.has(request.to) || request.to === request.object) throw new ApiError("swap-target-invalid", `${request.to} is not another object of the binding's list`, { to: request.to });
  const place = placeNow({ config, ts, object: request.object, candidate: request.candidate });
  const { text, found } = place;
  const quote = text[found.start];
  const spans = [{ start: found.start, end: found.end, text: `${quote}${request.to}${quote}` }];
  if (request.size !== undefined) {
    if (!found.size) throw new ApiError("swap-size-invalid", "this place has no size number to change");
    spans.push({ start: found.size.start, end: found.size.end, text: formatSize(request.size) });
  }
  return placePlan({ ts, rel: request.candidate.file, place, spans, what: "swapped" });
}

/**
 * The bytes a direct resize would write: only the place's size number changes.
 * { abs, rel, beforeBytes, newBytes, line, before, after, from, to }.
 * Refuses with schema-invalid (also when the size would not change), swap-target-invalid,
 * read-only, stale-file, swap-size-invalid (no size number there) or swap-syntax.
 */
export function planResize({ config, ts, body, names = listedNames(config) }) {
  if (!ts) throw new ApiError("swap-needs-typescript", "resizing objects needs the project's typescript package");
  const request = resizeBody(body);
  if (!names.has(request.object)) throw new ApiError("swap-target-invalid", `${request.object} is not in the binding's object list`);
  const place = placeNow({ config, ts, object: request.object, candidate: request.candidate });
  const { found } = place;
  if (!found.size) throw new ApiError("swap-size-invalid", "this place has no size number to change");
  const text = formatSize(request.size);
  const to = Number(text);
  if (to === found.size.value) throw new ApiError("schema-invalid", `the size is already ${text}`);
  const plan = placePlan({ ts, rel: request.candidate.file, place, spans: [{ start: found.size.start, end: found.size.end, text }], what: "resized" });
  return { ...plan, from: found.size.value, to };
}

// ---- an AI swap --------------------------------------------------------------------------

/** A unified diff of one file (3 lines of context), as lines. */
export function unifiedDiff(file, before, after, context = 3) {
  const a = before.split("\n");
  const b = after.split("\n");
  // Myers would be shorter; an LCS table is enough for the small files and small changes swaps make.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  const x = a.slice(start, endA);
  const y = b.slice(start, endB);
  const ops = [];
  if (x.length * y.length > 4_000_000) {
    for (const line of x) ops.push(["-", line]);
    for (const line of y) ops.push(["+", line]);
  } else {
    const table = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
    for (let i = x.length - 1; i >= 0; i -= 1) for (let j = y.length - 1; j >= 0; j -= 1) table[i][j] = x[i] === y[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    let i = 0;
    let j = 0;
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) {
        ops.push([" ", x[i]]);
        i += 1;
        j += 1;
      } else if (i < x.length && (j === y.length || table[i + 1][j] >= table[i][j + 1])) {
        ops.push(["-", x[i]]);
        i += 1;
      } else {
        ops.push(["+", y[j]]);
        j += 1;
      }
    }
  }
  const before0 = a.slice(Math.max(0, start - context), start).map((line) => [" ", line]);
  const after0 = a.slice(endA, Math.min(a.length, endA + context)).map((line) => [" ", line]);
  const lines = [`--- ${file}`, `+++ ${file}`, `@@ -${Math.max(1, start - context + 1)} +${Math.max(1, start - context + 1)} @@`];
  for (const [mark, line] of [...before0, ...ops, ...after0]) lines.push(`${mark}${line}`);
  return lines;
}

/** How many times `name` appears in the lines, ignoring case. */
function occurrences(lines, name) {
  const pattern = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  return lines.reduce((sum, line) => sum + (line.match(pattern)?.length ?? 0), 0);
}

/**
 * Gate S, on the copy after the agent: { ok: true, changes, diff, lines } or { ok: false, violations }.
 * allowed: workspace-relative files the agent may change; swap: the result's { from, to }.
 */
export function judgeSwapRun({ config, ts, copyRoot, snapshot, allowed, swap, names = listedNames(config) }) {
  const diff = diffWorkCopy(copyRoot, snapshot);
  const violations = [];
  for (const file of diff.created) violations.push({ code: "file-created", path: file });
  for (const file of diff.deleted) violations.push({ code: "file-deleted", path: file });
  for (const file of diff.modified) if (!allowed.includes(file)) violations.push({ code: "outside-allowed-set", path: file, detail: "only the files of the story may change" });
  if (violations.length) return { ok: false, violations };
  if (diff.modified.length === 0) return { ok: false, violations: [{ code: "no-changes" }] };
  if (!swap || typeof swap.to !== "string" || !names.has(swap.to)) return { ok: false, violations: [{ code: "swap-target-invalid", detail: `${swap?.to ?? "(none)"} is not in the binding's object list` }] };
  let added = 0;
  let removed = 0;
  const addedText = [];
  const removedText = [];
  const diffLines = [];
  for (const file of diff.modified) {
    const beforeBytes = fs.readFileSync(path.join(config.workspaceRoot, file));
    if (sha256(beforeBytes) !== snapshot.get(file)) return { ok: false, violations: [{ code: "stale-base", path: file, detail: "changed in the project while the AI was working" }] };
    const before = beforeBytes.toString("utf8");
    const after = fs.readFileSync(path.join(copyRoot, file), "utf8");
    const counted = lineChanges(before, after);
    added += counted.added;
    removed += counted.removed;
    const lines = unifiedDiff(file, before, after);
    for (const line of lines.slice(3)) {
      if (line.startsWith("+")) addedText.push(line.slice(1));
      else if (line.startsWith("-")) removedText.push(line.slice(1));
    }
    diffLines.push(...lines);
    const abs = path.join(copyRoot, file);
    if (syntaxErrors(ts, abs, after) > syntaxErrors(ts, abs, before)) violations.push({ code: "swap-syntax", path: file, detail: "the file has more syntax errors than before" });
    if (importCount(ts, abs, after) > importCount(ts, abs, before)) violations.push({ code: "swap-new-import", path: file, detail: "imports, import() and require() may not be added" });
  }
  if (added + removed > config.scene.swap.maxLines) violations.push({ code: "swap-too-many-lines", detail: `${added + removed} lines changed; the limit is ${config.scene.swap.maxLines}` });
  // The new name must be put somewhere: more often in the added lines than in the removed ones (ignoring case).
  if (occurrences(addedText, swap.to) <= occurrences(removedText, swap.to)) violations.push({ code: "swap-target-missing", detail: `${swap.to} is not added by the change` });
  if (violations.length) return { ok: false, violations };
  return {
    ok: true,
    changes: diff.modified.map((file) => ({ path: file, role: "swap-source" })),
    diff: diffLines.length > MAX_REVIEW_LINES ? [...diffLines.slice(0, MAX_REVIEW_LINES), `… ${diffLines.length - MAX_REVIEW_LINES} more lines`] : diffLines,
    lines: { added, removed },
  };
}

// ---- the picker ------------------------------------------------------------------------

/** The listed objects with their [width, height] when `scene.swap.size` says where to find them. */
export function swapObjects(config) {
  const names = [...listedNames(config)].sort();
  const size = config.scene.swap.size;
  let entries = null;
  if (size && config.scene.components.source) {
    try {
      entries = JSON.parse(fs.readFileSync(config.scene.components.source, "utf8"));
    } catch {
      entries = null;
    }
  }
  return names.map((name) => {
    const raw = entries?.[name]?.[size?.key];
    const w = Array.isArray(raw) ? Number(raw[size.width]) : NaN;
    const h = Array.isArray(raw) ? Number(raw[size.height]) : NaN;
    return { name, size: Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? [w, h] : null, preview: Boolean(config.scene.swap.preview) };
  });
}

/** An object's preview image as { type, data (base64) }. */
export function previewImage(config, name) {
  if (!config.scene.swap.preview) throw new ApiError("not-found", "the binding has no scene.swap.preview");
  if (typeof name !== "string" || !OBJECT_NAME.test(name) || !listedNames(config).has(name)) throw new ApiError("not-found", `${name} is not a listed object`);
  const abs = config.scene.swap.preview.replace("{object}", name);
  const type = PREVIEW_TYPES[path.extname(abs).toLowerCase()];
  if (!type || !isInside(config.workspaceRoot, abs)) throw new ApiError("not-found", "no preview");
  let stat;
  try {
    stat = fs.lstatSync(abs);
  } catch {
    throw new ApiError("not-found", `no preview for ${name}`);
  }
  if (!stat.isFile() || stat.size > 4 * 1024 * 1024) throw new ApiError("not-found", `no preview for ${name}`);
  return { ok: true, type, data: fs.readFileSync(abs).toString("base64") };
}
