#!/usr/bin/env node
// Counts and housekeeping for a project's product-design/ documents, for uiux-director's
// project memory (references/project-memory.md). Only Node built-ins, no network.
//
//   node project-memory.mjs status <project-root> [--json]
//   node project-memory.mjs redesign <project-root> [--date <YYYY-MM-DD>] [--dry-run] [--json]
//   node project-memory.mjs skills <project-root> [--json]
//   node project-memory.mjs rotate <project-root> [--dry-run] [--json]
//   node project-memory.mjs refresh-block <project-root> [--dry-run] [--json]
//
// status         sizes, row counts, conventions per section, how far the documents are behind
//                the code, whether the component guide matches the project's component library,
//                where the project stands on the skill route, the skills the project registered,
//                the state of the instruction block, and what is due.
// skills         the entries of product-design/SKILLS.md with what is wrong with each, and the
//                installed skills nobody registered (references/skill-registry.md). Writes nothing.
// rotate         moves the oldest decision entries and answered questions, text unchanged, to
//                product-design/log/<YYYY>.md once the log passes its limits.
// refresh-block  replaces a full instruction block written by an earlier version of the skill.
//
// It writes only product-design/DECISION_LOG.md, files in product-design/log/ and archive/, and root
// instruction files that already hold a block. Exit codes: 0 done, 1 wrong arguments, no project
// folder, or, for every command but skills, no product-design/DECISION_LOG.md, 2 a rotation or
// redesign that did not verify (nothing written).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { scanLibrary, walk } from "./component-library.mjs";

// More than ENTRY_LIMIT entries: keep the newest ENTRY_KEEP. The gap means a move happens
// about once in ten entries, not on every one.
export const ENTRY_LIMIT = 30;
export const ENTRY_KEEP = 20;
export const RESOLVED_LIMIT = 20;
export const RESOLVED_KEEP = 10;
// What waits for the PM (their open questions plus the unconfirmed conventions) at which going
// through it in one pass is offered.
export const OPEN_PM_LIMIT = 8;
// Active conventions one section holds before it has to be tidied.
export const TOPIC_LIMIT = 12;
// Commits outside product-design/ since it last changed at which the documents count as behind.
export const BEHIND_LIMIT = 10;
// Characters in the core documents above which the largest one is named.
export const CORE_SIZE_LIMIT = 60000;

export const CORE_DOCUMENTS = [
  "PRODUCT_BRIEF.md",
  "DESIGN_DIRECTION.md",
  "DESIGN_CONVENTIONS.md",
  "EXPERIENCE_MAP.md",
  "DECISION_LOG.md",
];
export const TOPICS = [
  "Layout",
  "Wording",
  "Color Use",
  "Type Use",
  "Components And Patterns",
  "States And Feedback",
];
export const BLOCK_START = "<!-- uiux-director:START -->";
export const BLOCK_END = "<!-- uiux-director:END -->";
const BLOCK_VERSION = /<!--\s*uiux-director:block\s+(\d+)\s*-->/;
const INSTRUCTION_FILES = ["AGENTS.md", "CLAUDE.md"];
const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets");
const SNIPPET = path.join(ASSETS, "agent-pointer.snippet.md");
const ROUTING = path.join(ASSETS, "..", "references", "skill-routing.md");
// The folder this skill is installed in, with the other installed skills beside it.
const SKILLS_FOLDER = path.join(ASSETS, "..", "..");
const POINTERS = { entries: "Earlier entries:", resolved: "Earlier answers:" };
// What a person on the team can settle. A role is only what they call themselves.
export const AREAS = ["product", "design", "engineering"];

class UsageError extends Error {}

// ---------- Reading Markdown ----------

const characters = (text) => Array.from(text).length;

// "## Entries（決策紀錄）" -> "Entries". Headings keep their English form; a translation
// follows in full-width parentheses.
function headingName(line) {
  return line
    .replace(/^##\s+/, "")
    .replace(/\s*[（(][^（()）]*[)）]\s*$/, "")
    .trim();
}

const SECTION_KEYS = [
  ["entries", /^(entries|decisions)$/i],
  ["open", /^open questions$/i],
  ["resolved", /^resolved questions$/i],
];
function sectionKey(name) {
  for (const [key, pattern] of SECTION_KEYS) if (pattern.test(name)) return key;
  return name;
}

// Level-two headings split a document. Headings inside an HTML comment or a code fence are text.
export function splitSections(text) {
  const lines = text.split("\n");
  const sections = [];
  let inComment = false;
  let inFence = false;
  lines.forEach((line, index) => {
    if (!inComment && /^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (!inFence) {
      if (!inComment && line.includes("<!--") && !line.includes("-->")) inComment = true;
      else if (inComment && line.includes("-->")) {
        inComment = false;
        return;
      }
    }
    if (!inComment && !inFence && /^##\s+\S/.test(line)) {
      const name = headingName(line);
      sections.push({ name, key: sectionKey(name), heading: index, start: index + 1, end: lines.length });
    }
  });
  sections.forEach((section, i) => {
    if (sections[i + 1]) section.end = sections[i + 1].heading;
  });
  return { lines, sections };
}

const isTableLine = (line) => /^\s*\|/.test(line);
const isSeparator = (line) => /^\s*\|[\s:|-]+\|?\s*$/.test(line) && line.includes("-");
const isBullet = (line) => /^[-*]\s+\S/.test(line);
const isContinuation = (line) => /^[ \t]+\S/.test(line);

export function cells(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim());
}

// A template row that was never filled in: every cell empty, or a first cell still in <...>.
function isPlaceholder(line) {
  const row = cells(line);
  return row.every((cell) => cell === "") || /^<.*>$/.test(row[0]);
}

// The items of one section: table rows after each header and separator, and top-level bullets
// with their indented continuation lines. Each item keeps the indexes of its lines.
export function sectionItems(lines, section) {
  const items = [];
  let header = null;
  let shape = "empty";
  for (let i = section.start; i < section.end; i++) {
    const line = lines[i];
    if (isTableLine(line)) {
      if (i + 1 < section.end && isSeparator(lines[i + 1]) && !isSeparator(line)) {
        header = { line: i, separator: i + 1, text: line, separatorText: lines[i + 1] };
        if (shape === "empty") shape = "table";
        i++;
        continue;
      }
      if (isSeparator(line) || isPlaceholder(line)) continue;
      items.push({ kind: "row", lines: [i], header });
      shape = "table";
    } else if (isBullet(line)) {
      const item = { kind: "bullet", lines: [i], header: null };
      for (;;) {
        // Indented lines belong to the bullet, and so does an indented paragraph after blank lines.
        let next = i + 1;
        while (next < section.end && lines[next].trim() === "") next++;
        if (next >= section.end || !isContinuation(lines[next])) break;
        while (i < next) item.lines.push(++i);
      }
      items.push(item);
      if (shape === "empty") shape = "bullets";
    }
  }
  for (const item of items) {
    item.text = item.lines.map((n) => lines[n]);
    const date = item.text[0].match(/\b(\d{4})-\d{2}-\d{2}\b/);
    item.date = date ? date[0] : null;
    item.year = date ? date[1] : "undated";
  }
  return { items, header, shape };
}

function findSection(parsed, key) {
  return parsed.sections.find((section) => section.key === key) ?? null;
}

// ---------- Status ----------

function readIfPresent(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") return null;
    throw error;
  }
}

function ownerKey(value) {
  const word = (value ?? "").trim().toLowerCase().match(/^[a-z]+/);
  return word ? word[0] : "unknown";
}

// An entry is meant to be two sentences, about 300 characters: what changed and where it is
// written, and why. Its length is that of its Change and Reason cells, or of the whole bullet.
const RECENT_ENTRIES = 10;
const LONG_ENTRY = 400;
function entryLength(item) {
  if (item.kind === "row" && item.header) {
    const header = cells(item.header.text).map((name) => name.replace(/\s*[（(].*$/, "").toLowerCase());
    const row = cells(item.text[0]);
    const columns = ["change", "reason"].map((name) => header.indexOf(name)).filter((column) => column >= 0);
    if (columns.length > 0) return columns.reduce((sum, column) => sum + Array.from(row[column] ?? "").length, 0);
  }
  return Array.from(item.text.join("\n")).length;
}

export function readLog(text) {
  const parsed = splitSections(text);
  const result = {
    shape: "missing",
    entries: 0,
    recent: { count: 0, average: 0, over: 0, threshold: LONG_ENTRY },
    openQuestions: { total: 0, byOwner: {} },
    resolved: 0,
  };
  const entries = findSection(parsed, "entries");
  if (entries) {
    const read = sectionItems(parsed.lines, entries);
    result.entries = read.items.length;
    result.shape = read.shape === "bullets" ? "bullets" : "table";
    const newest = oldestFirst(read.items, (item) => item.date) ? read.items.slice(-RECENT_ENTRIES) : read.items.slice(0, RECENT_ENTRIES);
    const lengths = newest.map(entryLength);
    if (lengths.length > 0) {
      result.recent.count = lengths.length;
      result.recent.average = Math.round(lengths.reduce((sum, length) => sum + length, 0) / lengths.length);
      result.recent.over = lengths.filter((length) => length > LONG_ENTRY).length;
    }
  }
  const open = findSection(parsed, "open");
  if (open) {
    const read = sectionItems(parsed.lines, open);
    result.openQuestions.total = read.items.length;
    for (const item of read.items) {
      let owner = "unknown";
      if (item.kind === "row") {
        const header = item.header ? cells(item.header.text).map((name) => name.replace(/\s*[（(].*$/, "")) : [];
        const column = header.findIndex((name) => /^owner$/i.test(name));
        const row = cells(item.text[0]);
        owner = ownerKey(column >= 0 ? row[column] : row[row.length - 1]);
      }
      result.openQuestions.byOwner[owner] = (result.openQuestions.byOwner[owner] ?? 0) + 1;
    }
  }
  const resolved = findSection(parsed, "resolved");
  if (resolved) result.resolved = sectionItems(parsed.lines, resolved).items.length;
  return result;
}

function readArchives(designDir) {
  const dir = path.join(designDir, "log");
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((name) => name.endsWith(".md")).sort();
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
  }
  return names.map((name) => {
    const counted = readLog(fs.readFileSync(path.join(dir, name), "utf8"));
    return { file: `log/${name}`, entries: counted.entries, resolved: counted.resolved };
  });
}

export function readConventions(text) {
  const result = { exists: text !== null, active: 0, unconfirmed: 0, retired: 0, topicLimit: TOPIC_LIMIT, byTopic: {} };
  for (const topic of TOPICS) result.byTopic[topic] = 0;
  if (text === null) return result;
  const parsed = splitSections(text);
  for (const section of parsed.sections) {
    const read = sectionItems(parsed.lines, section);
    const rows = read.items.filter((item) => item.kind === "row");
    if (/^retired$/i.test(section.name)) {
      result.retired += rows.length;
      continue;
    }
    const topic = TOPICS.find((name) => name.toLowerCase() === section.name.toLowerCase());
    if (!topic) continue;
    result.byTopic[topic] = rows.length;
    result.active += rows.length;
    for (const row of rows) {
      const header = row.header ? cells(row.header.text).map((name) => name.replace(/\s*[（(].*$/, "")) : [];
      const column = header.findIndex((name) => /^confirmation$/i.test(name));
      if (column >= 0 && /^unconfirmed/i.test(cells(row.text[0])[column] ?? "")) result.unconfirmed++;
    }
  }
  return result;
}

// After a redesign: the active conventions it has not settled yet. A row counts when its Since date
// is before the redesign or missing, its Source does not say it was kept in this redesign, and it
// is not the designer's to settle (references/redesign.md › Going Through The Earlier Rules).
export function readRedesignWaiting(text, redesignDate) {
  if (text === null || !redesignDate) return 0;
  const parsed = splitSections(text);
  let waiting = 0;
  for (const section of parsed.sections) {
    if (!TOPICS.some((name) => name.toLowerCase() === section.name.toLowerCase())) continue;
    for (const row of sectionItems(parsed.lines, section).items) {
      if (row.kind !== "row") continue;
      const names = row.header ? cells(row.header.text).map((name) => name.replace(/\s*[（(].*$/, "").toLowerCase()) : [];
      const values = cells(row.text[0]);
      const cell = (name) => {
        const column = names.indexOf(name);
        return column >= 0 ? values[column] ?? "" : "";
      };
      if (/^confirmed\s*[（(]\s*designer/i.test(cell("confirmation"))) continue;
      if (cell("source").includes(`redesign ${redesignDate}`)) continue;
      const since = cell("since").match(/\b\d{4}-\d{2}-\d{2}\b/);
      if (since && since[0] >= redesignDate) continue;
      waiting++;
    }
  }
  return waiting;
}

const columnNames = (item) => (item.header ? cells(item.header.text).map((name) => name.replace(/\s*[（(].*$/, "")) : []);

// "Ken (kenlin)" -> ["ken", "kenlin"]: the name a person gave and, in parentheses,
// the git user name when it differs. Both identify them.
function namesOf(who) {
  const inside = who.match(/[（(]([^（()）]+)[)）]\s*$/);
  const names = [who.replace(/\s*[（(][^（()）]*[)）]\s*$/, "")];
  if (inside) names.push(inside[1]);
  return names.map((name) => name.trim().toLowerCase()).filter(Boolean);
}

// The Team section of DECISION_LOG.md: who is on the product and which areas each decides.
// A row whose Until is filled in has left: it decides nothing and matches nobody.
export function readTeam(text) {
  const team = { exists: false, people: 0, decides: { product: [], design: [], engineering: [] }, members: [] };
  const parsed = splitSections(text);
  const section = parsed.sections.find((candidate) => /^team$/i.test(candidate.name));
  if (!section) return team;
  team.exists = true;
  for (const item of sectionItems(parsed.lines, section).items) {
    if (item.kind !== "row") continue;
    const names = columnNames(item);
    const row = cells(item.text[0]);
    const cell = (name, fallback) => {
      const column = names.findIndex((candidate) => candidate.toLowerCase() === name);
      return (row[column >= 0 ? column : fallback] ?? "").trim();
    };
    const until = cell("until", 4);
    if (until !== "" && !/^[—–-]+$/.test(until)) continue;
    const decides = AREAS.filter((area) => new RegExp(`\\b${area}\\b`, "i").test(cell("decides", 2)));
    team.members.push({ who: cell("who", 0), role: cell("role", 1), decides });
  }
  team.people = team.members.length;
  for (const member of team.members) for (const area of member.decides) team.decides[area].push(member.who);
  return team;
}

// Who is at the keyboard, as far as the files can tell: the Team row whose name is the git user
// name. Without a git user name, a team of one is that person. A git user name that two rows
// hold is a shared machine: it tells nobody apart, so the person is unknown.
export function readPerson(team, gitName) {
  const name = gitName ? gitName.trim() : "";
  let matches = [];
  if (name) matches = team.members.filter((candidate) => namesOf(candidate.who).includes(name.toLowerCase()));
  else if (team.members.length === 1) matches = [team.members[0]];
  const member = matches.length === 1 ? matches[0] : null;
  return {
    gitName: name || null,
    known: member !== null,
    who: member ? member.who : null,
    role: member ? member.role : null,
    decides: member ? member.decides : [],
    matches: matches.map((candidate) => candidate.who),
  };
}

function gitUserName(root) {
  try {
    return git(root, ["config", "user.name"]) || null;
  } catch {
    return null;
  }
}

function git(root, args) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}

// How many non-merge commits changed files outside product-design/ since it last changed.
export function readFreshness(root) {
  try {
    if (git(root, ["rev-parse", "--is-inside-work-tree"]) !== "true") throw new Error("outside");
  } catch (error) {
    return { checked: false, reason: error.code === "ENOENT" ? "git is not available" : "not a git repository" };
  }
  try {
    const last = git(root, ["log", "-1", "--format=%H %cs", "--", "product-design"]);
    if (!last) return { checked: false, reason: "product-design/ has no commit yet" };
    const [hash, lastChanged] = last.split(" ");
    const count = git(root, ["rev-list", "--count", "--no-merges", `${hash}..HEAD`, "--", ".", ":(exclude)product-design"]);
    return { checked: true, commitsSince: Number(count), lastChanged };
  } catch {
    return { checked: false, reason: "git could not read the history" };
  }
}

// The project's component library against product-design/COMPONENT_GUIDE.md: `none` (no library),
// `missing` (a library and no guide), `behind` (the guide's fingerprint differs), or `current`.
export function readLibrary(root, designDir, walked) {
  let scan;
  try {
    scan = scanLibrary(root, { walked });
  } catch {
    return { library: "none", state: "none" };
  }
  if (scan.library === "none") return { library: "none", state: "none" };
  const summary = {
    library: scan.library,
    storyFiles: scan.stories.length,
    catalog: scan.catalog ? scan.catalog.file : null,
    fingerprint: scan.fingerprint,
  };
  const guide = readIfPresent(path.join(designDir, "COMPONENT_GUIDE.md"));
  if (guide === null) return { ...summary, state: "missing" };
  const recorded = guide.match(/^Library fingerprint:\s*`?([0-9a-f]{16})`?\s*$/m);
  return { ...summary, recorded: recorded ? recorded[1] : null, state: recorded && recorded[1] === scan.fingerprint ? "current" : "behind" };
}

// Where the project stands on the repository's skill route (skill-routing.md › The Route): what
// each earlier station leaves in the project, and the skill of the first station still missing.
// The station is a candidate for an offer, never a task: proactive-use.md › Offers decides when.
const UI_SOURCE = /\.(tsx|jsx|vue|svelte|astro|swift|kt|dart)$/;
const NOT_UI = /\.(stories|test|spec)\.|(^|\/)(tests?|__tests__|scripts)\//;
const UI_SOURCE_MIN = 3;
const DESIGN_SYSTEM_DOC = /(^|\/)design-system\/(TOKEN_ARCHITECTURE|DESIGN_PRINCIPLES|DESIGN_ELEMENTS|COMPONENT_INVENTORY|DESIGN_EVIDENCE_MAP)\.md$/;
// A prototype is its handoff: storybook-product-prototype writes docs/PRODUCTION_HANDOFF.md beside the
// prototype or at the root. A template's example prototype ships without one, and example folders never count.
const PROTOTYPE = /(^|\/)docs\/PRODUCTION_HANDOFF\.md$/;
const EXAMPLE = /(^|\/)example[-_][^/]*\//;
const NATIVE_PROJECT = /(^|\/)(Package\.swift|build\.gradle(\.kts)?|pubspec\.yaml|[^/]+\.xcodeproj\/project\.pbxproj)$/;

// `declined` holds the skills on the log's `Skill offers declined:` line: they are reported, never offered.
export function readDeclinedOffers(logText) {
  const line = (logText ?? "").match(/^Skill offers declined:[ \t]*(.*)$/m);
  if (!line) return [];
  return line[1].split(",").map((item) => item.trim().split(/\s+/)[0]).filter((name) => /^[a-z][a-z0-9-]*$/.test(name ?? ""));
}

export function readRoute(files, library, declined = []) {
  const uiFiles = files.filter((file) => UI_SOURCE.test(file) && !NOT_UI.test(file)).length;
  const route = {
    uiFiles,
    screens: uiFiles >= UI_SOURCE_MIN,
    designSystem: files.some((file) => DESIGN_SYSTEM_DOC.test(file)),
    storybook: library === "storybook",
    prototype: files.some((file) => PROTOTYPE.test(file) && !EXAMPLE.test(file)),
    native: files.some((file) => NATIVE_PROJECT.test(file)),
  };
  // A library already does station 2's job, so a project with Storybook is not sent back to it.
  if (route.prototype) route.next = { skill: route.native ? "native-app-implementation" : "frontend-product-implementation", why: "a prototype with its handoff exists" };
  else if (route.storybook) route.next = { skill: "storybook-product-prototype", why: "Storybook exists and no prototype handoff yet" };
  else if (route.designSystem) route.next = { skill: "design-system-to-storybook", why: "a design system is written down and there is no Storybook" };
  else if (route.screens) route.next = { skill: "design-system-extractor", why: "screens exist and no design system is written down" };
  else route.next = null;
  if (route.next && declined.includes(route.next.skill)) route.next.declined = true;
  return route;
}

// ---------- The project's own skills ----------

// The steps of SKILL.md at which a skill registered in product-design/SKILLS.md can be used. The same
// names stand in references/skill-registry.md › Slots; the consistency test compares the two.
export const SKILL_SLOTS = [
  "discover.research",
  "discover.direction",
  "build.before",
  "build.compose",
  "build.check",
  "review.checks",
  "fix.recheck",
  "feature-change.impact",
  "on-request",
];
const REGISTRY_FIELDS = { slots: "slots", when: "when", "hand it": "handIt", returns: "returns", "pick up": "pickUp", relation: "relation", status: "status", registered: "registered" };
const SKILL_NAME = /^[a-z0-9][a-z0-9:_-]*$/;
const SELF = "uiux-director";
const bare = (value) => value.replace(/`/g, "").trim();
const parts = (value, separators) => value.split(separators).map(bare).filter(Boolean);

function readRelation(value) {
  const text = bare(value ?? "").toLowerCase();
  if (text === "" || text === "add") return { kind: "add", target: null };
  if (text === "disable") return { kind: "disable", target: null };
  const replaced = text.match(/^replace\s+(\S+)$/);
  return replaced ? { kind: "replace", target: replaced[1] } : { kind: "unknown", target: null };
}

// The entries of SKILLS.md: one level-two heading each, holding `- Field: value` lines. Text in an HTML
// comment or a code fence is no entry, so the template's example is not read.
export function readSkillRegistry(text) {
  const { lines, sections } = splitSections((text ?? "").replace(/<!--[\s\S]*?-->/g, ""));
  return sections.map((section) => {
    const fields = {};
    const unknownFields = [];
    let last = null;
    let inFence = false;
    for (const line of lines.slice(section.start, section.end)) {
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
      if (inFence) continue;
      const field = line.match(/^[-*]\s+([A-Za-z][A-Za-z ]*?)\s*[:：]\s*(.*)$/);
      if (field) {
        last = REGISTRY_FIELDS[field[1].toLowerCase()] ?? null;
        if (last) fields[last] = field[2].trim();
        else unknownFields.push(field[1]);
      } else if (last && isContinuation(line)) fields[last] = `${fields[last]} ${line.trim()}`.trim();
      else last = null;
    }
    // A value still in <...> is the template's, never filled in.
    for (const key of Object.keys(fields)) if (/^<.*>$/.test(fields[key])) fields[key] = "";
    return {
      name: bare(section.name),
      slots: parts(fields.slots ?? "", /[,，、]/),
      when: fields.when ?? "",
      handIt: parts(fields.handIt ?? "", /[;；]/),
      returns: fields.returns ?? "",
      pickUp: fields.pickUp ?? "",
      relation: readRelation(fields.relation),
      status: bare(fields.status ?? "").toLowerCase(),
      registered: fields.registered ?? "",
      unknownFields,
    };
  });
}

// The skills references/skill-routing.md names. An entry can replace those the director hands work to
// (Companions, On Demand) and disable any of them.
export function readRoutingTable() {
  const { lines, sections } = splitSections(fs.readFileSync(ROUTING, "utf8"));
  const named = (names) =>
    sections
      .filter((section) => names.includes(section.name))
      .flatMap((section) => lines.slice(section.start, section.end))
      .map((line) => line.match(/^\| `([a-z0-9-]+)` \|/)?.[1])
      .filter(Boolean);
  const replaceable = named(["Companions", "On Demand"]);
  return { replaceable, routedSkills: [...replaceable, ...named(["Not Routed"])] };
}

// SKILLS.md is cloned with the repository, so what it hands over stays inside the project and is
// never a file that holds a secret.
const SECRET = /(^|\/)(\.env(\.[^/]*)?|\.npmrc|\.netrc|\.ssh|\.aws|id_(rsa|dsa|ecdsa|ed25519)|secrets?(\.[^/]*)?|credentials?(\.[^/]*)?|[^/]+\.(pem|key|p12|pfx|jks|keystore))(\/|$)/i;
function leavesProject(item) {
  const words = item.replace(/\[[^\]]*\]\(([^)]*)\)/g, " $1 ").split(/\s+/).map((word) => word.replace(/[,，。、)）]+$/, ""));
  return words.some((word) => {
    if (word.length < 2) return false;
    if (/^(\/|~|\$|\\|[A-Za-z]:[\\/]|[a-z][a-z0-9+.-]*:\/\/)/i.test(word)) return true;
    const file = path.posix.normalize(word.replace(/\\/g, "/"));
    return file === ".." || file.startsWith("../") || SECRET.test(file);
  });
}

// What is wrong with each entry, as `{ name, problem }`. An entry with a problem is not used; the others are.
export function checkSkillRegistry(entries, { routedSkills, replaceable }) {
  const problems = [];
  const replacedBy = new Map();
  entries.forEach((entry, index) => {
    const { name, relation } = entry;
    const found = [];
    // The first entry of a name stands; what a second one says is not looked at.
    if (entries.findIndex((other) => other.name === name) < index) found.push("duplicate-entry");
    else if (name === SELF) found.push("self");
    else if (!SKILL_NAME.test(name)) found.push("bad-name");
    else {
      if (entry.unknownFields.length > 0) found.push("unknown-field");
      if (relation.kind === "unknown") found.push("bad-relation");
      if (entry.slots.some((slot) => !SKILL_SLOTS.includes(slot))) found.push("unknown-slot");
      const needed = relation.kind === "add" ? ["slots", "when", "handIt", "returns", "pickUp", "status", "registered"] : ["status", "registered"];
      if (needed.some((key) => entry[key].length === 0)) found.push("missing-field");
      if (entry.status !== "" && !["active", "paused"].includes(entry.status)) found.push("bad-status");
      if (entry.handIt.some(leavesProject)) found.push("outside-project");
      if (relation.kind === "replace" && (!replaceable.includes(relation.target) || relation.target === name)) found.push("replace-target");
      if (relation.kind === "disable" && !routedSkills.includes(name)) found.push("disable-target");
      if (relation.kind === "replace" && entry.status === "active" && found.length === 0) {
        if (replacedBy.has(relation.target)) found.push("replace-twice");
        else replacedBy.set(relation.target, name);
      }
    }
    for (const problem of found) problems.push({ name, problem });
  });
  return problems;
}

// The entries a session uses: active, and without a problem.
function usableEntries(entries, problems) {
  return entries.filter(
    (entry, index) =>
      entry.status === "active" &&
      entries.findIndex((other) => other.name === entry.name) === index &&
      !problems.some((item) => item.name === entry.name && item.problem !== "duplicate-entry"),
  );
}

// Where an installed skill can sit: beside this skill, or in one of the project's own skills folders.
function skillFolders(root, skillsFolder) {
  return [skillsFolder, ...[".claude", ".cursor", ".agents"].map((agent) => path.join(root, agent, "skills"))];
}

// A plugin's skill ("figma:figma-use") has no folder of its own: only the session's skill list shows it.
export function skillPresence(name, folders) {
  if (!SKILL_NAME.test(name)) return "not-found";
  if (name.includes(":")) return "host-only";
  return folders.some((folder) => fs.existsSync(path.join(folder, name, "SKILL.md"))) ? "folder" : "not-found";
}

// The first sentence of a skill's own description, at most DESCRIPTION_LIMIT characters.
const DESCRIPTION_LIMIT = 160;
function firstSentence(text) {
  const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1].split(/\r?\n/) ?? [];
  const at = front.findIndex((line) => /^description:/.test(line));
  if (at < 0) return "";
  const value = [front[at].replace(/^description:\s*/, "").replace(/^[>|][+-]?\s*$/, "")];
  for (let i = at + 1; i < front.length && (isContinuation(front[i]) || front[i].trim() === ""); i++) value.push(front[i].trim());
  const whole = value.filter(Boolean).join(" ").replace(/^(["'])([\s\S]*)\1$/, "$2");
  const sentence = Array.from(whole.match(/^[\s\S]*?(?:[。！？]|[.!?](?=\s|$))/)?.[0] ?? whole);
  return sentence.length > DESCRIPTION_LIMIT ? `${sentence.slice(0, DESCRIPTION_LIMIT - 1).join("")}…` : sentence.join("");
}

// Installed skills that nobody has decided about: named by no table of this skill, by no entry, and not
// declined. Candidates for one offer (references/skill-registry.md › Offering To Register), never a task.
export function findUnregisteredSkills({ folders, routedSkills, entries, declined }) {
  const decided = new Set([SELF, ...routedSkills, ...declined, ...entries.map((entry) => entry.name)]);
  const found = new Map();
  for (const folder of folders) {
    let names = [];
    try {
      names = fs.readdirSync(folder);
    } catch {
      continue;
    }
    for (const name of names) {
      if (decided.has(name) || found.has(name) || !SKILL_NAME.test(name)) continue;
      const text = readIfPresent(path.join(folder, name, "SKILL.md"));
      if (text === null || decided.has(text.match(/^name:\s*["']?([^\s"']+)/m)?.[1])) continue;
      found.set(name, { name, folder, description: firstSentence(text) });
    }
  }
  return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}

export function projectSkills(root, { skillsFolder = SKILLS_FOLDER, declined = [] } = {}) {
  const table = readRoutingTable();
  const read = readSkillRegistry(readIfPresent(path.join(root, "product-design", "SKILLS.md")));
  const folders = skillFolders(root, skillsFolder);
  return {
    entries: read.map(({ unknownFields, ...entry }) => ({ ...entry, presence: skillPresence(entry.name, folders) })),
    problems: checkSkillRegistry(read, table),
    unregistered: findUnregisteredSkills({ folders, routedSkills: table.routedSkills, entries: read, declined }),
  };
}

// The route with the project's entries applied: a replaced station names the skill that takes its place,
// and a disabled one is reported and never offered.
export function applyRegistryToRoute(route, entries, declined = []) {
  if (!route.next) return route;
  const active = entries.filter((entry) => entry.status === "active");
  const replacing = active.find((entry) => entry.relation.kind === "replace" && entry.relation.target === route.next.skill);
  if (replacing) {
    const next = { ...route.next, skill: replacing.name, replaces: route.next.skill };
    if (declined.includes(replacing.name)) next.declined = true;
    return { ...route, next };
  }
  if (active.some((entry) => entry.relation.kind === "disable" && entry.name === route.next.skill)) return { ...route, next: { ...route.next, disabled: true } };
  return route;
}

export function currentBlock() {
  const text = fs.readFileSync(SNIPPET, "utf8").trimEnd();
  const version = text.match(BLOCK_VERSION);
  if (!version) throw new Error(`${SNIPPET} has no "uiux-director:block <n>" line`);
  return { text, version: Number(version[1]) };
}

// Where the block sits in an instruction file and which kind it is.
export function readBlock(text, current) {
  if (text === null) return { state: "no-file" };
  const start = text.indexOf(BLOCK_START);
  const end = text.indexOf(BLOCK_END);
  if (start < 0 && end < 0) return { state: "no-block" };
  const paired = start >= 0 && end > start && text.indexOf(BLOCK_START, start + 1) < 0 && text.indexOf(BLOCK_END, end + 1) < 0;
  if (!paired) return { state: "broken" };
  const stop = end + BLOCK_END.length;
  const block = text.slice(start, stop);
  if (/^Status:/m.test(block)) return { state: "setup", start, stop };
  const found = block.match(BLOCK_VERSION);
  const version = found ? Number(found[1]) : null;
  const state = version === null || version < current ? "outdated" : version > current ? "newer" : "current";
  return { state, version, start, stop };
}

// `gitName` is read from git unless given (null means there is none).
export function status(root, { gitName, skillsFolder } = {}) {
  const designDir = path.join(root, "product-design");
  const logText = readIfPresent(path.join(designDir, "DECISION_LOG.md"));
  if (logText === null) throw new UsageError(`No product-design/DECISION_LOG.md in ${root}`);

  const documents = CORE_DOCUMENTS.map((file) => {
    const text = readIfPresent(path.join(designDir, file));
    return { file, exists: text !== null, characters: text === null ? 0 : characters(text) };
  });
  const coreCharacters = documents.reduce((sum, doc) => sum + doc.characters, 0);

  const counted = readLog(logText);
  const log = {
    shape: counted.shape,
    entries: counted.entries,
    entryLimit: ENTRY_LIMIT,
    entryKeep: ENTRY_KEEP,
    recent: counted.recent,
    openQuestions: counted.openQuestions,
    resolved: counted.resolved,
    resolvedLimit: RESOLVED_LIMIT,
    resolvedKeep: RESOLVED_KEEP,
    archives: readArchives(designDir),
  };
  const conventionsText = readIfPresent(path.join(designDir, "DESIGN_CONVENTIONS.md"));
  const conventions = readConventions(conventionsText);
  const redesignLine = readRedesign(logText);
  const redesign = redesignLine ? { ...redesignLine, waiting: readRedesignWaiting(conventionsText, redesignLine.date) } : null;
  const { members, ...team } = readTeam(logText);
  const person = readPerson({ members }, gitName === undefined ? gitUserName(root) : gitName);
  const freshness = readFreshness(root);
  let walked;
  try {
    walked = walk(root);
  } catch {
    walked = { files: [], configDirs: [], truncated: false };
  }
  const library = readLibrary(root, designDir, walked);
  const declined = readDeclinedOffers(logText);
  const skills = projectSkills(root, { skillsFolder, declined });
  const route = applyRegistryToRoute(readRoute(walked.files, library.library, declined), usableEntries(skills.entries, skills.problems), declined);
  const current = currentBlock();
  const instructionBlock = INSTRUCTION_FILES.map((file) => {
    const read = readBlock(readIfPresent(path.join(root, file)), current.version);
    const entry = { file, state: read.state };
    if (read.state === "outdated" || read.state === "newer" || read.state === "current") {
      entry.version = read.version;
      entry.current = current.version;
    }
    return entry;
  });

  // What waits for the PM: their rows under Open Questions, and the conventions nobody confirmed
  // yet (those have no row; their Confirmation cell is the record).
  const openForPm = log.openQuestions.byOwner.pm ?? 0;
  const waitingForPm = {
    total: openForPm + conventions.unconfirmed,
    openQuestions: openForPm,
    conventions: conventions.unconfirmed,
    limit: OPEN_PM_LIMIT,
  };

  const due = [];
  if (log.entries > ENTRY_LIMIT || log.resolved > RESOLVED_LIMIT) due.push("rotate");
  if (redesign && redesign.waiting > 0) due.push("redesign-pass");
  if (waitingForPm.total >= OPEN_PM_LIMIT) due.push("confirm-open-questions");
  if (instructionBlock.some((entry) => entry.state === "outdated")) due.push("refresh-block");
  for (const topic of TOPICS) if (conventions.byTopic[topic] >= TOPIC_LIMIT) due.push(`conventions-full:${topic}`);
  if (freshness.checked && freshness.commitsSince >= BEHIND_LIMIT) due.push("documents-behind");
  if (coreCharacters > CORE_SIZE_LIMIT) due.push("core-size");
  if (library.state === "missing") due.push("component-guide");
  if (library.state === "behind") due.push("component-guide-behind");
  if (!person.known) due.push("ask-role");

  return { productDesign: designDir, documents, coreCharacters, log, conventions, redesign, waitingForPm, team, person, freshness, library, route, projectSkills: skills, instructionBlock, due };
}

// What each `due` item asks for. This line is all a session reads about the item, so it holds the
// step, the moment, and any fixed words; a longer procedure is named by its section. The same items
// stand in references/project-memory.md › The Status Check Without Node, for a host that cannot run this.
export const DUE_TEXT = {
  rotate: "run `rotate <project root>` before the work; it moves the oldest log rows, text unchanged, to `log/<YYYY>.md`. Say nothing unless it fails: the diff shows the move, and the reply leaves it out, a list of other changes included",
  "redesign-pass":
    "offer once to go through the earlier conventions the redesign has not settled, after the result; the `redesign:` line gives the count to say; before `confirm-open-questions` when both are due (redesign.md › Going Through The Earlier Rules)",
  "confirm-open-questions": "offer the one pass through what waits for the PM, after the result; the `waiting for the PM` line gives the count to say (project-memory.md › Open Questions In One Pass)",
  "refresh-block": "run `refresh-block <project root>`, then say once, in one sentence after the Check sentence: 「已把 `CLAUDE.md` 裡的設計文件區塊更新成新版。」 with the name of the file the command changed",
  "documents-behind":
    "say in one sentence, with the count and the date, that the documents are behind the code; check any `EXPERIENCE_MAP.md` entry against the code before relying on it; offer `review` to catch up; never block on it",
  "core-size":
    "look at the largest core document and suggest, in one sentence of advice, what would shrink it: feature behaviour copied into the brief, removed features still described in full, or research that repeats its sources; rewrite nothing unasked",
  "ask-role":
    "the person in the conversation is not on the Team: after the result, unless they already said who they are, ask once what they are responsible for; before the one pass when both are due (roles.md › Who Is In The Conversation)",
  "component-guide":
    "after the result, do the first pass of learning the component library, write COMPONENT_GUIDE.md, and say so in one sentence; before the document language is recorded, use the scan in the session and write nothing (component-library.md › Keeping It Current)",
  "component-guide-behind": "the component library changed since the guide was written: update COMPONENT_GUIDE.md before composing UI from it (component-library.md › Keeping It Current)",
  "conventions-full": `<Section> holds ${TOPIC_LIMIT} conventions: merge, move, or retire one before adding a row to it (project-memory.md › A Full Section)`,
};

const RELATION_TEXT = {
  add: (entry) => `: ${entry.slots.join(", ")}`,
  replace: (entry) => ` replaces ${entry.relation.target}${entry.slots.length > 0 ? `, also at ${entry.slots.join(", ")}` : ""}`,
  disable: () => " disabled",
};

// Said here and not only in skill-registry.md: the names are seen first in this output, and a skill opened
// together with the rules has already been read when the rules say not to.
const JUDGE_FIRST = "  judge an entry's When against this request first; when it does not hold, leave that skill's SKILL.md unread";
const hasWhenToJudge = (entry) => entry.relation.kind !== "disable" && entry.slots.length > 0;

// What the project's entries change is said every time: a replaced or disabled skill is easy to forget.
function formatProjectSkills({ entries, problems, unregistered }) {
  const usable = usableEntries(entries, problems);
  const missing = usable.filter((entry) => entry.relation.kind !== "disable" && entry.presence === "not-found").map((entry) => entry.name);
  let line = usable.length === 0 ? "project skills: none registered" : `project skills: ${usable.length} registered (${usable.map((entry) => entry.name + RELATION_TEXT[entry.relation.kind](entry)).join("; ")})`;
  if (missing.length > 0) line += `, ${missing.length} not found on disk (${missing.join(", ")})`;
  if (problems.length > 0) line += `, ${problems.length} ${problems.length === 1 ? "problem" : "problems"} (run skills for details)`;
  if (unregistered.length > 0) line += `; ${unregistered.length} installed ${unregistered.length === 1 ? "skill" : "skills"} not registered`;
  if (usable.some(hasWhenToJudge)) line += `\n${JUDGE_FIRST}`;
  return line;
}

const PRESENCE_TEXT = { folder: "folder found", "host-only": "look in the session's own skill list", "not-found": "not found on disk" };

function formatSkills({ entries, problems, unregistered }, registered) {
  const out = [!registered ? "no product-design/SKILLS.md" : `product-design/SKILLS.md: ${entries.length} ${entries.length === 1 ? "entry" : "entries"}`];
  entries.forEach((entry, index) => {
    const repeated = entries.findIndex((other) => other.name === entry.name) < index;
    const found = problems.filter((item) => item.name === entry.name && (item.problem === "duplicate-entry") === repeated).map((item) => item.problem);
    const state = found.length > 0 ? `not used (${[...new Set(found)].join(", ")})` : entry.status;
    const { kind, target } = entry.relation;
    const does = {
      add: `add at ${entry.slots.join(", ") || "no slot"}`,
      replace: `replaces ${target}${entry.slots.length > 0 ? `, also at ${entry.slots.join(", ")}` : ""}`,
      disable: "disabled for this project",
      unknown: "no relation that can be read",
    }[kind];
    out.push(`  ${entry.name}: ${state}, ${does}${kind === "disable" ? "" : `; ${PRESENCE_TEXT[entry.presence]}`}`);
    if (hasWhenToJudge(entry) && entry.when) out.push(`    when: ${entry.when}`);
  });
  if (usableEntries(entries, problems).some(hasWhenToJudge)) out.push(JUDGE_FIRST);
  out.push(`installed and not registered: ${unregistered.length}`);
  for (const skill of unregistered) out.push(`  ${skill.name} (${skill.folder}): ${skill.description || "no description"}`);
  return out.join("\n");
}

function formatStatus(report) {
  const number = (n) => n.toLocaleString("en-US");
  const out = [`product-design: ${report.productDesign}`];
  out.push(`core documents: ${number(report.coreCharacters)} characters`);
  for (const doc of report.documents) {
    out.push(`  ${doc.file.padEnd(24)} ${doc.exists ? number(doc.characters).padStart(8) : "missing".padStart(8)}`);
  }
  const { log, conventions, freshness } = report;
  const owners = Object.entries(log.openQuestions.byOwner).map(([owner, count]) => `${owner} ${count}`).join(", ");
  out.push(
    `decision log (${log.shape}): ${log.entries} entries (limit ${log.entryLimit}), ` +
      `${log.openQuestions.total} open questions${owners ? ` (${owners})` : ""}, ` +
      `${log.resolved} resolved (limit ${log.resolvedLimit})`,
  );
  if (log.recent.count > 0) {
    out.push(`  newest ${log.recent.count} entries: average ${number(log.recent.average)} characters, ${log.recent.over} over ${log.recent.threshold} (an entry is two sentences, about 300)`);
  }
  for (const archive of log.archives) {
    out.push(`  ${archive.file}: ${archive.entries} entries, ${archive.resolved} resolved`);
  }
  if (conventions.exists) {
    const topics = TOPICS.map((topic) => `${topic} ${conventions.byTopic[topic]}`).join(", ");
    out.push(
      `conventions: ${conventions.active} active (${topics}; limit ${conventions.topicLimit} each), ` +
        `${conventions.unconfirmed} unconfirmed, ${conventions.retired} retired`,
    );
  } else {
    out.push("conventions: no DESIGN_CONVENTIONS.md yet");
  }
  if (report.redesign) {
    const { date, folder, waiting } = report.redesign;
    out.push(`redesign: ${date} (${folder}), ${waiting} earlier ${waiting === 1 ? "convention" : "conventions"} waiting for the pass`);
  }
  const waiting = report.waitingForPm;
  out.push(
    `waiting for the PM: ${waiting.total} (${waiting.openQuestions} open questions, ` +
      `${waiting.conventions} unconfirmed conventions; one pass is offered at ${waiting.limit})`,
  );
  const { team, person } = report;
  if (team.exists) {
    const areas = AREAS.map((area) => `${area}: ${team.decides[area].join(", ") || "nobody"}`).join("; ");
    out.push(`team: ${team.people} ${team.people === 1 ? "person" : "people"} (${areas})`);
  } else {
    out.push("team: no Team section yet");
  }
  const gitName = person.gitName ? `git user name "${person.gitName}"` : "no git user name";
  out.push(
    person.known
      ? `person: ${person.who}, ${person.role || "no role given"}, decides ${person.decides.join(", ") || "nothing"} (${gitName})`
      : person.matches.length > 1
        ? `person: ${person.matches.length} Team rows share it, so it tells nobody apart: ${person.matches.join(", ")} (${gitName})`
        : `person: not in the Team section (${gitName})`,
  );
  out.push(
    freshness.checked
      ? `freshness: ${freshness.commitsSince} commits outside product-design/ since it last changed (${freshness.lastChanged})`
      : `freshness: skipped (${freshness.reason})`,
  );
  const { library } = report;
  out.push(
    library.state === "none"
      ? "component library: none"
      : `component library: ${library.library}, ${library.storyFiles} story files${library.catalog ? `, catalog ${library.catalog}` : ""}; ` +
          (library.state === "missing"
            ? "no COMPONENT_GUIDE.md yet"
            : `guide ${library.state} (library ${library.fingerprint}, guide ${library.recorded ?? "no fingerprint"})`),
  );
  const { route } = report;
  const yesNo = (value) => (value ? "yes" : "no");
  out.push(
    `skill route: screens ${yesNo(route.screens)} (${route.uiFiles} UI source files), design system ${yesNo(route.designSystem)}, ` +
      `Storybook ${yesNo(route.storybook)}, prototype ${yesNo(route.prototype)}; ` +
      (route.next
        ? `next ${route.next.skill} (${route.next.replaces ? `replaces ${route.next.replaces}; ` : ""}${route.next.why}): ` +
          (route.next.disabled ? "disabled in product-design/SKILLS.md, never offered" : route.next.declined ? "declined for this project, never offered" : "an offer at its moment, not a task")
        : "next none yet (no screens)"),
  );
  out.push(formatProjectSkills(report.projectSkills));
  out.push(
    "instruction block: " +
      report.instructionBlock
        .map((entry) => `${entry.file} ${entry.state}${entry.version != null ? ` (block ${entry.version}, skill ${entry.current})` : ""}`)
        .join("; "),
  );
  if (report.due.length === 0) out.push("due: nothing");
  else {
    out.push("due:");
    for (const item of report.due) {
      const [key, topic] = item.split(":");
      out.push(`  - ${item}: ${DUE_TEXT[key].replace("<Section>", topic)}`);
    }
  }
  return out.join("\n");
}

// ---------- Rotate ----------

const ARCHIVE_INTRO = (year) =>
  `# Decision Log ${year}\n\n` +
  "Entries and answered questions moved here from `../DECISION_LOG.md` by `project-memory.mjs rotate`. " +
  "Their text is unchanged. Read this file only to find why or when something was decided.\n";

// The day an answered question was answered: its Resolved cell. The first date in such a row is
// the day it was opened, and a question opened long ago can be the one answered last.
function resolvedDate(item) {
  if (item.kind !== "row" || !item.header) return item.date;
  const column = cells(item.header.text).findIndex((name) => /^resolved$/i.test(name.replace(/\s*[（(].*$/, "")));
  const date = column >= 0 ? (cells(item.text[0])[column] ?? "").match(/\b\d{4}-\d{2}-\d{2}\b/) : null;
  return date ? date[0] : item.date;
}
const DATE_OF = { entries: (item) => item.date, resolved: resolvedDate };

// The oldest items are first when the log is appended to, last when someone writes newest first.
function oldestFirst(items, dateOf) {
  const dated = items.map(dateOf).filter(Boolean);
  if (dated.length < 2) return true;
  return dated[0] <= dated[dated.length - 1];
}

function pickOldest(items, limit, keep, dateOf) {
  if (items.length <= limit) return [];
  const count = items.length - keep;
  return oldestFirst(items, dateOf) ? items.slice(0, count) : items.slice(items.length - count);
}

// Appends items to the section of an archive text that matches `key`, creating the section
// (and the file's opening lines) when missing.
function appendToArchive(text, year, key, headingLine, items) {
  let body = text ?? ARCHIVE_INTRO(year);
  if (!body.endsWith("\n")) body += "\n";
  let parsed = splitSections(body);
  let section = findSection(parsed, key);
  if (!section) {
    body += `\n${headingLine}\n`;
    parsed = splitSections(body);
    section = findSection(parsed, key);
  }
  const lines = parsed.lines;
  let last = section.end - 1;
  while (last >= section.start && lines[last].trim() === "") last--;
  const existing = sectionItems(lines, section);
  const added = [];
  let header = existing.header ? existing.header.text : null;
  for (const item of items) {
    if (item.kind === "row" && item.header && item.header.text !== header) {
      if (added.length > 0 || last >= section.start) added.push("");
      added.push(item.header.text, item.header.separatorText);
      header = item.header.text;
    } else if (item.kind === "bullet" && added.length === 0 && last >= section.start && isTableLine(lines[last])) {
      added.push("");
    }
    added.push(...item.text);
  }
  const before = lines.slice(0, last + 1);
  const after = lines.slice(section.end);
  if (last < section.start) before.push("");
  const joined = [...before, ...added, "", ...after].join("\n");
  return joined.endsWith("\n") ? joined : `${joined}\n`;
}

function setPointer(lines, section, prefix, archives, countOf) {
  const parts = archives.filter((archive) => countOf(archive) > 0).map((archive) => `${archive.file} (${countOf(archive)})`);
  const at = lines.findIndex((line, index) => index >= section.start && index < section.end && line.startsWith(prefix));
  if (parts.length === 0) return;
  const text = `${prefix} ${parts.join(", ")}`;
  if (at >= 0) {
    lines[at] = text;
    return;
  }
  // Heading, blank line, the pointer, blank line: a table must not follow the pointer directly.
  const next = lines[section.start] ?? "";
  if (next.trim() === "") lines.splice(section.start + 1, 0, text, "");
  else lines.splice(section.start, 0, "", text, "");
}

// Works out the new text of the log and of each yearly file. Writes nothing.
export function planRotation(logText, archiveTexts = {}, select = null) {
  const parsed = splitSections(logText);
  const lines = [...parsed.lines];
  const before = readLog(logText);
  const moves = [];
  for (const [key, limit, keep] of [
    ["entries", ENTRY_LIMIT, ENTRY_KEEP],
    ["resolved", RESOLVED_LIMIT, RESOLVED_KEEP],
  ]) {
    const section = findSection(parsed, key);
    if (!section) continue;
    const { items } = sectionItems(parsed.lines, section);
    const picked = select ? select(key, items) : pickOldest(items, limit, keep, DATE_OF[key]);
    for (const item of picked) moves.push({ key, heading: parsed.lines[section.heading], item });
  }
  if (moves.length === 0) return { moves: [], before, logText, archives: {} };

  const archives = {};
  const byFile = new Map();
  for (const move of moves) {
    const file = `log/${move.item.year}.md`;
    if (!byFile.has(file)) byFile.set(file, []);
    byFile.get(file).push(move);
  }
  for (const [file, group] of byFile) {
    let text = archiveTexts[file] ?? null;
    for (const key of ["entries", "resolved"]) {
      const part = group.filter((move) => move.key === key);
      if (part.length > 0) text = appendToArchive(text, part[0].item.year, key, part[0].heading, part.map((move) => move.item));
    }
    archives[file] = text;
  }

  const removed = new Set(moves.flatMap((move) => move.item.lines));
  const kept = [];
  lines.forEach((line, index) => {
    if (removed.has(index)) return;
    // Removing rows must not leave a run of blank lines behind.
    if (line.trim() === "" && kept.length > 0 && kept[kept.length - 1].trim() === "" && removed.has(index - 1)) return;
    kept.push(line);
  });

  const counts = Object.keys({ ...archiveTexts, ...archives })
    .sort()
    .map((file) => ({ file, ...readLog(archives[file] ?? archiveTexts[file]) }));
  for (const key of ["entries", "resolved"]) {
    // Read the sections again each time: the first pointer may have added lines.
    const section = findSection(splitSections(kept.join("\n")), key);
    if (section) setPointer(kept, section, POINTERS[key], counts, (archive) => archive[key]);
  }
  return { moves, before, logText: kept.join("\n"), archives, archiveTexts };
}

// Every row is still somewhere, and every moved line is in its yearly file unchanged.
export function verifyRotation(plan) {
  const problems = [];
  const after = readLog(plan.logText);
  for (const key of ["entries", "resolved"]) {
    const moved = plan.moves.filter((move) => move.key === key).length;
    if (after[key] + moved !== plan.before[key]) {
      problems.push(`${key}: ${plan.before[key]} before, ${after[key]} kept and ${moved} moved`);
    }
  }
  const expected = new Map();
  for (const move of plan.moves) {
    const file = `log/${move.item.year}.md`;
    if (!expected.has(file)) expected.set(file, { entries: 0, resolved: 0, lines: [] });
    const entry = expected.get(file);
    entry[move.key]++;
    entry.lines.push(...move.item.text);
  }
  for (const [file, want] of expected) {
    const text = plan.archives[file];
    if (typeof text !== "string") {
      problems.push(`${file}: no text planned`);
      continue;
    }
    const previous = plan.archiveTexts?.[file] ? readLog(plan.archiveTexts[file]) : { entries: 0, resolved: 0 };
    const now = readLog(text);
    for (const key of ["entries", "resolved"]) {
      if (now[key] !== previous[key] + want[key]) problems.push(`${file}: ${key} went from ${previous[key]} to ${now[key]}, expected ${previous[key] + want[key]}`);
    }
    const have = new Map();
    for (const line of text.split("\n")) have.set(line, (have.get(line) ?? 0) + 1);
    for (const line of want.lines) {
      if (!have.get(line)) problems.push(`${file}: a moved line is missing or changed: ${line.slice(0, 60)}`);
      else have.set(line, have.get(line) - 1);
    }
  }
  return problems;
}

// Writes every file to a temporary name first and renames them together. Each staged file is read
// back and compared with what was meant to be written; a difference stops the write before any
// rename. Folders it had to create are removed again when it stops.
function writeAll(files) {
  const staged = [];
  const created = [];
  try {
    for (const [file, content] of files) {
      const folder = path.dirname(file);
      if (!fs.existsSync(folder)) created.push(fs.mkdirSync(folder, { recursive: true }));
      const temporary = `${file}.tmp-${process.pid}`;
      fs.writeFileSync(temporary, content);
      staged.push([temporary, file]);
      if (!fs.readFileSync(temporary).equals(Buffer.isBuffer(content) ? content : Buffer.from(content))) {
        throw new Error(`${path.basename(file)} did not read back as written; nothing was written`);
      }
    }
    for (const [temporary, file] of staged) fs.renameSync(temporary, file);
  } catch (error) {
    for (const [temporary] of staged) fs.rmSync(temporary, { force: true });
    for (const folder of created.reverse()) if (folder) fs.rmSync(folder, { recursive: true, force: true });
    throw error;
  }
}

export function rotate(root, { dryRun = false, check = verifyRotation } = {}) {
  const designDir = path.join(root, "product-design");
  const logFile = path.join(designDir, "DECISION_LOG.md");
  const logText = readIfPresent(logFile);
  if (logText === null) throw new UsageError(`No product-design/DECISION_LOG.md in ${root}`);
  const archiveTexts = {};
  for (const archive of readArchives(designDir)) archiveTexts[archive.file] = fs.readFileSync(path.join(designDir, archive.file), "utf8");

  const plan = planRotation(logText, archiveTexts);
  const moved = { entries: plan.moves.filter((move) => move.key === "entries").length, resolved: plan.moves.filter((move) => move.key === "resolved").length };
  const files = Object.keys(plan.archives).sort().map((file) => ({
    file,
    entries: plan.moves.filter((move) => move.key === "entries" && `log/${move.item.year}.md` === file).length,
    resolved: plan.moves.filter((move) => move.key === "resolved" && `log/${move.item.year}.md` === file).length,
  }));
  const result = { moved, files, kept: readLog(plan.logText), written: false, problems: [] };
  // With nothing to move, a log without an Entries or Decisions heading is reported as that, not as "within its limits".
  result.shape = result.kept.shape;
  if (plan.moves.length === 0) return result;
  result.problems = check(plan);
  if (result.problems.length > 0 || dryRun) return result;
  writeAll([...Object.entries(plan.archives).map(([file, text]) => [path.join(designDir, file), text]), [logFile, plan.logText]]);
  result.written = true;
  return result;
}

function formatRotate(result, dryRun) {
  if (result.moved.entries + result.moved.resolved === 0) {
    return result.shape === "missing" ? "nothing was moved: DECISION_LOG.md has no Entries or Decisions heading" : "nothing to rotate: the log is within its limits";
  }
  if (result.problems.length > 0) return ["rotation did not verify; nothing was written:", ...result.problems.map((problem) => `  - ${problem}`)].join("\n");
  const out = [`${dryRun ? "would move" : "moved"} ${result.moved.entries} entries and ${result.moved.resolved} answered questions`];
  for (const archive of result.files) out.push(`  ${archive.file}: ${archive.entries} entries, ${archive.resolved} answered questions`);
  out.push(`DECISION_LOG.md ${dryRun ? "would keep" : "keeps"} ${result.kept.entries} entries and ${result.kept.resolved} answered questions`);
  if (!dryRun) out.push("next: housekeeping, not part of what was asked: the diff shows it, so write the reply as if it had not run and leave it out, a list of other changes included");
  return out.join("\n");
}

// ---------- Redesign ----------

// What a redesign keeps of the version before it, when the file exists. DECISION_LOG.md is not
// copied: its rows move to log/<YYYY>.md, which is where earlier decisions are read from.
export const REDESIGN_FILES = [
  "PRODUCT_BRIEF.md",
  "DESIGN_DIRECTION.md",
  "DESIGN_CONVENTIONS.md",
  "EXPERIENCE_MAP.md",
  "PERSONAS.md",
  "direction-comparison.html",
  "color-system.html",
];
// Lines at the top of DECISION_LOG.md that read "Name: value", before its first comment or heading.
const HEADER_LINE = /^(Document Language|Designer|Spec rules|Instruction block|Screen history|Skill offers declined|Redesign):/;
const REDESIGN_LINE = /^Redesign:\s*(\d{4}-\d{2}-\d{2})\s*\(([^)]*)\)/;

export function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function isDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [year, month, day] = text.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// The Redesign: line, or null. Only the header lines count: the same words in a comment do not.
export function readRedesign(logText) {
  for (const line of headerRegion(logText ?? "")) {
    const found = line.match(REDESIGN_LINE);
    if (found) return { date: found[1], folder: found[2].trim() };
  }
  return null;
}

function headerRegion(text) {
  const lines = text.split("\n");
  const end = lines.findIndex((line, index) => index > 0 && (/^\s*<!--/.test(line) || /^##\s/.test(line)));
  return lines.slice(0, end < 0 ? lines.length : end);
}

// Writes `line` among the header lines: in place of an earlier Redesign: line, or after the last
// header line, or after the title.
export function setRedesignLine(text, line) {
  const lines = text.split("\n");
  const region = headerRegion(text).length;
  const existing = [];
  let last = -1;
  for (let index = 0; index < region; index++) {
    if (/^Redesign:/.test(lines[index])) existing.push(index);
    else if (HEADER_LINE.test(lines[index])) last = index;
  }
  if (existing.length > 0) {
    lines[existing[0]] = line;
    for (const index of existing.slice(1).reverse()) {
      // A second Redesign: line goes, with the blank line before it.
      lines.splice(lines[index - 1]?.trim() === "" ? index - 1 : index, lines[index - 1]?.trim() === "" ? 2 : 1);
    }
    return lines.join("\n");
  }
  const after = last >= 0 ? last : 0;
  lines.splice(after + 1, 0, "", line);
  return lines.join("\n");
}

// Every check a redesign makes before it writes: the rotation adds up, and each copy holds the
// bytes of the file it copies.
export function verifyRedesign(plan) {
  const problems = plan.rotation.moves.length > 0 ? verifyRotation(plan.rotation) : [];
  for (const copy of plan.copies) {
    const source = fs.readFileSync(copy.source);
    if (!source.equals(copy.bytes)) problems.push(`${copy.file}: the copy differs from product-design/${copy.file}`);
  }
  return problems;
}

export function redesign(root, { date = today(), dryRun = false, check = verifyRedesign } = {}) {
  if (!isDate(date)) throw new UsageError(`--date must be a date written YYYY-MM-DD, not ${date}`);
  const designDir = path.join(root, "product-design");
  const logFile = path.join(designDir, "DECISION_LOG.md");
  const logText = readIfPresent(logFile);
  if (logText === null) throw new UsageError(`No product-design/DECISION_LOG.md in ${root}`);
  const present = REDESIGN_FILES.filter((file) => fs.existsSync(path.join(designDir, file)));
  if (!present.includes("PRODUCT_BRIEF.md") && !present.includes("DESIGN_DIRECTION.md")) {
    throw new Error("nothing to redesign: product-design/ holds neither PRODUCT_BRIEF.md nor DESIGN_DIRECTION.md (a product without them starts with discover)");
  }

  let name = date;
  for (let n = 2; fs.existsSync(path.join(designDir, "archive", name)); n++) name = `${date}-${n}`;
  const folder = `archive/${name}/`;
  const copies = present.map((file) => {
    const source = path.join(designDir, file);
    return { file, source, target: path.join(designDir, "archive", name, file), bytes: fs.readFileSync(source) };
  });

  const archiveTexts = {};
  for (const archive of readArchives(designDir)) archiveTexts[archive.file] = fs.readFileSync(path.join(designDir, archive.file), "utf8");
  const before = (key, items) => items.filter((item) => {
    const when = DATE_OF[key](item);
    return when !== null && when < date;
  });
  const rotation = planRotation(logText, archiveTexts, before);
  const line = `Redesign: ${date} (${folder})`;
  const newLog = setRedesignLine(rotation.moves.length > 0 ? rotation.logText : logText, line);

  const files = Object.keys(rotation.archives).sort().map((file) => ({
    file,
    entries: rotation.moves.filter((move) => move.key === "entries" && `log/${move.item.year}.md` === file).length,
    resolved: rotation.moves.filter((move) => move.key === "resolved" && `log/${move.item.year}.md` === file).length,
  }));
  const result = {
    date,
    folder,
    copied: present,
    moved: { entries: rotation.moves.filter((move) => move.key === "entries").length, resolved: rotation.moves.filter((move) => move.key === "resolved").length },
    files,
    line,
    written: false,
    problems: check({ rotation, copies }),
  };
  if (result.problems.length > 0 || dryRun) return result;
  writeAll([
    ...copies.map((copy) => [copy.target, copy.bytes]),
    ...Object.entries(rotation.archives).map(([file, text]) => [path.join(designDir, file), text]),
    [logFile, newLog],
  ]);
  result.written = true;
  return result;
}

function formatRedesign(result, dryRun) {
  if (result.problems.length > 0) return ["redesign did not verify; nothing was written:", ...result.problems.map((problem) => `  - ${problem}`)].join("\n");
  const out = dryRun ? ["nothing was written (--dry-run)"] : [];
  out.push(`${dryRun ? "would copy" : "copied"} ${result.copied.length} ${result.copied.length === 1 ? "file" : "files"} to product-design/${result.folder}: ${result.copied.join(", ")}`);
  out.push(`${dryRun ? "would move" : "moved"} ${result.moved.entries} entries and ${result.moved.resolved} answered questions dated before ${result.date}`);
  for (const archive of result.files) out.push(`  ${archive.file}: ${archive.entries} entries, ${archive.resolved} answered questions`);
  out.push(`${dryRun ? "would write" : "wrote"} the line: ${result.line}`);
  if (!dryRun) out.push(`next: append the entry that says the redesign began, names ${result.folder}, and gives the reason`);
  return out.join("\n");
}

// ---------- Refresh block ----------

export function refreshBlock(root, { dryRun = false } = {}) {
  if (readIfPresent(path.join(root, "product-design", "DECISION_LOG.md")) === null) {
    throw new UsageError(`No product-design/DECISION_LOG.md in ${root}`);
  }
  const current = currentBlock();
  return INSTRUCTION_FILES.map((file) => {
    const target = path.join(root, file);
    const text = readIfPresent(target);
    const read = readBlock(text, current.version);
    const entry = { file, state: read.state, replaced: false };
    if (read.state !== "outdated") return entry;
    entry.replaced = true;
    entry.from = read.version;
    entry.to = current.version;
    if (!dryRun) writeAll([[target, text.slice(0, read.start) + current.text + text.slice(read.stop)]]);
    return entry;
  });
}

function formatRefresh(entries, dryRun) {
  return entries
    .map((entry) => {
      if (entry.replaced) return `${entry.file}: ${dryRun ? "would replace" : "replaced"} block ${entry.from ?? "without a version"} with block ${entry.to}`;
      const why = {
        "no-file": "no such file",
        "no-block": "holds no block; nothing was added",
        setup: "holds a setup block; left as it is",
        current: "block is current",
        newer: "block is newer than this skill's; left as it is. The installed skill is older than the project's block",
        broken: "the START and END markers are not one pair; left as it is",
      }[entry.state];
      return `${entry.file}: ${why}`;
    })
    .join("\n");
}

// ---------- Command line ----------

const USAGE = [
  "Usage:",
  "  node project-memory.mjs status <project-root> [--json]",
  "  node project-memory.mjs skills <project-root> [--json]",
  "  node project-memory.mjs rotate <project-root> [--dry-run] [--json]",
  "  node project-memory.mjs refresh-block <project-root> [--dry-run] [--json]",
  "  node project-memory.mjs redesign <project-root> [--date <YYYY-MM-DD>] [--dry-run] [--json]",
].join("\n");

export function main(argv, { check = verifyRotation, checkRedesign = verifyRedesign, skillsFolder, out = console.log, err = console.error } = {}) {
  try {
    const flags = new Set();
    const positional = [];
    const values = { "--date": null };
    for (let index = 0; index < argv.length; index++) {
      const arg = argv[index];
      const name = arg.split("=", 1)[0];
      if (Object.hasOwn(values, name)) {
        if (arg.includes("=")) values[name] = arg.slice(name.length + 1);
        else if (index + 1 >= argv.length) throw new UsageError(`${name} needs a value`);
        else values[name] = argv[++index];
      } else if (arg.startsWith("--")) flags.add(arg);
      else positional.push(arg);
    }
    const [command, root, ...extra] = positional;
    const date = values["--date"];
    if (date !== null && command !== "redesign") throw new UsageError(`--date does not apply to ${command}`);
    for (const flag of flags) if (!["--json", "--dry-run"].includes(flag)) throw new UsageError(`Unknown option ${flag}`);
    if (!command || !root || extra.length > 0) throw new UsageError("A command and one project root are needed");
    const json = flags.has("--json");
    const dryRun = flags.has("--dry-run");
    const resolved = path.resolve(root);
    if (command === "status") {
      if (dryRun) throw new UsageError("--dry-run does not apply to status");
      const report = status(resolved, { skillsFolder });
      out(json ? JSON.stringify(report, null, 2) : formatStatus(report));
      return 0;
    }
    if (command === "skills") {
      if (dryRun) throw new UsageError("--dry-run does not apply to skills");
      if (!fs.existsSync(resolved)) throw new UsageError(`No folder at ${resolved}`);
      const report = projectSkills(resolved, { skillsFolder, declined: readDeclinedOffers(readIfPresent(path.join(resolved, "product-design", "DECISION_LOG.md"))) });
      const registered = fs.existsSync(path.join(resolved, "product-design", "SKILLS.md"));
      out(json ? JSON.stringify(report, null, 2) : formatSkills(report, registered));
      return 0;
    }
    if (command === "rotate") {
      const result = rotate(resolved, { dryRun, check });
      out(json ? JSON.stringify(result, null, 2) : formatRotate(result, dryRun));
      return result.problems.length > 0 ? 2 : 0;
    }
    if (command === "refresh-block") {
      const entries = refreshBlock(resolved, { dryRun });
      out(json ? JSON.stringify(entries, null, 2) : formatRefresh(entries, dryRun));
      return 0;
    }
    if (command === "redesign") {
      const result = redesign(resolved, { date: date ?? today(), dryRun, check: checkRedesign });
      out(json ? JSON.stringify(result, null, 2) : formatRedesign(result, dryRun));
      return result.problems.length > 0 ? 2 : 0;
    }
    throw new UsageError(`Unknown command ${command}`);
  } catch (error) {
    err(error instanceof UsageError ? `${error.message}\n${USAGE}` : `project-memory: ${error.message}`);
    return 1;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
