import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";
import {
  BLOCK_END,
  applyRegistryToRoute,
  BLOCK_START,
  checkSkillRegistry,
  currentBlock,
  DUE_TEXT,
  findUnregisteredSkills,
  main,
  planRotation,
  readBlock,
  readConventions,
  readLog,
  readDeclinedOffers,
  readPerson,
  readRoute,
  readRoutingTable,
  readSkillRegistry,
  readTeam,
  refreshBlock,
  rotate,
  SKILL_SLOTS,
  skillPresence,
  status,
  verifyRotation,
  readRedesign, readRedesignWaiting, redesign, setRedesignLine, verifyRedesign,
} from "./project-memory.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, "project-memory.mjs");
const CONVENTIONS_TEMPLATE = fs.readFileSync(path.join(HERE, "..", "assets", "DESIGN_CONVENTIONS.template.md"), "utf8");

// The git user name every test sees, whatever this machine's git configuration says. The default
// log below lists that person, so that `ask-role` is due only in the tests about it.
process.env.GIT_CONFIG_COUNT = "1";
process.env.GIT_CONFIG_KEY_0 = "user.name";
process.env.GIT_CONFIG_VALUE_0 = "Tester";
const TEAM = [["Tester", "PM", "product, design", "2026-12-01", ""]];

// ---------- Fixtures ----------

// Every folder a test makes, removed when the file is done.
const TEMPORARY = [];
function temporary(prefix) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  TEMPORARY.push(folder);
  return folder;
}
after(() => {
  for (const folder of TEMPORARY) fs.rmSync(folder, { recursive: true, force: true });
});

function project(files = {}) {
  const root = temporary("project-memory-");
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  return root;
}

const entryRow = (date, n) => `| ${date} | build | 第 ${n} 筆：\`EXPERIENCE_MAP.md\` › Screens And States › 畫面 ${n} | PM 要求 | PM in the conversation |`;
const openRow = (n, owner) => `| 2026-12-0${(n % 9) + 1} | 問題 ${n} | \`EXPERIENCE_MAP.md\` › 畫面 ${n} | ${owner} |`;
const resolvedRow = (date, n) => `| ${date} | 2026-12-08 | 已回答的問題 ${n} | 可以 | PM in the conversation |`;

// A log in the template's shape. `entries` are dates, oldest first.
// `team` is a list of rows, or null for a log from before the Team section existed.
function tableLog({ entries = [], open = [], resolved = [], team = TEAM } = {}) {
  return [
    "# Decision Log（決策紀錄）",
    "",
    "Document Language: zh-Hant (繁體中文)",
    "",
    "Designer: none",
    "",
    "<!--",
    "## A heading inside a comment is not a section",
    "-->",
    "",
    ...(team
      ? ["## Team（團隊）", "", "| Who | Role | Decides | Since | Until |", "| --- | --- | --- | --- | --- |", ...team.map((row) => `| ${row.join(" | ")} |`), ""]
      : []),
    "## Entries（紀錄）",
    "",
    "| Date | Mode | Change | Reason | Confirmed by |",
    "| --- | --- | --- | --- | --- |",
    ...entries.map((date, index) => entryRow(date, index + 1)),
    "",
    "## Open Questions（待確認）",
    "",
    "| Opened | Question | Document and entry | Owner |",
    "| --- | --- | --- | --- |",
    ...open.map((owner, index) => openRow(index + 1, owner)),
    "",
    "## Resolved Questions（已確認）",
    "",
    "| Opened | Resolved | Question | Answer | Confirmed by |",
    "| --- | --- | --- | --- | --- |",
    ...resolved.map((date, index) => resolvedRow(date, index + 1)),
    "",
  ].join("\n");
}

const dates = (year, count, from = 1) =>
  Array.from({ length: count }, (_, index) => {
    const day = from + index;
    return `${year}-${String(Math.floor((day - 1) / 28) + 1).padStart(2, "0")}-${String(((day - 1) % 28) + 1).padStart(2, "0")}`;
  });

function conventions(rows = {}, retired = 0) {
  let text = CONVENTIONS_TEMPLATE;
  const prefixes = { Layout: "LAY", Wording: "WORD", "Color Use": "COL", "Type Use": "TYPE", "Components And Patterns": "COMP", "States And Feedback": "STATE" };
  for (const [topic, list] of Object.entries(rows)) {
    const lines = list.map((confirmation, index) => `| ${prefixes[topic]}-${index + 1} | 慣例 ${index + 1} | 首頁 | — | PM, 2026-12-08 | ${confirmation} | 2026-12-08 |`);
    const head = `## ${topic}\n\n| ID | Convention | Example | Exceptions | Source | Confirmation | Since |\n| --- | --- | --- | --- | --- | --- | --- |\n`;
    assert.ok(text.includes(head), `template has the ${topic} table`);
    text = text.replace(head, head + lines.join("\n") + (lines.length ? "\n" : ""));
  }
  for (let n = 1; n <= retired; n++) text += `| WORD-9${n} | 停用的慣例 | 2026-12-08 | 沒有畫面在用 |\n`;
  return text;
}

const block = (version) =>
  [BLOCK_START, ...(version === null ? [] : [`<!-- uiux-director:block ${version} -->`]), "## Product Design Documents", "", "Read `product-design/` before UI work.", BLOCK_END].join("\n");
const SETUP_BLOCK = [BLOCK_START, "## Product Design Direction", "", "Status: not started", "", "No documents yet.", BLOCK_END].join("\n");

function run(argv, deps = {}) {
  const out = [];
  const err = [];
  const code = main(argv, { out: (text) => out.push(text), err: (text) => err.push(text), ...deps });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

function snapshot(root) {
  const seen = {};
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const file = path.join(dir, name);
      if (name === ".git") continue;
      if (fs.statSync(file).isDirectory()) walk(file);
      else seen[path.relative(root, file)] = fs.readFileSync(file, "utf8");
    }
  };
  walk(root);
  return seen;
}

function gitRepo(root) {
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { stdio: "ignore" });
  git("init", "-q");
  git("config", "user.name", "test");
  git("config", "user.email", "test@example.invalid");
  git("config", "commit.gpgsign", "false");
  return git;
}

// ---------- Status ----------

test("status: counts a log in the template's shape", () => {
  const root = project({
    "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 8), open: ["PM", "PM", "engineering", "designer (Amy)"], resolved: dates(2026, 3) }),
    "product-design/DESIGN_DIRECTION.md": "方向".repeat(50),
  });
  const report = status(root);
  assert.equal(report.log.shape, "table");
  assert.equal(report.log.entries, 8);
  assert.deepEqual(report.log.openQuestions, { total: 4, byOwner: { pm: 2, engineering: 1, designer: 1 } });
  assert.equal(report.log.resolved, 3);
  assert.deepEqual(report.log.archives, []);
  const direction = report.documents.find((doc) => doc.file === "DESIGN_DIRECTION.md");
  assert.deepEqual(direction, { file: "DESIGN_DIRECTION.md", exists: true, characters: 100 });
  assert.equal(report.documents.find((doc) => doc.file === "PRODUCT_BRIEF.md").exists, false);
  assert.equal(report.conventions.exists, false);
  assert.deepEqual(report.freshness, { checked: false, reason: "not a git repository" });
  assert.deepEqual(report.due, []);
});

test("status: reads a log whose decisions are bullets", () => {
  const log = [
    "# Decision Log（決策紀錄）",
    "",
    "Document Language: zh-Hant (繁體中文)",
    "",
    "## Decisions（決策）",
    "",
    "- 2026-11-20：選定方向 B。",
    "- 2026-11-21：新增「編輯」。",
    "  - 細節一",
    "  - 細節二",
    "- 2026-12-03：做好優惠券面板。",
    "",
    "## Open Questions（待確認）",
    "",
    "| Opened | Question | Document and entry | Owner |",
    "| --- | --- | --- | --- |",
    "| 2026-12-03 | 問題 | `EXPERIENCE_MAP.md` | PM |",
    "",
  ].join("\n");
  const report = status(project({ "product-design/DECISION_LOG.md": log }));
  assert.equal(report.log.shape, "bullets");
  assert.equal(report.log.entries, 3);
  assert.equal(report.log.openQuestions.total, 1);
});

test("status: a template that was never filled in counts as empty", () => {
  const template = fs.readFileSync(path.join(HERE, "..", "assets", "DECISION_LOG.template.md"), "utf8");
  const counted = readLog(template);
  assert.equal(counted.entries, 0);
  assert.equal(counted.openQuestions.total, 0);
  assert.equal(counted.resolved, 0);
  const team = readTeam(template);
  assert.equal(team.exists, true);
  assert.equal(team.people, 0);
  assert.deepEqual(readConventions(CONVENTIONS_TEMPLATE).byTopic, {
    Layout: 0,
    Wording: 0,
    "Color Use": 0,
    "Type Use": 0,
    "Components And Patterns": 0,
    "States And Feedback": 0,
  });
});

test("status: conventions are counted per section, with the unconfirmed and the retired", () => {
  const root = project({
    "product-design/DECISION_LOG.md": tableLog(),
    "product-design/DESIGN_CONVENTIONS.md": conventions({ Layout: ["confirmed", "unconfirmed"], Wording: ["confirmed", "confirmed (designer)", "unconfirmed"], "States And Feedback": ["unconfirmed"] }, 2),
  });
  const { conventions: counted } = status(root);
  assert.equal(counted.exists, true);
  assert.equal(counted.active, 6);
  assert.equal(counted.unconfirmed, 3);
  assert.equal(counted.retired, 2);
  assert.equal(counted.byTopic.Wording, 3);
  assert.equal(counted.byTopic["Color Use"], 0);
});

// The spec's "what is due" table, row by row.
test("due: 31 entries", () => {
  assert.deepEqual(status(project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 31) }) })).due, ["rotate"]);
});
test("due: 30 entries and 21 resolved questions", () => {
  assert.deepEqual(status(project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 30), resolved: dates(2026, 21) }) })).due, ["rotate"]);
});
test("due: 30 entries and 20 resolved questions is within the limits", () => {
  assert.deepEqual(status(project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 30), resolved: dates(2026, 20) }) })).due, []);
});
test("due: 8 open questions owned by the PM", () => {
  assert.deepEqual(status(project({ "product-design/DECISION_LOG.md": tableLog({ open: Array(8).fill("PM") }) })).due, ["confirm-open-questions"]);
});
test("due: 7 owned by the PM and 5 by engineering is not due", () => {
  assert.deepEqual(status(project({ "product-design/DECISION_LOG.md": tableLog({ open: [...Array(7).fill("PM"), ...Array(5).fill("engineering")] }) })).due, []);
});
test("due: 5 owned by the PM and 3 unconfirmed conventions wait together, and 4 and 3 do not", () => {
  const files = (open) => ({
    "product-design/DECISION_LOG.md": tableLog({ open: Array(open).fill("PM") }),
    "product-design/DESIGN_CONVENTIONS.md": conventions({ Wording: ["confirmed", "unconfirmed", "confirmed (designer)"], Layout: ["unconfirmed", "unconfirmed"] }),
  });
  const report = status(project(files(5)));
  assert.deepEqual(report.due, ["confirm-open-questions"]);
  assert.deepEqual(report.waitingForPm, { total: 8, openQuestions: 5, conventions: 3, limit: 8 });
  assert.deepEqual(status(project(files(4))).due, []);
});
test("due: 12 active rows under Wording", () => {
  const root = project({
    "product-design/DECISION_LOG.md": tableLog(),
    "product-design/DESIGN_CONVENTIONS.md": conventions({ Wording: Array(12).fill("confirmed"), Layout: Array(11).fill("confirmed") }),
  });
  assert.deepEqual(status(root).due, ["conventions-full:Wording"]);
});
test("due: 10 commits since the documents changed, and 9 is not", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog(), "src/app.js": "0\n" });
  const git = gitRepo(root);
  git("add", "-A");
  git("commit", "-q", "-m", "documents");
  for (let n = 1; n <= 9; n++) {
    fs.writeFileSync(path.join(root, "src/app.js"), `${n}\n`);
    git("commit", "-q", "-am", `change ${n}`);
  }
  let report = status(root);
  assert.equal(report.freshness.checked, true);
  assert.equal(report.freshness.commitsSince, 9);
  assert.match(report.freshness.lastChanged, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(report.due, []);
  fs.writeFileSync(path.join(root, "src/app.js"), "10\n");
  git("commit", "-q", "-am", "change 10");
  report = status(root);
  assert.equal(report.freshness.commitsSince, 10);
  assert.deepEqual(report.due, ["documents-behind"]);
});
test("due: core documents of 60,001 characters, and 60,000 is not", () => {
  const log = tableLog();
  const fill = (total) => "字".repeat(total - Array.from(log).length);
  assert.deepEqual(status(project({ "product-design/DECISION_LOG.md": log, "product-design/EXPERIENCE_MAP.md": fill(60000) })).due, []);
  const report = status(project({ "product-design/DECISION_LOG.md": log, "product-design/EXPERIENCE_MAP.md": fill(60001) }));
  assert.equal(report.coreCharacters, 60001);
  assert.deepEqual(report.due, ["core-size"]);
});

test("status: the newest ten entries report their average length and how many run past 400 characters", () => {
  // Twelve rows: the two oldest are long and are not among the newest ten. Of those ten, three hold
  // 450 characters in Change and Reason together, seven hold 200.
  const row = (date, length) => `| ${date} | build | ${"變".repeat(length - 50)} | ${"因".repeat(50)} | PM in the conversation |`;
  const lengths = [900, 900, 450, 200, 200, 450, 200, 200, 200, 450, 200, 200];
  const days = dates(2026, 12);
  const log = tableLog({ entries: days }).replace(days.map((date, index) => entryRow(date, index + 1)).join("\n"), days.map((date, index) => row(date, lengths[index])).join("\n"));
  const root = project({ "product-design/DECISION_LOG.md": log });
  const report = status(root);
  assert.deepEqual(report.log.recent, { count: 10, average: 275, over: 3, threshold: 400 });
  assert.ok(!report.due.some((item) => /entr/.test(item)), "a long entry is reported, not listed as due");
  assert.match(run(["status", root]).out, /\n  newest 10 entries: average 275 characters, 3 over 400 \(an entry is two sentences, about 300\)\n/);
});

test("status: entry length counts the whole bullet in an older log, and nothing when there are no entries", () => {
  const bullets = [`- 2026-12-01：${"長".repeat(500)}`, "  - 續行", "- 2026-12-02：短的一筆。"];
  const old = ["# Decision Log", "", "Document Language: zh-Hant (繁體中文)", "", "## Decisions", "", ...bullets, "", "## Open Questions", ""].join("\n");
  const recent = readLog(old).recent;
  assert.equal(recent.count, 2);
  assert.equal(recent.over, 1);
  assert.deepEqual(readLog(tableLog()).recent, { count: 0, average: 0, over: 0, threshold: 400 });
  assert.doesNotMatch(run(["status", project({ "product-design/DECISION_LOG.md": tableLog() })]).out, /newest/);
});

test("status: a log written newest first measures its first ten entries", () => {
  const row = (date, length) => `| ${date} | build | ${"變".repeat(length)} | 因 | PM in the conversation |`;
  const days = dates(2026, 12).reverse();
  const log = tableLog({ entries: days }).replace(days.map((date, index) => entryRow(date, index + 1)).join("\n"), days.map((date, index) => row(date, index < 10 ? 100 : 900)).join("\n"));
  assert.deepEqual(readLog(log).recent, { count: 10, average: 101, over: 0, threshold: 400 });
});

test("status: 34 entries, 9 PM questions and a block without a version name three things due", () => {
  const root = project({
    "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 34), open: Array(9).fill("PM") }),
    "CLAUDE.md": `# Project\n\n${block(null)}\n`,
  });
  const { code, out } = run(["status", root]);
  assert.equal(code, 0);
  assert.match(out, /34 entries \(limit 30\)/);
  assert.match(out, /9 open questions \(pm 9\)/);
  assert.match(out, /waiting for the PM: 9 \(9 open questions, 0 unconfirmed conventions; one pass is offered at 8\)/);
  assert.match(out, /CLAUDE\.md outdated/);
  assert.match(out, /AGENTS\.md no-file/);
  const report = JSON.parse(run(["status", root, "--json"]).out);
  assert.deepEqual(report.due, ["rotate", "confirm-open-questions", "refresh-block"]);
  assert.deepEqual(report.instructionBlock, [
    { file: "AGENTS.md", state: "no-file" },
    { file: "CLAUDE.md", state: "outdated", version: null, current: currentBlock().version },
  ]);
});

// ---------- Team and person ----------

const teamLog = (team, extra = {}) => ({ "product-design/DECISION_LOG.md": tableLog({ team, ...extra }) });

test("team: counts who decides each area, and leaves out a row whose Until is filled in", () => {
  const team = readTeam(
    tableLog({
      team: [
        ["Tester", "PM", "product", "2026-12-01", ""],
        ["Amy", "designer", "design", "2026-12-02", "—"],
        ["Ray", "engineer", "engineering", "2026-11-01", "2026-12-05"],
        ["Mia", "founder", "product, design, engineering", "2026-12-06", ""],
      ],
    }),
  );
  assert.equal(team.exists, true);
  assert.equal(team.people, 3);
  assert.deepEqual(team.decides, { product: ["Tester", "Mia"], design: ["Amy", "Mia"], engineering: ["Mia"] });
});

test("person: the git user name matches a Team row, so nothing is asked", () => {
  const report = status(project(teamLog([["Tester", "PM", "product", "2026-12-01", ""], ["Amy", "designer", "design", "2026-12-02", ""]])));
  assert.deepEqual(report.team, { exists: true, people: 2, decides: { product: ["Tester"], design: ["Amy"], engineering: [] } });
  assert.deepEqual(report.person, { gitName: "Tester", known: true, who: "Tester", role: "PM", decides: ["product"], matches: ["Tester"] });
  assert.deepEqual(report.due, []);
});

test("person: a git user name the Team does not hold makes ask-role due", () => {
  const report = status(project(teamLog([["Amy", "designer", "design", "2026-12-02", ""]])));
  assert.deepEqual(report.person, { gitName: "Tester", known: false, who: null, role: null, decides: [], matches: [] });
  assert.deepEqual(report.due, ["ask-role"]);
});

test("person: a log from before the Team section existed makes ask-role due", () => {
  const report = status(project(teamLog(null)));
  assert.deepEqual(report.team, { exists: false, people: 0, decides: { product: [], design: [], engineering: [] } });
  assert.equal(report.person.known, false);
  assert.deepEqual(report.due, ["ask-role"]);
});

test("person: someone who left is no longer recognized", () => {
  const report = status(project(teamLog([["Tester", "PM", "product", "2026-11-01", "2026-12-05"], ["Amy", "PM", "product", "2026-12-05", ""]])));
  assert.equal(report.person.known, false);
  assert.deepEqual(report.team.decides.product, ["Amy"]);
  assert.deepEqual(report.due, ["ask-role"]);
});

test("person: the name a person gave and the git user name in parentheses both match, whatever the case", () => {
  const team = readTeam(tableLog({ team: [["Ken (tester)", "PM", "product", "2026-12-01", ""], ["艾咪（amy-chen）", "designer", "design", "2026-12-02", ""]] }));
  assert.equal(readPerson(team, "Tester").who, "Ken (tester)");
  assert.equal(readPerson(team, "ken").who, "Ken (tester)");
  assert.equal(readPerson(team, "Amy-Chen").role, "designer");
  assert.equal(readPerson(team, "Chen").known, false);
});

test("person: without a git user name, a team of one is that person and a larger team is asked", () => {
  const one = status(project(teamLog([["Mia", "founder", "product, design, engineering", "2026-12-06", ""]])), { gitName: null });
  assert.deepEqual(one.person, { gitName: null, known: true, who: "Mia", role: "founder", decides: ["product", "design", "engineering"], matches: ["Mia"] });
  assert.deepEqual(one.due, []);
  const two = status(project(teamLog([["Mia", "founder", "product", "2026-12-06", ""], ["Amy", "designer", "design", "2026-12-06", ""]])), { gitName: null });
  assert.deepEqual(two.person, { gitName: null, known: false, who: null, role: null, decides: [], matches: [] });
  assert.deepEqual(two.due, ["ask-role"]);
});

test("person: a git user name that two Team rows hold tells nobody apart, so ask-role is due", () => {
  const root = project(teamLog([["Ray (Tester)", "engineer", "engineering", "2026-12-08", ""], ["小陳 (tester)", "PM", "product, design", "2026-12-08", ""]]));
  const report = status(root);
  assert.equal(report.person.known, false);
  assert.deepEqual(report.person.matches, ["Ray (Tester)", "小陳 (tester)"]);
  assert.deepEqual(report.due, ["ask-role"]);
  assert.match(run(["status", root]).out, /^person: 2 Team rows share it, so it tells nobody apart: Ray \(Tester\), 小陳 \(tester\) \(git user name "Tester"\)$/m);
});

test("person: ask-role comes after everything else that is due", () => {
  const root = project(teamLog(null, { entries: dates(2026, 31), open: Array(8).fill("PM") }));
  assert.deepEqual(status(root).due, ["rotate", "confirm-open-questions", "ask-role"]);
});

test("status: compares COMPONENT_GUIDE.md with the project's component library", () => {
  const story = 'export default { title: "Components/Button", component: Button };\nexport const Filled = {};\n';
  const root = project({
    "product-design/DECISION_LOG.md": tableLog(),
    ".storybook/main.ts": "export default {};\n",
    "src/components/button/Button.tsx": "export const Button = () => null;\n",
    "src/components/button/Button.stories.tsx": story,
  });
  let report = status(root);
  assert.equal(report.library.state, "missing");
  assert.equal(report.library.library, "storybook");
  assert.deepEqual(report.due, ["component-guide"]);
  assert.match(run(["status", root]).out, /^component library: storybook, 1 story files; no COMPONENT_GUIDE\.md yet$/m);

  const fingerprint = report.library.fingerprint;
  fs.writeFileSync(path.join(root, "product-design/COMPONENT_GUIDE.md"), `# Component Guide\n\nLibrary: Storybook\nLibrary fingerprint: ${fingerprint}\nScanned: 2026-12-09\n`);
  report = status(root);
  assert.equal(report.library.state, "current");
  assert.deepEqual(report.due, []);

  fs.appendFileSync(path.join(root, "src/components/button/Button.stories.tsx"), "export const Tonal = {};\n");
  report = status(root);
  assert.equal(report.library.state, "behind");
  assert.deepEqual(report.due, ["component-guide-behind"]);
  assert.match(run(["status", root]).out, /component-guide-behind: the component library changed/);

  assert.equal(status(project({ "product-design/DECISION_LOG.md": tableLog() })).library.state, "none", "no library, nothing due");
});

test("readRoute: names the skill of the first station the project has not reached", () => {
  const screens = ["src/pages/Cart.tsx", "src/pages/Checkout.tsx", "src/components/ProductCard.tsx"];
  assert.equal(readRoute([], "none").next, null, "no screens: nothing to offer yet");
  assert.equal(readRoute(screens.slice(0, 2), "none").next, null, "two UI files are not yet a product");
  assert.equal(readRoute([...screens, "src/pages/Cart.test.tsx", "scripts/build.ts"], "none").uiFiles, 3, "tests and scripts are not screens");
  assert.equal(readRoute(screens, "components-only").next.skill, "design-system-extractor");

  const written = [...screens, "design-system/TOKEN_ARCHITECTURE.md"];
  assert.equal(readRoute(written, "components-only").next.skill, "design-system-to-storybook");
  assert.equal(readRoute(["apps/shop/design-system/COMPONENT_INVENTORY.md"], "none").next.skill, "design-system-to-storybook", "a package inside a monorepo counts");
  assert.equal(readRoute(["design-system/NOTES.md", ...screens], "none").next.skill, "design-system-extractor", "only the documents a design-system package holds count");

  assert.equal(readRoute(screens, "storybook").next.skill, "storybook-product-prototype", "a library is not sent back to station 2");
  assert.equal(readRoute([...written, "docs/PRODUCTION_HANDOFF.md"], "storybook").next.skill, "frontend-product-implementation");
  assert.equal(readRoute([...screens, "src/pages/prototypes/coupon/docs/PRODUCTION_HANDOFF.md"], "storybook").next.skill, "frontend-product-implementation");
  const scaffold = ["src/pages/prototypes/README.md", "src/pages/prototypes/prototypeFlowLayout.ts", "src/pages/prototypes/example-prototype/docs/PRD.md", "src/pages/prototypes/example-prototype/docs/PRODUCTION_HANDOFF.md"];
  assert.equal(readRoute([...screens, ...scaffold], "storybook").next.skill, "storybook-product-prototype", "a template's prototype scaffolding and example are not a prototype");
  assert.equal(readRoute(["Shop/Cart.swift", "Shop/Home.swift", "Shop/Item.swift", "Package.swift", "docs/PRODUCTION_HANDOFF.md"], "storybook").next.skill, "native-app-implementation");
});

test("status: prints the skill route as a candidate, never as a due item", () => {
  const root = project({
    "product-design/DECISION_LOG.md": tableLog(),
    "src/pages/Cart.tsx": "export const Cart = () => null;\n",
    "src/pages/Checkout.tsx": "export const Checkout = () => null;\n",
    "src/pages/Home.tsx": "export const Home = () => null;\n",
  });
  const report = status(root);
  assert.equal(report.route.next.skill, "design-system-extractor");
  assert.ok(!report.due.some((item) => item.includes("design-system")), "the route adds nothing to due");
  assert.match(
    run(["status", root]).out,
    /^skill route: screens yes \(3 UI source files\), design system no, Storybook no, prototype no; next design-system-extractor \(screens exist and no design system is written down\): an offer at its moment, not a task$/m,
  );
  fs.mkdirSync(path.join(root, "design-system"));
  fs.writeFileSync(path.join(root, "design-system/TOKEN_ARCHITECTURE.md"), "# Token Architecture\n");
  assert.equal(status(root).route.next.skill, "design-system-to-storybook");
  assert.match(run(["status", project({ "product-design/DECISION_LOG.md": tableLog() })]).out, /; next none yet \(no screens\)$/m);

  const log = path.join(root, "product-design/DECISION_LOG.md");
  fs.writeFileSync(log, fs.readFileSync(log, "utf8").replace(/^(Document Language:.*)$/m, "$1\n\nSkill offers declined: design-system-to-storybook 2026-12-09"));
  assert.equal(status(root).route.next.declined, true);
  assert.match(run(["status", root]).out, /next design-system-to-storybook \(.*\): declined for this project, never offered$/m);
});

test("readDeclinedOffers: reads the skill names on the log's declined line", () => {
  assert.deepEqual(readDeclinedOffers("# Decision Log\n"), []);
  assert.deepEqual(readDeclinedOffers("Skill offers declined: design-system-extractor 2026-12-09, storybook-product-prototype 2026-12-10\n"), ["design-system-extractor", "storybook-product-prototype"]);
  assert.deepEqual(readDeclinedOffers("Skill offers declined:\n"), []);
});

test("status: prints the team and the person", () => {
  const root = project(teamLog([["Tester", "PM", "product", "2026-12-01", ""], ["Amy", "designer", "design", "2026-12-02", ""]]));
  const known = run(["status", root]).out;
  assert.match(known, /^team: 2 people \(product: Tester; design: Amy; engineering: nobody\)$/m);
  assert.match(known, /^person: Tester, PM, decides product \(git user name "Tester"\)$/m);
  const unknown = run(["status", project(teamLog(null))]).out;
  assert.match(unknown, /^team: no Team section yet$/m);
  assert.match(unknown, /^person: not in the Team section \(git user name "Tester"\)$/m);
  assert.match(unknown, /ask-role: the person in the conversation is not on the Team: after the result, .*ask once what they are responsible for/);
});

test("status never writes the Team section", () => {
  const root = project(teamLog(null));
  const before = snapshot(root);
  run(["status", root]);
  run(["status", root, "--json"]);
  assert.deepEqual(snapshot(root), before);
});

// ---------- Rotate ----------

test("rotate: 31 entries across two years keep every line", () => {
  const all = [...dates(2025, 5), ...dates(2026, 26)];
  const log = tableLog({ entries: all });
  const root = project({ "product-design/DECISION_LOG.md": log });
  const { code, out } = run(["rotate", root]);
  assert.equal(code, 0);
  assert.match(out, /moved 11 entries and 0 answered questions/);
  assert.match(out, /log\/2025\.md: 5 entries/);
  assert.match(out, /log\/2026\.md: 6 entries/);

  const after = fs.readFileSync(path.join(root, "product-design/DECISION_LOG.md"), "utf8");
  const y2025 = fs.readFileSync(path.join(root, "product-design/log/2025.md"), "utf8");
  const y2026 = fs.readFileSync(path.join(root, "product-design/log/2026.md"), "utf8");
  assert.equal(readLog(after).entries, 20);
  assert.equal(readLog(y2025).entries, 5);
  assert.equal(readLog(y2026).entries, 6);
  all.forEach((date, index) => {
    const row = entryRow(date, index + 1);
    const home = index < 5 ? y2025 : index < 11 ? y2026 : after;
    assert.ok(home.split("\n").includes(row), `row ${index + 1} is unchanged where it belongs`);
    for (const other of [after, y2025, y2026]) if (other !== home) assert.ok(!other.includes(row), `row ${index + 1} is in one place only`);
  });
  assert.ok(after.includes("\nEarlier entries: log/2025.md (5), log/2026.md (6)\n"));
  assert.match(after, /## Entries（紀錄）\n\nEarlier entries: .*\n\n\| Date \| Mode/);
  assert.ok(y2026.includes("## Entries（紀錄）\n\n| Date | Mode | Change | Reason | Confirmed by |\n| --- | --- | --- | --- | --- |\n"));
  assert.ok(after.includes("Document Language: zh-Hant (繁體中文)"));
  assert.deepEqual(status(root).due, []);
  assert.deepEqual(status(root).log.archives, [
    { file: "log/2025.md", entries: 5, resolved: 0 },
    { file: "log/2026.md", entries: 6, resolved: 0 },
  ]);
});

test("rotate: a later rotation appends to the yearly file and updates the line", () => {
  const first = dates(2026, 31);
  const root = project({ "product-design/DECISION_LOG.md": tableLog({ entries: first }) });
  assert.equal(run(["rotate", root]).code, 0);
  const logFile = path.join(root, "product-design/DECISION_LOG.md");
  const more = dates(2026, 11, 40).map((date, index) => entryRow(date, 100 + index));
  fs.writeFileSync(logFile, fs.readFileSync(logFile, "utf8").replace("\n\n## Open Questions", `\n${more.join("\n")}\n\n## Open Questions`));
  assert.equal(readLog(fs.readFileSync(logFile, "utf8")).entries, 31);
  assert.equal(run(["rotate", root]).code, 0);
  const after = fs.readFileSync(logFile, "utf8");
  const archive = fs.readFileSync(path.join(root, "product-design/log/2026.md"), "utf8");
  assert.equal(readLog(after).entries, 20);
  assert.equal(readLog(archive).entries, 22);
  assert.equal(archive.match(/\| Date \| Mode \|/g).length, 1, "one table, not a second header");
  assert.equal(after.match(/^Earlier entries:.*$/gm).length, 1);
  assert.ok(after.includes("Earlier entries: log/2026.md (22)"));
  assert.ok(after.includes(more[10]));
});

test("rotate: bullets move with their continuation lines", () => {
  const bullets = [];
  dates(2026, 32).forEach((date, index) => {
    bullets.push(`- ${date}：第 ${index + 1} 個決定。`);
    if (index === 3) bullets.push("  - 續行一", "  - 續行二");
  });
  const log = ["# Decision Log", "", "Document Language: zh-Hant (繁體中文)", "", "## Decisions（決策）", "", ...bullets, "", "## Open Questions", ""].join("\n");
  const root = project({ "product-design/DECISION_LOG.md": log });
  assert.equal(run(["rotate", root]).code, 0);
  const report = status(root);
  assert.equal(report.log.entries, 20);
  assert.equal(report.log.shape, "bullets");
  const archive = fs.readFileSync(path.join(root, "product-design/log/2026.md"), "utf8");
  assert.equal(readLog(archive).entries, 12);
  assert.ok(archive.includes(`${bullets[3]}\n  - 續行一\n  - 續行二\n${bullets[6]}`));
  const after = fs.readFileSync(path.join(root, "product-design/DECISION_LOG.md"), "utf8");
  assert.ok(!after.includes("續行一"));
  assert.ok(after.includes("## Decisions（決策）\n\nEarlier entries: log/2026.md (12)\n\n- "));
});

test("rotate: a bullet's paragraph after a blank line moves with it", () => {
  const bullets = [];
  dates(2026, 31).forEach((date, index) => {
    bullets.push(`- ${date}：第 ${index + 1} 個決定。`);
    if (index === 0) bullets.push("", "  理由：隔了一個空行的續行。");
  });
  const log = ["# Decision Log", "", "Document Language: zh-Hant (繁體中文)", "", "## Decisions（決策）", "", ...bullets, "", "## Open Questions", ""].join("\n");
  const root = project({ "product-design/DECISION_LOG.md": log });
  assert.equal(readLog(log).entries, 31);
  assert.equal(run(["rotate", root]).code, 0);
  const archive = fs.readFileSync(path.join(root, "product-design/log/2026.md"), "utf8");
  assert.ok(archive.includes(`${bullets[0]}\n\n  理由：隔了一個空行的續行。\n${bullets[3]}`));
  const after = fs.readFileSync(path.join(root, "product-design/DECISION_LOG.md"), "utf8");
  assert.ok(!after.includes("理由："), "the paragraph did not stay behind without its bullet");
  assert.equal(readLog(after).entries, 20);
});

test("rotate: a log written newest first gives up its last entries", () => {
  const newestFirst = dates(2026, 31).reverse();
  const root = project({ "product-design/DECISION_LOG.md": tableLog({ entries: newestFirst }) });
  assert.equal(run(["rotate", root]).code, 0);
  const after = fs.readFileSync(path.join(root, "product-design/DECISION_LOG.md"), "utf8");
  assert.ok(after.includes(entryRow(newestFirst[0], 1)), "the newest stays");
  assert.ok(!after.includes(entryRow(newestFirst[30], 31)), "the oldest moved");
});

test("rotate: answered questions keep the newest ten", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 3), resolved: dates(2026, 25) }) });
  const { code, out } = run(["rotate", root]);
  assert.equal(code, 0);
  assert.match(out, /moved 0 entries and 15 answered questions/);
  const after = fs.readFileSync(path.join(root, "product-design/DECISION_LOG.md"), "utf8");
  assert.equal(readLog(after).resolved, 10);
  assert.equal(readLog(after).entries, 3);
  assert.ok(after.includes("Earlier answers: log/2026.md (15)"));
  assert.ok(!/^Earlier entries:/m.test(after));
  const archive = fs.readFileSync(path.join(root, "product-design/log/2026.md"), "utf8");
  assert.equal(readLog(archive).resolved, 15);
  assert.ok(archive.includes("## Resolved Questions（已確認）"));
});

test("rotate: an old question answered last is among the newest ten", () => {
  // Rows are appended as questions are answered. The last one was opened before all the others.
  const answered = dates(2026, 22, 29);
  const rows = answered.map((date, index) => `| ${index === 21 ? "2026-01-05" : date} | ${date} | 已回答的問題 ${index + 1} | 可以 | PM in the conversation |`);
  const log = tableLog({ entries: dates(2026, 3) }).replace("| Opened | Resolved | Question | Answer | Confirmed by |\n| --- | --- | --- | --- | --- |\n", (head) => `${head}${rows.join("\n")}\n`);
  const root = project({ "product-design/DECISION_LOG.md": log });
  assert.equal(readLog(log).resolved, 22);
  assert.match(run(["rotate", root]).out, /moved 0 entries and 12 answered questions/);
  const after = fs.readFileSync(path.join(root, "product-design/DECISION_LOG.md"), "utf8");
  assert.ok(after.includes(rows[21]), "the question answered last stays");
  assert.ok(after.includes(rows[12]) && !after.includes(rows[11]), "the ten answered last stay, the twelve answered first moved");
  assert.ok(!after.includes(rows[0]));
});

test("rotate: answered questions move even when the log has no Entries heading, and the message says so", () => {
  const log = tableLog({ resolved: dates(2026, 25) }).replace("## Entries（紀錄）", "## 紀錄");
  const root = project({ "product-design/DECISION_LOG.md": log });
  for (const flag of [["--dry-run"], []]) {
    const { code, out } = run(["rotate", root, ...flag]);
    assert.equal(code, 0);
    assert.match(out, /mov(e|ed) 0 entries and 15 answered questions/);
    assert.doesNotMatch(out, /nothing was moved/);
  }
  assert.equal(readLog(fs.readFileSync(path.join(root, "product-design/log/2026.md"), "utf8")).resolved, 15);
});

test("rotate: entries without a date go to log/undated.md", () => {
  const rows = dates(2026, 31);
  const log = tableLog({ entries: rows }).replace(entryRow(rows[1], 2), "| | build | 沒有日期的一筆 | 原因 | PM |");
  const root = project({ "product-design/DECISION_LOG.md": log });
  assert.equal(run(["rotate", root]).code, 0);
  assert.equal(readLog(fs.readFileSync(path.join(root, "product-design/log/undated.md"), "utf8")).entries, 1);
  assert.equal(readLog(fs.readFileSync(path.join(root, "product-design/log/2026.md"), "utf8")).entries, 10);
});

test("rotate: a log with no Entries or Decisions heading is left alone, and the message says why", () => {
  const root = project({ "product-design/DECISION_LOG.md": "# Decision Log\n\nDocument Language: en\n\nSome notes, and no heading the script knows.\n" });
  const before = snapshot(root);
  const { code, out } = run(["rotate", root]);
  assert.equal(code, 0);
  assert.match(out, /no Entries or Decisions heading/);
  assert.doesNotMatch(out, /within its limits/);
  assert.deepEqual(snapshot(root), before);
});

test("rotate: nothing to do at 30 entries and 20 answered questions", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 30), resolved: dates(2026, 20) }) });
  const before = snapshot(root);
  const { code, out } = run(["rotate", root]);
  assert.equal(code, 0);
  assert.match(out, /nothing to rotate/);
  assert.deepEqual(snapshot(root), before);
});

test("rotate: --dry-run reports and writes nothing", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 31) }) });
  const before = snapshot(root);
  const { code, out } = run(["rotate", root, "--dry-run"]);
  assert.equal(code, 0);
  assert.match(out, /would move 11 entries/);
  assert.match(out, /log\/2026\.md: 11 entries/);
  assert.deepEqual(snapshot(root), before);
});

test("rotate: a rotation that does not verify writes nothing and exits with 2", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 31) }) });
  const before = snapshot(root);
  const { code, out } = run(["rotate", root], { check: () => ["forced failure"] });
  assert.equal(code, 2);
  assert.match(out, /nothing was written/);
  assert.match(out, /forced failure/);
  assert.deepEqual(snapshot(root), before);
  const result = rotate(root, { check: () => ["forced failure"] });
  assert.equal(result.written, false);
});

test("verifyRotation: passes a sound plan and catches a changed or dropped line", () => {
  const log = tableLog({ entries: [...dates(2025, 5), ...dates(2026, 26)], resolved: dates(2026, 22) });
  const plan = planRotation(log, {});
  assert.equal(plan.moves.length, 11 + 12);
  assert.deepEqual(verifyRotation(plan), []);

  const moved = plan.moves[0].item.text[0];
  const changed = { ...plan, archives: { ...plan.archives, "log/2025.md": plan.archives["log/2025.md"].replace(moved, moved.replace("PM 要求", "PM 沒要求")) } };
  assert.ok(verifyRotation(changed).some((problem) => /missing or changed/.test(problem)));

  const dropped = { ...plan, archives: { ...plan.archives, "log/2025.md": plan.archives["log/2025.md"].replace(`${moved}\n`, "") } };
  assert.ok(verifyRotation(dropped).length > 0);

  const lost = { ...plan, logText: plan.logText.replace(/\n\| 2026-01-2[0-9] [^\n]*/, "") };
  assert.ok(verifyRotation(lost).some((problem) => /^entries:/.test(problem)));
});

// ---------- The instruction block ----------

test("readBlock: the states of a root instruction file", () => {
  const current = currentBlock().version;
  assert.equal(readBlock(null, current).state, "no-file");
  assert.equal(readBlock("# Project\n\nNothing here.\n", current).state, "no-block");
  assert.equal(readBlock(`# Project\n\n${SETUP_BLOCK}\n`, current).state, "setup");
  assert.equal(readBlock(`${block(current)}\n`, current).state, "current");
  assert.deepEqual(
    (({ state, version }) => ({ state, version }))(readBlock(`${block(null)}\n`, current)),
    { state: "outdated", version: null },
  );
  assert.equal(readBlock(`${block(current - 1)}\n`, current).state, "outdated");
  assert.equal(readBlock(`${block(current + 1)}\n`, current).state, "newer");
  assert.equal(readBlock(`${BLOCK_START}\nno end marker\n`, current).state, "broken");
  assert.equal(readBlock(`${block(current)}\n\n${block(current)}\n`, current).state, "broken");
});

test("the shipped block carries a version and reads as current", () => {
  const current = currentBlock();
  assert.ok(current.version >= 2);
  assert.ok(current.text.startsWith(`${BLOCK_START}\n<!-- uiux-director:block ${current.version} -->\n`));
  assert.ok(current.text.endsWith(BLOCK_END));
  assert.equal(readBlock(`# Project\n\n${current.text}\n`, current.version).state, "current");
});

test("refresh-block: replaces an outdated block and keeps the rest of the file", () => {
  const before = "# Project\n\nRun the tests with `npm test`.\n\n";
  const after = "\n\n## Deploy\n\nAsk first.\n";
  const root = project({ "product-design/DECISION_LOG.md": tableLog(), "CLAUDE.md": `${before}${block(null)}${after}` });
  const first = run(["refresh-block", root]);
  assert.equal(first.code, 0);
  assert.match(first.out, /CLAUDE\.md: replaced block without a version with block \d+/);
  assert.match(first.out, /AGENTS\.md: no such file/);
  const text = fs.readFileSync(path.join(root, "CLAUDE.md"), "utf8");
  assert.equal(text, `${before}${currentBlock().text}${after}`);
  assert.ok(!fs.existsSync(path.join(root, "AGENTS.md")), "no file is created");

  const again = run(["refresh-block", root]);
  assert.match(again.out, /CLAUDE\.md: block is current/);
  assert.equal(fs.readFileSync(path.join(root, "CLAUDE.md"), "utf8"), text);
  assert.deepEqual(status(root).due, []);
});

test("refresh-block: leaves a newer block, a setup block, and a file without a block", () => {
  const newer = `# Agents\n\n${block(currentBlock().version + 1)}\n`;
  const root = project({ "product-design/DECISION_LOG.md": tableLog(), "AGENTS.md": newer, "CLAUDE.md": "# Project\n\nNo block.\n" });
  const before = snapshot(root);
  const { code, out } = run(["refresh-block", root]);
  assert.equal(code, 0);
  assert.match(out, /AGENTS\.md: block is newer/);
  assert.match(out, /installed skill is older/);
  assert.match(out, /CLAUDE\.md: holds no block; nothing was added/);
  assert.deepEqual(snapshot(root), before);

  const setup = project({ "product-design/DECISION_LOG.md": tableLog(), "CLAUDE.md": `${SETUP_BLOCK}\n` });
  const setupBefore = snapshot(setup);
  assert.match(run(["refresh-block", setup]).out, /setup block; left as it is/);
  assert.deepEqual(snapshot(setup), setupBefore);
  assert.deepEqual(refreshBlock(setup).map((entry) => entry.replaced), [false, false]);
});

test("refresh-block: --dry-run changes nothing", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog(), "AGENTS.md": `${block(1)}\n` });
  const before = snapshot(root);
  assert.match(run(["refresh-block", root, "--dry-run"]).out, /would replace block 1 with block/);
  assert.deepEqual(snapshot(root), before);
});

// ---------- Command line ----------

test("every command stops with code 1 when there is no decision log", () => {
  const root = project({ "CLAUDE.md": `${block(null)}\n`, "product-design/DESIGN_DIRECTION.md": "方向" });
  const before = snapshot(root);
  for (const command of ["status", "rotate", "refresh-block"]) {
    const { code, err } = run([command, root]);
    assert.equal(code, 1, command);
    assert.match(err, /No product-design\/DECISION_LOG\.md/);
  }
  assert.deepEqual(snapshot(root), before);
});

// ---------- The project's own skills ----------

const FIELD_NAMES = { slots: "Slots", when: "When", handIt: "Hand it", returns: "Returns", pickUp: "Pick up", relation: "Relation", status: "Status", registered: "Registered" };
const COMPLETE = {
  slots: "build.compose",
  when: "畫面上有圖表",
  handIt: "DESIGN_DIRECTION.md › Color; docs/brand.md",
  returns: "圖表型式",
  pickUp: "新增的圖表色寫回 Token Plan",
  status: "active",
  registered: "2026-12-23, engineering",
};
// One section of SKILLS.md. A field given as null is left out.
const skillEntry = (name, fields = {}) =>
  `## ${name}\n\n${Object.entries({ ...COMPLETE, ...fields }).filter(([, value]) => value !== null).map(([key, value]) => `- ${FIELD_NAMES[key] ?? key}: ${value}`).join("\n")}\n`;
// An entry that replaces or disables names what it does and nothing else.
const relation = (name, value, fields = {}) => skillEntry(name, { slots: null, when: null, handIt: null, returns: null, pickUp: null, relation: value, ...fields });
const registry = (...sections) => `# Skills\n\n${sections.join("\n")}`;
const problemsOf = (...sections) => checkSkillRegistry(readSkillRegistry(registry(...sections)), readRoutingTable()).map(({ name, problem }) => `${name}: ${problem}`);

// A folder of installed skills: { name: description }.
function skillsFolder(skills = {}, folder = temporary("pm-skills-")) {
  for (const [name, description] of Object.entries(skills)) {
    fs.mkdirSync(path.join(folder, name), { recursive: true });
    fs.writeFileSync(path.join(folder, name, "SKILL.md"), `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n`);
  }
  return folder;
}

test("skill registry: an entry is a section, and its fields are read in the shapes people type them", () => {
  const [entry, second] = readSkillRegistry(
    registry(
      skillEntry("dataviz（圖表）", { slots: "`build.compose`、review.checks", relation: null }),
      "## brand-guard\n\n一句給人看的說明。\n\n* status：active\n* Relation: replace `anti-ai-style`\n* Registered: 2026-12-23, design\n* When: 第一行\n  接到第二行\n",
    ),
  );
  assert.equal(entry.name, "dataviz");
  assert.deepEqual(entry.slots, ["build.compose", "review.checks"]);
  assert.equal(entry.when, "畫面上有圖表");
  assert.deepEqual(entry.handIt, ["DESIGN_DIRECTION.md › Color", "docs/brand.md"]);
  assert.equal(entry.returns, "圖表型式");
  assert.equal(entry.pickUp, "新增的圖表色寫回 Token Plan");
  assert.deepEqual(entry.relation, { kind: "add", target: null }, "no Relation is add");
  assert.equal(entry.status, "active");
  assert.equal(entry.registered, "2026-12-23, engineering");
  assert.deepEqual(second.relation, { kind: "replace", target: "anti-ai-style" });
  assert.equal(second.status, "active");
  assert.equal(second.when, "第一行 接到第二行");
  assert.deepEqual(readSkillRegistry(null), []);
});

test("skill registry: comments, code fences, and text before the first entry are not entries", () => {
  const text = `# Skills\n\n說明文字。\n\n<!--\n${skillEntry("commented")}-->\n\n\`\`\`md\n${skillEntry("fenced")}\`\`\`\n\n${skillEntry("dataviz")}<!-- - When: 註解裡的條件 -->\n`;
  const entries = readSkillRegistry(text);
  assert.deepEqual(entries.map((entry) => entry.name), ["dataviz"]);
  assert.equal(entries[0].when, "畫面上有圖表");
});

test("skill registry: each problem is reported by its code, and a complete entry has none", () => {
  assert.equal(SKILL_SLOTS.length, 9);
  assert.deepEqual(problemsOf(...SKILL_SLOTS.map((slot, index) => skillEntry(`skill-${index}`, { slots: slot }))), []);
  assert.deepEqual(problemsOf(skillEntry("figma:figma-use"), relation("brand-guard", "replace anti-ai-style"), relation("storybook-product-prototype", "disable"), relation("figma-m3-variables", "disable")), []);

  assert.deepEqual(problemsOf(skillEntry("copy-tone", { slots: "build.polish" })), ["copy-tone: unknown-slot"]);
  assert.deepEqual(problemsOf(skillEntry("a11y-check", { when: null })), ["a11y-check: missing-field"]);
  assert.deepEqual(problemsOf(skillEntry("a11y-check", { when: "<何時用>" })), ["a11y-check: missing-field"], "a template value that was never filled in is missing");
  assert.deepEqual(problemsOf(relation("brand-guard", "replace uiux-director")), ["brand-guard: replace-target"]);
  assert.deepEqual(problemsOf(relation("brand-guard", "replace pipeline-board")), ["brand-guard: replace-target"], "a skill the director never uses has nothing to replace");
  assert.deepEqual(problemsOf(relation("anti-ai-style", "replace anti-ai-style")), ["anti-ai-style: replace-target"]);
  assert.deepEqual(problemsOf(relation("our-proto", "replace storybook-product-prototype"), relation("team-proto", "replace storybook-product-prototype")), ["team-proto: replace-twice"]);
  assert.deepEqual(problemsOf(relation("dataviz-pro", "disable")), ["dataviz-pro: disable-target"]);
  assert.deepEqual(problemsOf(skillEntry("uiux-director")), ["uiux-director: self"]);
  assert.deepEqual(problemsOf(skillEntry("Data Viz")), ["Data Viz: bad-name"]);
  assert.deepEqual(problemsOf(skillEntry("dataviz"), skillEntry("dataviz")), ["dataviz: duplicate-entry"]);
  assert.deepEqual(problemsOf(skillEntry("dataviz", { Priority: "high" })), ["dataviz: unknown-field"]);
  assert.deepEqual(problemsOf(skillEntry("dataviz", { status: "on" })), ["dataviz: bad-status"]);
  for (const value of ["extends anti-ai-style", "replace", "replace anti-ai-style design-system-governance"]) assert.deepEqual(problemsOf(relation("brand-guard", value)), ["brand-guard: bad-relation"], value);
  assert.deepEqual(problemsOf(relation("brand-guard", "replace anti-ai-style", { registered: null })), ["brand-guard: missing-field"]);
});

test("skill registry: Hand it stays inside the project and names no secret", () => {
  for (const value of ["../secrets/.env", "docs/../../other/README.md", "/etc/passwd", "~/notes.md", "$HOME/notes.md", "C:\\notes.md", "https://example.com/brand", ".env", "config/.env.production", "deploy/server.pem", "secrets/api.json", ".aws/credentials", "DESIGN_DIRECTION.md › Color; ../brand.md"]) {
    assert.deepEqual(problemsOf(skillEntry("dataviz", { handIt: value })), ["dataviz: outside-project"], value);
  }
  for (const value of ["DESIGN_DIRECTION.md › Color / Type", "`src/tokens.css`", "[品牌](docs/brand.md)", "design-system/tokens/colors.json", "src/../docs/brand.md", "整份 PRODUCT_BRIEF.md 與 docs/ 裡的品牌說明"]) {
    assert.deepEqual(problemsOf(skillEntry("dataviz", { handIt: value })), [], value);
  }
});

test("skill registry: a paused entry has no effect, and does not stand in another one's way", () => {
  assert.deepEqual(problemsOf(relation("our-proto", "replace storybook-product-prototype", { status: "paused" }), relation("team-proto", "replace storybook-product-prototype")), []);
  const root = project({
    "product-design/DECISION_LOG.md": tableLog(),
    "product-design/SKILLS.md": registry(skillEntry("dataviz", { status: "paused" }), relation("brand-guard", "replace anti-ai-style", { status: "paused" })),
  });
  const { out } = run(["status", root], { skillsFolder: skillsFolder() });
  assert.match(out, /^project skills: none registered$/m);
});

test("the routing table gives the skills that can be replaced and the ones that can be disabled", () => {
  const { routedSkills, replaceable } = readRoutingTable();
  for (const name of ["anti-ai-style", "storybook-product-prototype", "design-system-extractor", "executive-proposal"]) assert.ok(replaceable.includes(name) && routedSkills.includes(name), name);
  for (const name of ["agent-automation", "automation-pipeline-board"]) assert.ok(routedSkills.includes(name) && !replaceable.includes(name), name);
  assert.ok(!routedSkills.includes("uiux-director"));
});

test("a registered skill is present by its folder, or only the host can tell, or it is not found", () => {
  const installed = skillsFolder({ dataviz: "Charts." });
  fs.mkdirSync(path.join(installed, "empty"));
  assert.equal(skillPresence("dataviz", [installed]), "folder");
  assert.equal(skillPresence("dataviz", [temporary("pm-none-"), installed]), "folder");
  assert.equal(skillPresence("figma:figma-use", [installed]), "host-only");
  assert.equal(skillPresence("empty", [installed]), "not-found", "a folder without a SKILL.md is no skill");
  assert.equal(skillPresence("a11y-check", [installed]), "not-found");
  assert.equal(skillPresence("../dataviz", [path.join(installed, "empty")]), "not-found", "a name that is no name is not looked up");
});

test("installed skills nobody registered: found in the scanned folders only, without those already decided", () => {
  const installed = skillsFolder({
    dataviz: "Use this skill for charts. It also covers dashboards.",
    "a11y-check": '"Checks contrast: text and icons。第二句。"',
    "brand-guard": "Registered already.",
    "copy-tone": "Declined already.",
    "anti-ai-style": "Named by the director's own table.",
    "uiux-director": "The director.",
  });
  fs.writeFileSync(path.join(skillsFolder({ "long-one": "x" }, installed), "long-one", "SKILL.md"), `---\nname: long-one\ndescription: >\n  ${"很長的說明".repeat(60)}\n  還有第二行\n---\n`);
  // In a checkout of the repository a folder can have another name than its skill.
  fs.writeFileSync(path.join(skillsFolder({ "ds-to-storybook": "x" }, installed), "ds-to-storybook", "SKILL.md"), "---\nname: design-system-to-storybook\ndescription: Named by the table.\n---\n");
  fs.mkdirSync(path.join(installed, "no-skill-file"));
  const elsewhere = skillsFolder({ hidden: "Outside the scanned folders." });
  const root = project();
  skillsFolder({ dataviz: "The project's copy.", "team-only": "Only in the project." }, path.join(root, ".claude", "skills"));
  skillsFolder({ "agents-only": "In .agents." }, path.join(root, ".agents", "skills"));
  skillsFolder({ "cursor-only": "In .cursor." }, path.join(root, ".cursor", "skills"));

  const found = findUnregisteredSkills({
    folders: [installed, ...[".claude", ".cursor", ".agents"].map((name) => path.join(root, name, "skills"))],
    routedSkills: readRoutingTable().routedSkills,
    entries: readSkillRegistry(registry(skillEntry("brand-guard", { status: "paused" }))),
    declined: ["copy-tone"],
  });
  assert.deepEqual(found.map((skill) => skill.name), ["a11y-check", "agents-only", "cursor-only", "dataviz", "long-one", "team-only"]);
  assert.ok(!JSON.stringify(found).includes(elsewhere));
  const by = Object.fromEntries(found.map((skill) => [skill.name, skill]));
  assert.equal(by.dataviz.description, "Use this skill for charts.");
  assert.equal(by.dataviz.folder, installed, "one name found twice is one skill");
  assert.equal(by["a11y-check"].description, "Checks contrast: text and icons。");
  assert.equal(Array.from(by["long-one"].description).length, 160);
  assert.ok(by["long-one"].description.endsWith("…"));
});

test("status: the project skills line", () => {
  const log = { "product-design/DECISION_LOG.md": tableLog() };
  const line = (skills, installed) => {
    const root = project({ ...log, ...(skills ? { "product-design/SKILLS.md": registry(...skills) } : {}) });
    return run(["status", root], { skillsFolder: skillsFolder(installed) }).out.match(/^project skills: .*$/m)?.[0];
  };
  const charts = skillEntry("dataviz", { slots: "build.compose, review.checks" });
  assert.equal(line(null, {}), "project skills: none registered");
  assert.equal(line(null, { one: "One.", two: "Two." }), "project skills: none registered; 2 installed skills not registered");
  assert.equal(line([charts], { dataviz: "Charts." }), "project skills: 1 registered (dataviz: build.compose, review.checks)");
  assert.equal(
    line([skillEntry("dataviz"), skillEntry("a11y-check", { slots: "review.checks" })], { dataviz: "Charts." }),
    "project skills: 2 registered (dataviz: build.compose; a11y-check: review.checks), 1 not found on disk (a11y-check)",
  );
  assert.equal(
    line([charts, relation("brand-guard", "replace anti-ai-style"), relation("storybook-product-prototype", "disable"), skillEntry("copy-tone", { slots: "build.polish" }), skillEntry("figma:figma-use", { slots: "on-request" })], { dataviz: "Charts.", "brand-guard": "Brand.", extra: "Extra." }),
    "project skills: 4 registered (dataviz: build.compose, review.checks; brand-guard replaces anti-ai-style; storybook-product-prototype disabled; figma:figma-use: on-request), 1 problem (run skills for details); 1 installed skill not registered",
    "a disabled skill needs no folder, a name with a colon is the host's to find, and an entry with a problem is not used",
  );
  assert.equal(line([relation("brand-guard", "replace anti-ai-style", { slots: "build.check" })], { "brand-guard": "Brand." }), "project skills: 1 registered (brand-guard replaces anti-ai-style, also at build.check)");
  assert.equal(line([skillEntry("copy-tone", { slots: "build.polish" }), skillEntry("Data Viz")], {}), "project skills: none registered, 2 problems (run skills for details)");
});

test("status and skills: with an entry to judge, both say to judge its When before opening its SKILL.md", () => {
  const print = (command, ...sections) => run([command, project({ "product-design/DECISION_LOG.md": tableLog(), "product-design/SKILLS.md": registry(...sections) })], { skillsFolder: skillsFolder() }).out;
  const reminder = /^  judge an entry's When against this request first; when it does not hold, leave that skill's SKILL\.md unread$/m;
  for (const command of ["status", "skills"]) {
    assert.match(print(command, skillEntry("dataviz")), reminder, command);
    assert.match(print(command, relation("brand-guard", "replace anti-ai-style", { slots: "build.check", when: "A new screen" })), reminder, command);
    assert.doesNotMatch(print(command, relation("storybook-product-prototype", "disable")), reminder, `${command}: nothing to judge`);
    assert.doesNotMatch(print(command, skillEntry("copy-tone", { slots: "build.polish" })), reminder, `${command}: the only entry is not used`);
  }
  assert.match(print("skills", skillEntry("dataviz", { when: "A chart is on the screen" })), /^    when: A chart is on the screen$/m);
  assert.doesNotMatch(print("skills", relation("storybook-product-prototype", "disable")), /^    when:/m);
});

test("status: the registry adds nothing to due, and --json carries it in projectSkills alone", () => {
  const files = { "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 31) }) };
  const folder = skillsFolder({ dataviz: "Charts.", extra: "Extra." });
  const plain = status(project(files), { skillsFolder: folder });
  const root = project({ ...files, "product-design/SKILLS.md": registry(skillEntry("dataviz"), skillEntry("a11y-check"), skillEntry("copy-tone", { slots: "build.polish" })) });
  const report = JSON.parse(run(["status", root, "--json"], { skillsFolder: folder }).out);
  assert.deepEqual(report.due, plain.due);
  assert.deepEqual(Object.keys(report).sort(), Object.keys(plain).sort());
  assert.deepEqual(plain.projectSkills, { entries: [], problems: [], unregistered: plain.projectSkills.unregistered });
  assert.deepEqual(report.projectSkills.entries.map(({ name, presence }) => [name, presence]), [["dataviz", "folder"], ["a11y-check", "not-found"], ["copy-tone", "not-found"]]);
  assert.deepEqual(Object.keys(report.projectSkills.entries[0]), ["name", "slots", "when", "handIt", "returns", "pickUp", "relation", "status", "registered", "presence"]);
  assert.deepEqual(report.projectSkills.problems, [{ name: "copy-tone", problem: "unknown-slot" }]);
  assert.deepEqual(report.projectSkills.unregistered, [{ name: "extra", folder, description: "Extra." }]);
});

test("the skill route names the skill that replaces a station's, and never offers a disabled one", () => {
  const screens = ["src/a.tsx", "src/b.tsx", "src/c.tsx"];
  const route = readRoute(screens, "storybook");
  const entries = (...sections) => readSkillRegistry(registry(...sections));
  const replaced = applyRegistryToRoute(route, entries(relation("team-proto", "replace storybook-product-prototype")));
  assert.equal(replaced.next.skill, "team-proto");
  assert.equal(replaced.next.replaces, "storybook-product-prototype");
  assert.equal(route.next.skill, "storybook-product-prototype", "the route it was given is not changed");
  assert.equal(applyRegistryToRoute(route, entries(relation("storybook-product-prototype", "disable"))).next.disabled, true);
  assert.deepEqual(applyRegistryToRoute(route, []), route);
  assert.deepEqual(applyRegistryToRoute(route, entries(relation("team-proto", "replace storybook-product-prototype", { status: "paused" }))), route);
  assert.equal(applyRegistryToRoute(readRoute([], false), entries(relation("team-proto", "replace storybook-product-prototype"))).next, null);
  assert.equal(applyRegistryToRoute(route, entries(relation("team-proto", "replace storybook-product-prototype")), ["team-proto"]).next.declined, true, "the replacing skill was declined");

  const line = (...sections) => {
    const files = Object.fromEntries(screens.map((file) => [file, "export {}"]));
    const root = project({ ...files, "product-design/DECISION_LOG.md": tableLog(), "product-design/SKILLS.md": registry(...sections) });
    return run(["status", root], { skillsFolder: skillsFolder() }).out.match(/^skill route: .*$/m)[0];
  };
  assert.match(line(relation("our-extractor", "replace design-system-extractor")), /next our-extractor \(replaces design-system-extractor; screens exist and no design system is written down\): an offer at its moment, not a task$/);
  assert.match(line(relation("design-system-extractor", "disable")), /next design-system-extractor \(screens exist and no design system is written down\): disabled in product-design\/SKILLS\.md, never offered$/);
  assert.match(line(relation("our-extractor", "replace design-system-extractor", { registered: null })), /next design-system-extractor \(screens/, "an entry with a problem changes nothing");
});

test("skills: prints every entry with its problems and the skills nobody registered, and writes nothing", () => {
  const root = project({ "product-design/SKILLS.md": registry(skillEntry("dataviz"), relation("brand-guard", "replace anti-ai-style"), skillEntry("a11y-check", { status: "paused" }), skillEntry("copy-tone", { slots: "build.polish", when: null }), skillEntry("figma:figma-use")) });
  const folder = skillsFolder({ dataviz: "Charts.", "brand-guard": "Brand.", extra: "One thing. Another thing." });
  const before = snapshot(root);
  const { code, out } = run(["skills", root], { skillsFolder: folder });
  assert.equal(code, 0);
  assert.match(out, /^product-design\/SKILLS\.md: 5 entries$/m);
  assert.match(out, /^  dataviz: active, add at build\.compose; folder found$/m);
  assert.match(out, /^  brand-guard: active, replaces anti-ai-style; folder found$/m);
  assert.match(out, /^  a11y-check: paused, add at build\.compose; not found on disk$/m);
  assert.match(out, /^  copy-tone: not used \(unknown-slot, missing-field\), add at build\.polish; not found on disk$/m);
  assert.match(out, /^  figma:figma-use: active, add at build\.compose; look in the session's own skill list$/m);
  assert.match(out, /^installed and not registered: 1$/m);
  assert.ok(out.includes(`  extra (${folder}): One thing.`));
  assert.ok(!out.includes("Another thing"));
  assert.deepEqual(snapshot(root), before);
  assert.deepEqual(Object.keys(JSON.parse(run(["skills", root, "--json"], { skillsFolder: folder }).out)), ["entries", "problems", "unregistered"]);

  const bare = run(["skills", project()], { skillsFolder: skillsFolder() });
  assert.equal(bare.code, 0, "no SKILLS.md and no decision log are needed");
  assert.match(bare.out, /^no product-design\/SKILLS\.md$/m);
  assert.match(bare.out, /^installed and not registered: 0$/m);
  const missing = run(["skills", path.join(root, "nowhere")]);
  assert.equal(missing.code, 1);
  assert.match(missing.err, /nowhere/);
  assert.equal(run(["skills", root, "--dry-run"]).code, 1);
});

test("wrong arguments stop with code 1 and the usage", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog() });
  for (const argv of [[], ["status"], ["tidy", root], ["status", root, "--force"], ["status", root, "extra"], ["status", root, "--dry-run"]]) {
    const { code, err } = run(argv);
    assert.equal(code, 1, argv.join(" "));
    assert.match(err, /Usage:/);
  }
});

test("as a process: status prints JSON and sets the exit code", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 2) }) });
  const ok = spawnSync(process.execPath, [SCRIPT, "status", root, "--json"], { encoding: "utf8" });
  assert.equal(ok.status, 0);
  assert.equal(JSON.parse(ok.stdout).log.entries, 2);
  const bad = spawnSync(process.execPath, [SCRIPT, "status", path.join(root, "nowhere")], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /No product-design\/DECISION_LOG\.md/);
});

test("as a process: run through a symbolic link (macOS /tmp), it still prints", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 2) }) });
  const linked = path.join(temporary("pm-link-"), "scripts");
  fs.symlinkSync(path.dirname(SCRIPT), linked);
  const out = spawnSync(process.execPath, [path.join(linked, path.basename(SCRIPT)), "status", root, "--json"], { encoding: "utf8" });
  assert.equal(out.status, 0);
  assert.equal(JSON.parse(out.stdout).log.entries, 2);
});

// ---------- Redesign ----------

// A product with its documents in place, and a log of 24 entries, 4 answers and 3 open questions.
const DOCUMENTS = {
  "product-design/PRODUCT_BRIEF.md": "# Product Brief\n\n目標使用者：每週看一次持股的退休族。\n",
  "product-design/DESIGN_DIRECTION.md": "# Design Direction\n\n概念：安靜的帳本。\n",
  "product-design/DESIGN_CONVENTIONS.md": "# Design Conventions\n\n| ID | Convention |\n",
  "product-design/EXPERIENCE_MAP.md": "# Experience Map\n\n首頁 → 明細\n",
  "product-design/color-system.html": "<!DOCTYPE html>\n<title>色彩</title>\n<p>#1F6F5C\u00a0主色</p>\n",
};
function productBeforeRedesign() {
  const log = tableLog({ entries: dates(2026, 24), resolved: dates(2026, 4), open: ["PM", "PM", "engineering"] });
  return project({ ...DOCUMENTS, "product-design/DECISION_LOG.md": log });
}

test("redesign: keeps the documents, moves the earlier log, and writes the line", () => {
  const root = productBeforeRedesign();
  const design = path.join(root, "product-design");
  const logBefore = fs.readFileSync(path.join(design, "DECISION_LOG.md"), "utf8");
  const { code, out } = run(["redesign", root, "--date", "2026-12-10"]);
  assert.equal(code, 0, out);
  assert.match(out, /copied 5 files to product-design\/archive\/2026-12-10\//);
  assert.match(out, /moved 24 entries and 4 answered questions dated before 2026-12-10/);
  assert.match(out, /wrote the line: Redesign: 2026-12-10 \(archive\/2026-12-10\/\)/);

  for (const [name, text] of Object.entries(DOCUMENTS)) {
    const file = path.basename(name);
    assert.ok(fs.readFileSync(path.join(design, "archive/2026-12-10", file)).equals(Buffer.from(text)), `${file} is copied byte for byte`);
    assert.equal(fs.readFileSync(path.join(design, file), "utf8"), text, `${file} stays where it was`);
  }
  assert.deepEqual(fs.readdirSync(path.join(design, "archive/2026-12-10")).sort(), Object.keys(DOCUMENTS).map((name) => path.basename(name)).sort());

  const after = fs.readFileSync(path.join(design, "DECISION_LOG.md"), "utf8");
  const archive = fs.readFileSync(path.join(design, "log/2026.md"), "utf8");
  assert.deepEqual([readLog(after).entries, readLog(after).resolved, readLog(after).openQuestions.total], [0, 0, 3]);
  assert.deepEqual([readLog(archive).entries, readLog(archive).resolved], [24, 4]);
  dates(2026, 24).forEach((date, index) => assert.ok(archive.split("\n").includes(entryRow(date, index + 1)), `entry ${index + 1} is unchanged`));
  dates(2026, 4).forEach((date, index) => assert.ok(archive.split("\n").includes(resolvedRow(date, index + 1)), `answer ${index + 1} is unchanged`));
  for (const owner of ["PM", "engineering"]) assert.ok(after.includes(`| ${owner} |`), "open questions stay");
  assert.ok(after.includes("\nEarlier entries: log/2026.md (24)\n"));
  assert.ok(after.includes("\nEarlier answers: log/2026.md (4)\n"));
  assert.ok(after.includes("Designer: none\n\nRedesign: 2026-12-10 (archive/2026-12-10/)\n\n<!--"), "the line sits after the other header lines");
  assert.deepEqual(readRedesign(after), { date: "2026-12-10", folder: "archive/2026-12-10/" });
  assert.equal(readRedesign(logBefore), null);
});

test("redesign: a second redesign on the same day gets its own folder and replaces the line", () => {
  const root = productBeforeRedesign();
  const logFile = path.join(root, "product-design/DECISION_LOG.md");
  assert.equal(run(["redesign", root, "--date", "2026-12-10"]).code, 0);
  // The boundary entry of the first redesign is dated that day, so the second one keeps it.
  const boundary = "| 2026-12-10 | discover | 改版開始：舊文件在 `archive/2026-12-10/` | 客群改成短線交易者 | PM in the conversation |";
  fs.writeFileSync(logFile, fs.readFileSync(logFile, "utf8").replace("| --- | --- | --- | --- | --- |\n\n## Open Questions", `| --- | --- | --- | --- | --- |\n${boundary}\n\n## Open Questions`));
  assert.equal(readLog(fs.readFileSync(logFile, "utf8")).entries, 1);

  const { code, out } = run(["redesign", root, "--date", "2026-12-10"]);
  assert.equal(code, 0, out);
  assert.match(out, /moved 0 entries and 0 answered questions/);
  assert.ok(fs.existsSync(path.join(root, "product-design/archive/2026-12-10-2/DESIGN_DIRECTION.md")));
  const after = fs.readFileSync(logFile, "utf8");
  assert.equal(after.match(/^Redesign:/gm).length, 1);
  assert.deepEqual(readRedesign(after), { date: "2026-12-10", folder: "archive/2026-12-10-2/" });
  assert.ok(after.includes(boundary), "an entry of the redesign day stays");
});

test("redesign: a project with neither a brief nor a direction has nothing to redesign", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 3) }), "product-design/EXPERIENCE_MAP.md": "地圖" });
  const before = snapshot(root);
  const { code, err } = run(["redesign", root, "--date", "2026-12-10"]);
  assert.equal(code, 1);
  assert.match(err, /nothing to redesign/);
  assert.deepEqual(snapshot(root), before);
});

test("redesign: a failed check writes nothing and exits with 2", () => {
  const root = productBeforeRedesign();
  const before = snapshot(root);
  const { code, out } = run(["redesign", root, "--date", "2026-12-10"], { checkRedesign: () => ["log/2026.md: a moved line is missing or changed"] });
  assert.equal(code, 2);
  assert.match(out, /redesign did not verify; nothing was written/);
  assert.deepEqual(snapshot(root), before);
  assert.ok(!fs.existsSync(path.join(root, "product-design/archive")));
});

test("verifyRedesign: catches a copy that differs and a row that went missing", () => {
  const root = productBeforeRedesign();
  const source = path.join(root, "product-design/DESIGN_DIRECTION.md");
  const log = fs.readFileSync(path.join(root, "product-design/DECISION_LOG.md"), "utf8");
  const rotation = planRotation(log, {}, (key, items) => items);
  const copies = [{ file: "DESIGN_DIRECTION.md", source, bytes: fs.readFileSync(source) }];
  assert.deepEqual(verifyRedesign({ rotation, copies }), []);
  assert.ok(verifyRedesign({ rotation, copies: [{ ...copies[0], bytes: Buffer.from("別的內容") }] }).some((problem) => /copy differs/.test(problem)));
  const moved = rotation.moves[0].item.text[0];
  const dropped = { ...rotation, archives: { "log/2026.md": rotation.archives["log/2026.md"].replace(`${moved}\n`, "") } };
  assert.ok(verifyRedesign({ rotation: dropped, copies }).length > 0);
});

test("redesign: --dry-run reports and writes nothing, and --json gives the fields", () => {
  const root = productBeforeRedesign();
  const before = snapshot(root);
  const dry = run(["redesign", root, "--date", "2026-12-10", "--dry-run"]);
  assert.equal(dry.code, 0);
  assert.match(dry.out, /^nothing was written \(--dry-run\)/);
  assert.match(dry.out, /would copy 5 files/);
  assert.match(dry.out, /would move 24 entries and 4 answered questions/);
  assert.deepEqual(snapshot(root), before);

  const json = JSON.parse(run(["redesign", root, "--date=2026-12-10", "--json"]).out);
  assert.equal(json.folder, "archive/2026-12-10/");
  assert.deepEqual(json.copied, ["PRODUCT_BRIEF.md", "DESIGN_DIRECTION.md", "DESIGN_CONVENTIONS.md", "EXPERIENCE_MAP.md", "color-system.html"]);
  assert.deepEqual(json.moved, { entries: 24, resolved: 4 });
  assert.deepEqual(json.files, [{ file: "log/2026.md", entries: 24, resolved: 4 }]);
  assert.equal(json.line, "Redesign: 2026-12-10 (archive/2026-12-10/)");
  assert.equal(json.written, true);
  assert.deepEqual(json.problems, []);
});

test("redesign: a date that is not YYYY-MM-DD, or --date on another command, stops with code 1", () => {
  const root = productBeforeRedesign();
  const before = snapshot(root);
  for (const argv of [
    ["redesign", root, "--date", "2026-02-30"],
    ["redesign", root, "--date", "10/12/2026"],
    ["redesign", root, "--date"],
    ["status", root, "--date", "2026-12-10"],
  ]) {
    const { code, err } = run(argv);
    assert.equal(code, 1, argv.join(" "));
    assert.match(err, /Usage:/);
  }
  assert.deepEqual(snapshot(root), before);
  assert.equal(redesign(root, { date: "2026-12-10", dryRun: true }).written, false);
});

test("setRedesignLine: goes after the last header line, or in place of an earlier one", () => {
  const log = "# Decision Log\n\nDocument Language: en (English)\n\nDesigner: none\n\nScreen history: declined 2026-12-01\n\n<!--\nRedesign: in a comment is text\n-->\n\n## Entries\n";
  const once = setRedesignLine(log, "Redesign: 2026-12-10 (archive/2026-12-10/)");
  assert.ok(once.includes("Screen history: declined 2026-12-01\n\nRedesign: 2026-12-10 (archive/2026-12-10/)\n\n<!--"));
  const twice = setRedesignLine(once, "Redesign: 2027-03-01 (archive/2027-03-01/)");
  assert.equal(twice.match(/^Redesign: 2/gm).length, 1);
  assert.deepEqual(readRedesign(twice), { date: "2027-03-01", folder: "archive/2027-03-01/" });
  assert.ok(twice.includes("Redesign: in a comment is text"), "a comment is left alone");
  assert.ok(setRedesignLine("# Decision Log\n\n## Entries\n", "Redesign: 2026-12-10 (archive/2026-12-10/)").startsWith("# Decision Log\n\nRedesign: 2026-12-10"));
});

test("status: counts the conventions a redesign has not settled", () => {
  const rows = {
    Layout: "| LAY-1 | 主要操作固定在底部 | 首頁 | — | PM in the conversation, 2026-11-02 | confirmed | 2026-11-02 |",
    Wording: "| WORD-2 | 按鈕用動詞開頭 | 首頁 | — | 首頁, 2026-11-20; kept in redesign 2026-12-10 | confirmed | 2026-11-20 |",
    "Color Use": "| COL-4 | 漲跌用淡色底 | 報價列 | — | PM in the conversation, 2026-12-10 | confirmed | 2026-12-10 |",
    "Type Use": "| TYPE-1 | 金額用數字字體 | 明細 | — | designer (Amy), check 2026-10-01 | confirmed (designer) | 2026-10-01 |",
    "Components And Patterns": "| COMP-3 | 輸入用底部面板 | 新增股票 | — | 首頁、明細 | unconfirmed | |",
  };
  let text = CONVENTIONS_TEMPLATE;
  for (const [topic, row] of Object.entries(rows)) {
    const head = `## ${topic}\n\n| ID | Convention | Example | Exceptions | Source | Confirmation | Since |\n| --- | --- | --- | --- | --- | --- | --- |\n`;
    text = text.replace(head, `${head}${row}\n`);
  }
  text += "| COL-1 | 漲跌只用文字顏色 | 2026-12-10 | 改版 2026-12-10，由 COL-4 取代 |\n";
  assert.equal(readRedesignWaiting(text, "2026-12-10"), 2, "LAY-1 and COMP-3; not the kept, the new, the designer's, or the retired");
  assert.equal(readRedesignWaiting(text, null), 0);

  const log = setRedesignLine(tableLog({ entries: dates(2026, 2) }), "Redesign: 2026-12-10 (archive/2026-12-10/)");
  const root = project({ "product-design/DECISION_LOG.md": log, "product-design/DESIGN_CONVENTIONS.md": text });
  const report = status(root);
  assert.deepEqual(report.redesign, { date: "2026-12-10", folder: "archive/2026-12-10/", waiting: 2 });
  assert.deepEqual(report.due, ["redesign-pass"]);
  const { out } = run(["status", root]);
  assert.match(out, /^redesign: 2026-12-10 \(archive\/2026-12-10\/\), 2 earlier conventions waiting for the pass$/m);
  assert.match(out, /- redesign-pass: offer once to go through the earlier conventions/);
  assert.equal(JSON.parse(run(["status", root, "--json"]).out).redesign.waiting, 2);
});

test("status: without a Redesign line nothing about a redesign is reported", () => {
  const root = project({ "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 2) }), "product-design/DESIGN_CONVENTIONS.md": conventions({ Layout: ["confirmed"] }) });
  const report = status(root);
  assert.equal(report.redesign, null);
  assert.ok(!report.due.includes("redesign-pass"));
  assert.doesNotMatch(run(["status", root]).out, /^redesign:/m);
});

// The status output is the only place a session reads what a due item asks for, so each line has to
// be enough to act on: the step, the moment, the words that are fixed, and where longer steps are.
test("due: each line carries its own instructions", () => {
  const says = {
    rotate: [/`rotate <project root>`/, /before the work/, /say nothing unless it fails/i],
    "redesign-pass": [/after the result/, /`redesign:` line/, /before `confirm-open-questions`/, /redesign\.md › Going Through The Earlier Rules/],
    "confirm-open-questions": [/after the result/, /`waiting for the PM` line/, /project-memory\.md › Open Questions In One Pass/],
    "refresh-block": [/`refresh-block <project root>`/, /after the Check sentence/, /「已把 `CLAUDE\.md` 裡的設計文件區塊更新成新版。」/],
    "documents-behind": [/one sentence/, /count and the date/, /check any `EXPERIENCE_MAP\.md` entry against the code/, /offer `review`/, /never block/],
    "core-size": [/largest core document/, /one sentence of advice/, /feature behaviour copied into the brief/, /removed features still described in full/, /research that repeats its sources/, /rewrite nothing unasked/],
    "ask-role": [/after the result/, /unless they already said who they are/, /ask once/, /before the one pass/, /roles\.md › Who Is In The Conversation/],
    "component-guide": [/after the result/, /first pass/, /one sentence/, /before the document language is recorded/, /write nothing/, /component-library\.md › Keeping It Current/],
    "component-guide-behind": [/before composing UI/, /component-library\.md › Keeping It Current/],
    "conventions-full": [/<Section> holds 12 conventions/, /merge, move, or retire one before adding/, /project-memory\.md › A Full Section/],
  };
  assert.deepEqual(Object.keys(DUE_TEXT).sort(), Object.keys(says).sort());
  for (const [item, parts] of Object.entries(says)) {
    for (const part of parts) assert.match(DUE_TEXT[item], part, `${item} says ${part}`);
    assert.ok(!DUE_TEXT[item].includes("\n"), `${item} is one line`);
  }
  // A named section exists, so the session can print it.
  let named = 0;
  for (const [item, text] of Object.entries(DUE_TEXT)) {
    for (const [, file, heading] of text.matchAll(/([a-z-]+\.md) › ([A-Z][A-Za-z ]+)/g)) {
      const found = fs.readFileSync(path.join(HERE, "..", "references", file), "utf8").split("\n").some((line) => /^#{2,3} /.test(line) && line.replace(/^#+ /, "") === heading);
      assert.ok(found, `${item} names ${file} › ${heading}, which exists`);
      named++;
    }
  }
  assert.ok(named >= 6, `only ${named} sections were found; the scan is probably broken`);
});

test("rotate: its output says that the reply leaves the move out, once the rows have moved", () => {
  const files = { "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 31) }) };
  const root = project(files);
  assert.doesNotMatch(run(["rotate", root, "--dry-run"]).out, /^next:/m);
  assert.match(run(["rotate", root]).out, /^next: .*reply.*leave it out/m);
  assert.doesNotMatch(run(["rotate", root]).out, /^next:/m, "nothing left to move, nothing to say about it");
});

test("due: only the items that are due are printed, and --json keeps the bare names", () => {
  const root = project({
    "product-design/DECISION_LOG.md": tableLog({ entries: dates(2026, 31) }),
    "product-design/DESIGN_CONVENTIONS.md": conventions({ Wording: Array(12).fill("confirmed") }),
  });
  const { out } = run(["status", root]);
  const printed = out.slice(out.indexOf("\ndue:")).split("\n").filter((line) => line.startsWith("  - "));
  assert.deepEqual(printed.map((line) => line.match(/^  - ([^ ]+): /)[1]), ["rotate", "conventions-full:Wording"]);
  assert.equal(printed[0], `  - rotate: ${DUE_TEXT.rotate}`);
  assert.ok(printed[1].startsWith("  - conventions-full:Wording: Wording holds 12 conventions"), printed[1]);
  assert.ok(!printed[1].includes("<Section>"));
  assert.deepEqual(JSON.parse(run(["status", root, "--json"]).out).due, ["rotate", "conventions-full:Wording"]);
});

test("status: redesign-pass is due before the one pass, and not once every earlier convention is settled", () => {
  const log = setRedesignLine(tableLog({ open: Array(8).fill("PM") }), "Redesign: 2026-12-10 (archive/2026-12-10/)");
  const root = project({ "product-design/DECISION_LOG.md": log, "product-design/DESIGN_CONVENTIONS.md": conventions({ Layout: ["confirmed", "unconfirmed"] }) });
  assert.deepEqual(status(root).due, ["redesign-pass", "confirm-open-questions"]);
  const settled = conventions({ Layout: ["confirmed", "unconfirmed"] }).replaceAll("PM, 2026-12-08", "PM, 2026-12-08; kept in redesign 2026-12-10");
  fs.writeFileSync(path.join(root, "product-design/DESIGN_CONVENTIONS.md"), settled);
  assert.equal(status(root).redesign.waiting, 0);
  assert.deepEqual(status(root).due, ["confirm-open-questions"]);
  assert.match(run(["status", root]).out, /0 earlier conventions waiting/);
});
