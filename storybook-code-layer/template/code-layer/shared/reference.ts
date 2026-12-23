// "Copy object reference": a plain-text description an AI assistant can act
// on without seeing the page. One version marker line, where the element is,
// then one line per traced row with its property, token chain and value.
import { t, tMaybe } from "./i18n";
import { formatDimensions, formatVector, rowLabel, scopeLabel } from "./labels";
import type { ElementTrace, RowTrace, SceneTrace } from "./protocol";

export const REFERENCE_VERSION = 2;

function chainText(row: RowTrace): string {
  const parts: string[] = [];
  const declaration = row.declaration;
  if (declaration) {
    const where = declaration.workspacePath ? t("reference.at", { file: declaration.workspacePath, line: declaration.line ?? "?" }) : "";
    parts.push(`${declaration.property}${where}`);
  } else {
    parts.push(row.cssProperty);
  }
  for (const link of row.chain) {
    const where = link.file ? t("reference.at", { file: link.file, line: link.line ?? "?" }) : "";
    const status =
      link.status === "overridden" && link.overriddenBy
        ? t("reference.overridden", { file: link.overriddenBy.file, line: link.overriddenBy.line ?? "?" })
        : link.status === "undefined"
          ? t("reference.undefined")
          : link.status === "not-a-token"
            ? t("reference.notAToken")
            : "";
    parts.push(`${link.name}${where}${status}`);
  }
  const value = row.chain[row.chain.length - 1]?.value ?? row.computed;
  return `${parts.join(" → ")} = ${value}`;
}

function rowNotes(row: RowTrace): string[] {
  const notes: string[] = [];
  if (row.inheritedFrom && row.inheritedFrom.kind !== "default") {
    notes.push(t("reference.inherited", { from: row.inheritedFrom.label ?? row.inheritedFrom.source ?? "?" }));
  }
  if (row.readOnly) {
    notes.push(t("reference.readOnly", { reason: tMaybe(`readonly.${row.readOnly.reason}`, { detail: row.readOnly.detail }) ?? row.readOnly.reason }));
  } else if (row.layout && row.scopes.length > 0) {
    // A layout row is set to one of a fixed list of keywords, by changing its declaration or by adding one.
    const scope = row.scopes[0];
    const selector = scope.target.type === "rebind-token" ? "" : scope.target.selector;
    notes.push(t(scope.target.type === "add-declaration" ? "reference.layoutAdds" : "reference.layoutEdits", { selector, file: scope.writes.files[0], line: scope.writes.line, options: row.layout.options.join(" | ") }));
  } else if (row.literal && row.scopes.length > 0) {
    // A literal has no chain: it can be replaced by an existing token at its declaration.
    const scope = row.scopes[0];
    notes.push(t("reference.literal", { value: row.literal.text, file: scope.writes.files[0], line: scope.writes.line }));
  } else if (row.scopes.length > 0) {
    const scopes = row.scopes.map((scope) => {
      const name = scopeLabel(scope.id);
      const where = t("reference.at", { file: scope.writes.files[0], line: scope.writes.line });
      const mark = scope.id === row.defaultScope ? t("reference.default") : !scope.available ? t("reference.unavailable") : "";
      return `${name}${where}${mark}`;
    });
    notes.push(t("reference.scopes", { scopes: scopes.join(t("list.separator")) }));
  }
  return notes;
}

/** Rows worth describing: everything that was traced to a declaration, an attribute or an ancestor. */
export function referenceRows(trace: ElementTrace): RowTrace[] {
  return trace.rows.filter((row) => row.source !== "none" || row.layout !== null || (row.inheritedFrom !== null && row.inheritedFrom.kind !== "default"));
}

/** A scene node: what it is, its size and placement, each material with its palette token. */
function sceneLines(scene: SceneTrace): string[] {
  const lines = [t("reference.scene.object", { object: scene.component ?? "—", part: scene.part ?? "—", type: scene.type })];
  if (scene.dimensions) lines.push(t("reference.scene.size", { size: formatDimensions(scene.dimensions, scene.units) }));
  lines.push(t("reference.scene.transform", { position: formatVector(scene.position), rotation: scene.rotation.join(", "), scale: formatVector(scene.scale) }));
  for (const material of scene.materials) {
    const shown = material.differs && material.shown ? t("reference.scene.shownDiffers", { shown: material.shown }) : "";
    if (material.token && material.tokenValue) {
      const where = material.tokenFile ? t("reference.at", { file: material.tokenFile, line: material.tokenLine ?? "?" }) : "";
      lines.push(t("reference.scene.material", { name: material.name, type: material.type, token: material.token, value: material.tokenValue, where, shown }));
    } else {
      lines.push(t("reference.scene.materialNoToken", { name: material.name || "—", type: material.type, shown: material.shown ?? "—" }));
    }
  }
  if (scene.moreMaterials > 0) lines.push(t("reference.scene.more", { count: scene.moreMaterials }));
  return lines;
}

export function buildReference(trace: ElementTrace, onlyRowIds: string[] | null = null): string {
  const lines: string[] = [t("reference.marker", { version: REFERENCE_VERSION })];
  const storyTitle = trace.storyTitle && trace.storyName ? t("reference.storyTitle", { title: trace.storyTitle, name: trace.storyName }) : "";
  lines.push(t("reference.story", { id: trace.storyId ?? "unknown", title: storyTitle }));
  lines.push(
    trace.componentId
      ? t("reference.component", { component: trace.componentId, variant: trace.variant ?? "—", element: trace.label })
      : t("reference.element", { element: trace.label }),
  );
  lines.push(t("reference.path", { path: trace.pathText }));
  if (trace.scene) {
    lines.push(...sceneLines(trace.scene), t("reference.scene.footer"));
    return lines.join("\n");
  }
  // Every stylesheet rule the rows point at, with its ordinal and line.
  const rules = new Map<string, string>();
  if (trace.ownRule) {
    rules.set(`${trace.ownRule.workspacePath}#${trace.ownRule.ordinal}`, t("reference.css", { file: trace.ownRule.workspacePath, selector: trace.ownRule.selector, ordinal: trace.ownRule.ordinal, line: trace.ownRule.line }));
  }
  const rows = referenceRows(trace).filter((row) => !onlyRowIds || onlyRowIds.includes(row.id));
  for (const row of rows) {
    const d = row.declaration;
    if (!d || !d.workspacePath) continue;
    const key = `${d.workspacePath}#${d.ordinal}`;
    if (!rules.has(key)) rules.set(key, t("reference.css", { file: d.workspacePath, selector: d.selector, ordinal: d.ordinal, line: d.ruleLine ?? "?" }));
  }
  for (const rule of rules.values()) lines.push(rule);
  for (const row of rows) {
    const notes = rowNotes(row);
    lines.push(`${rowLabel(row)}${t("reference.colon")}${chainText(row)}${notes.length ? ` · ${notes.join(" · ")}` : ""}`);
  }
  lines.push(t("reference.footer"));
  return lines.join("\n");
}
