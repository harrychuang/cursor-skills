// Switching a component's variant (`components.variants`, since 1.17.0).
//
// The canvas reports the components around the selected element: name, the position of the call that rendered
// each (from React's development data) and their string and boolean props. The server decides everything else.
// It maps the position to the source through the dev server's own source map, finds the one JSX element there,
// or the current story's `args` when those supply the prop, reads from the project's types what may be chosen,
// and replaces or adds exactly one value. What it was told is only compared, never written.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { ApiError } from "../shared/api-contract.mjs";
import { createPropsReader, literalValue, unwrapExpression } from "./component-props.mjs";
import { isInside, relativePosix } from "./paths.mjs";
import { swapFiles, swapMatcher, syntaxErrors } from "./scene-swap.mjs";

const MAX_CANDIDATES = 10;
const MAX_VALUES = 80;
const MAX_TEXT = 500;

const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const outsideModules = (file) => !file.split(path.sep).includes("node_modules");

/** Every existing source file a variant may be written to. */
export function variantFiles(config) {
  return swapFiles(config, { globs: config.components.variants.files });
}

// ---- requests ---------------------------------------------------------------------------

function requestBody(body, keys) {
  const fail = (message) => {
    throw new ApiError("schema-invalid", message);
  };
  const record = (value, allowed, where) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) fail(`${where} must be an object`);
    for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(`${where} has unknown key "${key}"`);
  };
  const text = (value, where, max = MAX_TEXT) => {
    if (typeof value !== "string" || value === "" || value.length > max || value.includes("\0")) fail(`${where} must be a string of at most ${max} characters`);
  };
  record(body, keys, "body");
  text(body.storyId, "storyId");
  if (body.storyFile !== null) text(body.storyFile, "storyFile");
  if (!Array.isArray(body.candidates) || body.candidates.length === 0 || body.candidates.length > MAX_CANDIDATES) fail(`candidates must list 1 to ${MAX_CANDIDATES} components`);
  for (const [i, candidate] of body.candidates.entries()) {
    const where = `candidates[${i}]`;
    record(candidate, ["component", "frame", "values"], where);
    text(candidate.component, `${where}.component`, 200);
    if (candidate.frame !== null) {
      record(candidate.frame, ["url", "line", "column"], `${where}.frame`);
      text(candidate.frame.url, `${where}.frame.url`, 2000);
      for (const key of ["line", "column"]) if (!Number.isInteger(candidate.frame[key]) || candidate.frame[key] < 1) fail(`${where}.frame.${key} must be a position from 1`);
    }
    if (!candidate.values || typeof candidate.values !== "object" || Array.isArray(candidate.values)) fail(`${where}.values must be an object`);
    const values = Object.entries(candidate.values);
    if (values.length > MAX_VALUES) fail(`${where}.values has more than ${MAX_VALUES} entries`);
    for (const [, value] of values) if (typeof value !== "boolean" && (typeof value !== "string" || value.length > MAX_TEXT)) fail(`${where}.values must be booleans and short strings`);
  }
  return fail;
}

const rendered = (candidate, name) => (Object.hasOwn(candidate.values, name) ? candidate.values[name] : undefined);

// ---- text edits -------------------------------------------------------------------------

const eolOf = (text) => (text.includes("\r\n") ? "\r\n" : "\n");
const lineStartOf = (text, at) => text.lastIndexOf("\n", at - 1) + 1;
const lineEndOf = (text, at) => {
  const end = text.indexOf("\n", at);
  return end === -1 ? text.length : text[end - 1] === "\r" ? end - 1 : end;
};
const indentAt = (text, at) => /^[ \t]*/.exec(text.slice(lineStartOf(text, at)))[0];
/** Whether only white space stands before `at` on its line. */
const startsLine = (text, at) => text.slice(lineStartOf(text, at), at).trim() === "";

/** A string literal in the file's own quotes when they need no escaping, otherwise as JSON writes it. */
function quoted(value, quote) {
  return /[\\\n\r\u2028\u2029]/.test(value) || value.includes(quote) || (quote === "`" && value.includes("${")) ? JSON.stringify(value) : `${quote}${value}${quote}`;
}

/** The new value of a prop as a JSX attribute. */
function attributeText(name, value) {
  if (value === true) return name;
  if (value === false) return `${name}={false}`;
  return /["&\\\n\r]/.test(value) ? `${name}={${JSON.stringify(value)}}` : `${name}="${value}"`;
}

/** Spans that add a property at the end of an object literal, in the layout it already has. */
function addProperty(ts, source, object, property) {
  const text = source.text;
  const last = object.properties.at(-1);
  if (!last) return [{ start: object.getStart(source), end: object.getEnd(), text: `{ ${property} }` }];
  const lastStart = last.getStart(source);
  const end = last.getEnd();
  if (!startsLine(text, lastStart)) {
    const comma = object.properties.hasTrailingComma ? text.indexOf(",", end) + 1 : 0;
    return comma ? [{ start: comma, end: comma, text: ` ${property},` }] : [{ start: end, end, text: `, ${property}` }];
  }
  const line = `${eolOf(text)}${indentAt(text, lastStart)}${property}`;
  const after = object.properties.hasTrailingComma ? text.indexOf(",", end) + 1 : end;
  // A comment that follows the last property on its line stays with it.
  const rest = lineEndOf(text, after);
  const at = /^\s*(\/\/.*|\/\*[^\n]*\*\/\s*)?$/.test(text.slice(after, rest)) ? rest : after;
  if (object.properties.hasTrailingComma) return [{ start: at, end: at, text: `${line},` }];
  return at === end ? [{ start: end, end, text: `,${line}` }] : [{ start: end, end, text: "," }, { start: at, end: at, text: line }];
}

function applySpans(text, spans) {
  let after = text;
  for (const span of [...spans].sort((a, b) => b.start - a.start)) after = after.slice(0, span.start) + span.text + after.slice(span.end);
  return after;
}

/** The lines an edit touches, before and after, without their common indent. */
function shownLines(text, spans) {
  const from = lineStartOf(text, Math.min(...spans.map((s) => s.start)));
  const to = lineEndOf(text, Math.max(...spans.map((s) => s.end)));
  const grown = spans.reduce((sum, s) => sum + s.text.length - (s.end - s.start), 0);
  const tidy = (block) => {
    const lines = block.split(/\r?\n/);
    const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)[0].length));
    return lines.map((l) => l.slice(indent).trimEnd()).map((l) => (l.length > 240 ? `${l.slice(0, 239)}…` : l)).join("\n");
  };
  return { before: tidy(text.slice(from, to)), after: tidy(applySpans(text, spans).slice(from, to + grown)) };
}

// ---- stories ----------------------------------------------------------------------------

const nameOf = (ts, name) => (name && (ts.isIdentifier(name) || ts.isStringLiteral(name)) ? name.text : null);
const propertyOf = (ts, object, name) => object?.properties.findLast((p) => p.name && nameOf(ts, p.name) === name) ?? null;
/** `TextOnly` and `text-only` name the same story: ids keep only its letters and digits, in lower case. */
const plainName = (name) => name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The object literal in `{ … }`, `{ … } satisfies T`, `meta.story({ … })` or `preview.meta({ … })`; `call` when the call has no argument yet. */
function objectIn(ts, node) {
  const inner = node ? unwrapExpression(ts, node) : null;
  if (!inner) return null;
  if (ts.isObjectLiteralExpression(inner)) return { object: inner, call: null };
  if (ts.isCallExpression(inner) && ts.isPropertyAccessExpression(inner.expression) && ["story", "meta", "extend"].includes(inner.expression.name.text)) {
    if (inner.arguments.length === 0) return { object: null, call: inner };
    const argument = unwrapExpression(ts, inner.arguments[0]);
    return ts.isObjectLiteralExpression(argument) ? { object: argument, call: null } : null;
  }
  return null;
}

/** The story `storyId` names in its file ({ object, call }, or null when it is not one this can edit) and the file's meta object: { story, meta }. */
function findStory(ts, source, storyId) {
  const wanted = plainName(storyId.slice(storyId.lastIndexOf("--") + 2));
  const variables = new Map();
  const exported = [];
  let metaNode = null;
  let assigned = new Set();
  for (const statement of source.statements) {
    if (ts.isVariableStatement(statement)) {
      const isExport = statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      for (const d of statement.declarationList.declarations) {
        if (!ts.isIdentifier(d.name)) continue;
        variables.set(d.name.text, d.initializer);
        if (isExport) exported.push(d.name.text);
      }
    } else if (ts.isExportAssignment(statement)) metaNode = statement.expression;
    else if (ts.isExpressionStatement(statement) && ts.isBinaryExpression(statement.expression) && ts.isPropertyAccessExpression(statement.expression.left) && statement.expression.left.name.text === "args") {
      // `Primary.args = …`: the older way to write a story; its args are not in the story's object.
      assigned = assigned.add(statement.expression.left.expression.getText(source));
    }
  }
  // With `meta.story(…)` the meta is a variable (often not exported): the one the stories are made from.
  const metaExpression = metaNode && ts.isIdentifier(unwrapExpression(ts, metaNode)) ? variables.get(unwrapExpression(ts, metaNode).text) : metaNode;
  const matches = exported.filter((name) => plainName(name) === wanted);
  let meta = objectIn(ts, metaExpression)?.object ?? null;
  if (matches.length !== 1 || assigned.has(matches[0])) return { story: null, meta };
  const initializer = variables.get(matches[0]);
  const story = objectIn(ts, initializer);
  if (!story) return { story: null, meta };
  const made = unwrapExpression(ts, initializer);
  if (!meta && ts.isCallExpression(made) && ts.isPropertyAccessExpression(made.expression) && ts.isIdentifier(made.expression.expression)) {
    meta = objectIn(ts, variables.get(made.expression.expression.text))?.object ?? null;
  }
  return { story, meta };
}

/** What an object literal's `args` say about a prop: { state: "literal", value, node } | { state: "absent" | "unknown" } | { state: "expression" }. */
function argIn(ts, object, name) {
  const property = propertyOf(ts, object, "args");
  if (!property) return { state: "absent", args: null };
  if (!ts.isPropertyAssignment(property)) return { state: "expression", args: null };
  const args = unwrapExpression(ts, property.initializer);
  if (!ts.isObjectLiteralExpression(args)) return { state: "expression", args: null };
  const index = args.properties.findLastIndex((p) => p.name && nameOf(ts, p.name) === name);
  const spreadAfter = args.properties.findLastIndex((p) => ts.isSpreadAssignment(p)) > index;
  if (index === -1) return { state: spreadAfter ? "unknown" : "absent", args };
  if (spreadAfter) return { state: "spread", args };
  const own = args.properties[index];
  const value = ts.isPropertyAssignment(own) ? literalValue(ts, own.initializer) : undefined;
  return value === undefined ? { state: "expression", args } : { state: "literal", value, node: unwrapExpression(ts, own.initializer), args };
}

// ---- places -----------------------------------------------------------------------------

/** The place of one prop in the story's args: { node, spans(to) } or { blocked }. */
function argsPlace(ts, source, found, prop, value) {
  if (!found?.story) return { blocked: "variant-not-found" };
  const { story, meta } = found;
  const own = story.object ? argIn(ts, story.object, prop.name) : { state: "absent", args: null };
  if (own.state === "expression") return { blocked: "value-expression" };
  if (own.state === "spread") return { blocked: "value-spread" };
  const inherited = own.state === "absent" && meta ? argIn(ts, meta, prop.name) : own;
  // What the source says must be what is on screen; a value it takes from elsewhere (a spread, an expression in the meta) cannot be compared.
  if (own.state === "literal" && own.value !== value) return { blocked: "variant-not-found" };
  if (own.state === "absent" && inherited.state === "literal" && inherited.value !== value) return { blocked: "variant-not-found" };
  if (own.state === "absent" && inherited.state === "absent" && value !== undefined) return { blocked: "variant-not-found" };
  const quote = /^\s*import\b[^'"]*'/m.test(source.text) ? "'" : '"';
  const text = (to) => (typeof to === "string" ? quoted(to, quote) : String(to));
  const key = /^[A-Za-z_$][\w$]*$/.test(prop.name) ? prop.name : JSON.stringify(prop.name);
  if (own.state === "literal") {
    const { node } = own;
    const own_ = source.text[node.getStart(source)];
    return { node, spans: (to) => [{ start: node.getStart(source), end: node.getEnd(), text: typeof to === "string" && /["'`]/.test(own_) ? quoted(to, own_) : text(to) }] };
  }
  if (own.args) return { node: own.args, spans: (to) => addProperty(ts, source, own.args, `${key}: ${text(to)}`) };
  if (story.object) return { node: story.object, spans: (to) => addProperty(ts, source, story.object, `args: { ${key}: ${text(to)} }`) };
  const at = story.call.getEnd() - 1;
  return { node: story.call, spans: (to) => [{ start: at, end: at, text: `{ args: { ${key}: ${text(to)} } }` }] };
}

/** Whether `{...expression}` spreads the arguments of the story's (or its meta's) render function. */
function spreadsStoryArgs(ts, checker, expression, found) {
  const inner = unwrapExpression(ts, expression);
  if (!found || !ts.isIdentifier(inner)) return false;
  const declaration = checker.getSymbolAtLocation(inner)?.valueDeclaration;
  let parameter = null;
  if (declaration && ts.isParameter(declaration)) parameter = declaration;
  else if (declaration && ts.isBindingElement(declaration) && declaration.dotDotDotToken && ts.isParameter(declaration.parent.parent)) parameter = declaration.parent.parent;
  const fn = parameter?.parent;
  if (!fn || fn.parameters[0] !== parameter) return false;
  const owner = ts.isMethodDeclaration(fn) ? fn : ts.isPropertyAssignment(fn.parent) ? fn.parent : null;
  return Boolean(owner) && nameOf(ts, owner.name) === "render" && (owner.parent === found.meta || (found.story !== null && owner.parent === found.story.object));
}

/** The place of one prop at a JSX element: { node, spans(to), kind } or { blocked }. */
function jsxPlace(ts, checker, source, opening, found, prop, value) {
  const attributes = opening.attributes.properties;
  const index = attributes.findLastIndex((a) => ts.isJsxAttribute(a) && a.name.getText(source) === prop.name);
  const spreads = attributes.slice(index + 1).filter((a) => ts.isJsxSpreadAttribute(a));
  if (index === -1 && spreads.length > 0) {
    if (spreads.length === 1 && spreadsStoryArgs(ts, checker, spreads[0].expression, found)) return { ...argsPlace(ts, source, found, prop, value), kind: "story-args" };
    return { blocked: "value-spread" };
  }
  if (index === -1) {
    if (value !== undefined) return { blocked: "variant-not-found" };
    const last = attributes.at(-1);
    const at = last ? last.getEnd() : (opening.typeArguments ? opening.typeArguments.end + 1 : opening.tagName.getEnd());
    const ownLine = last && startsLine(source.text, last.getStart(source));
    const gap = ownLine ? `${eolOf(source.text)}${indentAt(source.text, last.getStart(source))}` : " ";
    return { node: opening, kind: "jsx", spans: (to) => [{ start: at, end: at, text: `${gap}${attributeText(prop.name, to)}` }] };
  }
  const attribute = attributes[index];
  if (spreads.length > 0) return { blocked: "value-spread" };
  const { initializer } = attribute;
  const expression = initializer && ts.isJsxExpression(initializer) ? initializer.expression : initializer;
  const literal = initializer ? literalValue(ts, expression) : true;
  if (literal === undefined) return { blocked: "value-expression" };
  if (literal !== value) return { blocked: "variant-not-found" };
  const whole = { start: attribute.getStart(source), end: attribute.getEnd() };
  return {
    node: attribute,
    kind: "jsx",
    spans: (to) => {
      if (typeof to !== "string" || typeof literal !== "string") return [{ ...whole, text: attributeText(prop.name, to) }];
      const node = unwrapExpression(ts, expression);
      const start = node.getStart(source);
      const quote = source.text[start];
      // Inside braces the literal is JavaScript; as a plain attribute it is JSX text, where quotes and & need the braces.
      if (ts.isJsxExpression(initializer)) return [{ start, end: node.getEnd(), text: quoted(to, quote) }];
      return to.includes(quote) || /[&\\\n\r]/.test(to) ? [{ ...whole, text: attributeText(prop.name, to) }] : [{ start, end: node.getEnd(), text: `${quote}${to}${quote}` }];
    },
  };
}

/** The JSX element at a source position (1-based line, 0-based column): the one that starts there, or the only one of that name starting on the line. */
function elementAt(ts, source, position, component) {
  const openings = [];
  const visit = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) openings.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  const at = (node) => source.getLineAndCharacterOfPosition(node.getStart(source));
  const line = openings.filter((node) => at(node).line === position.line - 1);
  const exact = line.find((node) => at(node).character === position.column);
  if (exact) return exact;
  const named = line.filter((node) => node.tagName.getText(source).split(".").at(-1) === component);
  return named.length === 1 ? named[0] : null;
}

// ---- the service ------------------------------------------------------------------------

/**
 * createVariants({ config, ts, graph }) → { inspect(body), plan(body), reader }.
 * graph.locate({ url, line, column }) → { file, line, column, source } (source: the text the running module was
 * built from), { file, outdated: true } when the page still runs an older build of the module, or null.
 */
export function createVariants({ config, ts, graph }) {
  const usable = typeof ts?.createProgram === "function" ? ts : null;
  const reader = usable ? createPropsReader({ config, ts: usable }) : null;
  const allowed = swapMatcher(config, config.components.variants.files);
  const rel = (abs) => relativePosix(config.workspaceRoot, abs);

  const storyPath = (storyFile) => {
    if (!storyFile) return null;
    const abs = path.resolve(config.projectRoot, storyFile.split("?")[0]);
    return isInside(config.workspaceRoot, abs) && outsideModules(abs) && fs.existsSync(abs) ? abs : null;
  };

  /** The nearest reported component of the binding's component roots, with a place or a reason for each prop: the parts, or null. */
  async function resolve(body) {
    if (!usable) throw new ApiError("variant-needs-typescript", "switching variants needs the project's typescript package");
    const story = storyPath(body.storyFile);
    for (const [index, candidate] of body.candidates.entries()) {
      let abs = story;
      let position = null;
      if (candidate.frame) {
        position = await graph?.locate?.(candidate.frame);
        if (!position || !isInside(config.workspaceRoot, position.file) || !outsideModules(position.file)) continue;
        abs = position.file;
        if (position.outdated) throw new ApiError("variant-place-outdated", `${rel(abs)} changed since the canvas rendered this component; reload the preview`, { file: rel(abs) });
      }
      if (!abs) continue;
      const bytes = fs.readFileSync(abs);
      const text = bytes.toString("utf8");
      if (position?.source !== undefined && position?.source !== null && position.source !== text) {
        throw new ApiError("variant-place-outdated", `${rel(abs)} changed since the canvas rendered this component; reload the preview`, { file: rel(abs) });
      }
      const program = reader.program([...new Set([abs, story].filter(Boolean))]);
      const source = program.getSourceFile(abs);
      // A byte order mark is not part of the parsed text: positions would shift.
      if (!source || source.text !== text) continue;
      const checker = program.getTypeChecker();
      const found = abs === story ? findStory(usable, source, body.storyId) : null;
      let named = null;
      let opening = null;
      if (position) {
        opening = elementAt(usable, source, position, candidate.component);
        if (!opening) throw new ApiError("variant-not-found", `no single <${candidate.component}> at ${rel(abs)}:${position.line}`);
        named = opening.tagName;
      } else {
        // No project code made the element: only the story's own component, rendered from its arguments, has a place.
        const component = found?.meta ? propertyOf(usable, found.meta, "component") : null;
        named = component && usable.isPropertyAssignment(component) ? unwrapExpression(usable, component.initializer) : component?.name ?? null;
        if (component && usable.isShorthandPropertyAssignment(component)) named = null;
      }
      if (!named) continue;
      const component = reader.component(program, named);
      if (!component?.inRoots) continue;
      const tag = named.getText(source).split(".").at(-1);
      if (tag !== candidate.component && component.name !== candidate.component) {
        // A library's own component between the story and the listed one says nothing; a JSX element of another name means the position is wrong.
        if (!opening) continue;
        throw new ApiError("variant-not-found", `${rel(abs)}:${position.line} renders <${tag}>, not <${candidate.component}>`);
      }
      const places = component.props.map((prop) => {
        const value = rendered(candidate, prop.name);
        const place = opening ? jsxPlace(usable, checker, source, opening, found, prop, value) : { ...argsPlace(usable, source, found, prop, value), kind: "story-args" };
        return { prop, value, ...place, ...(!place.blocked && !allowed(abs) ? { blocked: "outside-files" } : {}) };
      });
      return { index, candidate, component, abs, bytes, text, source, places };
    }
    return null;
  }

  const choices = (prop) => (prop.kind === "options" ? prop.options : [true, false]);

  return {
    reader,

    /** POST /variants/inspect: what the selected component offers, where each prop is written, and what each choice would change. */
    async inspect(body) {
      requestBody(body, ["storyId", "storyFile", "candidates"]);
      const found = await resolve(body);
      if (!found || found.places.length === 0) return { ok: true, component: found?.component.name ?? null, candidate: found?.index ?? null, props: [], fileHash: null };
      const { text, source, abs } = found;
      return {
        ok: true,
        component: found.candidate.component,
        candidate: found.index,
        fileHash: sha256(found.bytes),
        props: found.places.map(({ prop, value, blocked, node, spans, kind }) => ({
          name: prop.name,
          kind: prop.kind,
          ...(prop.options ? { options: prop.options } : {}),
          defaultValue: prop.defaultValue,
          value: value ?? null,
          blocked: blocked ?? null,
          place: blocked && blocked !== "outside-files" ? null : { file: rel(abs), line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, kind },
          changes: blocked ? [] : choices(prop).filter((to) => to !== value).map((to) => ({ to, ...shownLines(text, spans(to)) })),
        })),
      };
    },

    /** POST /variants/apply: the bytes one choice would write, refused unless the file is the one that was inspected. */
    async plan(body) {
      const fail = requestBody(body, ["storyId", "storyFile", "candidates", "prop", "to", "fileHash"]);
      if (typeof body.prop !== "string" || body.prop === "" || body.prop.length > 200) fail("prop must be a property name");
      if (typeof body.to !== "boolean" && (typeof body.to !== "string" || body.to.length > MAX_TEXT)) fail("to must be a string or a boolean");
      if (typeof body.fileHash !== "string" || !/^[0-9a-f]{64}$/.test(body.fileHash)) fail("fileHash must be a SHA-256");
      let found;
      try {
        found = await resolve(body);
      } catch (error) {
        // Between looking and applying, a place that is out of date means the file changed.
        if (error instanceof ApiError && error.code === "variant-place-outdated") throw new ApiError("stale-file", error.message, error.details);
        throw error;
      }
      if (!found) throw new ApiError("variant-not-found", "the selected component is not one of the binding's components, or its place was not found");
      const { abs, text, bytes, source } = found;
      if (sha256(bytes) !== body.fileHash) throw new ApiError("stale-file", `${rel(abs)} changed after the component was inspected; select it again`, { file: rel(abs) });
      const place = found.places.find((p) => p.prop.name === body.prop);
      if (!place || !choices(place.prop).includes(body.to)) throw new ApiError("variant-target-invalid", `${body.prop} of ${found.candidate.component} does not take ${JSON.stringify(body.to)}`);
      if (place.blocked === "variant-not-found") throw new ApiError("variant-not-found", `${rel(abs)} does not hold the value ${body.prop} has on the canvas`);
      if (place.blocked) throw new ApiError("variant-target-invalid", `${body.prop} cannot be changed here: ${place.blocked}`, { reason: place.blocked });
      if (place.value === body.to) throw new ApiError("no-op", `${body.prop} is already ${JSON.stringify(body.to)}`);
      const spans = place.spans(body.to);
      const after = applySpans(text, spans);
      if (syntaxErrors(usable, abs, after) > syntaxErrors(usable, abs, text)) throw new ApiError("variant-syntax", "the changed file would not parse as before");
      return {
        abs,
        rel: rel(abs),
        beforeBytes: bytes,
        newBytes: Buffer.from(after, "utf8"),
        line: source.getLineAndCharacterOfPosition(place.node.getStart(source)).line + 1,
        ...shownLines(text, spans),
        record: { component: found.candidate.component, prop: body.prop, from: place.value ?? null, to: body.to },
      };
    },
  };
}
