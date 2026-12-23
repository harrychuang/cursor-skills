#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  escapeCell,
  findSection,
  isBlank,
  normalizeKey as normalizeRecordKey,
  parseSections,
  parseTable,
  plain,
} from "./lib/queue_records.mjs";

const args = process.argv.slice(2);
const writeReport = args.includes("--write");
const writeQueue = args.includes("--queue");
const jsonOnly = args.includes("--json");
const fullOutput = args.includes("--full");
const batchSizeFlagIndex = args.indexOf("--batch-size");
const batchSize = parsePositiveInteger(
  batchSizeFlagIndex >= 0 ? args[batchSizeFlagIndex + 1] : "",
  4,
);
const positional = args.filter((arg, index) => {
  if (batchSizeFlagIndex >= 0 && index === batchSizeFlagIndex + 1) return false;
  return !arg.startsWith("--");
});
const targetRoot = path.resolve(positional[0] || process.cwd());

const CATEGORY_TIERS = [
  ["foundation", 0],
  ["primitive", 1],
  ["typographic", 2],
  ["form-control", 3],
  ["layout", 4],
  ["navigation", 5],
  ["data-display", 6],
  ["feedback", 7],
  ["overlay", 8],
  ["composite", 9],
  ["product-pattern", 10],
  ["unknown", 11],
];
const CATEGORY_TIER_MAP = new Map(CATEGORY_TIERS);
const BLOCKED_STATUS_RE = /\b(blocked|deferred|out[- ]of[- ]scope|needs[- ]extraction)\b/i;
const IMPLEMENTABLE_STATUS_RE = /\b(extracted|planned|ready|queued|in[- ]progress|todo|to do|candidate)\b/i;
const GENERATED_STORYBOOK_FILES = new Set([
  "STORYBOOK_SOURCE_TRACE.md",
  "STORYBOOK_IMPLEMENTATION_MAP.md",
  "STORYBOOK_COMPONENT_QUEUE.md",
  "STORYBOOK_COMPONENT_PLAN.md",
]);

const designSystemDir = resolveDesignSystemDir(targetRoot);
const packageRoot = path.basename(designSystemDir) === "design-system"
  ? path.dirname(designSystemDir)
  : targetRoot;
const componentsDir = path.join(designSystemDir, "components");
const inventoryPath = path.join(designSystemDir, "COMPONENT_INVENTORY.md");
const sourceTracePath = path.join(designSystemDir, "STORYBOOK_SOURCE_TRACE.md");
const reportPath = path.join(designSystemDir, "STORYBOOK_COMPONENT_PLAN.md");
const queuePath = path.join(designSystemDir, "STORYBOOK_COMPONENT_QUEUE.md");
const queueTemplatePath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../assets/storybook-component-queue-template.md",
);

const inventoryRecords = fs.existsSync(inventoryPath)
  ? parseComponentInventory(inventoryPath)
  : [];
const componentFiles = fs.existsSync(componentsDir)
  ? walk(componentsDir).filter((file) => file.endsWith(".md") && !GENERATED_STORYBOOK_FILES.has(path.basename(file)))
  : [];
const sourceTrace = fs.existsSync(sourceTracePath)
  ? parseSourceTrace(sourceTracePath)
  : { componentSources: new Map(), storyUrls: new Map() };
const components = buildComponentRecords(inventoryRecords, componentFiles, sourceTrace);
const dependencyAnalysis = analyzeDependencies(components);
const orderedComponents = orderComponents(components, dependencyAnalysis);
const batches = buildBatches(orderedComponents, batchSize);
const result = {
  batchSize,
  designSystemDir,
  packageRoot,
  queuePath,
  reportPath,
  sourceTracePath: fs.existsSync(sourceTracePath) ? sourceTracePath : "",
  totals: {
    batches: batches.length,
    components: orderedComponents.length,
    cycles: dependencyAnalysis.cycles.length,
    skipped: components.filter((component) => !component.implementable).length,
  },
  components: orderedComponents.map((component, index) => serializeComponent(component, index + 1, batches)),
  batches,
  cycles: dependencyAnalysis.cycles,
  skipped: components
    .filter((component) => !component.implementable)
    .map((component) => ({
      component: component.name,
      matchedField: component.skipMatchedField || "-",
      matchedText: component.skipMatchedText || "-",
      reason: component.skipReason,
      status: component.status || "-",
    })),
};

if (jsonOnly) {
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
} else {
  const markdown = renderMarkdown(result);
  if (writeReport) fs.writeFileSync(reportPath, markdown);
  if (writeQueue) {
    const existing = fs.existsSync(queuePath) ? fs.readFileSync(queuePath, "utf8") : "";
    fs.writeFileSync(queuePath, renderQueueMarkdown(result, existing, fs.readFileSync(queueTemplatePath, "utf8")));
  }
  process.stdout.write(writeReport && !fullOutput ? renderSummary(result) : markdown);
}

function resolveDesignSystemDir(root) {
  const directInventory = path.join(root, "COMPONENT_INVENTORY.md");
  const nestedInventory = path.join(root, "design-system", "COMPONENT_INVENTORY.md");
  const directEvidenceMap = path.join(root, "DESIGN_EVIDENCE_MAP.md");
  const nestedEvidenceMap = path.join(root, "design-system", "DESIGN_EVIDENCE_MAP.md");

  if (fs.existsSync(directInventory) || fs.existsSync(directEvidenceMap)) return root;
  if (fs.existsSync(nestedInventory) || fs.existsSync(nestedEvidenceMap)) return path.join(root, "design-system");

  throw new Error(
    `Cannot find design-system package at ${root}. Expected COMPONENT_INVENTORY.md, DESIGN_EVIDENCE_MAP.md, or nested design-system/.`,
  );
}

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

function parseComponentInventory(file) {
  const records = [];
  const lines = readLines(file);
  let tableHeaders = [];
  let tableHeaderLabels = [];

  lines.forEach((line, index) => {
    if (/^##\s+Component Similarity Review\b/i.test(line.trim())) {
      tableHeaders = [];
      tableHeaderLabels = [];
      return;
    }

    const cells = splitMarkdownRow(line);
    if (!cells) return;
    if (cells.every((cellValue) => /^:?-{3,}:?$/.test(cellValue))) return;

    if (isInventoryHeaderRow(cells, tableHeaders)) {
      tableHeaders = cells.map(normalizeKey);
      tableHeaderLabels = cells.map((cellValue) => cellValue || "-");
      return;
    }

    const nameIndex = findHeaderIndex(tableHeaders, ["component", "name", "item"]);
    if (nameIndex < 0 || !cells[nameIndex]) return;

    const name = normalizeName(cells[nameIndex]);
    if (!name || name === "-") return;

    const statusIndex = findHeaderIndex(tableHeaders, ["status", "state"]);

    records.push({
      category: getCell(cells, tableHeaders, ["category", "type", "group"]),
      cells: cells.map((value, cellIndex) => ({
        header: tableHeaderLabels[cellIndex] || `column ${cellIndex + 1}`,
        value,
      })),
      file,
      hasStatusColumn: statusIndex >= 0,
      lineNumber: index + 1,
      name,
      priority: getCell(cells, tableHeaders, ["priority", "rank", "importance"]),
      raw: cells.join(" | "),
      source: getCell(cells, tableHeaders, ["source", "spec", "evidence"]),
      status: statusIndex >= 0 ? cells[statusIndex] || "" : "",
      statusHeader: statusIndex >= 0 ? tableHeaderLabels[statusIndex] : "",
    });
  });

  return records;
}

function parseSourceTrace(file) {
  const componentSources = new Map();
  const storyUrls = new Map();
  const lines = readLines(file);
  const componentSourceLines = sectionLines(lines, "Component Source Links");
  const storyUrlLines = sectionLines(lines, "Story Source URL Parameters");

  for (const { line } of componentSourceLines) {
    const cells = splitMarkdownRow(line);
    if (!cells || cells.length < 2 || /^component$/i.test(cells[0])) continue;
    componentSources.set(normalizeKey(cells[0]), cells[1]);
  }

  for (const { line } of storyUrlLines) {
    const cells = splitMarkdownRow(line);
    if (!cells || cells.length < 2 || /^component$/i.test(cells[0])) continue;
    storyUrls.set(normalizeKey(cells[0]), cells[1]);
  }

  return { componentSources, storyUrls };
}

function buildComponentRecords(inventoryRecords, files, sourceTrace) {
  const byKey = new Map();

  for (const record of inventoryRecords) {
    const key = normalizeKey(record.name);
    if (!key) continue;

    const implementability = evaluateImplementability(record);

    byKey.set(key, {
      category: record.category,
      dependencies: new Map(),
      dependents: new Set(),
      file: "",
      implementable: implementability.implementable,
      inventoryLine: record.lineNumber,
      inventoryPath: record.file,
      key,
      name: record.name,
      priority: record.priority,
      rawInventory: record.raw,
      skipMatchedField: implementability.matchedField,
      skipMatchedText: implementability.matchedText,
      skipReason: implementability.implementable ? "" : "inventory status is not implementable",
      sourceRefs: sourceTrace.componentSources.get(key) || record.source || "",
      specText: "",
      status: record.status,
      storySourceUrl: sourceTrace.storyUrls.get(key) || "",
    });
  }

  for (const file of files) {
    const specText = fs.readFileSync(file, "utf8");
    const headingName = firstHeading(specText);
    const fileName = path.basename(file, path.extname(file));
    const name = normalizeName(headingName || fileName);
    const key = normalizeKey(name);
    if (!key) continue;

    const existing = byKey.get(key);
    const inferredCategory = inferCategory(name, specText, existing?.category || "");
    const implementable = existing?.implementable ?? true;

    byKey.set(key, {
      category: existing?.category || inferredCategory,
      dependencies: existing?.dependencies || new Map(),
      dependents: existing?.dependents || new Set(),
      file,
      implementable,
      inventoryLine: existing?.inventoryLine || 0,
      inventoryPath: existing?.inventoryPath || "",
      key,
      name: existing?.name || name,
      priority: existing?.priority || "",
      rawInventory: existing?.rawInventory || "",
      skipMatchedField: implementable ? "" : (existing?.skipMatchedField || ""),
      skipMatchedText: implementable ? "" : (existing?.skipMatchedText || ""),
      skipReason: implementable ? "" : (existing?.skipReason || "inventory status is not implementable"),
      sourceRefs: sourceTrace.componentSources.get(key) || existing?.sourceRefs || "",
      specText,
      status: existing?.status || "",
      storySourceUrl: sourceTrace.storyUrls.get(key) || existing?.storySourceUrl || "",
    });
  }

  return [...byKey.values()].map((component) => ({
    ...component,
    category: normalizeCategory(inferCategory(component.name, component.specText, component.category)),
  }));
}

// When the inventory table has a Status column, only that cell decides whether a
// component is implementable; prose in Notes or "Missing states / modes" such as
// "hover not blocked by evidence" must not drop the component. The full-row scan
// is kept only as a fallback for tables without a Status column.
function evaluateImplementability(record) {
  const keep = { implementable: true, matchedField: "", matchedText: "" };
  if (!record) return keep;

  if (record.hasStatusColumn) {
    const status = record.status || "";
    if (!status.trim()) return keep;
    const blocked = BLOCKED_STATUS_RE.exec(status);
    if (blocked) {
      return { implementable: false, matchedField: record.statusHeader || "Status", matchedText: blocked[1] };
    }
    if (IMPLEMENTABLE_STATUS_RE.test(status)) return keep;
    return keep;
  }

  for (const { header, value } of record.cells || []) {
    const blocked = BLOCKED_STATUS_RE.exec(value || "");
    if (blocked) {
      return {
        implementable: false,
        matchedField: `${header} (no Status column; full-row scan)`,
        matchedText: blocked[1],
      };
    }
  }

  return keep;
}

function analyzeDependencies(components) {
  const implementableComponents = components.filter((component) => component.implementable);
  const byKey = new Map(implementableComponents.map((component) => [component.key, component]));
  const nameCandidates = implementableComponents
    .map((component) => ({
      component,
      aliases: componentAliases(component.name),
    }))
    .sort((a, b) => b.component.name.length - a.component.name.length);

  for (const component of implementableComponents) {
    const explicitText = dependencySections(component.specText);
    const wholeSpec = stripCodeBlocks(component.specText);
    const normalizedName = normalizeText(component.name);

    for (const { component: candidate, aliases } of nameCandidates) {
      if (candidate.key === component.key) continue;

      const reasons = [];
      if (containsAnyAlias(explicitText, aliases)) reasons.push("explicit dependency/composition section");
      if (componentNameSuggestsDependency(component.name, candidate.name)) reasons.push("component name composition");
      if (containsAnyAliasInDependencyPhrase(wholeSpec, aliases)) reasons.push("dependency phrase in component spec");

      if (reasons.length === 0) continue;
      if (isLikelyFalsePositive(normalizedName, candidate.name, reasons)) continue;

      component.dependencies.set(candidate.key, {
        name: candidate.name,
        reason: [...new Set(reasons)].join("; "),
      });
      byKey.get(candidate.key)?.dependents.add(component.key);
    }
  }

  const cycles = detectCycles(implementableComponents);
  return { cycles };
}

function orderComponents(components) {
  const implementable = components.filter((component) => component.implementable);
  const remaining = new Map(implementable.map((component) => [component.key, component]));
  const ordered = [];

  while (remaining.size > 0) {
    const ready = [...remaining.values()]
      .filter((component) => {
        return [...component.dependencies.keys()].every((dependencyKey) => !remaining.has(dependencyKey));
      })
      .sort(compareComponents);

    const next = ready[0] || [...remaining.values()].sort(compareComponents)[0];
    next.cycleBreak = ready.length === 0;
    ordered.push(next);
    remaining.delete(next.key);
  }

  return ordered;
}

function buildBatches(orderedComponents, size) {
  const batches = [];
  let current = [];

  for (const component of orderedComponents) {
    if (current.length >= size) {
      batches.push(createBatch(batches.length + 1, current));
      current = [];
    }
    current.push(component);
  }

  if (current.length > 0) batches.push(createBatch(batches.length + 1, current));
  return batches;
}

function createBatch(index, components) {
  const id = `B${String(index).padStart(2, "0")}`;
  const categories = [...new Set(components.map((component) => component.category))];
  const componentNames = components.map((component) => component.name);
  const sharedDependencies = [...new Set(components.flatMap((component) => dependencyNames(component)))]
    .filter((name) => !componentNames.includes(name));

  return {
    components: componentNames,
    id,
    rationale: buildBatchRationale(components),
    sharedDependencies,
    tiers: categories,
  };
}

function buildBatchRationale(components) {
  const firstTier = components[0]?.category || "unknown";
  const hasCore = components.some((component) => categoryTier(component.category) <= 2);
  const compositeTier = categoryTier("composite");
  const hasComposite = components.some((component) => categoryTier(component.category) >= compositeTier);

  if (hasCore && !hasComposite) return `Establish ${firstTier} components before composed patterns.`;
  if (hasComposite) return "Build composed patterns after their lower-level dependencies are available.";
  return `Continue dependency-ordered ${firstTier} implementation.`;
}

function compareComponents(a, b) {
  return (
    categoryTier(a.category) - categoryTier(b.category)
    || a.dependencies.size - b.dependencies.size
    || b.dependents.size - a.dependents.size
    || priorityRank(a.priority) - priorityRank(b.priority)
    || a.name.localeCompare(b.name)
  );
}

function detectCycles(components) {
  const cycles = [];
  const visited = new Set();
  const visiting = new Set();
  const stack = [];
  const byKey = new Map(components.map((component) => [component.key, component]));

  function visit(component) {
    if (visiting.has(component.key)) {
      const startIndex = stack.findIndex((key) => key === component.key);
      const cycleKeys = stack.slice(startIndex).concat(component.key);
      const cycleNames = cycleKeys.map((key) => byKey.get(key)?.name || key);
      const signature = cycleNames.join(" -> ");
      if (!cycles.some((cycle) => cycle.signature === signature)) {
        cycles.push({ components: cycleNames, signature });
      }
      return;
    }
    if (visited.has(component.key)) return;

    visiting.add(component.key);
    stack.push(component.key);
    for (const dependencyKey of component.dependencies.keys()) {
      const dependency = byKey.get(dependencyKey);
      if (dependency) visit(dependency);
    }
    stack.pop();
    visiting.delete(component.key);
    visited.add(component.key);
  }

  for (const component of components) visit(component);
  return cycles;
}

function serializeComponent(component, order, batches) {
  const batch = batches.find((candidate) => candidate.components.includes(component.name));
  const targets = implementationTargets(component);
  return {
    batch: batch?.id || "",
    buildReason: buildReason(component),
    category: component.category,
    component: component.name,
    dependencies: dependencyNames(component),
    dependents: dependentNames(component, components),
    file: component.file ? relative(component.file) : "-",
    order,
    sourceRefs: component.sourceRefs || "-",
    storySourceUrl: component.storySourceUrl || "-",
    storyTarget: targets.story,
    productTarget: targets.product,
  };
}

function renderMarkdown(data) {
  const lines = [];
  lines.push("# Storybook Component Build Plan");
  lines.push("");
  lines.push(`- Design-system root: \`${data.designSystemDir}\``);
  lines.push(`- Package root: \`${data.packageRoot}\``);
  lines.push(`- Source trace: \`${data.sourceTracePath || "not found"}\``);
  lines.push(`- Components ordered: ${data.totals.components}`);
  lines.push(`- Batches: ${data.totals.batches}`);
  lines.push(`- Skipped components: ${data.totals.skipped}`);
  lines.push(`- Dependency cycles: ${data.totals.cycles}`);
  lines.push("");
  lines.push("## Recommended Build Order");
  lines.push("");
  lines.push("| Order | Batch | Component | Category | Depends on | Used by | Story source URL | Build reason |");
  lines.push("|---|---|---|---|---|---|---|---|");

  if (data.components.length === 0) {
    lines.push("| - | - | - | - | - | - | - | - |");
  } else {
    for (const component of data.components) {
      lines.push([
        cell(component.order),
        cell(component.batch),
        cell(component.component),
        cell(component.category),
        cell(component.dependencies.join(", ") || "-"),
        cell(component.dependents.join(", ") || "-"),
        cell(component.storySourceUrl),
        cell(component.buildReason),
      ].join("|").replace(/^/, "|").replace(/$/, "|"));
    }
  }

  lines.push("");
  lines.push("## Batch Plan");
  lines.push("");
  lines.push("| Batch | Components | Shared dependencies | Tiers | Rationale | Exit criteria |");
  lines.push("|---|---|---|---|---|---|");

  if (data.batches.length === 0) {
    lines.push("| - | - | - | - | - | - |");
  } else {
    for (const batch of data.batches) {
      lines.push([
        cell(batch.id),
        cell(batch.components.join(", ")),
        cell(batch.sharedDependencies.join(", ") || "-"),
        cell(batch.tiers.join(", ")),
        cell(batch.rationale),
        cell("component/page folder, co-located story, source URL parameters, queue status, and verification log updated"),
      ].join("|").replace(/^/, "|").replace(/$/, "|"));
    }
  }

  lines.push("");
  lines.push("## Dependency Details");
  lines.push("");
  lines.push("| Component | Depends on | Dependency reason | Source refs | Spec file |");
  lines.push("|---|---|---|---|---|");

  if (data.components.length === 0) {
    lines.push("| - | - | - | - | - |");
  } else {
    for (const component of orderedComponents) {
      lines.push([
        cell(component.name),
        cell(dependencyNames(component).join(", ") || "-"),
        cell([...component.dependencies.values()].map((dependency) => `${dependency.name}: ${dependency.reason}`).join("; ") || "-"),
        cell(component.sourceRefs || "-"),
        cell(component.file ? relative(component.file) : "-"),
      ].join("|").replace(/^/, "|").replace(/$/, "|"));
    }
  }

  lines.push("");
  lines.push("## Dependency Cycles");
  lines.push("");
  if (data.cycles.length === 0) {
    lines.push("- None detected.");
  } else {
    for (const cycle of data.cycles) {
      lines.push(`- ${cycle.signature}`);
    }
  }

  lines.push("");
  lines.push("## Skipped Components");
  lines.push("");
  if (data.skipped.length === 0) {
    lines.push("- None.");
  } else {
    for (const skipped of data.skipped) {
      lines.push(
        `- ${skipped.component}: ${skipped.reason} (status: ${skipped.status}; matched "${skipped.matchedText}" in ${skipped.matchedField})`,
      );
    }
  }

  lines.push("");
  lines.push("## Usage Notes");
  lines.push("");
  lines.push("- Implement components in the recommended order unless product discovery proves an existing component can be reused first.");
  lines.push("- Do not build a composed component before its listed dependencies are implemented, reused, or explicitly marked blocked with a reason.");
  lines.push("- Implement typographic/text-lockup components as editable, token-backed display components; do not flatten them into generic heading/subheading styles.");
  lines.push("- After each component, update the queue/implementation map before starting the next component.");
  lines.push("- Put new component stories beside their component files; reserve root `stories/` or `src/stories/` for foundation guides/docs.");
  lines.push("- Put requested page/screen implementations in dedicated page folders with co-located page stories.");
  lines.push("- If a dependency is inferred incorrectly, record the correction in the implementation map and update the queue ordering.");
  lines.push("");

  return `${lines.join("\n")}\n`;
}

function renderSummary(data) {
  const lines = [];
  if (writeReport) lines.push(`Wrote ${relative(data.reportPath)}`);
  if (writeQueue) lines.push(`Wrote ${relative(data.queuePath)}`);
  lines.push(
    `Components: ${data.totals.components} in ${data.totals.batches} batches; skipped: ${data.totals.skipped}; dependency cycles: ${data.totals.cycles}`,
  );
  if (!data.sourceTracePath) lines.push("Source trace not found: run trace_sources.mjs --write first.");
  for (const cycle of data.cycles) lines.push(`Cycle to break: ${cycle.signature}`);
  for (const skipped of data.skipped) lines.push(`Skipped: ${skipped.component} (${skipped.status})`);
  lines.push("Next: run next_component.mjs to get the component to work on. Use --full to print the whole plan.");
  return `${lines.join("\n")}\n`;
}

// Tables below are rebuilt from the plan. Everything else in the queue is a hand-written record:
// it is carried over as is, and the queue template supplies it only when the queue has none.
function renderQueueMarkdown(data, existingMarkdown, templateMarkdown) {
  const existing = parseSections(existingMarkdown);
  const template = parseSections(templateMarkdown);
  const planned = new Set(data.components.map((component) => normalizeRecordKey(component.component)));
  const oldTable = (heading) => parseTable(findSection(existing.sections, heading)?.lines || []);
  const queueTable = oldTable("Component Queue");
  const dependencyTable = oldTable("Dependency Plan");
  const queueRows = firstRowByComponent(queueTable.rows);
  const dependencyRows = firstRowByComponent(dependencyTable.rows);
  const traceTable = oldTable("Source Trace");
  const traceRows = firstRowByComponent(traceTable.rows, "components");

  const generated = {
    "Source Trace": () => renderTable("Source Trace", traceTable, data.components.map((component) => ({
      "source-id-location": component.sourceRefs,
      type: "-",
      "resolved-file-figma-node-route": component.file,
      "story-source-url": component.storySourceUrl,
      components: component.component,
      status: component.sourceRefs === "-" ? "needs-source" : "resolved",
      notes: kept(traceRows.get(normalizeRecordKey(component.component))?.notes) || "synced from component plan",
    })), "components"),
    "Dependency Plan": () => renderTable("Dependency Plan", dependencyTable, data.components.map((component) => {
      const key = normalizeRecordKey(component.component);
      const previous = dependencyRows.get(key) || {};
      return {
        ...previous,
        order: component.order,
        component: component.component,
        category: component.category,
        "depends-on": component.dependencies.join(", "),
        "used-by": component.dependents.join(", "),
        "core-reason": component.buildReason,
        status: preferredStatus(queueRows.get(key)?.status, previous.status),
      };
    })),
    "Component Queue": () => renderTable("Component Queue", queueTable, data.components.map((component) => {
      const previous = queueRows.get(normalizeRecordKey(component.component)) || {};
      return {
        ...previous,
        batch: component.batch,
        order: component.order,
        component: component.component,
        category: component.category,
        "source-spec": component.file,
        "design-sources": component.sourceRefs,
        "story-source-url": component.storySourceUrl,
        "depends-on": component.dependencies.join(", "),
        "used-by": component.dependents.join(", "),
        "product-target": kept(previous["product-target"]) || kept(previous.product) || component.productTarget,
        "story-target": kept(previous["story-target"]) || kept(previous.story) || component.storyTarget,
        status: preferredStatus(previous.status),
      };
    })),
    "Batch Plan": () => renderTable("Batch Plan", oldTable("Batch Plan"), data.batches.map((batch) => ({
      batch: batch.id,
      components: batch.components.join(", "),
      "shared-dependencies": batch.sharedDependencies.join(", "),
      "design-sources": [...new Set(
        data.components
          .filter((component) => component.batch === batch.id && component.sourceRefs !== "-")
          .map((component) => component.sourceRefs),
      )].join("; "),
      "dependency-exit-criteria": "all listed dependencies are done, reused, or accepted blocked decisions",
      validation: "co-located stories, source URLs, verification log",
      status: batchStatus(batch, queueRows),
    })), "components"),
  };

  function renderTable(heading, old, rows, componentColumn = "component") {
    const standard = parseTable(findSection(template.sections, heading).lines);
    if (rows.length === 0 && old.rows.length === 0) return findSection(template.sections, heading).lines;
    const extraKeys = old.keys.filter((key) => key && !standard.keys.includes(key));
    const keys = [...standard.keys, ...extraKeys];
    const headers = [...standard.headers, ...extraKeys.map((key) => old.headers[old.keys.indexOf(key)])];
    const carried = rowsOutsidePlan(old.rows, componentColumn, planned);
    return [
      `| ${headers.join(" | ")} |`,
      `|${headers.map(() => "---").join("|")}|`,
      ...[...rows, ...carried].map((row) => `|${keys.map((key) => cell(row[key])).join("|")}|`),
      ...(old.rest.length > 0 ? ["", ...old.rest] : []),
    ];
  }

  function renderSection(heading, old) {
    if (generated[heading]) return generated[heading]();
    const fallback = findSection(template.sections, heading).lines;
    if (heading === "Context") return mergeContext(old?.lines || [], fallback, data);
    if (heading === "Status Values") return mergeList(old?.lines || [], fallback);
    return old && old.lines.length > 0 ? old.lines : fallback;
  }

  // Sections the planner does not know stay after the section they followed.
  const templateHeadings = template.sections.map((section) => section.heading);
  const owned = new Map();
  const attached = new Map([["", []]]);
  let anchor = "";
  for (const section of existing.sections) {
    const known = templateHeadings.find((heading) => heading.toLowerCase() === section.heading.toLowerCase());
    if (known && !owned.has(known)) {
      owned.set(known, section);
      anchor = known;
      attached.set(anchor, []);
    } else {
      attached.get(anchor).push(section);
    }
  }
  const hasStateCoverage = existing.sections.some((section) => /^state coverage\b/i.test(section.heading));

  const output = existing.preamble.length > 0 ? [...existing.preamble] : [...template.preamble];
  const push = (heading, lines) => output.push("", `## ${heading}`, "", ...lines);
  for (const section of attached.get("")) push(section.heading, section.lines);
  for (const heading of templateHeadings) {
    if (heading !== "State Coverage" || owned.has(heading) || !hasStateCoverage) {
      push(heading, renderSection(heading, owned.get(heading)));
    }
    for (const section of attached.get(heading) || []) push(section.heading, section.lines);
  }

  return `${output.join("\n")}\n`;
}

function firstRowByComponent(rows, column = "component") {
  const byComponent = new Map();
  for (const row of rows) {
    const key = normalizeRecordKey(row[column]);
    if (key && !byComponent.has(key)) byComponent.set(key, row);
  }
  return byComponent;
}

// Rows for components the plan does not list, plus repeated rows of a planned component.
function rowsOutsidePlan(rows, column, planned) {
  const seen = new Set();
  return rows.filter((row) => {
    if (isBlank(row[column])) return false;
    const names = column === "component" ? [row[column]] : row[column].split(/,(?![^(]*\))/);
    const keys = names.map(normalizeRecordKey);
    if (!keys.some((key) => planned.has(key))) return true;
    if (column !== "component") return false;
    const repeated = seen.has(keys[0]);
    seen.add(keys[0]);
    return repeated;
  });
}

function mergeContext(oldLines, templateLines, data) {
  const planValues = {
    "Design-system package": data.designSystemDir,
    "Source trace": data.sourceTracePath,
    "Component build plan": data.reportPath,
  };
  const label = (line) => line.match(/^- ([^:]+):/)?.[1].trim();
  return mergeList(oldLines, templateLines).map((line) => {
    const name = label(line);
    if (name in planValues) return `- ${name}: ${planValues[name]}`.trimEnd();
    if (name === "Current batch" && /:\s*$/.test(line) && data.batches[0]) return `- Current batch: ${data.batches[0].id}`;
    return line;
  });
}

// Keeps the old list and adds template items whose label the old list lacks.
function mergeList(oldLines, templateLines) {
  const label = (line) => line.match(/^- ([^:]+):/)?.[1].trim().toLowerCase();
  const present = new Set(oldLines.map(label).filter(Boolean));
  return [...oldLines, ...templateLines.filter((line) => label(line) && !present.has(label(line)))];
}

function kept(value) {
  return isBlank(value) ? "" : value;
}

function batchStatus(batch, componentRows) {
  const statuses = batch.components.map((component) => {
    return preferredStatus(componentRows.get(normalizeRecordKey(component))?.status);
  });
  if (statuses.every((status) => status === "done" || status === "reused")) return "done";
  if (statuses.some((status) => status === "in-progress")) return "in-progress";
  if (statuses.some((status) => /^blocked|needs-/.test(status))) return "blocked";
  return "queued";
}

function preferredStatus(primary, fallback) {
  return plain(kept(primary) || kept(fallback)) || "queued";
}

function dependencySections(markdown) {
  const lines = stripCodeBlocks(markdown).split(/\r?\n/);
  const selected = [];
  let keep = false;

  for (const line of lines) {
    if (/^#{1,4}\s+/.test(line.trim())) {
      keep = /\b(depend|composition|composed|anatomy|structure|slots?|parts?|children|uses|built from)\b/i.test(line);
    }
    if (keep) selected.push(line);
  }

  return selected.join("\n");
}

function containsAnyAlias(text, aliases) {
  const normalizedText = normalizeText(text);
  return aliases.some((alias) => {
    if (alias.length < 3) return false;
    return new RegExp(`(^|[^a-z0-9])${escapeRegExp(alias)}([^a-z0-9]|$)`, "i").test(normalizedText);
  });
}

function containsAnyAliasInDependencyPhrase(text, aliases) {
  const normalizedText = normalizeText(text);
  return aliases.some((alias) => {
    if (alias.length < 3) return false;
    const escapedAlias = escapeRegExp(alias);
    const beforeAlias = new RegExp(
      `\\b(uses?|contains?|renders?|wraps?|composes?|extends?|includes?|depends on|built from)\\b.{0,120}\\b${escapedAlias}\\b`,
      "i",
    );
    const afterAlias = new RegExp(
      `\\b${escapedAlias}\\b.{0,120}\\b(slot|child|children|part|dependency|inside|within|wrapper)\\b`,
      "i",
    );
    return beforeAlias.test(normalizedText) || afterAlias.test(normalizedText);
  });
}

function componentNameSuggestsDependency(name, candidateName) {
  const key = normalizeKey(name);
  const candidateKey = normalizeKey(candidateName);
  if (!candidateKey || candidateKey.length < 4) return false;
  if (key === candidateKey) return false;
  return key.endsWith(candidateKey) || key.startsWith(candidateKey) || key.includes(candidateKey);
}

function isLikelyFalsePositive(normalizedName, candidateName, reasons) {
  const candidate = normalizeText(candidateName);
  if (reasons.some((reason) => reason !== "mentioned in component spec")) return false;
  if (candidate.length >= 7) return false;
  return normalizedName.includes(candidate);
}

function componentAliases(name) {
  const normalized = normalizeText(name);
  const kebab = normalizeKey(name).replace(/-/g, " ");
  const splitCamel = normalizeText(name.replace(/([a-z0-9])([A-Z])/g, "$1 $2"));
  return [...new Set([normalized, kebab, splitCamel].filter(Boolean))];
}

function inferCategory(name, specText, declaredCategory) {
  const declared = normalizeCategory(declaredCategory);
  if (declared !== "unknown") return declared;

  const nameText = normalizeText(name);
  const specCategoryText = dependencySections(specText).toLowerCase();
  const nameCategory = inferCategoryFromText(nameText);
  if (nameCategory !== "unknown") return nameCategory;

  const specCategory = inferCategoryFromText(specCategoryText);
  if (specCategory !== "unknown") return specCategory;

  return "unknown";
}

function inferCategoryFromText(text) {
  if (/\b(text[- ]?lockup|type[- ]?lockup|lockup|typographic|heading stack|title stack|title lockup|hero title|editorial heading|quote lockup|label\s*\/\s*value|label value|kicker|eyebrow|headline|subhead)\b/.test(text)) return "typographic";
  if (/\b(token|color|typography|spacing|radius|elevation|motion|foundation)\b/.test(text)) return "foundation";
  if (/\b(icon|button|text|label|caption|avatar|divider|spinner|skeleton)\b/.test(text)) return "primitive";
  if (/\b(input|field|form|checkbox|radio|switch|select|textarea|slider|stepper|segmented|search)\b/.test(text)) return "form-control";
  if (/\b(stack|grid|layout|container|spacer|section|row|column|split)\b/.test(text)) return "layout";
  if (/\b(nav|navigation|tabs|tab bar|breadcrumb|pagination|sidebar)\b/.test(text)) return "navigation";
  if (/\b(table|list|cell|row|card|badge|tag|chip|stat|metric|chart)\b/.test(text)) return "data-display";
  if (/\b(alert|toast|banner|empty|error|success|warning|progress)\b/.test(text)) return "feedback";
  if (/\b(modal|dialog|drawer|sheet|popover|tooltip|menu|dropdown)\b/.test(text)) return "overlay";
  if (/\b(composite|pattern|page|screen|workflow|panel|header|footer|summary)\b/.test(text)) return "composite";
  return "unknown";
}

function normalizeCategory(value) {
  const raw = normalizeKey(String(value || ""));
  if (!raw) return "unknown";
  if (/typographic|text-lockup|type-lockup|lockup|heading-stack|title-lockup/.test(raw)) return "typographic";
  if (/foundation|token/.test(raw)) return "foundation";
  if (/primitive|base|core/.test(raw)) return "primitive";
  if (/form|control|input/.test(raw)) return "form-control";
  if (/layout|container/.test(raw)) return "layout";
  if (/nav|tab|breadcrumb|pagination/.test(raw)) return "navigation";
  if (/data|display|table|list|card|cell/.test(raw)) return "data-display";
  if (/feedback|alert|toast|status/.test(raw)) return "feedback";
  if (/overlay|modal|dialog|drawer|popover|tooltip|menu/.test(raw)) return "overlay";
  if (/composite|pattern|product|screen|page/.test(raw)) return raw.includes("product") ? "product-pattern" : "composite";
  return "unknown";
}

function categoryTier(category) {
  return CATEGORY_TIER_MAP.get(category) ?? CATEGORY_TIER_MAP.get("unknown");
}

function priorityRank(value) {
  const text = String(value || "").toLowerCase();
  if (/p0|critical|highest|high|must/.test(text)) return 0;
  if (/p1|medium|should/.test(text)) return 1;
  if (/p2|low|could/.test(text)) return 2;
  return 3;
}

function dependencyNames(component) {
  return [...component.dependencies.values()].map((dependency) => dependency.name).sort();
}

function dependentNames(component, componentList) {
  const byKey = new Map(componentList.map((candidate) => [candidate.key, candidate]));
  return [...component.dependents].map((key) => byKey.get(key)?.name || key).sort();
}

function implementationTargets(component) {
  const fileName = implementationFileName(component.name);
  const root = isPageTarget(component) ? "src/pages" : "src/components";
  return {
    product: `${root}/${fileName}/${fileName}.tsx`,
    story: `${root}/${fileName}/${fileName}.stories.tsx`,
  };
}

function implementationFileName(value) {
  const words = stripFormatting(value)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return words.map((word) => `${word[0].toUpperCase()}${word.slice(1)}`).join("") || "Component";
}

function isPageTarget(component) {
  const text = normalizeText(`${component.name} ${component.category}`);
  return component.category === "product-pattern" || /\b(page|screen|view|route)\b/.test(text);
}

function buildReason(component) {
  const dependentCount = component.dependents.size;
  const dependencyCount = component.dependencies.size;
  const reason = [];
  if (categoryTier(component.category) <= 2) reason.push("core dependency tier");
  if (dependentCount > 0) reason.push(`used by ${dependentCount} component${dependentCount === 1 ? "" : "s"}`);
  if (dependencyCount > 0) reason.push(`after ${dependencyCount} dependenc${dependencyCount === 1 ? "y" : "ies"}`);
  if (component.cycleBreak) reason.push("cycle fallback");
  return reason.join("; ") || "no dependencies detected";
}

function stripCodeBlocks(markdown) {
  return String(markdown || "").replace(/```[\s\S]*?```/g, " ");
}

function firstHeading(markdown) {
  const match = String(markdown || "").match(/^#\s+(.+)$/m);
  return match ? stripFormatting(match[1]) : "";
}

function splitMarkdownRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) return null;
  return trimmed.slice(1, -1).split("|").map(stripFormatting);
}

function isInventoryHeaderRow(cells, currentHeaders) {
  if (currentHeaders.length > 0) return false;
  const normalizedCells = cells.map(normalizeKey);
  return normalizedCells.some((cellValue) => ["component", "component-name", "name", "item"].includes(cellValue));
}

function sectionLines(lines, heading) {
  const result = [];
  let inSection = false;
  // Accept an appended parenthesised annotation such as `## Source Inventory（來源清單）`;
  // do not accept other suffixes such as `## Evidence Rows`.
  const headingRe = new RegExp(`^##\\s+${escapeRegExp(heading)}(\\s*[（(].*)?\\s*$`, "i");

  lines.forEach((line, index) => {
    if (headingRe.test(line.trim())) {
      inSection = true;
      return;
    }
    if (inSection && /^#{1,2}\s+/.test(line.trim())) {
      inSection = false;
    }
    if (inSection) result.push({ line, lineNumber: index + 1 });
  });

  return result;
}

function findHeaderIndex(headers, candidates) {
  return headers.findIndex((header) => candidates.some((candidate) => header.includes(candidate)));
}

function getCell(cells, headers, candidates) {
  const index = findHeaderIndex(headers, candidates);
  return index >= 0 ? cells[index] || "" : "";
}

function readLines(file) {
  return fs.readFileSync(file, "utf8").split(/\r?\n/);
}

function stripFormatting(value) {
  return String(value || "")
    .trim()
    .replace(/^`|`$/g, "")
    .replace(/^<|>$/g, "")
    .replace(/\*\*/g, "");
}

function normalizeName(value) {
  return stripFormatting(value).replace(/^#+\s+/, "").trim();
}

function normalizeKey(value) {
  return normalizeName(value)
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeText(value) {
  return String(value || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parsePositiveInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function relative(file) {
  return path.relative(packageRoot, file) || path.basename(file);
}

function cell(value) {
  return ` ${escapeCell(value) || "-"} `;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
