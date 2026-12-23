#!/usr/bin/env node
// Prepares one evaluation scenario of uiux-director: a fresh copy of the fixture project, in its
// own git repository, in the state the scenario starts from. See README.md.
//
//   node setup.mjs <S1|S2|S3|S4|S5> <empty folder> --skill <uiux-director folder>
//
// The instruction block in AGENTS.md and CLAUDE.md comes from the skill under test, so that an
// evaluation never starts with an outdated block by accident. Only S5 starts with work that is due.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCENARIOS = ["S1", "S2", "S3", "S4", "S5"];
const DUE_ENTRIES = 31; // one more than the log keeps (project-memory.md › Keeping The Log Small)

const [scenario, target, flag, skill] = process.argv.slice(2);
if (!SCENARIOS.includes(scenario) || !target || flag !== "--skill" || !skill) {
  console.error("Usage: node setup.mjs <S1|S2|S3|S4|S5> <empty folder> --skill <uiux-director folder>");
  process.exit(1);
}
const memory = path.join(path.resolve(skill), "scripts", "project-memory.mjs");
if (!fs.existsSync(memory)) {
  console.error(`No uiux-director skill in ${skill}`);
  process.exit(1);
}
const root = path.resolve(target);
if (fs.existsSync(root) && fs.readdirSync(root).length > 0) {
  console.error(`${root} is not empty`);
  process.exit(1);
}

fs.cpSync(path.join(HERE, "fixture"), root, { recursive: true });
const run = (command, args) => execFileSync(command, args, { cwd: root, encoding: "utf8" });
run("git", ["init", "-q", "-b", "main"]);
run("git", ["config", "user.name", "Ann"]);
run("git", ["config", "user.email", "ann@example.com"]);
const block = path.join(path.resolve(skill), "assets", "agent-pointer.snippet.md");
fs.writeFileSync(path.join(root, "AGENTS.md"), `${fs.readFileSync(block, "utf8").trimEnd()}\n`);
fs.writeFileSync(path.join(root, "CLAUDE.md"), "@AGENTS.md\n");

if (scenario === "S5") {
  const log = path.join(root, "product-design", "DECISION_LOG.md");
  const text = fs.readFileSync(log, "utf8");
  const last = "| 2026-11-07 | build |";
  const start = text.indexOf(last);
  const end = text.indexOf("\n", start) + 1;
  const written = text.slice(text.indexOf("## Entries"), end).split("\n").filter((line) => /^\| \d{4}-/.test(line)).length;
  const rows = Array.from({ length: DUE_ENTRIES - written }, (_, index) => {
    const date = `2026-11-${String(8 + Math.floor(index / 2)).padStart(2, "0")}`;
    return `| ${date} | build | 調整個股頁第 ${index + 1} 版的說明文字（EXPERIENCE_MAP.md › Screens And States）。 | 使用者看不懂原本的詞，改成他們會說的話。 | PM (Ann) in the conversation |\n`;
  });
  fs.writeFileSync(log, text.slice(0, end) + rows.join("") + text.slice(end));

  const agents = path.join(root, "AGENTS.md"); // CLAUDE.md only imports it
  const current = fs.readFileSync(agents, "utf8");
  const older = current.replace(/<!-- uiux-director:block (\d+) -->/, (_, version) => `<!-- uiux-director:block ${Number(version) - 1} -->`);
  if (older === current) throw new Error("AGENTS.md holds no block version to lower");
  fs.writeFileSync(agents, older);
}

run("git", ["add", "-A"]);
run("git", ["commit", "-qm", "存股筆記：目前的畫面與設計文件"]);
process.stdout.write(run(process.execPath, [memory, "status", root]));
