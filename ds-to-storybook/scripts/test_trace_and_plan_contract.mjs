#!/usr/bin/env node

// Cross-skill contract test:
//   design-system-extractor template -> trace_sources.mjs -> plan_component_batches.mjs
//   -> generate_figma_export_config.mjs
//
// The fixture is copied from the extractor's real template at runtime and every
// table is filled by header name, so a column added to, renamed in, or reordered
// in the template is exercised here instead of being hard-coded. Run this test
// whenever the extractor template columns or the downstream parsers change.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptsDir, "..");
const templateRoot = path.resolve(
  skillRoot,
  "..",
  "design-system-extractor",
  "assets",
  "design-system-template",
);

const FIGMA_URL = "https://www.figma.com/design/DEMOKEY123/Demo?node-id=1-2";
const FIGMA_FILE_URL = "https://www.figma.com/design/DEMOKEY123/Demo";
const FIGMA_FINGERPRINT = "figma:DEMOKEY123#1:2";
const IMAGE_PATH = "./assets/rendered-captures/home-390.png";
const DUPLICATE_IMAGE_PATH = "./assets/rendered-captures/home-390-duplicate.png";
const IMAGE_SHA = "sha256:4f0c0ac2e1a4bd1c6cfd7a2f3e5b6c7d8e9f0a1b2c3d4e5f60718293a4b5c6d7";
const SECTION_HEADINGS = [
  "## Source Index",
  "## Figma MCP Targets",
  "## Component Source Links",
  "## Story Source URL Parameters",
];

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "sbfx-contract-"));

try {
  runTemplateContract();
  runPositionalFallbacks();
  console.log("trace/plan contract tests passed.");
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}

function runTemplateContract() {
  assert.ok(
    fs.existsSync(path.join(templateRoot, "design-system", "DESIGN_EVIDENCE_MAP.md")),
    `extractor template not found at ${templateRoot} (expected design-system/DESIGN_EVIDENCE_MAP.md)`,
  );

  // Copy the real tree (dereferencing any symlink) and refuse to continue unless
  // the copy really lives inside the temp dir: every write below targets it.
  const packageRoot = path.join(tempRoot, "package");
  fs.cpSync(fs.realpathSync(templateRoot), packageRoot, { recursive: true, dereference: true });
  assert.ok(
    !fs.lstatSync(packageRoot).isSymbolicLink()
      && fs.realpathSync(packageRoot).startsWith(fs.realpathSync(tempRoot) + path.sep),
    `fixture copy must be a real directory inside ${tempRoot}`,
  );
  const designSystemDir = path.join(packageRoot, "design-system");
  const evidenceMapPath = path.join(designSystemDir, "DESIGN_EVIDENCE_MAP.md");
  const inventoryPath = path.join(designSystemDir, "COMPONENT_INVENTORY.md");
  const specTemplatePath = path.join(designSystemDir, "COMPONENT_SPEC_TEMPLATE.md");
  const componentsDir = path.join(designSystemDir, "components");

  // The unfilled template must not inject phantom sources into every package
  // (for example an illustrative Figma URL or image path in template prose).
  const bareTrace = runJson("trace_sources.mjs", [packageRoot]);
  assert.deepEqual(
    bareTrace.sources.map((source) => `${source.type} ${source.locator} (${source.seenIn.join(", ")})`),
    [],
    "template contract: the unfilled template must trace zero sources",
  );
  const bareExportConfig = runJson("generate_figma_export_config.mjs", [packageRoot, "--product-root", packageRoot]);
  assert.equal(
    bareExportConfig.config.source.designSystemFileUrlFallback,
    "",
    "template contract: the unfilled template must not yield a Figma file URL fallback (placeholder URLs in template prose must be ignored)",
  );

  // Three Source Inventory rows: a Figma URL, a local screenshot with a sha256
  // fingerprint, and a duplicate screenshot that shares that fingerprint.
  fillTableByHeader(evidenceMapPath, {
    heading: "Source Inventory",
    headerProbe: /source\s*id/i,
    requiredHeaders: [["source id"], ["path", "url", "node"]],
    rows: [
      inventoryRow("S-01", "figma", "1", FIGMA_URL, FIGMA_FINGERPRINT, "Home / default", "-", "High"),
      inventoryRow("S-02", "image", "2", IMAGE_PATH, IMAGE_SHA, "Home / default", "-", "High"),
      inventoryRow(
        "S-03",
        "image",
        "2",
        DUPLICATE_IMAGE_PATH,
        IMAGE_SHA,
        "Home / default",
        "duplicate of S-02 (see Source Duplicate Review)",
        "High",
      ),
    ],
  });

  // Two extracted inventory rows; one Notes cell contains the word "blocked" in
  // prose, which must not drop the component from the build plan.
  fillTableByHeader(inventoryPath, {
    heading: null,
    headerProbe: /^component$/i,
    requiredHeaders: [["component"], ["status"]],
    rows: [
      componentRow("Primary Button", "primitive", "S-01", "extracted", "P0", "filled pill button", "comp-button-*", "hover", "hover not blocked by evidence"),
      componentRow("Status Badge", "data-display", "S-02, S-03", "extracted", "P1", "compact pill label", "comp-badge-*", "-", "-"),
    ],
  });

  // Two component specs from the template: one plain English, one with
  // zh-Hant annotated headings and an inline-code Figma fingerprint.
  assert.ok(fs.existsSync(specTemplatePath), `template contract: ${specTemplatePath} is missing`);
  const specTemplate = fs.readFileSync(specTemplatePath, "utf8");
  fs.mkdirSync(componentsDir, { recursive: true });
  fs.writeFileSync(
    path.join(componentsDir, "primary-button.md"),
    buildComponentSpec(specTemplate, {
      title: "Primary Button",
      evidence: { id: "E-01", source: "S-01", region: "header CTA", notes: "-" },
      visualReference: `${FIGMA_URL} (S-01)`,
      annotate: false,
    }),
  );
  fs.writeFileSync(
    path.join(componentsDir, "status-badge.md"),
    buildComponentSpec(specTemplate, {
      title: "Status Badge",
      evidence: { id: "E-02", source: "S-02", region: "列表標籤", notes: "-" },
      visualReference: `Figma 節點 \`${FIGMA_FINGERPRINT}\`（與 S-01 同一節點）與 S-02 截圖`,
      annotate: true,
    }),
  );

  // Make the local screenshots resolve.
  for (const relativePath of [IMAGE_PATH, DUPLICATE_IMAGE_PATH]) {
    const target = path.join(designSystemDir, relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from("89504e470d0a1a0a", "hex"));
  }

  // --- trace_sources ---------------------------------------------------------
  const trace = runJson("trace_sources.mjs", [packageRoot]);
  assertTrace(trace, "plain English headings");

  const traceMarkdown = run("trace_sources.mjs", [packageRoot, "--write", "--full"]);
  for (const heading of SECTION_HEADINGS) {
    assert.ok(traceMarkdown.includes(`\n${heading}\n`), `trace output must keep section title "${heading}"`);
  }
  assert.ok(fs.existsSync(path.join(designSystemDir, "STORYBOOK_SOURCE_TRACE.md")), "--write must create STORYBOOK_SOURCE_TRACE.md");

  const componentLinks = parseTwoColumnTable(traceMarkdown, "Component Source Links");
  for (const component of ["primary-button", "status-badge"]) {
    assert.ok(componentLinks.has(component), `Component Source Links must list ${component}`);
    assert.notEqual(componentLinks.get(component), "-", `Component Source Links for ${component} must not be empty`);
  }
  assert.match(componentLinks.get("primary-button"), /\bS-01\b/);
  assert.match(componentLinks.get("status-badge"), /\bS-01\b/, "inline-code fingerprint must link status-badge to S-01");
  assert.match(componentLinks.get("status-badge"), /\bS-02\b/);

  const storyRows = parseTableRows(traceMarkdown, "Story Source URL Parameters");
  const primaryButtonRow = storyRows.find((cells) => cells[0] === "primary-button");
  assert.ok(primaryButtonRow, "Story Source URL Parameters must contain primary-button");
  assert.equal(primaryButtonRow[1], FIGMA_URL);
  assert.equal(primaryButtonRow[2], "parameters.figmaSourceUrl");
  const statusBadgeRow = storyRows.find((cells) => cells[0] === "status-badge");
  assert.ok(statusBadgeRow, "Story Source URL Parameters must contain status-badge via the shared Figma node");
  assert.equal(statusBadgeRow[2], "parameters.figmaSourceUrl");
  assert.doesNotMatch(traceMarkdown, /figma:[A-Za-z0-9_-]+#[^\s|]*`/, "no figma: fingerprint may carry a trailing backtick");

  // --- zh-Hant annotated headings in the evidence map -------------------------
  const originalEvidenceMap = fs.readFileSync(evidenceMapPath, "utf8");
  fs.writeFileSync(
    evidenceMapPath,
    originalEvidenceMap
      .replace(/^## Source Inventory\s*$/m, "## Source Inventory（來源清單）")
      .replace(/^## Evidence\s*$/m, "## Evidence（證據）"),
  );
  const annotatedTrace = runJson("trace_sources.mjs", [packageRoot]);
  assertTrace(annotatedTrace, "zh-Hant annotated headings");
  assert.deepEqual(annotatedTrace.totals, trace.totals, "annotated headings must trace the same sources");
  fs.writeFileSync(evidenceMapPath, originalEvidenceMap);

  // --- plan_component_batches -------------------------------------------------
  const plan = runJson("plan_component_batches.mjs", [packageRoot]);
  assert.deepEqual(plan.skipped, [], "planner must not skip a component because Notes says 'not blocked'");
  assert.equal(plan.totals.skipped, 0);
  const planned = plan.components.map((component) => component.component);
  assert.ok(planned.includes("Primary Button"), `planner must keep Primary Button; got ${planned.join(", ")}`);
  assert.ok(planned.includes("Status Badge"), `planner must keep Status Badge; got ${planned.join(", ")}`);
  const plannedPrimaryButton = plan.components.find((component) => component.component === "Primary Button");
  assert.equal(plannedPrimaryButton.storySourceUrl, FIGMA_URL, "planner must carry the traced story source URL");
  assert.match(plannedPrimaryButton.sourceRefs, /\bS-01\b/);

  const planMarkdown = run("plan_component_batches.mjs", [packageRoot]);
  assert.ok(planMarkdown.includes("- Skipped components: 0"));
  assert.ok(planMarkdown.includes("\n## Skipped Components\n\n- None."));

  // Negative control: a real blocked Status is still skipped, and the skip
  // output names the field and the matched string.
  const originalInventory = fs.readFileSync(inventoryPath, "utf8");
  fs.writeFileSync(
    inventoryPath,
    originalInventory.replace(/^(\| Status Badge \|[^\n]*?)\| extracted \|/m, "$1| blocked |"),
  );
  const blockedPlan = runJson("plan_component_batches.mjs", [packageRoot]);
  assert.equal(blockedPlan.skipped.length, 1, "a blocked Status must still skip the component");
  assert.equal(blockedPlan.skipped[0].component, "Status Badge");
  assert.equal(blockedPlan.skipped[0].matchedText, "blocked");
  assert.match(blockedPlan.skipped[0].matchedField, /status/i);
  const blockedMarkdown = run("plan_component_batches.mjs", [packageRoot]);
  assert.match(blockedMarkdown, /- Status Badge: inventory status is not implementable \(status: blocked; matched "blocked" in Status\)/);
  fs.writeFileSync(inventoryPath, originalInventory);

  // --- generate_figma_export_config ------------------------------------------
  const exportConfig = runJson("generate_figma_export_config.mjs", [packageRoot, "--product-root", packageRoot]);
  assert.equal(exportConfig.config.source.designSystemFileUrlFallback, FIGMA_FILE_URL);
  assert.equal(exportConfig.config.source.nodeOverrides["primary-button"], "1:2");
  assert.equal(exportConfig.config.source.nodeOverrides["status-badge"], "1:2");

  // A placeholder URL in kickstart prose must not mask the recorded URL, and the
  // verbatim URL in SESSION_STATE.md wins over every other file.
  const kickstartPath = path.join(designSystemDir, "DESIGN_SYSTEM_KICKSTART.md");
  const originalKickstart = fs.existsSync(kickstartPath) ? fs.readFileSync(kickstartPath, "utf8") : null;
  fs.writeFileSync(kickstartPath, `${originalKickstart ?? "# Kickstart\n"}\nExample link: \`https://www.figma.com/design/...\`\n`);
  const maskedExportConfig = runJson("generate_figma_export_config.mjs", [packageRoot, "--product-root", packageRoot]);
  assert.equal(
    maskedExportConfig.config.source.designSystemFileUrlFallback,
    FIGMA_FILE_URL,
    "a placeholder Figma URL in DESIGN_SYSTEM_KICKSTART.md must not override the recorded file URL",
  );
  if (originalKickstart === null) fs.rmSync(kickstartPath); else fs.writeFileSync(kickstartPath, originalKickstart);

  // Without a source trace, the Markdown scan order is SESSION_STATE.md ->
  // DESIGN_EVIDENCE_MAP.md -> DESIGN_SYSTEM_KICKSTART.md, and placeholder URLs
  // without a real file key are skipped wherever they appear.
  const urlRoot = writeMinimalPackage("fx-url-order", [
    "| Source ID | Type | Path / URL / Node | Source fingerprint |",
    "|---|---|---|---|",
    `| S-20 | figma | ${FIGMA_URL} | ${FIGMA_FINGERPRINT} |`,
  ]);
  const urlDesignSystemDir = path.join(urlRoot, "design-system");
  fs.writeFileSync(
    path.join(urlDesignSystemDir, "DESIGN_SYSTEM_KICKSTART.md"),
    "# Kickstart\n\nExample link: `https://www.figma.com/design/...`\n",
  );
  assert.equal(
    runJson("generate_figma_export_config.mjs", [urlRoot, "--product-root", urlRoot]).config.source.designSystemFileUrlFallback,
    FIGMA_FILE_URL,
    "the Source Inventory URL must win over kickstart prose",
  );
  fs.writeFileSync(
    path.join(urlDesignSystemDir, "SESSION_STATE.md"),
    "# Session State\n\n- Figma file URL: https://www.figma.com/design/SESSIONKEY99/Session?node-id=3-4\n",
  );
  assert.equal(
    runJson("generate_figma_export_config.mjs", [urlRoot, "--product-root", urlRoot]).config.source.designSystemFileUrlFallback,
    "https://www.figma.com/design/SESSIONKEY99/Session",
    "the Figma file URL recorded in SESSION_STATE.md must take precedence over the other Markdown files",
  );
}

function assertTrace(trace, label) {
  const sourceIds = trace.sources.flatMap((source) => source.sourceIds);
  for (const sourceId of ["S-01", "S-02", "S-03"]) {
    assert.ok(sourceIds.includes(sourceId), `${label}: Source ID ${sourceId} must be traced`);
  }

  const figmaSources = trace.sources.filter((source) => source.type === "figma" && source.figma?.fileKey === "DEMOKEY123");
  assert.equal(
    figmaSources.length,
    1,
    `${label}: the URL and the inline-code fingerprint must merge into one Figma source; got ${figmaSources.map((source) => source.key).join(", ")}`,
  );
  const images = trace.sources.filter((source) => source.type === "image" && /home-390/.test(source.locator));
  assert.equal(images.length, 2, `${label}: both screenshots must be traced as separate sources`);
  assert.deepEqual(
    images.map((source) => source.exists),
    [true, true],
    `${label}: local screenshots must resolve`,
  );

  const figma = figmaSources[0];
  assert.equal(figma.locator, FIGMA_URL, `${label}: the Figma URL must be the Location`);
  assert.equal(figma.key, FIGMA_FINGERPRINT);
  assert.equal(figma.figma.fileKey, "DEMOKEY123");
  assert.equal(figma.figma.nodeId, "1:2");
  assert.ok(figma.components.includes("primary-button"), `${label}: primary-button must link to the Figma source`);
  assert.ok(figma.components.includes("status-badge"), `${label}: status-badge must link via the inline-code fingerprint`);

  for (const source of trace.sources) {
    assert.doesNotMatch(source.key, /`/, `${label}: source key must not contain a backtick: ${source.key}`);
    assert.doesNotMatch(source.locator, /`/, `${label}: locator must not contain a backtick: ${source.locator}`);
    if (source.figma) assert.doesNotMatch(source.figma.nodeId, /`/, `${label}: node id must not contain a backtick`);
    if (source.local) assert.equal(source.exists, true, `${label}: ${source.locator} must resolve`);
  }
}

function runPositionalFallbacks() {
  // Header-less Source Inventory table: legacy 7-column positions apply.
  const headerless = writeMinimalPackage("headerless", [
    "| S-10 | figma | https://www.figma.com/design/LEGACYKEY/Legacy?node-id=7-8 | figma:LEGACYKEY#7:8 | Home | - | High |",
    "| S-11 | image | ./home.png | sha256:abc | Home | - | Medium |",
  ]);
  const headerlessTrace = runJson("trace_sources.mjs", [headerless]);
  assertLegacyTrace(headerlessTrace, "header-less table");

  // Legacy 7-column table with its header row: header names resolve the columns.
  const legacy = writeMinimalPackage("legacy", [
    "| Source ID | Type | Path / URL / Node | Source fingerprint | Screen or state | Notes | Confidence |",
    "|---|---|---|---|---|---|---|",
    "| S-10 | figma | https://www.figma.com/design/LEGACYKEY/Legacy?node-id=7-8 | figma:LEGACYKEY#7:8 | Home | - | High |",
    "| S-11 | image | ./home.png | sha256:abc | Home | - | Medium |",
  ]);
  const legacyTrace = runJson("trace_sources.mjs", [legacy]);
  assertLegacyTrace(legacyTrace, "legacy 7-column table");

  // Inventory without a Status column: the full-row scan remains the fallback
  // and the skip output names the matched field.
  const noStatusRoot = path.join(tempRoot, "no-status", "design-system");
  fs.mkdirSync(noStatusRoot, { recursive: true });
  fs.writeFileSync(
    path.join(noStatusRoot, "COMPONENT_INVENTORY.md"),
    [
      "# Component Inventory",
      "",
      "| Component | Seen in | Priority | Notes |",
      "|---|---|---|---|",
      "| Drawer | S-02 | P3 | deferred to v2 |",
      "| Tabs | S-02 | P3 | fine |",
      "",
    ].join("\n"),
  );
  const noStatusPlan = runJson("plan_component_batches.mjs", [path.dirname(noStatusRoot)]);
  assert.deepEqual(noStatusPlan.components.map((component) => component.component), ["Tabs"]);
  assert.equal(noStatusPlan.skipped.length, 1);
  assert.equal(noStatusPlan.skipped[0].component, "Drawer");
  assert.equal(noStatusPlan.skipped[0].matchedText, "deferred");
  assert.match(noStatusPlan.skipped[0].matchedField, /^Notes \(no Status column/);
}

function assertLegacyTrace(trace, label) {
  const sourceIds = trace.sources.flatMap((source) => source.sourceIds);
  assert.ok(sourceIds.includes("S-10") && sourceIds.includes("S-11"), `${label}: both Source IDs must be traced`);
  const figma = trace.sources.find((source) => source.type === "figma");
  assert.equal(figma.locator, "https://www.figma.com/design/LEGACYKEY/Legacy?node-id=7-8", `${label}: column 3 must be the locator`);
  assert.equal(figma.figma.nodeId, "7:8");
  assert.equal(trace.totals.images, 1, `${label}: the image row must be traced`);
}

function writeMinimalPackage(name, inventoryTableLines) {
  const designSystemDir = path.join(tempRoot, name, "design-system");
  fs.mkdirSync(designSystemDir, { recursive: true });
  fs.writeFileSync(
    path.join(designSystemDir, "DESIGN_EVIDENCE_MAP.md"),
    ["# Design Evidence Map", "", "## Source Inventory", "", ...inventoryTableLines, "", "## Evidence", "", "| Evidence ID | Source ID | Region |", "|---|---|---|", ""].join("\n"),
  );
  return path.dirname(designSystemDir);
}

// --- fixture helpers ---------------------------------------------------------

function inventoryRow(sourceId, type, tier, locator, fingerprint, screenOrState, notes, confidence) {
  return [
    [["source id"], sourceId],
    [["type"], type],
    [["tier"], tier],
    [["path", "url", "node"], locator],
    [["fingerprint"], fingerprint],
    [["screen", "state"], screenOrState],
    [["notes"], notes],
    [["confidence"], confidence],
  ];
}

function componentRow(component, category, seenIn, status, priority, fingerprint, tokens, missing, notes) {
  return [
    [["component"], component],
    [["category"], category],
    [["seen"], seenIn],
    [["status"], status],
    [["priority"], priority],
    [["fingerprint"], fingerprint],
    [["token"], tokens],
    [["missing", "state"], missing],
    [["notes"], notes],
  ];
}

// Inserts rows into the first table under `heading` (or the first table in the
// file when heading is null). Each row is a list of [headerNeedles, value]
// pairs; a template column that no pair matches is filled with "-".
function fillTableByHeader(file, { heading, headerProbe, requiredHeaders, rows }) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  let start = 0;

  if (heading) {
    const headingRe = new RegExp(`^##\\s+${escapeRegExp(heading)}(\\s*[（(].*)?\\s*$`, "i");
    start = lines.findIndex((line) => headingRe.test(line.trim()));
    assert.ok(start >= 0, `template contract: ${file} must contain a "## ${heading}" section`);
  }

  let headerIndex = -1;
  for (let index = start; index < lines.length; index += 1) {
    if (index > start && heading && /^##\s+/.test(lines[index].trim())) break;
    const cells = splitRow(lines[index]);
    if (cells && cells.some((cellValue) => headerProbe.test(cellValue))) {
      headerIndex = index;
      break;
    }
  }
  assert.ok(headerIndex >= 0, `template contract: ${file} must contain a table whose header matches ${headerProbe}`);

  const headers = splitRow(lines[headerIndex]);
  for (const needles of requiredHeaders) {
    assert.ok(
      headers.some((header) => needles.some((needle) => header.toLowerCase().includes(needle))),
      `template contract: ${file} table header must contain a column matching ${needles.join("|")}; got ${headers.join(" | ")}`,
    );
  }

  const separatorIndex = headerIndex + 1 < lines.length && isSeparatorRow(lines[headerIndex + 1])
    ? headerIndex + 1
    : headerIndex;
  const rendered = rows.map((row) => `| ${headers.map((header) => cellFor(header, row)).join(" | ")} |`);
  lines.splice(separatorIndex + 1, 0, ...rendered);
  fs.writeFileSync(file, lines.join("\n"));
}

function cellFor(header, row) {
  const lower = header.toLowerCase();
  const match = row.find(([needles]) => needles.some((needle) => lower.includes(needle)));
  return match ? match[1] : "-";
}

function buildComponentSpec(template, { title, evidence, visualReference, annotate }) {
  let lines = template.split(/\r?\n/);
  const titleIndex = lines.findIndex((line) => /^#\s+/.test(line));
  assert.ok(titleIndex >= 0, "template contract: COMPONENT_SPEC_TEMPLATE.md must start with an H1");
  lines[titleIndex] = `# ${title}`;

  const evidenceHeadingIndex = lines.findIndex((line) => /^##\s+Evidence(\s*[（(].*)?\s*$/i.test(line.trim()));
  assert.ok(evidenceHeadingIndex >= 0, "template contract: COMPONENT_SPEC_TEMPLATE.md must contain an \"## Evidence\" section");
  let headerIndex = -1;
  for (let index = evidenceHeadingIndex + 1; index < lines.length; index += 1) {
    if (/^##\s+/.test(lines[index].trim())) break;
    const cells = splitRow(lines[index]);
    if (cells && cells.some((cellValue) => /evidence\s*id/i.test(cellValue))) {
      headerIndex = index;
      break;
    }
  }
  assert.ok(headerIndex >= 0, "template contract: the Evidence table must have an \"Evidence ID\" header");
  const headers = splitRow(lines[headerIndex]);
  assert.ok(headers.some((header) => /source/i.test(header)), "template contract: the Evidence table must have a Source column");
  const row = [
    [["evidence id"], evidence.id],
    [["source"], evidence.source],
    [["region"], evidence.region],
    [["notes"], evidence.notes],
  ];
  const separatorIndex = isSeparatorRow(lines[headerIndex + 1] || "") ? headerIndex + 1 : headerIndex;
  lines.splice(separatorIndex + 1, 0, `| ${headers.map((header) => cellFor(header, row)).join(" | ")} |`);

  const visualIndex = lines.findIndex((line) => {
    const cells = splitRow(line);
    return cells && /visual reference/i.test(cells[0] || "");
  });
  if (visualIndex >= 0) {
    const cells = splitRow(lines[visualIndex]);
    cells[1] = visualReference;
    lines[visualIndex] = `| ${cells.join(" | ")} |`;
  } else {
    lines.push("", `Visual reference: ${visualReference}`, "");
  }

  if (annotate) {
    const annotations = new Map([
      ["Purpose", "用途"],
      ["Evidence", "證據"],
      ["Component Fingerprint", "元件指紋"],
      ["Anatomy", "結構"],
    ]);
    lines = lines.map((line) => {
      const match = line.match(/^##\s+(.+?)\s*$/);
      if (!match || !annotations.has(match[1])) return line;
      return `## ${match[1]}（${annotations.get(match[1])}）`;
    });
  }

  return `${lines.join("\n")}\n`;
}

// --- output parsing ------------------------------------------------------------

function parseTableRows(markdown, heading) {
  const lines = markdown.split(/\r?\n/);
  const headingRe = new RegExp(`^##\\s+${escapeRegExp(heading)}\\s*$`);
  const start = lines.findIndex((line) => headingRe.test(line.trim()));
  assert.ok(start >= 0, `trace output must contain "## ${heading}"`);
  const rows = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^##\s+/.test(lines[index].trim())) break;
    const cells = splitRow(lines[index]);
    if (!cells || isSeparatorRow(lines[index])) continue;
    rows.push(cells);
  }
  return rows.slice(1);
}

function parseTwoColumnTable(markdown, heading) {
  return new Map(parseTableRows(markdown, heading).map((cells) => [cells[0], cells[1]]));
}

function splitRow(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) return null;
  return trimmed.slice(1, -1).split("|").map((cellValue) => cellValue.trim());
}

function isSeparatorRow(line) {
  const cells = splitRow(line);
  return Boolean(cells) && cells.every((cellValue) => /^:?-{3,}:?$/.test(cellValue));
}

// --- script runners ------------------------------------------------------------

function run(script, args) {
  return execFileSync(process.execPath, [path.join(scriptsDir, script), ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function runJson(script, args) {
  return JSON.parse(run(script, [...args, "--json"]));
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
