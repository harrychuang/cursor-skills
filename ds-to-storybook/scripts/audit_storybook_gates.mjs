#!/usr/bin/env node

// Checks the completion gates that files can prove. It does not judge design quality.

import fs from "node:fs";
import {
  RecordsError,
  dependencyStates,
  globalAutodocs,
  hasAutodocsTag,
  loadBuildRecords,
  mapMentions,
  parityOf,
  relativeTo,
  specPathOf,
  stateCoverageOf,
  storyFilesOf,
  visualEvidence,
} from "./lib/build_records.mjs";
import { componentKey, isBlank, normalizeKey, plain } from "./lib/queue_records.mjs";

const USAGE = `Usage: node scripts/audit_storybook_gates.mjs <design-system-package-root> [options]

Checks components marked done in STORYBOOK_COMPONENT_QUEUE.md.

Options:
  --component <name>     Check this component whatever its status. Repeatable.
  --product-root <path>  Product root for stories and parity reports. Defaults to the queue's Product repo, then the package root.
  --strict               Exit 1 when any issue exists.
  --json                 Print JSON.
  --help                 Show this help.
`;

try {
  main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof RecordsError)) throw error;
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 2;
}

function main(args) {
  const options = parseArgs(args);
  if (options.help) return void process.stdout.write(USAGE);

  const records = loadBuildRecords(options.root, options.productRoot);
  const autodocsEverywhere = globalAutodocs(records);
  const components = selectRows(records, options.components).map((row) => ({
    component: row.name,
    status: row.state,
    ...checkRow(records, row, autodocsEverywhere),
  }));
  const count = (kind) => components.reduce((total, component) => total + component[kind].length, 0);
  const result = {
    packageRoot: records.packageRoot,
    productRoot: records.productRoot,
    strict: options.strict,
    totals: { components: components.length, issues: count("issues"), warnings: count("warnings") },
    components,
  };

  process.stdout.write(options.json ? `${JSON.stringify(result, null, 2)}\n` : render(result));
  if (options.strict && result.totals.issues > 0) process.exitCode = 1;
}

function parseArgs(args) {
  const options = { components: [], root: "", productRoot: "", strict: false, json: false, help: false };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--component" || arg === "--product-root") {
      const value = args[index += 1];
      if (!value || value.startsWith("--")) throw new RecordsError(`${arg} needs a value.`);
      if (arg === "--component") options.components.push(value);
      else options.productRoot = value;
    } else if (arg === "--strict") options.strict = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg.startsWith("--")) throw new RecordsError(`Unknown option ${arg}.\n\n${USAGE}`);
    else options.root ||= arg;
  }
  options.root ||= process.cwd();
  return options;
}

function selectRows(records, names) {
  if (names.length === 0) return records.rows.filter((row) => row.state === "done");
  return names.flatMap((name) => {
    const exact = records.rows.filter((row) => normalizeKey(row.name) === normalizeKey(name));
    const rows = exact.length > 0 ? exact : records.rows.filter((row) => row.key === componentKey(name));
    if (rows.length === 0) throw new RecordsError(`Component "${name}" is not in the component queue.`);
    return rows;
  });
}

function checkRow(records, row, autodocsEverywhere) {
  const issues = [];
  const warnings = [];
  // Entries with the same code and message share one line in the report; detail is what differs.
  const issue = (code, message, detail = "") => issues.push({ code, message, detail });

  const coverage = stateCoverageOf(records, row.key);
  if (coverage.length === 0) issue("state-coverage-missing", "no State Coverage row in the queue");
  for (const state of coverage.filter((entry) => entry.standard)) {
    const name = plain(state.state) || "unnamed state";
    const value = plain(state.coverage).toLowerCase();
    if (!["evidenced", "inferred", "out-of-scope"].includes(value)) {
      issue("state-coverage-unconfirmed", "a state has no evidenced, inferred, or out-of-scope coverage", name);
    } else if (value !== "evidenced" && isBlank(state["confirmed-by"])) {
      issue("state-coverage-unconfirmed", "a state that is not evidenced has no Confirmed by value", name);
    }
  }
  if (coverage.some((entry) => !entry.standard)) {
    warnings.push({
      code: "state-coverage-layout",
      message: `"${coverage.find((entry) => !entry.standard).section}" lacks the Component, State, and Coverage columns, so confirmation cannot be checked`,
      detail: "",
    });
  }

  const parity = parityOf(records, row);
  if (parity.error) issue("parity-report-unreadable", "findings.json cannot be read", `${relativeTo(records, parity.findingsPath)}: ${parity.error}`);
  else if (parity.openStrict.length > 0) {
    issue("parity-strict-open", "strict findings are still open", `${parity.openStrict.length} in ${relativeTo(records, parity.findingsPath)}: ${parity.openStrict.slice(0, 5).map((finding) => finding.id || finding.title || "unnamed").join(", ")}`);
  } else if (!parity.findingsPath && !parity.blockedReason && visualEvidence(records, row)) {
    issue(
      "parity-report-missing",
      "Figma or image evidence without a parity report or a Blocked reason under Design Parity in the implementation map",
      parity.recorded ? `recorded path not found: ${parity.recorded}` : "",
    );
  }

  for (const dependency of dependencyStates(records, row).filter((entry) => !entry.finished)) {
    issue("dependency-unfinished", "a dependency is not finished", `${dependency.name} is ${dependency.status}`);
  }

  if (!specPathOf(records, row)) issue("component-doc-missing", "no document under design-system/components");

  const stories = storyFilesOf(records, row);
  if (stories.length === 0) issue("story-missing", "story file not found", plain(row["story-target"]) || "no Story target");
  else {
    const sources = stories.map((file) => fs.readFileSync(file, "utf8"));
    const names = stories.map((file) => relativeTo(records, file)).join(", ");
    if (!sources.some(hasAutodocsTag) && (!autodocsEverywhere || sources.some((source) => /["'`]!autodocs["'`]/.test(source)))) {
      issue("autodocs-missing", "the story does not opt into Autodocs", names);
    }
    const url = plain(row["story-source-url"]);
    if (/^https?:\/\//.test(url) && !sources.some((source) => source.includes(url) || /figmaSourceUrl|\bdesign\s*:\s*\{/.test(source))) {
      warnings.push({ code: "source-url-missing", message: "the story has no source URL parameter", detail: names });
    }
  }

  if (mapMentions(records, row.key).length === 0) issue("map-entry-missing", "no entry in the implementation map");
  return { issues, warnings };
}

function render({ packageRoot, productRoot, strict, totals, components }) {
  const lines = [
    `Storybook gate audit: ${packageRoot}`,
    `Product root: ${productRoot}`,
    `Components checked: ${totals.components}`,
    `Strict mode: ${strict ? "on" : "off"}`,
  ];
  for (const [title, kind] of [["Issues", "issues"], ["Warnings", "warnings"]]) {
    if (totals[kind] === 0) continue;
    lines.push("", `${title} (${totals[kind]}):`);
    const groups = new Map();
    for (const component of components) {
      for (const { code, message, detail } of component[kind]) {
        const heading = `${code} — ${message}`;
        groups.set(heading, [...(groups.get(heading) || []), { name: component.component, detail }]);
      }
    }
    for (const [heading, entries] of groups) {
      if (entries.some((entry) => entry.detail)) {
        lines.push(`- ${heading}:`, ...entries.map(({ name, detail }) => `  - ${name}${detail ? `: ${detail}` : ""}`));
      } else lines.push(`- ${heading}: ${entries.map((entry) => entry.name).join(", ")}`);
    }
  }
  if (totals.issues === 0) lines.push("", totals.components > 0 ? "Gate audit passed." : "No component is marked done yet.");
  return `${lines.join("\n")}\n`;
}
