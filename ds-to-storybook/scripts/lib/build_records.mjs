// Reads the component queue and the records around it for the gate audit and the resume brief.
import fs from "node:fs";
import path from "node:path";
import {
  componentKey,
  findSection,
  isBlank,
  normalizeKey,
  parseSections,
  parseTable,
  plain,
  splitRow,
} from "./queue_records.mjs";

const IMAGE_RE = /\.(?:png|jpe?g|webp|gif|avif|svg)\b/i;
const FIGMA_RE = /figma\.com\/|\bfigma:/i;
const REPORT_DIR = "reports/design-pixel-align";

export class RecordsError extends Error {}

export function loadBuildRecords(targetRoot, productRootOption = "") {
  const root = path.resolve(targetRoot);
  const designSystemDir = [root, path.join(root, "design-system")].find((dir) =>
    fs.existsSync(path.join(dir, "STORYBOOK_COMPONENT_QUEUE.md")));
  if (!designSystemDir) {
    throw new RecordsError(
      `Cannot find STORYBOOK_COMPONENT_QUEUE.md in ${root} or ${path.join(root, "design-system")}. Run plan_component_batches.mjs --write --queue first.`,
    );
  }

  const packageRoot = path.basename(designSystemDir) === "design-system" ? path.dirname(designSystemDir) : root;
  const queue = readSections(path.join(designSystemDir, "STORYBOOK_COMPONENT_QUEUE.md"));
  const productRoot = productRootOption ? path.resolve(productRootOption) : contextProductRoot(queue) || packageRoot;
  const rows = parseTable(findSection(queue, "Component Queue")?.lines || []).rows
    .filter((row) => !isBlank(row.component))
    .map((row) => ({ ...row, name: plain(row.component), key: componentKey(row.component), state: statusOf(row.status) }));

  const mapPath = [
    path.join(designSystemDir, "STORYBOOK_IMPLEMENTATION_MAP.md"),
    ...[productRoot, packageRoot].map((dir) => path.join(dir, "docs/design-system/storybook-implementation.md")),
  ].find((file) => fs.existsSync(file)) || "";
  const tracePath = path.join(designSystemDir, "STORYBOOK_SOURCE_TRACE.md");
  const trace = readSections(tracePath);

  return {
    designSystemDir,
    packageRoot,
    productRoot,
    roots: [...new Set([productRoot, packageRoot, designSystemDir])],
    rows,
    stateCoverage: readStateCoverage(queue),
    parity: parseTable(findSection(readSections(mapPath), "Design Parity")?.lines || []).rows,
    mapLines: readLines(mapPath),
    sources: parseTable(findSection(trace, "Source Index")?.lines || []).rows,
  };
}

export function relativeTo(records, file) {
  return path.relative(records.packageRoot, file) || ".";
}

export function namesIn(value) {
  return plain(value).split(/[,;](?![^(]*\))/).map((name) => name.trim()).filter((name) => !isBlank(name));
}

// Finished means the dependency can be built on: done, reused, or stopped by a recorded decision.
export function dependencyStates(records, row) {
  return namesIn(row["depends-on"]).map((name) => {
    const exact = records.rows.filter((candidate) => normalizeKey(candidate.name) === normalizeKey(name));
    const matches = exact.length > 0 ? exact : records.rows.filter((candidate) => candidate.key === componentKey(name));
    const finished = matches.find((candidate) =>
      ["done", "reused"].includes(candidate.state)
      || (["blocked", "deferred", "out-of-scope"].includes(candidate.state) && !isBlank(candidate.decision)));
    const shown = finished || matches[0];
    return {
      name,
      status: shown ? shown.state : "not in the queue",
      decision: shown && !isBlank(shown.decision) ? shown.decision : "",
      finished: Boolean(finished),
    };
  });
}

export function stateCoverageOf(records, key) {
  return records.stateCoverage.filter((row) => row.key === key);
}

// Figma or image evidence, given directly, through a source ID, or through the source trace.
export function visualEvidence(records, row) {
  const cell = isBlank(row["design-sources"]) ? "" : row["design-sources"];
  if (FIGMA_RE.test(cell) || IMAGE_RE.test(cell)) return true;
  return sourcesOf(records, row).some((source) => ["figma", "image"].includes(plain(source.type).toLowerCase()));
}

export function sourcesOf(records, row) {
  const cell = isBlank(row["design-sources"]) ? "" : plain(row["design-sources"]);
  const ids = new Set(cell.match(/[A-Za-z][A-Za-z0-9_-]*\d+/g) || []);
  return records.sources.filter((source) => cell
    ? namesIn(source["source-ids"]).some((id) => ids.has(id))
    : namesIn(source.components).some((name) => componentKey(name) === row.key));
}

export function parityOf(records, row) {
  const entry = records.parity.find((candidate) => componentKey(candidate.component) === row.key);
  const recorded = entry && !isBlank(entry.report) ? linkTarget(entry.report) : "";
  const files = recorded
    ? records.roots.map((root) => path.resolve(root, recorded))
    : [records.productRoot, records.packageRoot].flatMap((root) => {
        const base = path.join(root, REPORT_DIR);
        if (!fs.existsSync(base)) return [];
        return fs.readdirSync(base).filter((name) => componentKey(name) === row.key).map((name) => path.join(base, name));
      });
  const findingsPath = files.map(findingsFile).find((file) => fs.existsSync(file)) || "";
  const result = {
    blockedReason: entry && !isBlank(entry["blocked-reason"]) ? plain(entry["blocked-reason"]) : "",
    error: "",
    findingsPath,
    openStrict: [],
    recorded,
  };
  if (!findingsPath) return result;

  try {
    const { findings } = JSON.parse(fs.readFileSync(findingsPath, "utf8"));
    if (!Array.isArray(findings)) throw new Error("`findings` is not a list");
    result.openStrict = findings.filter((finding) =>
      finding.parityClass === "strict" && (!finding.status || finding.status === "open"));
  } catch (error) {
    result.error = error.message;
  }
  return result;
}

export function mapMentions(records, key) {
  return records.mapLines.filter((line) => {
    const heading = line.match(/^#{3,}\s+(.+)$/);
    const cells = heading ? [heading[1]] : splitRow(line) || [];
    return cells.some((value) => value.split(/[,;/]/).some((name) => name.trim() && componentKey(name) === key));
  });
}

export function specPathOf(records, row) {
  const dir = path.join(records.designSystemDir, "components");
  const listed = isBlank(row["source-spec"]) ? "" : linkTarget(row["source-spec"]);
  const candidates = [
    ...(listed ? records.roots.map((root) => path.resolve(root, listed)) : []),
    ...(fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => componentKey(name.replace(/\.md$/, "")) === row.key).map((name) => path.join(dir, name)) : []),
  ];
  return candidates.find((file) => file.endsWith(".md") && fs.existsSync(file)) || "";
}

export function storyFilesOf(records, row) {
  const cell = plain(row["story-target"]);
  const listed = cell.match(/[^\s;,()]+\.stories\.\w+/g) || [];
  const found = listed.flatMap((story) => {
    for (const root of records.roots) {
      const file = path.resolve(root, story);
      if (fs.existsSync(file)) return [file];
      // The planner writes .tsx for every framework, so accept the same story with another extension.
      const siblings = storiesIn(path.dirname(file)).filter((name) =>
        path.basename(name).split(".stories.")[0] === path.basename(file).split(".stories.")[0]);
      if (siblings.length > 0) return siblings;
    }
    return [];
  });
  if (found.length > 0) return [...new Set(found)];

  const product = plain(row["product-target"]).match(/[^\s;,()]+\/[^\s;,()]*/)?.[0];
  if (!product) return [];
  const folder = path.extname(product) ? path.dirname(product) : product;
  return records.roots.map((root) => storiesIn(path.resolve(root, folder))).find((files) => files.length > 0) || [];
}

export function globalAutodocs(records) {
  const dir = [records.productRoot, records.packageRoot].map((root) => path.join(root, ".storybook")).find((candidate) => fs.existsSync(candidate));
  if (!dir) return false;
  return fs.readdirSync(dir).filter((name) => /^preview\./.test(name)).some((name) => hasAutodocsTag(fs.readFileSync(path.join(dir, name), "utf8")));
}

export function hasAutodocsTag(source) {
  return /\btags\s*[:=]\s*\{?\s*\[[^\]]*["'`]autodocs["'`]/.test(source);
}

function readStateCoverage(sections) {
  return sections.filter((section) => /^state coverage\b/i.test(section.heading)).flatMap((section) => {
    const table = parseTable(section.lines);
    const standard = ["component", "state", "coverage"].every((key) => table.keys.includes(key));
    return table.rows.filter((row) => !isBlank(row.component)).map((row) => ({
      ...row,
      key: componentKey(row.component),
      section: section.heading,
      standard,
    }));
  });
}

function contextProductRoot(sections) {
  const line = (findSection(sections, "Context")?.lines || []).find((item) => /^- Product repo:/i.test(item)) || "";
  const value = plain(line.replace(/^- Product repo:/i, ""));
  const candidates = [value, value.replace(/\s+\(.*$/, ""), value.split(/\s/)[0]];
  return candidates.find((candidate) => path.isAbsolute(candidate) && fs.existsSync(candidate)) || "";
}

function statusOf(value) {
  return plain(value).toLowerCase().match(/^[a-z-]+/)?.[0] || "queued";
}

function linkTarget(value) {
  return plain(value.match(/\]\(([^)\s]+)/)?.[1] || value);
}

function findingsFile(target) {
  if (target.endsWith(".json")) return target;
  return path.join(path.extname(target) ? path.dirname(target) : target, "findings.json");
}

function storiesIn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((name) => /\.stories\.\w+$/.test(name)).map((name) => path.join(dir, name));
}

function readLines(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split(/\r?\n/) : [];
}

function readSections(file) {
  return parseSections(readLines(file).join("\n")).sections;
}
