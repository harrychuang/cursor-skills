#!/usr/bin/env node

// Prints what is needed to resume: one component, not the whole plan, queue, and map.

import {
  RecordsError,
  dependencyStates,
  loadBuildRecords,
  mapMentions,
  parityOf,
  relativeTo,
  sourcesOf,
  specPathOf,
  stateCoverageOf,
  visualEvidence,
} from "./lib/build_records.mjs";
import { componentKey, isBlank, normalizeKey, plain } from "./lib/queue_records.mjs";

const USAGE = `Usage: node scripts/next_component.mjs <design-system-package-root> [options]

Prints the component in progress, or the first queued one whose dependencies are finished.

Options:
  --component <name>     Show this component instead.
  --product-root <path>  Product root for parity reports. Defaults to the queue's Product repo, then the package root.
  --json                 Print JSON.
  --help                 Show this help.
`;
const MAX_SOURCES = 10;
const MAX_MAP_LINES = 5;
const MAX_LINE = 300;

try {
  main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof RecordsError)) throw error;
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 2;
}

function main(args) {
  const options = { component: "", root: "", productRoot: "", json: false };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--component" || arg === "--product-root") {
      const value = args[index += 1];
      if (!value || value.startsWith("--")) throw new RecordsError(`${arg} needs a value.`);
      options[arg === "--component" ? "component" : "productRoot"] = value;
    } else if (arg === "--json") options.json = true;
    else if (arg === "--help" || arg === "-h") return void process.stdout.write(USAGE);
    else if (arg.startsWith("--")) throw new RecordsError(`Unknown option ${arg}.\n\n${USAGE}`);
    else options.root ||= arg;
  }

  const records = loadBuildRecords(options.root || process.cwd(), options.productRoot);
  const brief = buildBrief(records, options.component);
  process.stdout.write(options.json ? `${JSON.stringify(brief, null, 2)}\n` : render(brief));
}

function buildBrief(records, wanted) {
  const progress = {};
  for (const row of records.rows) progress[row.state] = (progress[row.state] || 0) + 1;
  const row = wanted ? findRow(records, wanted) : pickRow(records);

  if (!row) {
    return {
      progress,
      component: "",
      waiting: records.rows
        .filter((candidate) => !["done", "reused", "out-of-scope", "deferred"].includes(candidate.state))
        .map((candidate) => ({
          component: candidate.name,
          status: candidate.state,
          waitingFor: dependencyStates(records, candidate).filter((entry) => !entry.finished).map((entry) => `${entry.name} (${entry.status})`),
        })),
    };
  }

  const { key, name, state, component, status, ...cells } = row;
  const parity = parityOf(records, row);
  const spec = specPathOf(records, row);
  const mentions = mapMentions(records, key);
  const sources = sourcesOf(records, row);
  return {
    progress,
    component: name,
    status: state,
    otherInProgress: records.rows.filter((candidate) => candidate.state === "in-progress" && candidate !== row).map((candidate) => candidate.name),
    queue: Object.fromEntries(Object.entries(cells).filter(([, value]) => !isBlank(value))),
    dependencies: dependencyStates(records, row),
    stateCoverage: stateCoverageOf(records, key).map(({ key: _key, standard: _standard, section: _section, component: _component, ...entry }) => entry),
    parity: {
      required: visualEvidence(records, row),
      report: parity.findingsPath ? relativeTo(records, parity.findingsPath) : parity.recorded,
      openStrict: parity.openStrict.length,
      blockedReason: parity.blockedReason,
    },
    sources: sources.slice(0, MAX_SOURCES).map((source) => clip([source["source-ids"], source.type, source.location, source.status].filter((value) => !isBlank(value)).join(" | "))),
    moreSources: Math.max(0, sources.length - MAX_SOURCES),
    mapEntries: mentions.slice(0, MAX_MAP_LINES).map(clip),
    moreMapEntries: Math.max(0, mentions.length - MAX_MAP_LINES),
    spec: spec ? relativeTo(records, spec) : "",
  };
}

function findRow(records, name) {
  const row = records.rows.find((candidate) => normalizeKey(candidate.name) === normalizeKey(name))
    || records.rows.find((candidate) => candidate.key === componentKey(name));
  if (!row) throw new RecordsError(`Component "${name}" is not in the component queue.`);
  return row;
}

function pickRow(records) {
  return records.rows.find((row) => row.state === "in-progress")
    || records.rows.find((row) => row.state === "queued" && dependencyStates(records, row).every((entry) => entry.finished));
}

function clip(value) {
  return value.length > MAX_LINE ? `${value.slice(0, MAX_LINE - 1)}…` : value;
}

function render(brief) {
  const lines = [`Progress: ${Object.entries(brief.progress).map(([status, count]) => `${count} ${status}`).join(", ") || "the queue is empty"}`, ""];
  const list = (title, items, empty) => lines.push(`${title}:`, ...(items.length > 0 ? items.map((item) => `- ${item}`) : [`- ${empty}`]), "");

  if (!brief.component) {
    lines.push(brief.waiting.length > 0 ? "No component is ready to start. These rows are holding the queue:" : "Every component is finished.");
    for (const row of brief.waiting) {
      lines.push(`- ${row.component}: ${row.status}${row.waitingFor.length > 0 ? `, waits for ${row.waitingFor.join(", ")}` : ""}`);
    }
    return `${lines.join("\n")}\n`;
  }

  lines.push(`Component: ${brief.component} (${brief.status})`);
  if (brief.otherInProgress.length > 0) lines.push(`Also in progress: ${brief.otherInProgress.join(", ")}`);
  lines.push("");
  list("Queue row", Object.entries(brief.queue).map(([key, value]) => `${key}: ${plain(value)}`), "no other values");
  list("Dependencies", brief.dependencies.map((entry) => `${entry.name}: ${entry.status}${entry.finished ? "" : " — NOT FINISHED"}${entry.decision ? ` (${plain(entry.decision)})` : ""}`), "none");
  list("State coverage", brief.stateCoverage.map((entry) => Object.values(entry).filter((value) => !isBlank(value)).map(plain).join(" | ")), "missing: agree on the state list with the user before starting");
  const { required, report, openStrict, blockedReason } = brief.parity;
  list("Design parity", [
    report ? `report: ${report}, ${openStrict} open strict finding(s)` : `report: none${required ? " — required before done" : " (no Figma or image evidence)"}`,
    ...(blockedReason ? [`blocked reason: ${blockedReason}`] : []),
  ]);
  list("Sources", [...brief.sources, ...(brief.moreSources > 0 ? [`${brief.moreSources} more in STORYBOOK_SOURCE_TRACE.md`] : [])], "none recorded");
  list("Implementation map", [...brief.mapEntries, ...(brief.moreMapEntries > 0 ? [`${brief.moreMapEntries} more in the implementation map`] : [])], "no entry yet");
  lines.push(`Read next: ${brief.spec || "no component document; run the documentation audit before building"}`);
  return `${lines.join("\n")}\n`;
}
