// Keeps SKILL.md usable during long runs. Measured on 2026-12-23: Claude Code keeps the first
// 20,000 characters of a skill after compaction; Codex cuts tool output at about 40,000 characters.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const STANDING_LIMIT = 19_000;
const FILE_LIMIT = 36_000;
const LINE_LIMIT = 500;
const MARKER = "<!-- standing-rules-end -->";
const STANDING_HEADINGS = [
  "## Keep These Rules In Force",
  "## First Actions",
  "## Report Language Resolution",
  "## Report Output Language Rules",
  "## Named Passes",
  "## Gates",
];
// Named by the prompt that the review page exports, by other references, and by docs.
const PASSES = {
  "Rendered UI Capture Pass": "SKILL.md",
  "Native UI Capture Pass": "references/native-mobile-projects.md",
  "Review Decision Apply Pass": "references/post-checkpoint-passes.md",
  "Component Expansion Pass": "references/post-checkpoint-passes.md",
  "Late-Arriving Authoritative Source Pass": "references/post-checkpoint-passes.md",
  "Collaboration Review And Integration Pass": "references/post-checkpoint-passes.md",
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skill = fs.readFileSync(path.join(root, "SKILL.md"), "utf8");
const body = skill.replace(/^---\n[\s\S]*?\n---\n/, "");
const [standing, details, ...extra] = body.split(MARKER);

test("standing rules come first and fit in what a host keeps", () => {
  assert.equal(extra.length, 0, "the marker appears more than once");
  assert.ok(details, `missing ${MARKER}`);
  assert.ok(standing.length <= STANDING_LIMIT, `standing rules are ${standing.length} characters, limit ${STANDING_LIMIT}`);
  for (const heading of STANDING_HEADINGS) assert.ok(standing.includes(`\n${heading}\n`), `${heading} is not a standing rule`);
  assert.deepEqual(details.match(/^#+ .*\bGates?$/gm), null, "a gate is placed after the marker");
});

test("the file fits one read and ends with the Resource Map", () => {
  assert.ok(skill.length <= FILE_LIMIT, `SKILL.md is ${skill.length} characters, limit ${FILE_LIMIT}`);
  const lines = skill.split("\n").length;
  assert.ok(lines <= LINE_LIMIT, `SKILL.md is ${lines} lines, limit ${LINE_LIMIT}`);
  assert.equal(body.match(/^## .+$/gm).at(-1), "## Resource Map");
});

test("the re-read rule is a standing rule", () => {
  assert.match(standing, /Re-read this file from disk, at most 250 lines at a time/);
  assert.match(standing, /compacted.*new session.*`Resource Map`/);
});

test("every named pass is a standing rule and its steps exist", () => {
  for (const [name, file] of Object.entries(PASSES)) {
    assert.ok(standing.includes(`**${name}:**`), `${name} is not listed before the marker`);
    assert.ok(fs.readFileSync(path.join(root, file), "utf8").includes(`\n## ${name}\n`), `${file} has no steps for ${name}`);
  }
});

test("bundled paths exist and every reference is named", () => {
  const paths = new Set([...skill.matchAll(/(?:<skill-root>\/|`)((?:references|scripts|assets)\/[\w./-]*\w)/g)].map((match) => match[1]));
  for (const name of paths) assert.ok(fs.existsSync(path.join(root, name)), `SKILL.md names a missing path: ${name}`);
  for (const name of fs.readdirSync(path.join(root, "references"))) {
    assert.ok(paths.has(`references/${name}`), `SKILL.md does not name references/${name}`);
  }
});
