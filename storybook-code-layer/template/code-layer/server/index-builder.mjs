// Combined index (tokens + component CSS), its revision, a cheap freshness
// fingerprint for caching, and the JSON shape served by GET /index.
import crypto from "node:crypto";
import fs from "node:fs";

import { buildCssIndex } from "./css-index.mjs";
import { buildSceneIndex, sceneFiles } from "./scene-index.mjs";
import { listCssFiles, relativePosix } from "./paths.mjs";
import { contractDrift } from "./pending-docs.mjs";
import { listSpecFiles } from "./spec-rows.mjs";
import { buildTokenIndex } from "./token-index.mjs";

/** Version of the JSON served by GET /index. 2 adds declaration components, the var-list shape and token scales. */
export const INDEX_SCHEMA_VERSION = 2;

function trackedFiles(config) {
  const files = [];
  if (config.tokens) {
    files.push(config.tokens.entry.source, config.tokens.entry.mirror);
    for (const tier of config.tokens.tiers) files.push(tier.source, tier.mirror);
    files.push(...config.tokens.readonlySources);
    for (const root of config.components.roots) files.push(...listCssFiles(root));
    // Specifications feed the governance summary (documented rows versus token files).
    files.push(...listSpecFiles(config.governance.componentSpecsDir).map((f) => f.abs));
  }
  files.push(...sceneFiles(config));
  return files.filter(Boolean);
}

/** mtime + size of every tracked file, plus the CSS file list. */
export function indexFingerprint(config) {
  const parts = trackedFiles(config).map((file) => {
    try {
      const stat = fs.statSync(file);
      return `${file}:${stat.mtimeMs}:${stat.size}`;
    } catch {
      return `${file}:missing`;
    }
  });
  return parts.join("\n");
}

export function buildIndex({ config, postcss }) {
  const tokenIndex = buildTokenIndex({ config, postcss });
  const cssIndex = buildCssIndex({ config, postcss, tokens: tokenIndex.tokens });
  for (const file of cssIndex.files) {
    for (const rule of file.rules) {
      for (const decl of rule.declarations) {
        for (const ref of decl.refs) {
          const token = tokenIndex.tokens.get(ref.name);
          if (token) token.usedBy.push({ file: file.file, ordinal: rule.ordinal, selector: rule.selector, property: decl.property, line: decl.line });
        }
      }
    }
  }
  const hash = crypto.createHash("sha256");
  for (const file of tokenIndex.files) hash.update(`${file.id}:${file.diskHash}\n`);
  for (const mirror of tokenIndex.mirrors) hash.update(`${mirror.id}:${mirror.inSync}\n`);
  for (const file of cssIndex.files) hash.update(`${file.file}:${file.diskHash}\n`);
  const scene = buildSceneIndex(config);
  if (scene) hash.update(JSON.stringify(scene));
  return {
    revision: `sha256:${hash.digest("hex")}`,
    fingerprint: indexFingerprint(config),
    tokenIndex,
    cssIndex,
    scene,
  };
}

/** The index of a binding without a token system: empty token and stylesheet lists, and the scene. */
export function buildSceneOnlyIndex({ config }) {
  const scene = buildSceneIndex(config);
  const hash = crypto.createHash("sha256").update(JSON.stringify(scene));
  return {
    revision: `sha256:${hash.digest("hex")}`,
    fingerprint: indexFingerprint(config),
    tokenIndex: {
      tokens: new Map(),
      files: [],
      mirrors: [],
      entry: null,
      tokenEditing: { ok: false, problems: ["no-token-system"] },
      diagnostics: [],
    },
    cssIndex: { files: [] },
    scene,
  };
}

export function createSceneOnlyIndexCache({ config }) {
  let current = null;
  return {
    get() {
      const fingerprint = indexFingerprint(config);
      if (!current || current.fingerprint !== fingerprint) current = buildSceneOnlyIndex({ config });
      return current;
    },
    invalidate() {
      current = null;
    },
  };
}

/** Rebuilds only when a tracked file changed. */
export function createIndexCache({ config, postcss }) {
  let current = null;
  return {
    get() {
      const fingerprint = indexFingerprint(config);
      if (!current || current.fingerprint !== fingerprint) current = buildIndex({ config, postcss });
      return current;
    },
    invalidate() {
      current = null;
    },
  };
}

/** Counts only: the rows themselves are listed by the state route. */
function summarizeDrift(drift) {
  return drift ? { rows: drift.rows, undocumented: drift.undocumented } : null;
}

export function serializeIndex(index, config) {
  const { tokenIndex, cssIndex } = index;
  return {
    schemaVersion: INDEX_SCHEMA_VERSION,
    projectId: config.projectId,
    revision: index.revision,
    tokens: {
      prefix: config.tokens?.prefix ?? "",
      scope: config.tokens?.scope ?? ":root",
      themes: config.tokens?.themes ?? [],
      entry: tokenIndex.entry ?? { source: "", mirror: null, devId: null, blocks: [] },
      files: tokenIndex.files,
      mirrors: tokenIndex.mirrors,
      editing: tokenIndex.tokenEditing,
      items: [...tokenIndex.tokens.values()].map((t) => ({
        name: t.name,
        tier: t.tier,
        source: t.source,
        writable: t.writable,
        file: t.file,
        line: t.line,
        declaredValue: t.declaredValue,
        shape: t.shape,
        alias: t.alias,
        chain: t.chain,
        resolution: t.resolution,
        resolvedValue: t.resolvedValue,
        kind: t.kind,
        category: t.category,
        scale: t.scale ?? null,
        duplicate: t.duplicate,
        rootless: Boolean(t.rootless),
        shadowedBy: t.shadowedBy,
        variants: t.variants,
        usedBy: t.usedBy,
        aliasedBy: t.aliasedBy,
        themes: (t.themes ?? []).map((d) => ({ theme: d.theme, line: d.line, declaredValue: d.declaredValue, shape: d.shape, alias: d.alias, duplicate: d.duplicate })),
        themeOnly: Boolean(t.themeOnly),
      })),
    },
    css: {
      files: cssIndex.files.map((f) => ({
        file: f.file,
        workspacePath: f.workspacePath,
        devId: f.devId,
        componentId: f.componentId,
        servedTextHash: f.servedTextHash,
        identityEligible: f.identityEligible,
        reason: f.reason,
        styleRuleCount: f.styleRuleCount,
        rules: f.rules.map((r) => ({
          ordinal: r.ordinal,
          selector: r.selector,
          atRules: r.atRules,
          occurrence: r.occurrence,
          line: r.line,
          nested: r.nested,
          append: r.append,
          declarations: r.declarations.map((d) => ({
            index: d.index,
            property: d.property,
            value: d.value,
            important: d.important,
            line: d.line,
            shape: d.shape,
            shapeDetail: d.shapeDetail,
            components: d.components,
            refs: d.refs,
            duplicateInRule: d.duplicateInRule,
            overriddenInRule: d.overriddenInRule,
          })),
        })),
      })),
    },
    components: { classPrefixes: config.components.classPrefixes, variants: Boolean(config.components.variants) },
    governance: {
      componentSpecsDir: config.governance.componentSpecsDir ? relativePosix(config.workspaceRoot, config.governance.componentSpecsDir) : null,
      specs: listSpecFiles(config.governance.componentSpecsDir).map((f) => ({ componentId: f.componentId, file: relativePosix(config.workspaceRoot, f.abs) })),
      pairing: config.governance.pairing,
      drift: config.tokens ? summarizeDrift(contractDrift({ config, index, specFiles: listSpecFiles(config.governance.componentSpecsDir) })) : null,
    },
    locale: config.locale,
    diagnostics: tokenIndex.diagnostics,
    scene: index.scene ?? null,
  };
}

export function indexSummary(index) {
  const { tokenIndex, cssIndex } = index;
  const tokens = [...tokenIndex.tokens.values()];
  const tierTokens = tokens.filter((t) => t.source === "tier");
  const rules = cssIndex.files.flatMap((f) => f.rules);
  const decls = rules.flatMap((r) => r.declarations);
  return {
    revision: index.revision,
    tokens: {
      total: tierTokens.length,
      byTier: Object.fromEntries(["ref", "sys", "comp"].map((tier) => [tier, tierTokens.filter((t) => t.tier === tier).length])),
      readonlyNames: tokens.filter((t) => t.source === "readonly").length,
      shadowed: tierTokens.filter((t) => t.shadowedBy.length > 0).length,
      unresolved: tierTokens.filter((t) => t.resolution !== "ok").length,
      editing: tokenIndex.tokenEditing,
      mirrors: tokenIndex.mirrors,
      entry: tokenIndex.entry,
    },
    css: {
      files: cssIndex.files.length,
      rules: rules.length,
      declarations: decls.length,
      refs: decls.reduce((sum, d) => sum + d.refs.length, 0),
      refsByTier: {
        comp: decls.flatMap((d) => d.refs).filter((r) => r.tier === "comp").length,
        sys: decls.flatMap((d) => d.refs).filter((r) => r.tier === "sys").length,
        unknownOrReadonly: decls.flatMap((d) => d.refs).filter((r) => !r.known || r.source === "readonly").length,
      },
      identityIneligible: cssIndex.files.filter((f) => !f.identityEligible).map((f) => ({ file: f.file, reason: f.reason })),
    },
    diagnostics: tokenIndex.diagnostics,
  };
}
