// What an AI run may do to 3D objects, checked before and after Blender.
//
// The agent has file tools only. It may change the colors of existing palette
// entries (text inside the palette block, nothing else) and list part
// assignments in its result ({ object, part?, from?, token }). Code Layer then
// applies both to the objects' Blender sources in the copy and runs the
// project's export there (scene-build.mjs). These checks decide whether that
// may start (gate A) and whether what the export produced may be imported
// (gate B). Nothing here writes.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { relativePosix } from "./paths.mjs";
import { ENTRY, blockRange, parsePalette } from "./scene-index.mjs";
import { diffWorkCopy } from "./agent/workcopy.mjs";

/** Object names that may appear in a path and on a command line. Others are not editable. */
export const OBJECT_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
export const MAX_ASSIGNMENTS = 50;
const HEX6 = /^#[0-9A-Fa-f]{6}$/;

export const objectPath = (template, object) => template.replace("{object}", object);

/** Workspace-relative paths of the binding's scene files. */
export function sceneRel(config) {
  const rel = (abs) => relativePosix(config.workspaceRoot, abs);
  // A binding with scene.swap only has no palette writes, sources or outputs.
  const write = config.scene.write;
  return {
    palette: config.scene.palette ? rel(config.scene.palette.source) : null,
    components: config.scene.components?.source ? rel(config.scene.components.source) : null,
    source: write?.rel.source ?? null,
    outputs: write?.rel.outputs ?? [],
    model: write?.rel.outputs.find((file) => file.includes("{object}") && /\.glb$/i.test(file)) ?? null,
  };
}

// ---- models ---------------------------------------------------------------------------

/** Parts of a GLB: every node with a mesh, with the names of the materials its primitives use. */
export function glbParts(bytes) {
  if (bytes.length < 20 || bytes.readUInt32LE(0) !== 0x46546c67) throw new Error("not a GLB file");
  const length = bytes.readUInt32LE(12);
  if (bytes.readUInt32LE(16) !== 0x4e4f534a || 20 + length > bytes.length) throw new Error("the GLB has no JSON chunk");
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString("utf8"));
  const materials = (json.materials ?? []).map((m) => (typeof m?.name === "string" ? m.name : ""));
  const parts = [];
  for (const node of json.nodes ?? []) {
    if (!Number.isInteger(node?.mesh)) continue;
    const primitives = json.meshes?.[node.mesh]?.primitives ?? [];
    const names = [...new Set(primitives.map((p) => (Number.isInteger(p?.material) ? materials[p.material] : "")).filter(Boolean))];
    parts.push({ name: typeof node.name === "string" ? node.name : "", materials: names });
  }
  return parts;
}

/** Object names from the binding: the top-level keys of the list file under `root`, or the listed names. */
export function objectNames(config, root) {
  const components = config.scene.components;
  let names;
  if (components.names) names = components.names;
  else {
    const parsed = JSON.parse(fs.readFileSync(path.join(root, sceneRel(config).components), "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("the object list is not a JSON object");
    names = Object.keys(parsed);
  }
  return names.filter((name) => OBJECT_NAME.test(name));
}

/**
 * Every listed object under `root` (the workspace or a copy): its source, its
 * model, and the palette tokens each part's materials carry.
 * Returns Map<name, { name, source, model, parts: [{ name, tokens }], tokens: Set, problem }>.
 */
export function sceneObjects(config, root) {
  const rel = sceneRel(config);
  const pattern = new RegExp(config.scene.materialToken);
  const objects = new Map();
  for (const name of objectNames(config, root)) {
    const entry = { name, source: objectPath(rel.source, name), model: objectPath(rel.model, name), parts: [], tokens: new Set(), problem: null };
    try {
      entry.parts = glbParts(fs.readFileSync(path.join(root, entry.model))).map((part) => ({
        name: part.name,
        tokens: [...new Set(part.materials.map((m) => pattern.exec(m)?.[1]).filter(Boolean))],
      }));
      for (const part of entry.parts) for (const token of part.tokens) entry.tokens.add(token);
    } catch (error) {
      entry.problem = error.code === "ENOENT" ? "model missing" : error.message;
    }
    objects.set(name, entry);
  }
  return objects;
}

/** For each token: the objects whose model uses it. */
export function tokenUsage(objects) {
  const usage = new Map();
  for (const object of objects.values()) {
    for (const token of object.tokens) {
      if (!usage.has(token)) usage.set(token, []);
      usage.get(token).push(object.name);
    }
  }
  return usage;
}

// ---- gate A: what the agent changed --------------------------------------------------------

const lineAt = (text, offset) => {
  let line = 1;
  for (let i = 0; i < offset; i += 1) if (text.charCodeAt(i) === 10) line += 1;
  return line;
};

function entriesIn(line) {
  return [...line.matchAll(new RegExp(ENTRY.source, "g"))].map((match) => {
    const value = match[3];
    return { name: match[1] ?? match[2], value, at: match.index + match[0].lastIndexOf(value) };
  });
}

/**
 * The palette text changed only in the colors of existing entries inside the
 * block. Returns { ok: true, changed: [{ name, before, after, line }] } or
 * { ok: false, problem: { code, detail } }.
 */
export function paletteEdit(before, after, block) {
  if (before === after) return { ok: true, changed: [] };
  const fail = (code, detail) => ({ ok: false, problem: { code, detail } });
  let rangeBefore = [0, before.length];
  let rangeAfter = [0, after.length];
  if (block) {
    rangeBefore = blockRange(before, block);
    rangeAfter = blockRange(after, block);
    if (!rangeBefore || !rangeAfter) return fail("scene-palette-structure", `the block ${block} was not found`);
  }
  if (before.slice(0, rangeBefore[0]) !== after.slice(0, rangeAfter[0]) || before.slice(rangeBefore[1]) !== after.slice(rangeAfter[1])) {
    return fail("scene-palette-structure", "text outside the palette block changed");
  }
  const a = before.slice(...rangeBefore).split("\n");
  const b = after.slice(...rangeAfter).split("\n");
  if (a.length !== b.length) return fail("scene-palette-structure", "lines were added to or removed from the palette block");
  const known = parsePalette(before, block).entries;
  const first = lineAt(before, rangeBefore[0]);
  const changed = [];
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] === b[i]) continue;
    const line = first + i;
    const [x, ...moreX] = entriesIn(a[i]);
    const [y, ...moreY] = entriesIn(b[i]);
    if (!x || !y || moreX.length || moreY.length || x.name !== y.name) return fail("scene-palette-structure", `line ${line} is not a change of one color`);
    const rest = (text, entry) => text.slice(0, entry.at) + text.slice(entry.at + entry.value.length);
    if (rest(a[i], x) !== rest(b[i], y)) return fail("scene-palette-structure", `line ${line} changed more than the color of ${x.name}`);
    const entry = known.find((e) => e.name === x.name);
    if (!entry || entry.line !== line || known.filter((e) => e.name === x.name).length > 1) return fail("scene-palette-structure", `line ${line} is not the palette entry ${x.name}`);
    if (!HEX6.test(y.value)) return fail("scene-palette-value", `${x.name}: ${y.value} is not a #RRGGBB color`);
    if (x.value.toUpperCase() !== y.value.toUpperCase()) changed.push({ name: x.name, before: x.value.toUpperCase(), after: y.value.toUpperCase(), line });
  }
  return { ok: true, changed };
}

/** The first problem of the result's assignments, or null. `tokens`: palette names after the edit. */
export function assignmentProblem(assign, objects, tokens, root) {
  if (assign.length > MAX_ASSIGNMENTS) return { code: "scene-assign-invalid", detail: `more than ${MAX_ASSIGNMENTS} assignments` };
  for (const [i, item] of assign.entries()) {
    const at = `assign[${i}]`;
    const object = objects.get(item.object);
    if (!object) return { code: "scene-assign-invalid", detail: `${at}: ${item.object} is not a listed object` };
    if (object.problem) return { code: "scene-assign-invalid", detail: `${at}: the model of ${item.object} cannot be read (${object.problem})` };
    if (!fs.existsSync(path.join(root, object.source))) return { code: "scene-assign-invalid", detail: `${at}: ${object.source} does not exist` };
    const named = item.part !== undefined && item.part !== null;
    const parts = named ? object.parts.filter((p) => p.name === item.part) : object.parts;
    if (named && parts.length === 0) return { code: "scene-assign-invalid", detail: `${at}: ${item.object} has no part ${item.part}` };
    if (!tokens.has(item.token)) return { code: "scene-assign-invalid", detail: `${at}: ${item.token} is not in the palette` };
    const from = item.from ?? null;
    if (from !== null && !parts.some((p) => p.tokens.includes(from))) return { code: "scene-assign-invalid", detail: `${at}: ${named ? item.part : item.object} does not use ${from}` };
    if (!parts.some((p) => p.tokens.length > 0)) return { code: "scene-assign-invalid", detail: `${at}: ${named ? item.part : item.object} has no palette material` };
  }
  return null;
}

const ignored = (rel) => rel.split("/").includes("__pycache__");

/**
 * Gate A. The copy may differ from its snapshot only in the palette file, and
 * only in colors; every assignment must name what exists; the affected
 * objects must stay within the limit.
 * Returns { ok: true, plan } or { ok: false, violations: [{ code, path?, detail? }] }.
 * plan: { changed, assign, affected: [name], paletteHash, objects }
 */
export function judgeSceneEdits({ config, copyRoot, snapshot, assign }) {
  const rel = sceneRel(config);
  const diff = diffWorkCopy(copyRoot, snapshot);
  const violations = [];
  for (const file of diff.created) if (!ignored(file)) violations.push({ code: "file-created", path: file });
  for (const file of diff.deleted) if (!ignored(file)) violations.push({ code: "file-deleted", path: file });
  for (const file of diff.modified) if (file !== rel.palette && !ignored(file)) violations.push({ code: "outside-allowed-set", path: file, detail: `only ${rel.palette} may change` });
  if (violations.length) return { ok: false, violations };
  const before = fs.readFileSync(path.join(config.workspaceRoot, rel.palette), "utf8");
  const afterBytes = fs.readFileSync(path.join(copyRoot, rel.palette));
  const edit = paletteEdit(before, afterBytes.toString("utf8"), config.scene.palette.block);
  if (!edit.ok) return { ok: false, violations: [{ ...edit.problem, path: rel.palette }] };
  const objects = sceneObjects(config, copyRoot);
  const tokens = new Set(parsePalette(afterBytes.toString("utf8"), config.scene.palette.block).entries.map((e) => e.name));
  const problem = assignmentProblem(assign, objects, tokens, copyRoot);
  if (problem) return { ok: false, violations: [problem] };
  if (edit.changed.length === 0 && assign.length === 0) return { ok: false, violations: [{ code: "no-changes" }] };
  const changedNames = new Set(edit.changed.map((c) => c.name));
  const affected = new Set(assign.map((a) => a.object));
  for (const object of objects.values()) if ([...object.tokens].some((t) => changedNames.has(t))) affected.add(object.name);
  const limit = config.scene.write.maxObjects;
  if (affected.size > limit) return { ok: false, violations: [{ code: "scene-too-many-objects", detail: `${affected.size} objects would change; the limit is ${limit}` }] };
  for (const name of affected) {
    if (!fs.existsSync(path.join(copyRoot, objects.get(name).source))) return { ok: false, violations: [{ code: "scene-assign-invalid", path: objects.get(name).source, detail: `the source of ${name} does not exist` }] };
  }
  return {
    ok: true,
    plan: { changed: edit.changed, assign, affected: [...affected].sort(), paletteHash: crypto.createHash("sha256").update(afterBytes).digest("hex"), objects },
  };
}

// ---- gate B: what the export produced -------------------------------------------------------

/**
 * Gate B. After Blender: no file created or deleted (bytecode caches aside),
 * changed files only the accepted palette, the affected objects' sources and
 * outputs, and the outputs shared by all objects; an object whose source
 * changed has a changed model; the object list keeps its keys.
 * Returns { ok: true, changes: [{ path, role }] } or { ok: false, violations }.
 */
export function judgeSceneOutputs({ config, copyRoot, snapshot, plan }) {
  const rel = sceneRel(config);
  const diff = diffWorkCopy(copyRoot, snapshot);
  const violations = [];
  for (const file of diff.created) if (!ignored(file)) violations.push({ code: "scene-output-unexpected", path: file, detail: "created" });
  for (const file of diff.deleted) if (!ignored(file)) violations.push({ code: "scene-output-unexpected", path: file, detail: "deleted" });
  const roles = new Map();
  if (plan.changed.length) roles.set(rel.palette, "palette");
  for (const name of plan.affected) {
    roles.set(objectPath(rel.source, name), "scene-source");
    for (const output of rel.outputs) if (output.includes("{object}")) roles.set(objectPath(output, name), "scene-output");
  }
  for (const output of rel.outputs) if (!output.includes("{object}")) roles.set(output, "scene-output");
  const modified = diff.modified.filter((file) => !ignored(file));
  for (const file of modified) if (!roles.has(file)) violations.push({ code: "scene-output-unexpected", path: file });
  if (violations.length) return { ok: false, violations };
  if (plan.changed.length) {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(copyRoot, rel.palette))).digest("hex");
    if (hash !== plan.paletteHash) return { ok: false, violations: [{ code: "scene-output-unexpected", path: rel.palette, detail: "the palette changed after it was checked" }] };
  }
  const changedSet = new Set(modified);
  for (const name of plan.affected) {
    const source = objectPath(rel.source, name);
    const model = objectPath(rel.model, name);
    if (changedSet.has(source) && !changedSet.has(model)) return { ok: false, violations: [{ code: "scene-export-incomplete", path: model, detail: `${name} was changed but its model was not exported again` }] };
  }
  if (rel.components && changedSet.has(rel.components)) {
    try {
      const keys = (root) => Object.keys(JSON.parse(fs.readFileSync(path.join(root, rel.components), "utf8"))).sort().join("\n");
      if (keys(copyRoot) !== keys(config.workspaceRoot)) return { ok: false, violations: [{ code: "scene-components-changed", path: rel.components }] };
    } catch (error) {
      return { ok: false, violations: [{ code: "scene-components-changed", path: rel.components, detail: error.message }] };
    }
  }
  if (modified.length === 0) return { ok: false, violations: [{ code: "no-changes" }] };
  return { ok: true, changes: modified.map((file) => ({ path: file, role: roles.get(file) })) };
}

