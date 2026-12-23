import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const scripts = path.dirname(fileURLToPath(import.meta.url));
const QUEUE = "design-system/STORYBOOK_COMPONENT_QUEUE.md";
const MAP = "design-system/STORYBOOK_IMPLEMENTATION_MAP.md";
const story = `export default { title: "Components/Card", tags: ["autodocs"] };\n`;

function queue(rows, coverage = "") {
  return `# Storybook Component Queue

## Context

- Product repo:

## Component Queue

| Batch | Order | Component | Source spec | Design sources | Story source URL | Depends on | Product target | Story target | Decision | Status |
|---|---|---|---|---|---|---|---|---|---|---|
${rows.map((row, index) => `| B01 | ${index + 1} | ${row.name} | - | ${row.sources || "product brief (no evidence)"} | ${row.url || "-"} | ${row.depends || "-"} | src/components/${row.name}/${row.name}.tsx | src/components/${row.name}/${row.name}.stories.tsx | ${row.decision || "-"} | ${row.status || "done"} |`).join("\n")}

## State Coverage

| Component | State | Coverage | Evidence / reason | Confirmed by |
|---|---|---|---|---|
${coverage || rows.map((row) => `| ${row.name} | default | evidenced | S01 | - |`).join("\n")}
`;
}

// A package where the card component passes every gate.
function project(t, { rows = [{ name: "card" }], coverage, parity = "", trace = "", files = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "storybook-gates-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const all = {
    [QUEUE]: queue(rows, coverage),
    [MAP]: `# Map\n\n## Implementation Map\n\n| Design-system item | Status |\n|---|---|\n${rows.map((row) => `| ${row.name} | done |`).join("\n")}\n\n## Design Parity\n\n| Component | Report | Open strict | Font environment | Fidelity mode | Blocked reason |\n|---|---|---|---|---|---|\n${parity}\n`,
    "design-system/STORYBOOK_SOURCE_TRACE.md": `# Trace\n\n## Source Index\n\n| Source IDs | Type | Location | Resolved path | Components | Seen in | Status |\n|---|---|---|---|---|---|---|\n${trace}\n`,
    ...Object.fromEntries(rows.flatMap(({ name }) => [
      [`design-system/components/${name}.md`, `# ${name}\n`],
      [`src/components/${name}/${name}.stories.tsx`, story],
    ])),
    ...files,
  };
  for (const [name, content] of Object.entries(all)) {
    if (content === null) continue;
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return root;
}

function run(script, root, ...flags) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(scripts, script), root, ...flags], { encoding: "utf8" });
  return { status, stdout, stderr };
}
const audit = (root, ...flags) => JSON.parse(run("audit_storybook_gates.mjs", root, "--json", ...flags).stdout);
const codes = (root, kind = "issues", ...flags) => audit(root, ...flags).components.flatMap((component) => component[kind].map((entry) => entry.code));
const brief = (root, ...flags) => JSON.parse(run("next_component.mjs", root, "--json", ...flags).stdout);
const report = (findings) => ({ "reports/design-pixel-align/card/findings.json": typeof findings === "string" ? findings : JSON.stringify({ findings }) });
const strictOpen = [{ id: "F1", parityClass: "strict", status: "open" }];

test("a component with complete records passes in strict mode", (t) => {
  const root = project(t);
  assert.deepEqual(codes(root), []);
  const { status, stdout } = run("audit_storybook_gates.mjs", root, "--strict");
  assert.equal(status, 0);
  assert.match(stdout, /Gate audit passed\./);
});

const figma = "https://www.figma.com/design/K/F?node-id=1-2";
for (const [name, setup, expected] of [
  ["image evidence without a report", { rows: [{ name: "card", sources: "assets/deck.png" }] }, ["parity-report-missing"]],
  ["image evidence with a blocked reason", { rows: [{ name: "card", sources: "assets/deck.png" }], parity: "| card | - | - | - | - | source image is cropped |" }, []],
  ["Figma evidence with an open strict finding", { rows: [{ name: "card", sources: figma }], files: report(strictOpen) }, ["parity-strict-open"]],
  ["a strict finding without a status", { rows: [{ name: "card", sources: figma }], files: report([{ parityClass: "strict" }]) }, ["parity-strict-open"]],
  ["Figma evidence with settled findings", { rows: [{ name: "card", sources: figma }], files: report([{ parityClass: "strict", status: "accepted" }, { parityClass: "tolerant", status: "open" }]) }, []],
  ["no evidence", {}, []],
  ["a source ID that the trace lists as an image", { rows: [{ name: "card", sources: "S04; S05" }], trace: "| S04 | image | ref/a | - | - | - | remote |" }, ["parity-report-missing"]],
  ["a source ID that the trace lists as a folder", { rows: [{ name: "card", sources: "S04" }], trace: "| S04 | frontend-folder | src | - | - | - | resolved |" }, []],
  ["evidence only in the source trace", { rows: [{ name: "card", sources: "-" }], trace: "| - | figma | figma:K#1:2 | - | card | - | remote |" }, ["parity-report-missing"]],
  ["a report that is not JSON", { files: report("oops") }, ["parity-report-unreadable"]],
  ["a recorded report path that does not exist", { rows: [{ name: "card", sources: "a.png" }], parity: "| card | reports/gone/index.html | 0 | aligned | exact | - |" }, ["parity-report-missing"]],
  ["a recorded report outside the default folder", { rows: [{ name: "card", sources: "a.png" }], parity: "| card | [report](qa/card/index.html) | 0 | aligned | exact | - |", files: { "qa/card/findings.json": JSON.stringify({ findings: strictOpen }) } }, ["parity-strict-open"]],
  ["no state coverage", { coverage: "| other | default | evidenced | - | - |" }, ["state-coverage-missing"]],
  ["an inferred state nobody confirmed", { coverage: "| card | loading | inferred | - | - |" }, ["state-coverage-unconfirmed"]],
  ["an excluded state nobody confirmed", { coverage: "| card | empty | out-of-scope | - |  |" }, ["state-coverage-unconfirmed"]],
  ["a state without coverage", { coverage: "| card | empty |  |  |  |" }, ["state-coverage-unconfirmed"]],
  ["confirmed states", { coverage: "| card | empty | out-of-scope | not used | PM |\n| card | hover | inferred | - | PM |" }, []],
  ["a queued dependency", { rows: [{ name: "card", depends: "button" }, { name: "button", status: "queued" }] }, ["dependency-unfinished"]],
  ["a dependency that is not in the queue", { rows: [{ name: "card", depends: "button" }] }, ["dependency-unfinished"]],
  ["dependencies that are finished or stopped by a decision", { rows: [{ name: "card", depends: "button, icon" }, { name: "button", status: "reused" }, { name: "icon", status: "blocked", decision: "use text" }] }, []],
  ["no component document", { files: { "design-system/components/card.md": null } }, ["component-doc-missing"]],
  ["no story", { files: { "src/components/card/card.stories.tsx": null } }, ["story-missing"]],
  ["a story with another extension", { files: { "src/components/card/card.stories.tsx": null, "src/components/card/card.stories.js": story } }, []],
  ["a story without Autodocs", { files: { "src/components/card/card.stories.tsx": "export default {};" } }, ["autodocs-missing"]],
  ["Autodocs switched on for the whole Storybook", { files: { "src/components/card/card.stories.tsx": "export default {};", ".storybook/preview.ts": 'export default { tags: ["autodocs"] };' } }, []],
  ["Autodocs switched off by the story", { files: { "src/components/card/card.stories.tsx": 'export default { tags: ["!autodocs"] };', ".storybook/preview.ts": 'export default { tags: ["autodocs"] };' } }, ["autodocs-missing"]],
  ["an implementation map kept in the product docs", { files: { [MAP]: null, "docs/design-system/storybook-implementation.md": "| Design-system item |\n|---|\n| Card |\n" } }, []],
  ["no implementation map entry", { files: { [MAP]: "# Map\n\n| Design-system item |\n|---|\n| card-list |\n" } }, ["map-entry-missing"]],
]) {
  test(`gate audit: ${name}`, (t) => assert.deepEqual(codes(project(t, setup)), expected));
}

test("warnings never fail the audit", (t) => {
  const root = project(t, {
    rows: [{ name: "card", url: figma }],
    files: { [QUEUE]: queue([{ name: "card", url: figma }]).replace("## State Coverage\n\n| Component | State | Coverage | Evidence / reason | Confirmed by |", "## State Coverage (B01)\n\n| Component | Covered states | Out of scope | Notes | By |") },
  });
  assert.deepEqual(codes(root), []);
  assert.deepEqual(codes(root, "warnings"), ["state-coverage-layout", "source-url-missing"]);
  assert.equal(run("audit_storybook_gates.mjs", root, "--strict").status, 0);
});

test("only done components are checked unless one is named", (t) => {
  const root = project(t, { rows: [{ name: "card", status: "in-progress", sources: "a.png" }, { name: "button" }] });
  assert.deepEqual(audit(root).components.map((component) => component.component), ["button"]);
  const named = audit(root, "--component", "Card");
  assert.deepEqual(named.components.map((component) => component.component), ["card"]);
  assert.equal(named.totals.issues, 1);
});

test("a repeated row with a note counts as the same component", (t) => {
  const root = project(t, { rows: [{ name: "card" }, { name: "card (extension)" }], coverage: "| card | default | evidenced | - | - |" });
  assert.deepEqual(codes(root), []);
});

test("exit codes: 1 for strict issues, 2 for a wrong call", (t) => {
  const root = project(t, { rows: [{ name: "card", sources: "a.png" }] });
  assert.equal(run("audit_storybook_gates.mjs", root).status, 0);
  const strict = run("audit_storybook_gates.mjs", root, "--strict");
  assert.equal(strict.status, 1);
  assert.match(strict.stdout, /parity-report-missing — .*: card\n/);

  const unknown = run("audit_storybook_gates.mjs", root, "--component", "nope");
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /"nope" is not in the component queue/);
  for (const script of ["audit_storybook_gates.mjs", "next_component.mjs"]) {
    const missing = run(script, path.join(root, "src"));
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /Cannot find STORYBOOK_COMPONENT_QUEUE\.md/);
  }
});

test("resume brief: the component in progress comes first", (t) => {
  const root = project(t, {
    rows: [{ name: "button", status: "queued" }, { name: "card", status: "in-progress", sources: "S01", depends: "icon" }, { name: "icon" }],
    trace: "| S01 | figma | figma:K#1:2 | - | card | - | remote |",
    files: report(strictOpen),
  });
  const result = brief(root);
  assert.equal(result.component, "card");
  assert.deepEqual(result.progress, { queued: 1, "in-progress": 1, done: 1 });
  assert.deepEqual(result.dependencies, [{ name: "icon", status: "done", decision: "", finished: true }]);
  assert.equal(result.parity.openStrict, 1);
  assert.equal(result.spec, "design-system/components/card.md");
  assert.deepEqual(result.sources, ["S01 | figma | figma:K#1:2 | remote"]);
  assert.equal(result.mapEntries.length, 1);

  const text = run("next_component.mjs", root).stdout;
  assert.match(text, /Component: card \(in-progress\)/);
  assert.match(text, /Read next: design-system\/components\/card\.md/);
  assert.equal(brief(root, "--component", "button").component, "button");
});

test("resume brief: a queued row that waits for a dependency is skipped", (t) => {
  const root = project(t, { rows: [{ name: "card", status: "queued", depends: "icon" }, { name: "button", status: "queued" }, { name: "icon", status: "queued" }] });
  assert.equal(brief(root).component, "button");
});

test("resume brief: it says what blocks the queue when nothing can start", (t) => {
  const root = project(t, { rows: [{ name: "card", status: "queued", depends: "icon" }, { name: "icon", status: "blocked" }, { name: "button" }] });
  const { status, stdout } = run("next_component.mjs", root);
  assert.equal(status, 0);
  assert.match(stdout, /No component is ready to start/);
  assert.match(stdout, /- card: queued, waits for icon \(blocked\)/);
  assert.match(stdout, /- icon: blocked/);
  assert.doesNotMatch(stdout, /button/);
});

test("resume brief: long records are shortened", (t) => {
  const many = Array.from({ length: 14 }, (_, index) => `| S${index} | image | ${"x".repeat(400)} | - | card | - | remote |`).join("\n");
  const root = project(t, { rows: [{ name: "card", status: "queued", sources: "-" }], trace: many });
  const result = brief(root);
  assert.equal(result.sources.length, 10);
  assert.equal(result.moreSources, 4);
  assert.ok(result.sources.every((source) => source.length <= 300));
});
