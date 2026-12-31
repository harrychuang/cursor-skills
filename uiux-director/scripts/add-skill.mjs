#!/usr/bin/env node
// Adds a missing skill of this repository to the user's skills folder, so that a request it takes can
// go on at once. The rules are in references/companion-skills.md › Adding What Is Missing.
//
//   node add-skill.mjs <skill>... [--to <user skills folder>]
//
// What it never does, whatever the caller asks for:
//   - download from anywhere but REPOSITORY;
//   - add a name that references/skill-routing.md does not list;
//   - write into a project, or into a folder that is not a user skills folder of a known host;
//   - touch a skill that is already there.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readRoutingTable } from "./project-memory.mjs";

export const REPOSITORY = "https://github.com/harrychuang/cursor-skills.git";
// A skill whose folder in the repository does not have its name.
export const FOLDERS = { "design-system-to-storybook": "ds-to-storybook" };
// What a skill's own SKILL.md reads or hands work to every time it runs.
export const NEEDS = {
  "design-system-extractor": ["design-system-governance"],
  "design-system-to-storybook": ["design-system-governance"],
  "screenshot-to-storybook": ["design-system-governance"],
  "storybook-product-prototype": ["design-system-governance"],
  "frontend-product-implementation": ["design-system-governance"],
  "native-app-implementation": ["design-system-governance", "frontend-product-implementation"],
  "figma-componentize": ["figma-m3-variables"],
};
const HOSTS = [".claude", ".cursor", ".agents", ".codex"];
const TIMEOUT = 120_000;

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const folderOf = (name) => FOLDERS[name] ?? name;

// The user skills folder of each host. Claude Code's moves with CLAUDE_CONFIG_DIR.
export function userSkillsFolders({ home = os.homedir(), env = process.env } = {}) {
  return Object.fromEntries(HOSTS.map((host) => [host, path.join(host === ".claude" && env.CLAUDE_CONFIG_DIR ? env.CLAUDE_CONFIG_DIR : path.join(home, host), "skills")]));
}

// Where a missing skill goes: the user folder of the host this copy was installed for. A copy inside a
// project gives its host and nothing else, because a folder added there is something the team commits.
export function targetFolder(skillsFolder, options) {
  const folders = userSkillsFolders(options);
  const own = path.resolve(skillsFolder);
  const user = Object.values(folders).find((folder) => path.resolve(folder) === own);
  if (user) return user;
  return path.basename(own) === "skills" ? (folders[path.basename(path.dirname(own))] ?? null) : null;
}

export function withNeeds(names) {
  const all = [];
  const add = (name) => {
    if (all.includes(name)) return;
    all.push(name);
    for (const needed of NEEDS[name] ?? []) add(needed);
  };
  names.forEach(add);
  return all;
}

// A skill is there when a folder of its name holds a SKILL.md. In a clone used as the skills folder, the
// folder has the repository's name instead.
export function installedAt(name, folders) {
  for (const folder of folders) {
    for (const candidate of new Set([name, folderOf(name)])) {
      const file = path.join(folder, candidate, "SKILL.md");
      if (fs.existsSync(file)) return file;
    }
  }
  return null;
}

function exists(file) {
  try {
    fs.lstatSync(file);
    return true;
  } catch {
    return false;
  }
}

function git(args, cwd) {
  try {
    // No prompt for a password or a host key: a question nobody sees would hang the reply.
    return execFileSync("git", args, { cwd, encoding: "utf8", timeout: TIMEOUT, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
  } catch (error) {
    if (error.code === "ENOENT") throw new Error("git is not installed");
    if (error.code === "ETIMEDOUT") throw new Error(`git gave no answer in ${TIMEOUT / 1000} seconds`);
    const lines = String(error.stderr ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
    throw new Error(lines.find((line) => /^(fatal|error):/.test(line)) ?? lines[0] ?? error.message);
  }
}

function copySkill(name, checkout, target) {
  const source = path.join(checkout, folderOf(name));
  const file = path.join(source, "SKILL.md");
  if (!fs.existsSync(file)) throw new Error(`the repository has no ${folderOf(name)}/SKILL.md`);
  const said = fs.readFileSync(file, "utf8").match(/^name:\s*(\S+)\s*$/m)?.[1];
  if (said !== name) throw new Error(`${folderOf(name)}/SKILL.md is named ${said}`);
  const final = path.join(target, name);
  if (exists(final)) throw new Error(`${final} exists without a SKILL.md; it was not touched`);
  // Copied beside its place and then renamed, so that a copy that stops halfway is never taken for a skill.
  const partial = fs.mkdtempSync(path.join(target, `.${name}-`));
  try {
    fs.cpSync(source, partial, { recursive: true, verbatimSymlinks: true });
    fs.chmodSync(partial, 0o755);
    fs.renameSync(partial, final);
  } catch (error) {
    fs.rmSync(partial, { recursive: true, force: true });
    throw error;
  }
  return path.join(final, "SKILL.md");
}

// Returns one row per skill: `{ name, state: "present" | "added" | "failed", file?, reason? }`.
export function addSkills(names, { target, lookIn = [], source = REPOSITORY, known = readRoutingTable().routedSkills }) {
  const unknown = names.filter((name) => !known.includes(name));
  if (unknown.length) throw new Error(`not a skill references/skill-routing.md lists: ${unknown.join(", ")}`);
  const rows = withNeeds(names).map((name) => {
    const file = installedAt(name, [...lookIn, target]);
    return file ? { name, state: "present", file } : { name, state: "missing" };
  });
  const missing = rows.filter((row) => row.state === "missing");
  if (!missing.length) return { rows, commit: null };

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "add-skill-"));
  let commit = null;
  try {
    const checkout = path.join(work, "repository");
    git(["clone", "--quiet", "--depth", "1", "--filter=blob:none", "--sparse", source, checkout], work);
    git(["sparse-checkout", "set", ...missing.map((row) => folderOf(row.name))], checkout);
    commit = git(["rev-parse", "--short", "HEAD"], checkout);
    fs.mkdirSync(target, { recursive: true });
    for (const row of missing) {
      try {
        Object.assign(row, { state: "added", file: copySkill(row.name, checkout, target) });
      } catch (error) {
        Object.assign(row, { state: "failed", reason: error.message });
      }
    }
  } catch (error) {
    for (const row of missing) if (row.state === "missing") Object.assign(row, { state: "failed", reason: error.message });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  return { rows, commit };
}

const quote = (value) => (/^[\w./~-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`);

// What the person can run instead. One line per skill, because a folder can have another name than its skill.
export function manualCommand(names, target) {
  return [`git clone --depth 1 ${REPOSITORY}`, `mkdir -p ${quote(target)}`, ...names.map((name) => `cp -R cursor-skills/${folderOf(name)} ${quote(path.join(target, name))}`)].join(" && ");
}

export function report({ rows, commit }, target) {
  const lines = rows.map((row) => {
    if (row.state === "failed") return `failed: ${row.name} (${row.reason})`;
    return `${row.state}: ${row.name}, read ${row.file}`;
  });
  if (rows.some((row) => row.state === "added")) lines.push(`source: ${REPOSITORY} at ${commit}`);
  const failed = rows.filter((row) => row.state === "failed").map((row) => row.name);
  if (failed.length) lines.push(`command for the person: ${manualCommand(failed, target)}`);
  return lines.join("\n");
}

function main(args) {
  const at = args.indexOf("--to");
  const chosen = at < 0 ? null : args[at + 1];
  const names = args.filter((_, index) => at < 0 || (index !== at && index !== at + 1));
  if (!names.length || names.some((name) => name.startsWith("-")) || (at >= 0 && !chosen)) {
    console.error("usage: node add-skill.mjs <skill>... [--to <user skills folder>]");
    return 2;
  }
  const own = path.dirname(SKILL_DIR);
  const allowed = Object.values(userSkillsFolders());
  const target = chosen ? allowed.find((folder) => path.resolve(folder) === path.resolve(chosen)) : targetFolder(own);
  if (!target) {
    console.error(`${chosen ? `${chosen} is not a user skills folder` : `cannot tell which host ${own} belongs to`}; pass --to with one of: ${allowed.join(", ")}`);
    return 2;
  }
  try {
    const result = addSkills(names, { target, lookIn: [own] });
    console.log(report(result, target));
    return result.rows.some((row) => row.state === "failed") ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
