// Checks that the skill's own files agree with each other: the limits on SKILL.md, links,
// "file › Heading" references, the checklist IDs, the Resource Map, and the instruction block's
// version. Run with: node --test uiux-director/scripts/test_skill_consistency.test.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { checkSkillRegistry, DUE_TEXT, readRoute, readRoutingTable, readSkillRegistry, SKILL_SLOTS } from "./project-memory.mjs";
import { format, loadSkill, problems, sizes } from "./reading-list.mjs";

const SKILL_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(SKILL_DIR, relative), "utf8");
const list = (dir, pattern) =>
  fs
    .readdirSync(path.join(SKILL_DIR, dir))
    .filter((name) => pattern.test(name))
    .sort()
    .map((name) => `${dir}/${name}`);

const MARKDOWN = ["SKILL.md", "README.md", ...list("references", /\.md$/), ...list("assets", /\.md$/)];

// Limits the host and the maintainers set on SKILL.md.
const MAX_LINES = 230;
// The maintainers' own guard: the file is read in full on every request, so it does not grow past the
// size it had before project memory, roles, and routing were added. Move text to a reference instead.
const MAX_CHARACTERS = 44500;
const MAX_DESCRIPTION = 1024;
const REQUIRED_IN_DESCRIPTION = ["without being named", "product managers, designers, and engineers", "設計方向", "UX 健檢", "TA", "使用者會迷路", "功能藏太深", "做畫面", "加頁面", "改 UI", "交接"];

// The full instruction block. When its text changes, raise the number on its
// "uiux-director:block <n>" line and update both values here: projects are brought up to date
// by comparing that number, so a changed text under an old number never reaches them.
const BLOCK = { version: 3, sha256: "829c829a3e2a09731504e551bf2d05d5631755faafd94c4e795059f39bdff618" };

// Documents the skill writes into a target project, and the template that gives their headings.
const PRODUCT_DOCUMENTS = {
  "PRODUCT_BRIEF.md": "assets/PRODUCT_BRIEF.template.md",
  "DESIGN_DIRECTION.md": "assets/DESIGN_DIRECTION.template.md",
  "DESIGN_CONVENTIONS.md": "assets/DESIGN_CONVENTIONS.template.md",
  "EXPERIENCE_MAP.md": "assets/EXPERIENCE_MAP.template.md",
  "DECISION_LOG.md": "assets/DECISION_LOG.template.md",
  "PERSONAS.md": "assets/PERSONAS.template.md",
  "COMPONENT_GUIDE.md": "assets/COMPONENT_GUIDE.template.md",
  "SKILLS.md": "assets/SKILLS.template.md",
};

// Prose only: fenced code is example text, not a reference.
function prose(text) {
  return text.replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, "");
}

// The lines at the top of DECISION_LOG.md that other files point to the same way as a heading.
const LOG_HEADER_LINES = ["Document Language", "Designer", "Spec rules", "Instruction block"];

// Every heading of a file, including those of a document shown inside a code fence (the review
// report's structure). A heading "Density Profile: Breathing Room" also answers to the part
// before its colon.
function headings(relative) {
  const names = read(relative)
    .split("\n")
    .filter((line) => /^#{1,6}\s+\S/.test(line))
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, "")
        .replace(/\s*[（(][^（()）]*[)）]\s*$/, "")
        .trim(),
    );
  const short = names.filter((name) => name.includes(": ")).map((name) => name.split(": ")[0]);
  return [...names, ...short, ...(relative.endsWith("DECISION_LOG.template.md") ? LOG_HEADER_LINES : [])];
}

// True when `text` starts with one of the headings, followed by something that ends a name.
function startsWithHeading(text, names) {
  return names.some((name) => text.startsWith(name) && !/^[A-Za-z0-9]/.test(text.slice(name.length)));
}

test("SKILL.md stays within its limits", () => {
  const text = read("SKILL.md");
  const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
  assert.ok(lines <= MAX_LINES, `SKILL.md has ${lines} lines; the limit is ${MAX_LINES}`);
  const characters = Array.from(text).length;
  assert.ok(characters <= MAX_CHARACTERS, `SKILL.md has ${characters} characters; the limit is ${MAX_CHARACTERS}`);
  const description = text.match(/^description: "(.*)"$/m);
  assert.ok(description, "the frontmatter holds a one-line description in double quotes");
  const length = Array.from(description[1]).length;
  assert.ok(length <= MAX_DESCRIPTION, `the description has ${length} characters; the limit is ${MAX_DESCRIPTION}`);
  for (const word of REQUIRED_IN_DESCRIPTION) assert.ok(description[1].includes(word), `the description keeps "${word}"`);
  assert.match(text, /^name: uiux-director$/m);
});

test("every relative link points to a file that exists", () => {
  const broken = [];
  let checked = 0;
  for (const file of MARKDOWN) {
    for (const match of prose(read(file)).matchAll(/\[[^\]\n]*\]\(([^)\s]+)\)/g)) {
      const target = match[1].split("#")[0];
      if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || /[<>]/.test(target)) continue;
      checked++;
      if (!fs.existsSync(path.resolve(SKILL_DIR, path.dirname(file), target))) broken.push(`${file}: ${match[0]}`);
    }
  }
  assert.deepEqual(broken, []);
  assert.ok(checked > 150, `only ${checked} links were found; the scan is probably broken`);
});

test("every \"file › Heading\" reference names a heading that exists", () => {
  const skillFiles = new Map([["SKILL.md", "SKILL.md"], ...list("references", /\.md$/).map((file) => [path.basename(file), file])]);
  const missing = [];
  let checked = 0;
  for (const file of MARKDOWN) {
    const text = prose(read(file));
    // [name.md](path) › Heading, or a bare name.md › Heading, with or without backticks.
    const pattern = /(?:\[`?([\w.-]+\.md)`?\]\(([^)\s]+)\)|`?((?:[\w-]+\/)*[\w.-]+\.md)`?) › ([^\n]{1,90})/g;
    for (const match of text.matchAll(pattern)) {
      const name = path.basename(match[1] ?? match[3]);
      let target = null;
      if (match[2]) target = path.relative(SKILL_DIR, path.resolve(SKILL_DIR, path.dirname(file), match[2].split("#")[0]));
      else if (skillFiles.has(name)) target = skillFiles.get(name);
      else if (PRODUCT_DOCUMENTS[name]) target = PRODUCT_DOCUMENTS[name];
      if (!target || !fs.existsSync(path.join(SKILL_DIR, target)) || !target.endsWith(".md")) continue;
      checked++;
      if (!startsWithHeading(match[4], headings(target))) missing.push(`${file}: ${name} › ${match[4].slice(0, 50)}`);
    }
  }
  assert.deepEqual(missing, []);
  assert.ok(checked > 100, `only ${checked} references were found; the scan is probably broken`);
});

test("the checklist IDs are each defined once and are not renumbered", () => {
  const rows = (file, prefix) => [...read(file).matchAll(new RegExp(`^\\| (${prefix}\\d+) \\|`, "gm"))].map((match) => match[1]);
  const expected = (prefix, count) => Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`);
  assert.deepEqual(rows("references/visual-craft.md", "V"), expected("V", 15));
  assert.deepEqual(rows("references/motion-design.md", "MO"), expected("MO", 10));
  assert.deepEqual(rows("references/color-system.md", "C"), expected("C", 9));
  assert.deepEqual(rows("references/component-library.md", "CL"), expected("CL", 3));
});

// The decision board shows patterns seen on design platforms. It draws them again as wireframes and
// links to the pages; it never carries a picture or a file from elsewhere.
test("the decision board template draws its sketches and loads nothing from outside the file", () => {
  const html = read("assets/decision-board.template.html");
  const body = html.replace(/<!--[\s\S]*?-->/g, "");
  for (const pattern of [/<img\b/i, /<picture\b/i, /<svg[^>]*\bhref=/i, /<image\b/i, /url\(/i, /<link\b/i, /<script\b/i, /@import/i, /\bsrc=/i]) {
    assert.ok(!pattern.test(body), `the board holds no ${pattern}`);
  }
  for (const part of ['class="answer"', "option--pick", 'class="sketch"', "sk-hl", 'class="choose"', "needs-eng", "tag--kind", "tag--open"]) {
    assert.ok(body.includes(part), `the board has ${part}`);
  }
  for (const href of body.matchAll(/href="([^"]+)"/g)) assert.match(href[1], /^https:\/\/example\.com\//, "sample links are placeholders, not real product pages");
  const rules = read("references/inspiration-research.md");
  assert.match(rules, /Never copy what was seen into the project or onto the board/);
  assert.match(rules, /Never sign in for the person, never type a password/);
});

// The status script reads the guide's fingerprint line; the template has to write it the same way.
test("the component guide template holds its sections and the fingerprint line the status script reads", () => {
  const guide = read("assets/COMPONENT_GUIDE.template.md");
  for (const name of ["Components", "Recipes", "Gaps", "Removed", "Retired Recipes"]) assert.ok(headings("assets/COMPONENT_GUIDE.template.md").includes(name), `the guide has ${name}`);
  assert.match(guide, /^Library: .+$/m);
  assert.match(guide, /^Library fingerprint: .+$/m);
  assert.match(guide, /^Scanned: .+$/m);
  assert.ok(guide.includes("## Recipes\n\n| ID | Builds | Level | Made of | Rules | Example | Source | Confirmation | Since |\n"), "the Recipes table");
  const script = fs.readFileSync(path.join(SKILL_DIR, "scripts", "project-memory.mjs"), "utf8");
  assert.ok(script.includes("^Library fingerprint:"), "project-memory.mjs reads the same line");
  for (const level of ["component", "composite", "module", "screen", "feature"]) assert.match(read("references/component-library.md"), new RegExp(`\\| \`${level}\` \\|`), `the levels table names ${level}`);
});

test("the Resource Map lists every reference file and every script", () => {
  const skill = read("SKILL.md");
  const map = skill.slice(skill.indexOf("## Resource Map"));
  for (const file of list("references", /\.md$/)) assert.ok(map.includes(`(${file})`), `the Resource Map links ${file}`);
  for (const file of list("scripts", /\.mjs$/).filter((name) => !/test/.test(name))) assert.ok(skill.includes(`(${file})`), `SKILL.md links ${file}`);
  for (const template of Object.keys(PRODUCT_DOCUMENTS)) assert.ok(map.includes(`\`${template}\``), `the Resource Map names the template for ${template}`);
});

// The routing table's sections, and the skill names that start the rows of one.
function routingTable() {
  const text = read("references/skill-routing.md");
  const section = (name, next) => text.slice(text.indexOf(`\n## ${name}\n`), text.indexOf(`\n## ${next}\n`));
  const named = (part) => [...part.matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((match) => match[1]);
  return { text, section, named };
}

// The routing table has to name every skill of the repository, so a new skill cannot be left out
// without someone deciding where it belongs. A skill is named by the `name:` in its SKILL.md, which
// is not always its folder. A folder git ignores is not part of the published repository and is
// left out. An installed copy has no repository around it.
test("the routing table names every skill in the repository", (t) => {
  const repository = path.join(SKILL_DIR, "..");
  if (!fs.existsSync(path.join(repository, ".git"))) {
    t.skip("not inside a checkout of the skills repository");
    return;
  }
  const ignored = (folder) => {
    try {
      execFileSync("git", ["check-ignore", "-q", folder], { cwd: repository, stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  };
  const skillName = (folder) => {
    const match = fs.readFileSync(path.join(repository, folder, "SKILL.md"), "utf8").match(/^name:\s*(\S+)\s*$/m);
    assert.ok(match, `${folder}/SKILL.md has a name`);
    return match[1];
  };
  const names = fs
    .readdirSync(repository, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(repository, entry.name, "SKILL.md")) && !ignored(entry.name))
    .map((entry) => skillName(entry.name))
    .filter((name) => name !== "uiux-director")
    .sort();
  assert.ok(names.length >= 20, `only ${names.length} skills were found; the scan is probably broken`);

  const { text, section, named } = routingTable();
  for (const heading of ["Companions", "On Demand", "Not Routed", "Using A Routed Skill", "Installing On Demand"]) {
    assert.ok(text.includes(`\n## ${heading}\n`), `skill-routing.md has the ${heading} section`);
  }
  const inRepository = [
    ...named(section("Companions", "On Demand")),
    ...named(section("On Demand", "Not Routed")),
    ...named(section("Not Routed", "Using A Routed Skill")),
  ].sort();
  assert.deepEqual(inRepository, names, "each skill is named once under Companions, On Demand, or Not Routed, and each name there is a skill of the repository");
});

// The companions SKILL.md lists are the ones the routing table and companion-skills.md name.
test("SKILL.md, the routing table, and companion-skills.md name the same three companions", () => {
  const { section, named } = routingTable();
  const companions = named(section("Companions", "On Demand")).sort();
  assert.deepEqual(companions, ["anti-ai-style", "design-system-governance", "storybook-product-prototype"]);
  const skill = read("SKILL.md");
  const table = skill.slice(skill.indexOf("## Companion Skills"), skill.indexOf("## Stops"));
  assert.deepEqual([...table.matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((match) => match[1]).sort(), companions);
  const intro = read("references/companion-skills.md").split("\n\n")[1];
  for (const name of companions) assert.ok(intro.includes(`\`${name}\``), `companion-skills.md names ${name}`);
});

// The requests the specification gives as examples each name a skill that takes them. This runs in an
// installed copy too: a row that was renamed or moved to another section would leave an example pointing nowhere.
test("the skills the routing examples name are routed", () => {
  const { section, named } = routingTable();
  const routed = [...named(section("Companions", "On Demand")), ...named(section("On Demand", "Not Routed"))];
  const examples = [
    "design-system-extractor",
    "design-system-to-storybook",
    "figma-m3-variables",
    "storybook-product-prototype",
    "frontend-product-implementation",
    "native-app-implementation",
    "api-data-integration",
    "ui-visual-parity",
    "executive-proposal",
    "storybook-code-layer",
  ];
  for (const name of examples) assert.ok(routed.includes(name), `${name} is under Companions or On Demand`);
});

// What each mode reads is listed in references/reading-list.md. The list has to name sections that
// exist, stay within the limit it states for each mode, and give every section of every reference
// a place, so that a rule added later is read by the mode that needs it and by no other.
test("the reading list names real sections, keeps each list within its limit, and places every section", () => {
  const skill = loadSkill(SKILL_DIR);
  assert.deepEqual(problems(skill), []);
  const rows = sizes(skill);
  assert.ok(rows.length >= 14, `only ${rows.length} lists were found`);
  for (const row of rows) assert.ok(row.limit !== null && row.characters <= row.limit, `${row.list}: ${row.characters} characters, limit ${row.limit}`);
  const build = rows.find((row) => row.list === "build");
  assert.ok(build.limit <= 90000, "the build list is limited to 90,000 characters");
  assert.ok(rows.find((row) => row.list === "build-small").limit <= 55000, "the build-small list is limited to 55,000 characters");
  assert.ok(build.characters < build.wholeFiles / 1.5, "the build list is well under the files it draws from");
});

test("SKILL.md tells a session to load references through the reading list, and names its two extra discover lists", () => {
  const skill = read("SKILL.md");
  assert.match(skill, /scripts\/reading-list\.mjs <mode>/);
  assert.match(skill, /reading list `direction`/);
  assert.match(skill, /reading list `map`/);
  assert.match(skill, /A later mode in the session adds `--after/);
});

// Which list a request reads depends on this definition, so there is one.
test("a small visible edit is defined in build-rules.md, in short in SKILL.md, and nowhere else", () => {
  const rule = read("references/build-rules.md").split("\n").find((line) => line.startsWith("- **A small visible edit**")) ?? "";
  for (const part of [/on one screen/, /only wording, one size, one spacing, or one color to another existing token/, /no new token/, /no other value for a token/, /no new component/, /no new or changed motion/, /`build-small`/]) assert.match(rule, part);
  const bullet = read("SKILL.md").split("\n").find((line) => line.startsWith("- **Load the references through the reading list.**")) ?? "";
  assert.match(bullet, /`build-small`/);
  for (const part of [/wording/, /size/, /spacing/, /existing token/, /one screen/, /unsure, `build`/]) assert.match(bullet, part);
  for (const file of list("references", /\.md$/)) {
    assert.doesNotMatch(read(file), /small visible edit \((?:copy|wording)/i, `${file} points to build-rules.md instead of saying it again`);
  }
  assert.match(read("references/proactive-use.md"), /small visible edit[^|]*build-rules\.md\) › The Reply/i);
});

test("a host that cannot run the script is told to read the sections the list names", () => {
  assert.match(read("SKILL.md"), /Without Node, read the sections the list names\./);
  assert.match(read("references/reading-list.md"), /\*\*When the host cannot run the script,\*\* read the sections this file names for Every Mode and for the list/);
});

// The script prints what each due item asks for. A host without Node cannot see that output, so the
// same items stand in a table that only such a host reads.
test("the section for a host without Node lists every due item the script can print, and no mode reads it unasked", () => {
  const memory = read("references/project-memory.md");
  const start = memory.indexOf("\n## The Status Check Without Node\n");
  assert.ok(start > 0, "project-memory.md has The Status Check Without Node");
  const section = memory.slice(start, memory.indexOf("\n## ", start + 5));
  const rows = [...section.matchAll(/^\| `([a-z-]+)(?::<Section>)?` \|/gm)].map((match) => match[1]).filter((name) => name !== "due");
  assert.deepEqual(rows.sort(), Object.keys(DUE_TEXT).sort());
  assert.match(section, /To move rows by hand/);

  const check = memory.slice(memory.indexOf("\n## The Status Check\n"), start);
  assert.ok(!/^\| `rotate` \|/m.test(check), "The Status Check leaves the items to the script");
  const skill = loadSkill(SKILL_DIR);
  for (const mode of ["build", "review", "fix", "feature-change", "discover", "handoff"]) {
    const text = format(skill, mode, [], "reading-list.mjs");
    assert.ok(!text.includes("===== project-memory.md › The Status Check Without Node ====="), `${mode} does not print it`);
    assert.match(text, /^- .*cannot run Node.*--section "project-memory\.md › The Status Check Without Node"/m, `${mode} names it as a case`);
  }
});

// A slot is a promise that a step of SKILL.md looks at the project's own skills there. The names stand
// in the script, in the reference, and in the template; the step each one names has to exist.
test("the slots of skill-registry.md are the script's, and each names a step SKILL.md has", () => {
  const registry = read("references/skill-registry.md");
  const table = registry.slice(registry.indexOf("\n## Slots\n"), registry.indexOf("\n## Using Registered Skills\n"));
  const rows = [...table.matchAll(/^\| `([a-z.-]+)` \| ([^|]+) \|/gm)].map((match) => [match[1], match[2].trim()]);
  assert.deepEqual(rows.map(([slot]) => slot), SKILL_SLOTS);

  const skill = read("SKILL.md");
  for (const [slot, step] of rows) {
    if (slot === "on-request") continue;
    const [mode, name] = step.split(" › ");
    const start = skill.indexOf(`\n## ${mode}\n`);
    assert.ok(start > 0, `${slot}: SKILL.md has ${mode}`);
    const section = skill.slice(start, skill.indexOf("\n## ", start + 5));
    if (name) assert.match(section, new RegExp(`^\\d\\. \\*\\*${name}\\.?\\*\\*`, "m"), `${slot}: ${mode} has the step ${name}`);
  }
  const template = read("assets/SKILLS.template.md");
  assert.match(template, new RegExp(`Slots: ${SKILL_SLOTS.join(", ").replace(/[.]/g, "\\.")}\\.`), "the template lists the same slots");
});

test("the registry template holds no entry, and the example in its comment is a valid one", () => {
  const template = read("assets/SKILLS.template.md");
  assert.deepEqual(readSkillRegistry(template), []);
  const example = readSkillRegistry(`# Skills\n\n${template.slice(template.indexOf("## dataviz"), template.lastIndexOf("-->"))}`);
  assert.deepEqual(example.map((entry) => entry.name), ["dataviz", "brand-guard", "storybook-product-prototype"]);
  assert.deepEqual(checkSkillRegistry(example, readRoutingTable()), []);
});

// The codes the script prints mean nothing to a reader unless the reference explains each of them.
test("skill-registry.md explains every problem the script can report", () => {
  const registry = read("references/skill-registry.md");
  const table = registry.slice(registry.indexOf("| Problem | Means |"), registry.indexOf("\n## Slots\n"));
  const explained = [...table.matchAll(/`([a-z]+(?:-[a-z]+)*)`/g)].map((match) => match[1]);
  const script = fs.readFileSync(path.join(SKILL_DIR, "scripts", "project-memory.mjs"), "utf8");
  const reported = [...script.matchAll(/found\.push\("([a-z-]+)"\)/g)].map((match) => match[1]);
  assert.equal(new Set(reported).size, 12);
  for (const code of reported) assert.ok(explained.includes(code), `${code} is explained`);
});

test("SKILL.md points to the project's own skills, and the rules for them are read only when there are some", () => {
  const skill = read("SKILL.md");
  assert.match(skill, /^\| `SKILLS\.md` \|/m, "the document table lists it");
  assert.match(skill, /^4\. .*companion.*registered/m, "Authority ranks it with the companions");
  const companions = skill.slice(skill.indexOf("\n## Companion Skills\n"), skill.indexOf("\n## Stops\n"));
  assert.match(companions, /`product-design\/SKILLS\.md`/);
  assert.match(companions, /skill-registry\.md\) › Registering A Skill/);
  assert.match(companions, /install/i);
  const loaded = loadSkill(SKILL_DIR);
  for (const mode of ["discover", "build", "build-small", "review", "fix", "feature-change"]) {
    const text = format(loaded, mode, [], "reading-list.mjs");
    assert.ok(!text.includes("===== skill-registry.md"), `${mode} prints none of it unasked`);
    for (const section of ["Using Registered Skills", "Registering A Skill", "Offering To Register"]) assert.match(text, new RegExp(`^- .*--section "skill-registry\\.md › ${section}"`, "m"), `${mode}: ${section} is a case`);
  }
});

test("the offer to register an installed skill is the last row, and small edits get none", () => {
  const offers = read("references/proactive-use.md");
  const rows = [...offers.matchAll(/^\| (\d+) \| ([^|]+) \|/gm)].map((match) => [Number(match[1]), match[2].trim()]);
  assert.deepEqual(rows.at(-1), [10, "Installed skill not registered"]);
  assert.match(offers, /gets none of rows 2 to 10/);
  assert.match(read("assets/DECISION_LOG.template.md"), /\| skills>/, "the log's Mode cell offers skills");
});

test("a handoff reads the latest review and the latest designer check, and not the earlier handoff pages", () => {
  const memory = read("references/project-memory.md");
  const row = (name) => memory.split("\n").find((line) => line.startsWith(`| \`${name}`)) ?? "";
  assert.match(row("reviews/"), /`handoff`/);
  assert.match(row("designer-checks/"), /`handoff`/);
  assert.ok(!/`handoff`/.test(row("handoffs/")), "handoffs/ pages are read only when someone asks what was handed over");
  const reads = read("references/roles.md").split("\n").find((line) => line.startsWith("- **Read** the five core documents")) ?? "";
  assert.match(reads, /the latest report in `reviews\/`/);
  assert.match(reads, /the latest page in `designer-checks\/`/);
});

// `story` decides nothing and appends no log entry, so the log template does not offer it.
test("the mode table holds the eight modes, and the log template offers each one that writes an entry", () => {
  const skill = read("SKILL.md");
  const table = skill.slice(skill.indexOf("| Mode | For | Output |"), skill.indexOf("When no mode is named"));
  const modes = [...table.matchAll(/^\| `([a-z-]+)` \|/gm)].map((match) => match[1]);
  assert.deepEqual(modes, ["discover", "build", "review", "fix", "feature-change", "designer-check", "handoff", "story"]);
  const template = read("assets/DECISION_LOG.template.md");
  const modeCell = template.split("\n").find((line) => line.includes("<discover \\|"));
  for (const mode of modes.filter((name) => name !== "story")) assert.ok(modeCell.includes(mode), `the log template's Mode cell offers ${mode}`);
  assert.ok(!modeCell.includes("story"), "the log template's Mode cell does not offer story");
  assert.match(read("references/story.md"), /appends no `DECISION_LOG\.md` entry/);
  for (const list of ["build", "review", "fix", "feature-change", "designer-check", "handoff", "story"]) {
    assert.match(read("references/reading-list.md"), new RegExp(`^## ${list}$`, "m"), `the reading list has a list for ${list}`);
  }
});

// A story is told from the history and the log: its list holds how to make one, and leaves what
// a mode that changes screens needs to the cases.
test("the story list prints how to make a story, and not the rules for building a screen", () => {
  const text = format(loadSkill(SKILL_DIR), "story", [], "reading-list.mjs");
  const printed = [...text.matchAll(/^===== (.+) =====$/gm)].map((found) => found[1]);
  for (const section of ["story.md › Making A Story", "screen-history.md › Reading The History"]) assert.ok(printed.includes(section), `${section} is printed`);
  for (const section of ["build-rules.md › The Reply", "visual-craft.md › The Craft Checklist", "story.md › Without Snapshots", "story.md › The Video"]) assert.ok(!printed.includes(section), `${section} is not printed`);
  for (const section of ["story.md › Without Snapshots", "story.md › The Video"]) assert.match(text, new RegExp(`^- .*--section "${section}"`, "m"), `${section} is a case to read when it applies`);
});

test("the templates hold the sections the status script reads", () => {
  const log = headings("assets/DECISION_LOG.template.md");
  for (const name of ["Team", "Entries", "Open Questions", "Resolved Questions"]) assert.ok(log.includes(name), `DECISION_LOG has ${name}`);
  assert.ok(read("assets/DECISION_LOG.template.md").includes("## Team\n\n| Who | Role | Decides | Since | Until |\n"), "DECISION_LOG has the Team table");
  const handoff = headings("assets/HANDOFF.template.md");
  for (const name of ["The Product", "The Direction", "Who Decides What", "Waiting For You", "What Is Settled", "Recent Changes", "For Your Role", "Where To Look", "Working With The Director"]) {
    assert.ok(handoff.includes(name), `the handoff page has ${name}`);
  }
  const conventions = read("assets/DESIGN_CONVENTIONS.template.md");
  for (const name of ["Layout", "Wording", "Color Use", "Type Use", "Components And Patterns", "States And Feedback"]) {
    assert.ok(
      conventions.includes(`## ${name}\n\n| ID | Convention | Example | Exceptions | Source | Confirmation | Since |\n`),
      `DESIGN_CONVENTIONS has the ${name} table`,
    );
  }
  assert.ok(conventions.includes("## Retired\n\n| ID | Convention | Retired | Reason |\n"));
  for (const prefix of ["LAY-", "WORD-", "COL-", "TYPE-", "COMP-", "STATE-"]) assert.ok(conventions.includes(prefix), `the template explains ${prefix}`);
});

test("the instruction block's version goes up whenever its text changes", () => {
  const text = read("assets/agent-pointer.snippet.md").trimEnd();
  const lines = text.split("\n");
  assert.equal(lines[0], "<!-- uiux-director:START -->");
  assert.equal(lines[1], `<!-- uiux-director:block ${BLOCK.version} -->`);
  assert.equal(lines[lines.length - 1], "<!-- uiux-director:END -->");
  const sha256 = crypto.createHash("sha256").update(text).digest("hex");
  assert.equal(
    sha256,
    BLOCK.sha256,
    "The block's text changed. Raise the number on its uiux-director:block line, then set BLOCK.version and BLOCK.sha256 in this test to the new values.",
  );
  assert.ok(text.includes("`DESIGN_CONVENTIONS.md`"), "the block lists the conventions document");
  assert.ok(text.includes("Team section") && text.includes("`handoff`"), "the block says who decides what and how to hand over");
  const setup = read("assets/agent-pointer.setup.snippet.md");
  assert.match(setup, /^Status:/m, "the setup block is told apart by its Status line");
  assert.ok(!/uiux-director:block/.test(setup), "the setup block carries no version");
});

test("every skill the status check can offer is a station of skill-routing.md › The Route, with its moment", () => {
  const text = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "references", "skill-routing.md"), "utf8");
  const route = text.slice(text.indexOf("## The Route"), text.indexOf("## Companions"));
  const [stations, moments] = route.split("### Offering The Next Station");
  const screens = ["src/a.tsx", "src/b.tsx", "src/c.tsx"];
  const offered = new Set(
    [
      readRoute(screens, "none"),
      readRoute([...screens, "design-system/TOKEN_ARCHITECTURE.md"], "none"),
      readRoute(screens, "storybook"),
      readRoute([...screens, "docs/PRODUCTION_HANDOFF.md"], "storybook"),
      readRoute(["A.swift", "B.swift", "C.swift", "Package.swift", "docs/PRODUCTION_HANDOFF.md"], "storybook"),
    ].map((result) => result.next.skill),
  );
  assert.equal(offered.size, 5);
  for (const skill of offered) {
    assert.ok(stations.includes(`\`${skill}\``), `The Route's stations name ${skill}`);
    assert.ok(moments.includes(`\`${skill}\``), `Offering The Next Station gives ${skill} a moment`);
  }
  assert.match(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "references", "proactive-use.md"), "utf8"), /^\| 4 \| Next station on the skill route \|/m, "Offers row 4 is the route offer that The Route points to");
});
