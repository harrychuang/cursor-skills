// What a component's props allow (`components.variants`, since 1.17.0), read from the project's own types.
//
// A TypeScript program (the project's `typescript`, its tsconfig options) answers two questions about a use of
// a component: which file declares it, and which of its props are a choice between strings or a switch. The
// program is kept and only rebuilt when one of the project's files in it changed.
import fs from "node:fs";
import path from "node:path";

import { isInside } from "./paths.mjs";

const FALLBACK_OPTIONS = (ts) => ({
  jsx: ts.JsxEmit?.ReactJSX ?? 4,
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler ?? ts.ModuleResolutionKind.NodeJs,
  strict: true,
  allowJs: true,
});

/** The compiler options of the project's tsconfig; of its first reference with JSX when the tsconfig itself only lists references. */
function projectOptions(ts, projectRoot) {
  const read = (file) => {
    const raw = ts.readConfigFile(file, ts.sys.readFile);
    if (!raw.config) return null;
    return ts.parseJsonConfigFileContent(raw.config, ts.sys, path.dirname(file), undefined, file);
  };
  const file = path.join(projectRoot, "tsconfig.json");
  const parsed = fs.existsSync(file) ? read(file) : null;
  let options = parsed?.options ?? null;
  if (parsed && options.jsx === undefined) {
    for (const reference of parsed.projectReferences ?? []) {
      const target = ts.resolveProjectReferencePath(reference);
      const other = fs.existsSync(target) ? read(target) : null;
      if (other?.options.jsx !== undefined) {
        options = other.options;
        break;
      }
    }
  }
  // Nothing is emitted: options that only shape output, or ask for a build, would be refused or cost time.
  return { ...FALLBACK_OPTIONS(ts), ...(options ?? {}), noEmit: true, composite: false, incremental: false, declaration: false, declarationMap: false, tsBuildInfoFile: undefined, skipLibCheck: true };
}

const strip = (ts, node) => {
  let inner = node;
  while (inner && (ts.isParenthesizedExpression(inner) || ts.isAsExpression(inner) || ts.isSatisfiesExpression?.(inner) || ts.isNonNullExpression(inner))) inner = inner.expression;
  return inner;
};

/** A string or boolean literal's value, or undefined. */
export function literalValue(ts, node) {
  const inner = node ? strip(ts, node) : null;
  if (!inner) return undefined;
  if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) return inner.text;
  if (inner.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (inner.kind === ts.SyntaxKind.FalseKeyword) return false;
  return undefined;
}

export { strip as unwrapExpression };

/** The function a component's declaration holds: itself, or inside `memo(…)`, `forwardRef(…)` and the like. */
function componentFunction(ts, declaration) {
  if (ts.isFunctionDeclaration(declaration)) return declaration;
  if (!ts.isVariableDeclaration(declaration) || !declaration.initializer) return null;
  let node = strip(ts, declaration.initializer);
  for (let depth = 0; node && depth < 5; depth += 1) {
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return node;
    node = ts.isCallExpression(node) ? strip(ts, node.arguments[0]) : null;
  }
  return null;
}

/** Literal defaults of destructured props: `function Button({ variant = "a" })`, or `const { variant = "a" } = props`. */
function defaultsOf(ts, declaration) {
  const defaults = new Map();
  const fn = componentFunction(ts, declaration);
  const first = fn?.parameters[0];
  if (!first) return defaults;
  const take = (pattern) => {
    for (const element of pattern.elements) {
      if (element.dotDotDotToken || !element.initializer) continue;
      const key = element.propertyName ?? element.name;
      const value = literalValue(ts, element.initializer);
      if ((ts.isIdentifier(key) || ts.isStringLiteral(key)) && value !== undefined) defaults.set(key.text, value);
    }
  };
  if (ts.isObjectBindingPattern(first.name)) take(first.name);
  else if (ts.isIdentifier(first.name) && fn.body && ts.isBlock(fn.body)) {
    for (const statement of fn.body.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const d of statement.declarationList.declarations) {
        if (ts.isObjectBindingPattern(d.name) && d.initializer && ts.isIdentifier(d.initializer) && d.initializer.text === first.name.text) take(d.name);
      }
    }
  }
  return defaults;
}

/** createPropsReader({ config, ts }) → { program(files), component(node), builds } ; one per dev server. */
export function createPropsReader({ config, ts }) {
  let options = null;
  let optionsStamp = null;
  let program = null;
  let roots = "";
  let stamps = new Map();
  const sources = new Map();
  const reader = { builds: 0 };

  const stampOf = (file) => {
    try {
      const { mtimeMs, size } = fs.statSync(file);
      return `${mtimeMs}:${size}`;
    } catch {
      return "gone";
    }
  };
  const own = (file) => !file.split("/").includes("node_modules");

  /** The program over `files`, rebuilt only when they, or a project file it read, changed. */
  reader.program = (files) => {
    const configStamp = stampOf(path.join(config.projectRoot, "tsconfig.json"));
    if (configStamp !== optionsStamp) {
      options = projectOptions(ts, config.projectRoot);
      optionsStamp = configStamp;
      program = null;
      sources.clear();
    }
    const wanted = [...files].sort().join("\0");
    if (program && wanted === roots && [...stamps].every(([file, stamp]) => stampOf(file) === stamp)) return program;
    const host = ts.createCompilerHost(options, true);
    const load = host.getSourceFile.bind(host);
    // Library declarations do not change while the dev server runs; the project's files are read again when their stamp changed.
    host.getSourceFile = (file, ...rest) => {
      const stamp = own(file) ? stampOf(file) : "library";
      const kept = sources.get(file);
      if (kept && kept.stamp === stamp) return kept.source;
      const source = load(file, ...rest);
      if (source) sources.set(file, { stamp, source });
      return source;
    };
    host.getCurrentDirectory = () => config.projectRoot;
    program = ts.createProgram({ rootNames: [...files], options, host, oldProgram: program ?? undefined });
    roots = wanted;
    stamps = new Map(program.getSourceFiles().filter((s) => own(s.fileName)).map((s) => [s.fileName, stampOf(s.fileName)]));
    reader.builds += 1;
    return program;
  };

  /** The declaration an expression naming a component leads to: { name, file, declaration, symbol } or null. */
  const declared = (checker, node) => {
    let symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(node) ? node.name : node);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const declaration = symbol?.valueDeclaration ?? symbol?.declarations?.[0];
    if (!declaration) return null;
    return { name: symbol.name, file: path.normalize(declaration.getSourceFile().fileName), declaration, symbol };
  };

  /**
   * The component `node` (a JSX tag name, or the story's `component`) names:
   * { name, file, inRoots, props: [{ name, kind, options?, defaultValue }] } or null.
   * Listed: the component's own props that are a choice between two or more strings or a boolean, and the native `disabled`.
   */
  reader.component = (built, node) => {
    const checker = built.getTypeChecker();
    const found = declared(checker, node);
    if (!found) return null;
    const inRoots = config.components.roots.some((root) => isInside(root, found.file));
    if (!inRoots) return { name: found.name, file: found.file, inRoots, props: [] };
    const type = checker.getTypeAtLocation(node);
    const call = type.getCallSignatures()[0];
    const construct = call ? null : type.getConstructSignatures()[0];
    let propsType = null;
    if (call?.parameters[0]) propsType = checker.getTypeOfSymbolAtLocation(call.parameters[0], node);
    else if (construct) {
      const member = construct.getReturnType().getProperty("props");
      if (member) propsType = checker.getTypeOfSymbolAtLocation(member, node);
    }
    const defaults = defaultsOf(ts, found.declaration);
    const props = [];
    for (const symbol of propsType ? checker.getPropertiesOfType(propsType) : []) {
      const written = (symbol.declarations ?? []).some((d) => own(d.getSourceFile().fileName));
      if (!written && symbol.name !== "disabled") continue;
      const value = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(symbol, node));
      const parts = value.isUnion() ? value.types : [value];
      const defaultValue = defaults.has(symbol.name) ? defaults.get(symbol.name) : null;
      if (parts.length > 1 && parts.every((part) => part.isStringLiteral())) props.push({ name: symbol.name, kind: "options", options: parts.map((part) => part.value), defaultValue });
      else if (parts.every((part) => part.flags & ts.TypeFlags.BooleanLike) && (parts.length === 2 || value.flags & ts.TypeFlags.Boolean)) props.push({ name: symbol.name, kind: "boolean", defaultValue });
    }
    // Choices first, then switches; the native one last. Within a kind, the order the component declares them in.
    const rank = (p) => (p.kind === "options" ? 0 : p.name === "disabled" ? 2 : 1);
    props.sort((a, b) => rank(a) - rank(b));
    return { name: found.name, file: found.file, inRoots, props };
  };

  return reader;
}
