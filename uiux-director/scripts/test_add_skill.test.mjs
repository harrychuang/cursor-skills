// Run with: node --test uiux-director/scripts/test_add_skill.test.mjs
// No network: the skills are taken from a small repository made here.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { addSkills, FOLDERS, installedAt, manualCommand, NEEDS, report, REPOSITORY, targetFolder, userSkillsFolders, withNeeds } from "./add-skill.mjs";
import { readRoutingTable } from "./project-memory.mjs";

const SCRIPT = fileURLToPath(new URL("./add-skill.mjs", import.meta.url));
const REPO = path.resolve(path.dirname(SCRIPT), "../..");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "test-add-skill-"));
after(() => fs.rmSync(temporary, { recursive: true, force: true }));

const place = (name) => fs.mkdtempSync(path.join(temporary, `${name}-`));
function skill(folder, name = path.basename(folder), extra = {}) {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "SKILL.md"), `---\nname: ${name}\ndescription: x\n---\n`);
  for (const [file, text] of Object.entries(extra)) fs.writeFileSync(path.join(folder, file), text);
}
const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd, stdio: "ignore" });

const repository = place("repository");
skill(path.join(repository, "design-system-extractor"), undefined, { "extra.txt": "from the repository" });
skill(path.join(repository, "design-system-governance"));
skill(path.join(repository, "ds-to-storybook"), "design-system-to-storybook");
skill(path.join(repository, "executive-proposal"), "something-else");
git(repository, "init", "-q");
git(repository, "add", "-A");
git(repository, "commit", "-qm", "skills");
const source = pathToFileURL(repository).href;
const states = (result) => Object.fromEntries(result.rows.map((row) => [row.name, row.state]));

test("a missing skill is added with what it needs, and the output names the files to read", () => {
  const target = path.join(place("home"), "skills");
  const result = addSkills(["design-system-extractor"], { target, source });
  assert.deepEqual(states(result), { "design-system-extractor": "added", "design-system-governance": "added" });
  assert.deepEqual(fs.readdirSync(target).sort(), ["design-system-extractor", "design-system-governance"], "no partial folder and no other skill is left");
  const text = report(result, target);
  assert.match(text, new RegExp(`^added: design-system-extractor, read ${path.join(target, "design-system-extractor", "SKILL.md")}$`, "m"));
  assert.match(text, new RegExp(`^source: ${REPOSITORY.replaceAll(".", "\\.")} at [0-9a-f]+$`, "m"));
});

test("a skill whose folder has another name is added under its own name", () => {
  const target = place("skills");
  addSkills(["design-system-to-storybook"], { target, source });
  assert.ok(fs.existsSync(path.join(target, "design-system-to-storybook", "SKILL.md")));
  assert.ok(!fs.existsSync(path.join(target, "ds-to-storybook")));
});

test("an installed skill is never touched, and nothing is downloaded when nothing is missing", () => {
  const target = place("skills");
  skill(path.join(target, "design-system-extractor"), undefined, { "extra.txt": "mine" });
  skill(path.join(target, "design-system-governance"));
  const result = addSkills(["design-system-extractor"], { target, source: "file:///nowhere" });
  assert.deepEqual(states(result), { "design-system-extractor": "present", "design-system-governance": "present" });
  assert.equal(fs.readFileSync(path.join(target, "design-system-extractor", "extra.txt"), "utf8"), "mine");
});

test("a skill beside this one counts as present, under its own name or its folder's", () => {
  const beside = place("clone");
  skill(path.join(beside, "ds-to-storybook"), "design-system-to-storybook");
  assert.equal(installedAt("design-system-to-storybook", [beside]), path.join(beside, "ds-to-storybook", "SKILL.md"));
  assert.equal(installedAt("design-system-extractor", [beside]), null);
});

test("a folder without a SKILL.md is reported and left alone, and the others are still added", () => {
  const target = place("skills");
  fs.mkdirSync(path.join(target, "design-system-extractor"));
  fs.writeFileSync(path.join(target, "design-system-extractor", "notes.txt"), "mine");
  const result = addSkills(["design-system-extractor"], { target, source });
  assert.deepEqual(states(result), { "design-system-extractor": "failed", "design-system-governance": "added" });
  assert.deepEqual(fs.readdirSync(path.join(target, "design-system-extractor")), ["notes.txt"]);
});

test("a folder that holds another skill, and one the repository lacks, are not added", () => {
  const target = place("skills");
  const result = addSkills(["executive-proposal", "storybook-tools"], { target, source });
  assert.deepEqual(states(result), { "executive-proposal": "failed", "storybook-tools": "failed" });
  assert.match(result.rows[0].reason, /is named something-else/);
  assert.deepEqual(fs.readdirSync(target), []);
});

test("a download that fails says why and gives the command, and leaves nothing behind", () => {
  const target = place("skills");
  const result = addSkills(["design-system-to-storybook"], { target, source: pathToFileURL(path.join(temporary, "no-repository")).href });
  assert.ok(result.rows.every((row) => row.state === "failed" && row.reason));
  assert.deepEqual(fs.readdirSync(target), []);
  const text = report(result, target);
  assert.match(text, /^command for the person: git clone --depth 1 https:\/\/github\.com\/harrychuang\/cursor-skills\.git && mkdir -p /m);
  assert.ok(text.includes(`cp -R cursor-skills/ds-to-storybook ${path.join(target, "design-system-to-storybook")}`));
  assert.doesNotMatch(text, /^source:/m);
});

test("a name the routing table does not list is refused before anything is downloaded", () => {
  const target = place("skills");
  assert.throws(() => addSkills(["design-system-extractor", "dataviz"], { target, source }), /lists: dataviz$/);
  assert.throws(() => addSkills(["../evil"], { target, source }), /lists: \.\.\/evil$/);
  assert.deepEqual(fs.readdirSync(target), []);
});

test("a new skill goes to the user folder of the host this copy is installed for, never into a project", () => {
  const options = { home: "/home/ann", env: {} };
  for (const host of [".claude", ".cursor", ".agents", ".codex"]) {
    const user = `/home/ann/${host}/skills`;
    assert.equal(targetFolder(user, options), user);
    assert.equal(targetFolder(`/work/shop/${host}/skills`, options), user);
  }
  assert.equal(targetFolder("/home/ann/.claude/plugins/cache/some-plugin/skills", options), null);
  assert.equal(targetFolder("/work/cursor-skills", options), null);
  assert.equal(userSkillsFolders({ home: "/home/ann", env: { CLAUDE_CONFIG_DIR: "/etc/claude" } })[".claude"], "/etc/claude/skills");
});

test("the command line refuses a project folder, an unknown option, and no name", () => {
  const home = place("home");
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: "" } });
  const project = run("anti-ai-style", "--to", path.join(home, "shop", ".claude", "skills"));
  assert.equal(project.status, 2);
  assert.match(project.stderr, /is not a user skills folder; pass --to with one of: /);
  for (const args of [[], ["--force", "anti-ai-style"], ["anti-ai-style", "--to"]]) assert.equal(run(...args).status, 2, args.join(" "));
  assert.deepEqual(fs.readdirSync(home), []);
});

test("the command for the person quotes a folder with a space", () => {
  assert.match(manualCommand(["anti-ai-style"], "/Users/Ann Lee/.claude/skills"), /cp -R cursor-skills\/anti-ai-style '\/Users\/Ann Lee\/\.claude\/skills\/anti-ai-style'$/);
});

test("needs are followed through, each skill once", () => {
  assert.deepEqual(withNeeds(["native-app-implementation", "design-system-governance"]), ["native-app-implementation", "design-system-governance", "frontend-product-implementation"]);
});

// The names and folders in the script are the repository's. An installed copy has no repository around it.
test("every skill the script knows is routed, and its folder in the repository holds it", (t) => {
  const { routedSkills } = readRoutingTable();
  for (const name of [...Object.keys(NEEDS), ...Object.values(NEEDS).flat(), ...Object.keys(FOLDERS)]) assert.ok(routedSkills.includes(name), `${name} is routed`);
  if (!fs.existsSync(path.join(REPO, ".git"))) return t.skip("not inside a checkout of the skills repository");
  for (const name of routedSkills) {
    const file = path.join(REPO, FOLDERS[name] ?? name, "SKILL.md");
    assert.ok(fs.existsSync(file), `${name} is in ${FOLDERS[name] ?? name}/`);
    assert.match(fs.readFileSync(file, "utf8"), new RegExp(`^name:\\s*${name}\\s*$`, "m"));
  }
});
