// Token index built only from configured sources: the tier files (source of
// truth) and read-only sources such as a Storybook chrome stylesheet.
import fs from "node:fs";
import path from "node:path";

import { classifyValue, normalizeValue } from "../shared/value-refs.mjs";
import { readCssSource } from "./css-source.mjs";
import { relativePosix } from "./paths.mjs";
import { inferKind, parseScalar, tokenCategory } from "./type-infer.mjs";

function importTargets(root, fromFile) {
  const out = [];
  root.walkAtRules("import", (rule) => {
    const match = /^\s*(?:url\(\s*)?["']?([^"')\s]+)["']?\s*\)?/.exec(rule.params);
    if (match) out.push(path.resolve(path.dirname(fromFile), match[1]));
  });
  return out;
}

function atRuleChain(node) {
  const chain = [];
  for (let parent = node.parent; parent && parent.type !== "root"; parent = parent.parent) {
    if (parent.type === "atrule") chain.unshift({ name: parent.name.toLowerCase(), params: normalizeValue(parent.params) });
  }
  return chain;
}

function tierOfName(name, prefix) {
  const match = new RegExp(`^--${prefix}-(ref|sys|comp)-`).exec(name);
  return match ? match[1] : null;
}

function countDiffLines(a, b) {
  const left = a.toString("utf8").split("\n");
  const right = b.toString("utf8").split("\n");
  let count = Math.abs(left.length - right.length);
  for (let i = 0; i < Math.min(left.length, right.length); i += 1) if (left[i] !== right[i]) count += 1;
  return count;
}

export function buildTokenIndex({ config, postcss }) {
  const prefix = config.tokens.prefix;
  // The selector the tokens are declared on (since 1.13.0; :root by default).
  const scope = config.tokens.scope ?? ":root";
  // Theme blocks (since 1.14.0): top-level rules after the scope rule, one per configured theme.
  const themes = config.tokens.themes ?? [];
  const themeOfSelector = new Map(themes.map((t) => [t.selector, t.name]));
  const themeDecls = [];
  const relW = (abs) => relativePosix(config.workspaceRoot, abs);
  const problems = [];
  const diagnostics = [];
  const tokens = new Map();
  const files = [];
  const { entry, tiers } = config.tokens;

  // One file for all tiers (since 1.12.0): the entry file holds the tokens and
  // a token's tier is read from its name prefix. Otherwise the entry imports one
  // file per tier, and @import order decides which :root block of the served
  // sheet is which tier.
  const singleFile = config.tokens.layout === "single-file";
  const blocks = [];
  const writableTier = (tier) => tiers.some((t) => t.tier === tier && t.writable);
  let tokenFiles;
  if (singleFile) {
    for (const tier of tiers) blocks.push({ tier: tier.tier, rootRuleIndex: 0 });
    tokenFiles = [
      {
        id: "tokens:file",
        role: "tiers",
        tiers: tiers.map((t) => t.tier),
        source: entry.source,
        mirror: entry.mirror,
        writable: tiers.some((t) => t.writable),
        tierOf: (name) => tierOfName(name, prefix),
      },
    ];
  } else {
    const entrySource = readCssSource(entry.source);
    files.push({ id: "tokens:entry", role: "entry", source: relW(entry.source), mirror: entry.mirror ? relW(entry.mirror) : null, diskHash: entrySource.diskHash });
    if (!entrySource.ok) {
      problems.push(`${relW(entry.source)}: ${entrySource.reason}`);
    } else {
      const entryRoot = postcss.parse(entrySource.text);
      const imports = importTargets(entryRoot, entry.source);
      const extra = entryRoot.nodes.filter((n) => n.type !== "comment" && !(n.type === "atrule" && n.name === "import"));
      if (extra.length > 0) problems.push(`${relW(entry.source)} contains rules besides @import`);
      imports.forEach((target, index) => {
        const tier = tiers.find((t) => t.source === target);
        if (!tier) problems.push(`${relW(entry.source)} imports an unconfigured file ${relW(target)}`);
        else blocks.push({ tier: tier.tier, rootRuleIndex: index });
      });
      for (const tier of tiers) {
        if (!imports.includes(tier.source)) problems.push(`${relW(entry.source)} does not import ${relW(tier.source)}`);
      }
    }
    tokenFiles = tiers.map((tier) => ({ id: `tokens:${tier.tier}`, role: "tier", tier: tier.tier, source: tier.source, mirror: tier.mirror, writable: tier.writable, tierOf: () => tier.tier }));
  }

  // Token files: exactly one top-level rule each, on the scope, then at most one
  // rule per configured theme; each token declared once in the scope rule.
  for (const tokenFile of tokenFiles) {
    const source = readCssSource(tokenFile.source);
    const fileId = tokenFile.id;
    const info = {
      id: fileId,
      role: tokenFile.role,
      ...(singleFile ? { tiers: tokenFile.tiers } : { tier: tokenFile.tier }),
      source: relW(tokenFile.source),
      mirror: tokenFile.mirror ? relW(tokenFile.mirror) : null,
      writable: tokenFile.writable,
      diskHash: source.diskHash,
      singleRoot: false,
      tokenCount: 0,
    };
    files.push(info);
    if (!source.ok) {
      problems.push(`${info.source}: ${source.reason}`);
      continue;
    }
    const root = postcss.parse(source.text);
    const selectors = root.nodes.filter((n) => n.type === "rule").map((rule) => rule.selector.trim());
    const topAtRules = root.nodes.filter((n) => n.type === "atrule");
    const baseAt = selectors.indexOf(scope);
    const seenThemes = new Set();
    let shapeOk = selectors.filter((selector) => selector === scope).length === 1 && topAtRules.length === 0;
    selectors.forEach((selector, i) => {
      if (selector === scope) return;
      const theme = themeOfSelector.get(selector);
      // A theme rule overrides the scope rule only after it, whatever its specificity: the order is required.
      if (!theme || seenThemes.has(theme) || i < baseAt) shapeOk = false;
      if (theme) seenThemes.add(theme);
    });
    info.singleRoot = shapeOk;
    if (!info.singleRoot) {
      problems.push(
        themes.length > 0
          ? `${info.source} must contain exactly one top-level ${scope} rule and, after it, at most one rule per theme of tokens.themes`
          : `${info.source} must contain exactly one top-level ${scope} rule`,
      );
    }
    const untiered = new Set();
    root.walkDecls((decl) => {
      if (!decl.prop.startsWith("--")) return;
      const tier = tokenFile.tierOf(decl.prop);
      if (tier === null) {
        // In one file for all tiers, a name without a tier prefix is not a design token.
        if (!untiered.has(decl.prop)) diagnostics.push({ code: "token-without-tier", token: decl.prop, file: info.source, line: decl.source.start.line });
        untiered.add(decl.prop);
        return;
      }
      const parent = decl.parent;
      const topLevel = parent.type === "rule" && parent.parent?.type === "root";
      const theme = topLevel ? themeOfSelector.get(parent.selector.trim()) ?? null : null;
      if (theme) {
        // Recorded on the token once every scope rule is read.
        themeDecls.push({ decl, tier, theme, fileId, info });
        return;
      }
      const inRoot = topLevel && parent.selector.trim() === scope;
      const rawValue = decl.raws.value?.raw ?? decl.value;
      const existing = tokens.get(decl.prop);
      if (existing) {
        existing.duplicate = true;
        diagnostics.push({ code: "duplicate-token-declaration", token: decl.prop, file: info.source, line: decl.source.start.line });
        return;
      }
      const shape = classifyValue(rawValue);
      info.tokenCount += 1;
      tokens.set(decl.prop, {
        name: decl.prop,
        tier,
        source: "tier",
        writable: singleFile ? writableTier(tier) : tokenFile.writable,
        fileId,
        file: info.source,
        line: decl.source.start.line,
        rawValue,
        declaredValue: normalizeValue(rawValue),
        shape: shape.kind,
        alias: shape.kind === "single-var" ? shape.name : null,
        important: decl.important === true,
        inRoot,
        tierNameOk: tierOfName(decl.prop, prefix) === tier,
        duplicate: false,
        shadowedBy: [],
        variants: [],
        usedBy: [],
        aliasedBy: [],
        themes: [],
        themeOnly: false,
      });
    });
  }

  // Theme declarations: a theme's value of a token of the scope rule, or a token only themes declare.
  for (const { decl, tier, theme, fileId, info } of themeDecls) {
    const rawValue = decl.raws.value?.raw ?? decl.value;
    const line = decl.source.start.line;
    let token = tokens.get(decl.prop);
    if (!token) {
      info.tokenCount += 1;
      token = {
        name: decl.prop,
        tier,
        source: "tier",
        writable: singleFile ? writableTier(tier) : tiers.find((t) => t.tier === tier)?.writable === true,
        fileId,
        file: info.source,
        line,
        rawValue: null,
        declaredValue: null,
        shape: "raw",
        alias: null,
        important: false,
        inRoot: false,
        tierNameOk: tierOfName(decl.prop, prefix) === tier,
        duplicate: false,
        shadowedBy: [],
        variants: [],
        usedBy: [],
        aliasedBy: [],
        themes: [],
        themeOnly: true,
      };
      tokens.set(decl.prop, token);
    }
    const existing = token.themes.find((d) => d.theme === theme);
    if (existing) {
      existing.duplicate = true;
      diagnostics.push({ code: "duplicate-token-declaration", token: decl.prop, file: info.source, line, theme });
      continue;
    }
    const shape = classifyValue(rawValue);
    token.themes.push({
      theme,
      line,
      rawValue,
      declaredValue: normalizeValue(rawValue),
      shape: shape.kind,
      alias: shape.kind === "single-var" ? shape.name : null,
      duplicate: false,
    });
  }

  // Read-only sources: may extend the chain and shadow tier tokens, never written.
  for (const abs of config.tokens.readonlySources) {
    const source = readCssSource(abs);
    files.push({ id: `readonly:${relW(abs)}`, role: "readonly", source: relW(abs), mirror: null, diskHash: source.diskHash });
    if (!source.ok) {
      diagnostics.push({ code: "readonly-source-unreadable", file: relW(abs), reason: source.reason });
      continue;
    }
    const root = postcss.parse(source.text);
    root.walkDecls((decl) => {
      if (!decl.prop.startsWith(`--${prefix}-`)) return;
      const parent = decl.parent;
      const selector = parent.type === "rule" ? normalizeValue(parent.selector) : null;
      const atRules = atRuleChain(decl);
      const rawValue = decl.raws.value?.raw ?? decl.value;
      const where = { file: relW(abs), line: decl.source.start.line, selector, atRules, declaredValue: normalizeValue(rawValue) };
      // :root reaches the scope element too, by inheritance.
      const isRoot = (selector === ":root" || selector === scope) && atRules.length === 0;
      const existing = tokens.get(decl.prop);
      if (existing?.source === "tier") {
        existing.shadowedBy.push(where);
        return;
      }
      if (existing) {
        if (isRoot && existing.rootless) {
          Object.assign(existing, { rootless: false, file: where.file, line: where.line, rawValue, declaredValue: where.declaredValue });
          const shape = classifyValue(rawValue);
          existing.shape = shape.kind;
          existing.alias = shape.kind === "single-var" ? shape.name : null;
        } else if (isRoot) existing.duplicate = true;
        else existing.variants.push(where);
        return;
      }
      const shape = classifyValue(rawValue);
      tokens.set(decl.prop, {
        name: decl.prop,
        tier: tierOfName(decl.prop, prefix),
        source: "readonly",
        writable: false,
        fileId: `readonly:${relW(abs)}`,
        file: where.file,
        line: where.line,
        rawValue: isRoot ? rawValue : null,
        declaredValue: isRoot ? where.declaredValue : null,
        shape: isRoot ? shape.kind : "raw",
        alias: isRoot && shape.kind === "single-var" ? shape.name : null,
        important: decl.important === true,
        inRoot: isRoot,
        rootless: !isRoot,
        tierNameOk: true,
        duplicate: false,
        shadowedBy: [],
        variants: isRoot ? [] : [where],
        usedBy: [],
        aliasedBy: [],
      });
    });
  }

  // Alias chains, resolved values and kinds.
  for (const token of tokens.values()) {
    const chain = [];
    const seen = new Set([token.name]);
    let current = token;
    let resolution = "ok";
    while (current?.alias) {
      chain.push(current.alias);
      if (seen.has(current.alias)) {
        resolution = "cycle";
        break;
      }
      seen.add(current.alias);
      const next = tokens.get(current.alias);
      if (!next || next.rootless || next.themeOnly) {
        resolution = "undefined";
        current = null;
        break;
      }
      current = next;
    }
    token.chain = chain;
    // A token only themes declare has no value outside them.
    if (token.themeOnly) resolution = "undefined";
    token.resolution = resolution;
    token.resolvedValue = resolution === "ok" && current ? current.declaredValue : null;
    token.kind = inferKind(token.resolvedValue);
    token.category = tokenCategory(token.name, prefix);
    // Scale: tokens of one name category whose chains end in the same reference
    // family and whose values share a unit can be stepped through in value order.
    const scalar = resolution === "ok" ? parseScalar(token.resolvedValue) : null;
    const last = current && current.tier === "ref" ? current.name : null;
    const family = last ? last.replace(new RegExp(`^--${prefix}-ref-`), "").replace(/-[^-]+$/, "") : null;
    token.scale = scalar ? { category: token.category, family, value: scalar.value, unit: scalar.unit } : null;
  }
  for (const token of tokens.values()) {
    if (token.alias && tokens.has(token.alias)) tokens.get(token.alias).aliasedBy.push(token.name);
  }

  // Source of truth versus mirror, for every configured pair.
  const mirrors = [];
  const pairs = singleFile
    ? [{ id: "tokens:file", source: entry.source, mirror: entry.mirror }]
    : [{ id: "tokens:entry", ...entry }, ...tiers.map((t) => ({ id: `tokens:${t.tier}`, source: t.source, mirror: t.mirror }))];
  for (const pair of pairs) {
    if (!pair.mirror) continue;
    const a = fs.readFileSync(pair.source);
    const b = fs.existsSync(pair.mirror) ? fs.readFileSync(pair.mirror) : null;
    const modified = (file) => {
      try {
        return fs.statSync(file).mtime.toISOString();
      } catch {
        return null;
      }
    };
    mirrors.push({
      id: pair.id,
      source: relW(pair.source),
      mirror: relW(pair.mirror),
      inSync: b !== null && a.equals(b),
      diffLines: b === null ? null : countDiffLines(a, b),
      sourceModified: modified(pair.source),
      mirrorModified: modified(pair.mirror),
    });
  }

  const loadedEntry = entry.mirror ?? entry.source;
  return {
    tokens,
    files,
    mirrors,
    entry: {
      source: relW(entry.source),
      mirror: entry.mirror ? relW(entry.mirror) : null,
      devId: fs.existsSync(loadedEntry) ? fs.realpathSync(loadedEntry) : null,
      blocks,
    },
    tokenEditing: { ok: problems.length === 0, problems },
    diagnostics,
  };
}
