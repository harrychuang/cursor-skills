// Tests for reading-list.mjs: reading the list file, cutting one section out of a reference, what
// each command prints, and the checks that keep the lists honest.
// Run with: node --test uiux-director/scripts/test_reading_list.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { UsageError, collect, extractSection, format, loadSkill, main, parseReadingList, problems, sizes } from "./reading-list.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "reading-list.mjs");

// ---------- A small skill held in memory ----------

const FILES = {
  "rules.md": ["# Rules", "", "Opening lines.", "", "## When To Read", "", "Always.", "", "## The Reply", "", "Four parts.", "", "### Left Out", "", "No recap.", "", "## Records", "", "One row.", ""].join("\n"),
  "roles.md": ["# Roles", "", "## Speaking By Area", "", "Plain words.", "", "## Handoff", "", "One page.", "", "## Answering Questions", "", "Directly.", ""].join("\n"),
  "checks.md": [
    "# Checks",
    "",
    "## The Reply",
    "",
    "A heading of the same name in another file.",
    "",
    "## Fix Log",
    "",
    "```markdown",
    "## Not A Section",
    "```",
    "",
    "<!--",
    "## Not A Section Either",
    "-->",
    "",
    "Rows are appended.",
    "",
    "## Density Profile: Breathing Room",
    "",
    "Three levels.",
    "",
    "## `quoted-name`",
    "",
    "A heading in backticks.",
    "",
  ].join("\n"),
};

const LISTS = [
  "# Reading List",
  "",
  "## Every Mode",
  "",
  "Limit: 200 characters",
  "",
  "- roles.md › Speaking By Area",
  "",
  "| When | Read |",
  "| --- | --- |",
  "| Someone asks why | list: question |",
  "",
  "## build",
  "",
  "Limit: 300 characters",
  "Includes: Every Mode",
  "",
  "- rules.md › The Reply",
  "- rules.md › Records",
  "",
  "| When | Read |",
  "| --- | --- |",
  "| A density question | checks.md › Density Profile; checks.md › `quoted-name` |",
  "",
  "## fix",
  "",
  "Limit: 300 characters",
  "Includes: Every Mode",
  "",
  "- rules.md › Records",
  "- rules.md › Left Out",
  "- checks.md › Fix Log",
  "- checks.md › The Reply",
  "",
  "## question",
  "",
  "Limit: 100 characters",
  "",
  "- roles.md › Answering Questions",
  "",
  "## handoff",
  "",
  "Limit: 100 characters",
  "",
  "- roles.md › Handoff",
  "",
].join("\n");

function skillOf(listText = LISTS, files = FILES) {
  const all = { ...files, "reading-list.md": listText };
  return { lists: parseReadingList(listText), read: (file) => all[file] ?? null, files: Object.keys(all).sort() };
}

const labels = (result) => result.sections.map((section) => section.label);
function run(argv, skill = skillOf()) {
  const out = [];
  main(argv, { skill, script: "reading-list.mjs", write: (text) => out.push(text) });
  return out.join("\n");
}

// ---------- Reading the list file ----------

test("parse: a list holds its limit, what it starts with, its sections, and its cases", () => {
  const lists = parseReadingList(LISTS);
  assert.deepEqual(lists.map((list) => list.name), ["Every Mode", "build", "fix", "question", "handoff"]);
  const build = lists[1];
  assert.equal(build.limit, 300);
  assert.deepEqual(build.includes, ["Every Mode"]);
  assert.deepEqual(build.entries, [{ file: "rules.md", heading: "The Reply" }, { file: "rules.md", heading: "Records" }]);
  assert.deepEqual(build.cases, [{ when: "A density question", needs: [{ file: "checks.md", heading: "Density Profile" }, { file: "checks.md", heading: "quoted-name" }] }]);
  assert.deepEqual(lists[0].cases[0].needs, [{ list: "question" }]);
});

test("parse: a file name alone is the whole file, and a line that names nothing is a problem", () => {
  const [list] = parseReadingList("## x\n\nLimit: 1,000 characters\n\n- rules.md\n- not a section\n\n| When | Read |\n| --- | --- |\n| A case | nothing here |\n");
  assert.equal(list.limit, 1000);
  assert.deepEqual(list.entries, [{ file: "rules.md", heading: null }]);
  assert.deepEqual(list.problems, ["not a section: not a section", "not a section or a list: nothing here"]);
});

// ---------- Cutting out one section ----------

test("section: runs to the next heading of the same level and keeps its sub-sections", () => {
  assert.equal(extractSection(FILES["rules.md"], "The Reply").text, "## The Reply\n\nFour parts.\n\n### Left Out\n\nNo recap.");
  assert.equal(extractSection(FILES["rules.md"], "Left Out").text, "### Left Out\n\nNo recap.");
  assert.equal(extractSection(FILES["rules.md"], "Nowhere"), null);
});

test("section: a heading inside a code fence or a comment does not end it", () => {
  const text = extractSection(FILES["checks.md"], "Fix Log").text;
  assert.ok(text.includes("## Not A Section\n```"));
  assert.ok(text.includes("## Not A Section Either"));
  assert.ok(text.endsWith("Rows are appended."));
  assert.equal(extractSection(FILES["checks.md"], "Not A Section"), null);
});

test("section: a heading answers to the part before its colon, and to its name without backticks", () => {
  assert.ok(extractSection(FILES["checks.md"], "Density Profile").text.startsWith("## Density Profile: Breathing Room"));
  assert.ok(extractSection(FILES["checks.md"], "quoted-name").text.endsWith("A heading in backticks."));
});

// ---------- What each command prints (the specification's example table) ----------

test("a mode's list prints the sections every mode needs, then its own", () => {
  assert.deepEqual(labels(collect(skillOf(), "build")), ["roles.md › Speaking By Area", "rules.md › The Reply", "rules.md › Records"]);
});

test("--after leaves out what the earlier list printed, and names it", () => {
  const result = collect(skillOf(), "fix", ["build"]);
  assert.deepEqual(labels(result), ["checks.md › Fix Log", "checks.md › The Reply"]);
  assert.deepEqual(result.skipped, ["roles.md › Speaking By Area", "rules.md › Records", "rules.md › Left Out"]);
  const out = run(["fix", "--after", "build"]);
  assert.match(out, /Already printed for build and not repeated: roles\.md › Speaking By Area; rules\.md › Records; rules\.md › Left Out\./);
  assert.ok(!out.includes("Four parts."));
  assert.ok(out.includes("===== checks.md › The Reply =====\n## The Reply\n\nA heading of the same name in another file."));
});

test("a list that is not a mode prints only its own sections", () => {
  assert.deepEqual(labels(collect(skillOf(), "question")), ["roles.md › Answering Questions"]);
});

test("--section prints the one section that was named", () => {
  assert.equal(run(["--section", "roles.md › Handoff"]), "===== roles.md › Handoff =====\n## Handoff\n\nOne page.");
});

test("an unknown list, a missing section, and no argument are usage errors", () => {
  assert.throws(() => run(["polish"]), (error) => error instanceof UsageError && /The lists are: Every Mode, build, fix, question, handoff/.test(error.message));
  assert.throws(() => run(["--section", "roles.md › Nowhere"]), /roles\.md has no section "Nowhere"/);
  assert.throws(() => run(["--section", "other.md › Handoff"]), /other\.md is not a reference file/);
  assert.throws(() => run(["build", "--after", "polish"]), /No list named "polish"/);
  assert.throws(() => run([]), /Usage:/);
});

test("a section is printed once, also when a list names it and the section that holds it", () => {
  const result = collect(skillOf(LISTS.replace("- rules.md › The Reply\n- rules.md › Records", "- rules.md › The Reply\n- rules.md › Left Out\n- rules.md")), "build");
  assert.deepEqual(labels(result), ["roles.md › Speaking By Area", "rules.md › The Reply", "rules.md"]);
  const whole = result.sections[2].text;
  assert.equal(whole, ["# Rules", "", "Opening lines.", "", "## When To Read", "", "Always.", "", "(already printed: rules.md › The Reply)", "", "## Records", "", "One row."].join("\n"));
  assert.equal(result.characters, [...result.sections].reduce((sum, section) => sum + Array.from(section.text).length, 0));
});

test("--after: a list that names a whole file leaves out the parts an earlier list printed, and names them", () => {
  const skill = skillOf(`${LISTS}\n## audit\n\nLimit: 400 characters\n\n- rules.md\n- roles.md › Handoff\n`);
  const result = collect(skill, "audit", ["build"]);
  assert.deepEqual(labels(result), ["rules.md", "roles.md › Handoff"]);
  assert.equal(
    result.sections[0].text,
    ["# Rules", "", "Opening lines.", "", "## When To Read", "", "Always.", "", "(already printed: rules.md › The Reply)", "", "(already printed: rules.md › Records)"].join("\n"),
  );
  assert.deepEqual(result.skipped, ["rules.md › The Reply", "rules.md › Records"]);
  const out = run(["audit", "--after", "build"], skill);
  assert.ok(!out.includes("Four parts.") && !out.includes("No recap.") && !out.includes("One row."));
  assert.match(out, /Already printed for build and not repeated: rules\.md › The Reply; rules\.md › Records\./);
  assert.equal(collect(skill, "audit").sections[0].text, FILES["rules.md"].replace(/\n+$/, ""));
});

test("the output says how much it holds and gives each case its arguments", () => {
  const out = format(skillOf(), "build", [], "/skills/uiux-director/scripts/reading-list.mjs");
  const [title, size, all] = out.split("\n");
  assert.equal(title, "uiux-director reading list: build");
  assert.match(size, /^3 sections from 2 reference files, \d+ characters\.$/);
  assert.match(all, /do not open these files as well/);
  assert.match(out.split("\n")[3], /cut short as you read it, send it to a temporary file/);
  assert.ok(out.includes('Each line ends with the arguments for: node "/skills/uiux-director/scripts/reading-list.mjs"'));
  assert.ok(out.includes('- A density question: --section "checks.md › Density Profile" --section "checks.md › quoted-name"'));
  assert.ok(out.includes("- Someone asks why: question --after build"));
});

test("a case leaves out a section this output or an earlier list already printed, and is not named when nothing is left", () => {
  const lists = LISTS.replace("| Someone asks why | list: question |", "| Someone asks why | list: question |\n| A row is recorded | rules.md › Records |\n| The log is read | rules.md › Records; checks.md › Fix Log |");
  const skill = skillOf(lists);
  const build = format(skill, "build", [], "reading-list.mjs");
  assert.ok(!build.includes("- A row is recorded"), "build prints Records itself");
  assert.ok(build.includes('- The log is read: --section "checks.md › Fix Log"'));
  const handoff = format(skillOf(lists.replace("## handoff\n\nLimit: 100 characters\n", "## handoff\n\nLimit: 200 characters\nIncludes: Every Mode\n")), "handoff", [], "reading-list.mjs");
  assert.ok(handoff.includes('- A row is recorded: --section "rules.md › Records"'));
  assert.ok(handoff.includes('- The log is read: --section "rules.md › Records" --section "checks.md › Fix Log"'));
  const later = format(skillOf(lists.replace("## handoff\n\nLimit: 100 characters\n", "## handoff\n\nLimit: 200 characters\nIncludes: Every Mode\n")), "handoff", ["fix"], "reading-list.mjs");
  assert.ok(!later.includes("- A row is recorded") && !later.includes("- The log is read"), "fix printed both sections earlier in the session");
  assert.ok(later.includes("- Someone asks why: question --after fix,handoff"));
});

test("the output gives the --after value a later mode in the session uses", () => {
  const first = format(skillOf(), "build", [], "reading-list.mjs");
  assert.ok(first.split("\n").slice(0, 5).some((line) => /another mode: run its list with --after build,/.test(line)));
  const second = format(skillOf(), "fix", ["build"], "reading-list.mjs");
  assert.ok(second.includes("run its list with --after build,fix,"));
  assert.ok(format(skillOf(), "question", [], "reading-list.mjs").includes("run its list with --after question,"));
});

test("--sizes gives each list its sections, characters, whole files, and limit", () => {
  const rows = sizes(skillOf());
  const build = rows.find((row) => row.list === "build");
  assert.equal(build.sections, 3);
  assert.equal(build.limit, 300);
  assert.equal(build.wholeFiles, FILES["rules.md"].length + FILES["roles.md"].length);
  assert.ok(build.characters < build.wholeFiles);
  assert.deepEqual(JSON.parse(run(["--sizes", "--json"])).map((row) => row.list), ["Every Mode", "build", "fix", "question", "handoff"]);
});

// ---------- The checks ----------

test("check: a list past its limit is named with its size and its limit", () => {
  const found = problems(skillOf(LISTS.replace("Limit: 300 characters\nIncludes: Every Mode\n\n- rules.md › The Reply", "Limit: 20 characters\nIncludes: Every Mode\n\n- rules.md › The Reply")));
  assert.equal(found.length, 1);
  assert.match(found[0], /^build holds \d+ characters; its limit is 20$/);
});

test("check: a section that no list and no case names has to be given a place", () => {
  const files = { ...FILES, "roles.md": `${FILES["roles.md"]}\n## A New Rule\n\nNobody listed it.\n` };
  assert.deepEqual(problems(skillOf(LISTS, files)), ["roles.md › A New Rule is named by no list and no case"]);
});

test("check: When To Read needs no place, and a section is placed when each of its sub-sections is", () => {
  assert.deepEqual(problems(skillOf()), []);
  const files = { ...FILES, "rules.md": `${FILES["rules.md"]}\n## Cases\n\n### First\n\nA.\n\n### Second\n\nB.\n` };
  assert.deepEqual(problems(skillOf(LISTS, files)), ["rules.md › Cases is named by no list and no case"]);
  const placed = LISTS.replace("- roles.md › Handoff", "- roles.md › Handoff\n- rules.md › First\n- rules.md › Second").replace("Limit: 100 characters\n\n- roles.md › Handoff", "Limit: 200 characters\n\n- roles.md › Handoff");
  assert.deepEqual(problems(skillOf(placed, files)), []);
});

test("check: an entry that names nothing, a list that does not exist, and a missing limit are reported", () => {
  const broken = LISTS.replace("- roles.md › Handoff", "- roles.md › Handover").replace("list: question", "list: questions").replace("Limit: 100 characters\n\n- roles.md › Answering", "- roles.md › Answering");
  const found = problems(skillOf(broken));
  assert.ok(found.includes('handoff: roles.md has no section "Handover"'));
  assert.ok(found.includes('Every Mode: "questions" is not a list'));
  assert.ok(found.includes("question: no Limit line"));
  assert.throws(() => run(["--check"], skillOf(broken)), UsageError);
  assert.match(run(["--check"]), /every section has a place/);
});

// ---------- The skill's own list ----------

test("the skill: a build prints what a build needs, within 90,000 characters", () => {
  const skill = loadSkill();
  const result = collect(skill, "build");
  const names = labels(result);
  assert.ok(names.includes("build-rules.md › The Reply") && names.includes("visual-craft.md › The Craft Checklist"));
  assert.ok(!names.some((name) => name.startsWith("design-direction.md")));
  const out = format(skill, "build", [], SCRIPT);
  assert.ok(out.includes("\n## The Reply\n") && out.includes("\n## The Craft Checklist\n"));
  assert.ok(!out.includes("\n## Candidate Directions And The Comparison Page\n") && !out.includes("\n## First Touch\n"));
  assert.ok(result.characters <= 90000, `build holds ${result.characters} characters`);
  assert.equal(skill.lists.find((list) => list.name === "build").limit, 90000);
});

test("the skill: a small visible edit has a shorter list, whose first case is the whole build list", () => {
  const skill = loadSkill();
  const small = collect(skill, "build-small");
  const names = labels(small);
  for (const section of [
    "project-memory.md › The Status Check",
    "build-rules.md › The Reply",
    "build-rules.md › Director Advice",
    "build-rules.md › What A Build Records",
    "build-rules.md › Other Cases",
    "project-memory.md › Deciding With Conventions",
    "md3-token-method.md › Using Tokens In UI",
    "visual-craft.md › The Craft Checklist",
    "visual-craft.md › Look At The Result",
    "screen-history.md › Keeping A Snapshot",
  ]) assert.ok(names.includes(section), `build-small prints ${section}`);
  assert.deepEqual(names.filter((name) => name.startsWith("motion-design.md")), []);
  for (const section of ["visual-craft.md › Craft Moves", "design-principles.md › Deciding With Principles", "project-memory.md › Design Conventions", "build-rules.md › A Control That Needs Missing Data"]) {
    assert.ok(!names.includes(section), `build-small does not print ${section}`);
  }
  assert.ok(small.characters <= 55000, `build-small holds ${small.characters} characters`);
  assert.ok(small.characters < collect(skill, "build").characters * 0.65, "build-small is well under build");

  const list = skill.lists.find((entry) => entry.name === "build-small");
  assert.ok(list.limit <= 55000);
  const text = format(skill, "build-small", [], SCRIPT);
  assert.match(text, /^- .*new token.*new component.*motion.*more than one screen.*: build --after build-small$/m);
  for (const section of ["design-principles.md › Deciding With Principles", "project-memory.md › Design Conventions", "visual-craft.md › Baseline Rules", "component-library.md › Composing With The Library", "color-system.md › Contrast Minimums"]) {
    assert.match(text, new RegExp(`^- .*--section "${section.replace(/[.]/g, "\\.")}"`, "m"), `${section} is a case`);
  }
});

test("the skill: build after build-small prints the rest of build and repeats nothing", () => {
  const skill = loadSkill();
  const small = new Set(labels(collect(skill, "build-small")));
  const build = labels(collect(skill, "build"));
  const rest = labels(collect(skill, "build", ["build-small"]));
  assert.deepEqual(rest, build.filter((name) => !small.has(name)));
  assert.ok(rest.includes("motion-design.md › Patterns") && rest.includes("visual-craft.md › Craft Moves"));
  assert.deepEqual([...small].filter((name) => !build.includes(name)), [], "everything a small edit reads, a build reads too");
});

test("the skill: fix after build repeats nothing and still prints what only fix needs", () => {
  const skill = loadSkill();
  const build = new Set(labels(collect(skill, "build")));
  const fix = collect(skill, "fix", ["build"]);
  assert.deepEqual(labels(fix).filter((name) => build.has(name)), []);
  assert.ok(labels(fix).includes("review-report-template.md › Writing The Fix Log"));
  assert.ok(fix.skipped.includes("visual-craft.md › The Craft Checklist"));
});

test("the skill: how the comparison page is looked at is read with the direction, not in a build or a fix", () => {
  const skill = loadSkill();
  const section = "visual-craft.md › Look At The Comparison Page";
  assert.ok(labels(collect(skill, "direction")).includes(section));
  assert.match(format(skill, "direction", [], SCRIPT), /once more with `#no-color` at the end of the address/);
  for (const mode of ["build", "fix"]) {
    assert.ok(labels(collect(skill, mode)).includes("visual-craft.md › Look At The Result"), mode);
    assert.ok(!labels(collect(skill, mode)).includes(section), mode);
    assert.doesNotMatch(format(skill, mode, [], SCRIPT), /#no-color/, mode);
  }
});

test("the skill: a case prints one section and nothing else of its file", () => {
  const out = [];
  main(["--section", "md3-token-method.md › Changing Tokens While Building"], { write: (text) => out.push(text) });
  assert.ok(out[0].startsWith("===== md3-token-method.md › Changing Tokens While Building =====\n## Changing Tokens While Building\n"));
  assert.equal(out[0].match(/^## /gm).length, 1);
});

test("the skill: every list name SKILL.md gives for a mode exists", () => {
  const names = loadSkill().lists.map((list) => list.name);
  for (const mode of ["discover", "direction", "map", "build", "build-small", "review", "fix", "feature-change", "designer-check", "handoff", "question", "route", "first-touch", "enable"]) {
    assert.ok(names.includes(mode), `reading-list.md has a list named ${mode}`);
  }
});

// ---------- As a process ----------

test("as a process: an unknown list prints nothing to standard output and exits with 1", () => {
  const out = spawnSync(process.execPath, [SCRIPT, "polish"], { encoding: "utf8" });
  assert.equal(out.status, 1);
  assert.equal(out.stdout, "");
  assert.match(out.stderr, /The lists are: Every Mode, discover, direction, map, build/);
  assert.equal(spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" }).status, 1);
});

test("as a process: run through a symbolic link (macOS /tmp), it still prints, and it writes nothing", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "reading-link-"));
  try {
    const linked = path.join(folder, "skill");
    fs.symlinkSync(path.join(path.dirname(SCRIPT), ".."), linked);
    const out = spawnSync(process.execPath, [path.join(linked, "scripts", "reading-list.mjs"), "question"], { encoding: "utf8" });
    assert.equal(out.status, 0);
    assert.match(out.stdout, /^uiux-director reading list: question\n3 sections from 2 reference files/);
    assert.deepEqual(fs.readdirSync(folder), ["skill"]);
    assert.doesNotMatch(fs.readFileSync(SCRIPT, "utf8"), /writeFile|appendFile|mkdirSync|renameSync|rmSync|unlinkSync/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

// ---------- Other skills a list names ----------

const WITH_SKILL = LISTS.replace("Limit: 300 characters\nIncludes: Every Mode\n\n- rules.md › The Reply", "Limit: 300 characters\nIncludes: Every Mode\nSkill: `token-rules` — Read it when a token is missing.\n\n- rules.md › The Reply");

test("skill line: parsed with its condition, and a line without one is a problem", () => {
  assert.deepEqual(parseReadingList(WITH_SKILL)[1].skills, [{ name: "token-rules", when: "Read it when a token is missing." }]);
  assert.deepEqual(parseReadingList(LISTS)[1].skills, []);
  const [bad] = parseReadingList("## x\n\nLimit: 10 characters\nSkill: token-rules\n");
  assert.deepEqual(bad.skills, []);
  assert.deepEqual(bad.problems, ["not a skill and when it is read: token-rules"]);
});

test("skill line: printed before the cases, with the file when the skill is beside this one", () => {
  const skill = { ...skillOf(WITH_SKILL), locate: (name) => `/skills/${name}/SKILL.md` };
  const text = run(["build"], skill);
  assert.match(text, /^- token-rules: Read it when a token is missing\. File: "\/skills\/token-rules\/SKILL\.md"$/m);
  assert.ok(text.indexOf("OTHER SKILLS") < text.indexOf("Read more only when"));
  assert.match(run(["build"], { ...skill, locate: () => null }), /token-rules: .*not beside this skill/);
  assert.ok(!run(["fix"], skill).includes("OTHER SKILLS"));
});

test("skill line: the shipped lists call for governance and for the prototype skill where UI is made", () => {
  const shipped = loadSkill();
  const called = Object.fromEntries(shipped.lists.map((list) => [list.name, list.skills.map((other) => other.name).sort()]));
  const both = ["design-system-governance", "storybook-product-prototype"];
  assert.deepEqual(called.build, both);
  assert.deepEqual(called.fix, both);
  assert.deepEqual(called.review, ["design-system-governance"]);
  assert.deepEqual(called["feature-change"], ["storybook-product-prototype"]);
  assert.deepEqual(called.route, both);
  assert.deepEqual(called["build-small"], [], "a small visible edit reads neither");
  const build = shipped.lists.find((list) => list.name === "build").skills;
  assert.match(build.find((other) => other.name === "storybook-product-prototype").when, /in Storybook[\s\S]*UI Flow, the PRD, and the other documents[\s\S]*in the same request/);
  for (const list of shipped.lists) {
    for (const other of list.skills.filter((item) => item.name === "design-system-governance")) {
      const condition = list.name === "route" ? /^When the work goes to `design-system-extractor`, with or without Storybook/ : /^Only when the UI is developed in Storybook/;
      assert.match(other.when, condition, `${list.name} has its condition for governance`);
    }
  }
  for (const list of shipped.lists) for (const other of list.skills) assert.ok(shipped.locate(other.name), `${other.name} is beside this skill`);
});
