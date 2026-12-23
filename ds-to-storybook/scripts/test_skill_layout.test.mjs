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
  "## Long-Running Implementation Protocol",
  "## Gates",
];
// Named by ui-pixel-alignment, exported prompts, and docs.
const STABLE_NAMES = ["Design Parity Gate", "State Coverage Gate", "Checkpoint Gate", "Framework Decision Gate"];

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
  for (const name of STABLE_NAMES) assert.ok(standing.includes(`### ${name}\n`), `missing ${name}`);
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

test("bundled paths exist and every reference is named", () => {
  const paths = new Set([...skill.matchAll(/(?:<skill-root>\/|`)((?:references|scripts|assets)\/[\w./-]*\w)/g)].map((match) => match[1]));
  for (const name of paths) assert.ok(fs.existsSync(path.join(root, name)), `SKILL.md names a missing path: ${name}`);
  for (const name of fs.readdirSync(path.join(root, "references"))) {
    assert.ok(paths.has(`references/${name}`), `SKILL.md does not name references/${name}`);
  }
});
