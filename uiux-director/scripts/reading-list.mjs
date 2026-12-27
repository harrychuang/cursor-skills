#!/usr/bin/env node
// Prints the sections of this skill's reference files that one kind of request needs, so that a
// session reads those and not every file a step links to. What each request needs is listed in
// references/reading-list.md; this script only reads that list and prints the sections it names.
//
//   node reading-list.mjs <list>                       the sections of one list (build, review, ...)
//   node reading-list.mjs <list> --after <list>[,...]  leave out what those lists already printed
//   node reading-list.mjs --section "<file> › <Heading>" [--section ...]
//   node reading-list.mjs --sizes [--json]             characters per list, against each limit
//   node reading-list.mjs --check                      what is wrong with the list file, if anything
//
// A list can name another skill with a line "Skill: <name> — <when>": the output then says, before
// anything else, when that skill is read too and where its SKILL.md is.
//
// It reads only the skill's own folder, looks whether a named skill sits beside it, and writes nothing. Exit code 1: unknown list, a section
// that does not exist, or no argument.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKILL_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const LIST_FILE = "reading-list.md";

export class UsageError extends Error {}

const count = (text) => Array.from(text).length;
const plain = (name) => name.replace(/`/g, "").trim();
// A heading answers to its text without a translation in parentheses, and to the part before a colon.
const headingName = (line) =>
  line
    .replace(/^#{1,6}\s+/, "")
    .replace(/\s*[（(][^（()）]*[)）]\s*$/, "")
    .trim();
const sameHeading = (heading, wanted) => {
  const a = plain(heading).toLowerCase();
  const b = plain(wanted).toLowerCase();
  return a === b || (a.includes(": ") && a.split(": ")[0] === b);
};

// The headings of a text that open a section: those outside code fences and HTML comments.
export function headingLines(text) {
  const lines = text.split("\n");
  const found = [];
  let fence = null;
  let comment = false;
  lines.forEach((line, index) => {
    if (comment) {
      if (line.includes("-->")) comment = false;
      return;
    }
    const mark = line.match(/^(```|~~~)/);
    if (mark) {
      fence = fence === null ? mark[1] : fence === mark[1] ? null : fence;
      return;
    }
    if (fence !== null) return;
    if (/^\s*<!--/.test(line) && !line.includes("-->")) {
      comment = true;
      return;
    }
    const heading = line.match(/^(#{1,6})\s+\S/);
    if (heading) found.push({ index, level: heading[1].length, name: headingName(line) });
  });
  return { lines, found };
}

// One section: from its heading to the next heading of the same or a higher level.
export function extractSection(text, wanted) {
  const { lines, found } = headingLines(text);
  const at = found.findIndex((heading) => heading.level >= 2 && sameHeading(heading.name, wanted));
  if (at < 0) return null;
  const next = found.slice(at + 1).find((heading) => heading.level <= found[at].level);
  const end = next ? next.index : lines.length;
  let last = end;
  while (last > found[at].index + 1 && lines[last - 1].trim() === "") last--;
  return { start: found[at].index, end, level: found[at].level, text: lines.slice(found[at].index, last).join("\n") };
}

// "file.md › Heading", "file.md" (the whole file), or "list: name".
function parseEntry(raw) {
  const text = plain(raw);
  const list = text.match(/^list:\s*(.+)$/i);
  if (list) return { list: list[1].trim() };
  const section = text.match(/^([\w.-]+\.md)(?:\s+›\s+(.+))?$/);
  if (!section) return null;
  return { file: section[1], heading: section[2] ? section[2].trim() : null };
}

// The lists of reading-list.md: one per `##` heading, with its limit, the lists it starts with,
// the sections it always needs, and the cases that need more.
export function parseReadingList(text) {
  const { lines, found } = headingLines(text);
  const lists = [];
  const tops = found.filter((heading) => heading.level === 2);
  tops.forEach((heading, i) => {
    const end = tops[i + 1] ? tops[i + 1].index : lines.length;
    const list = { name: plain(heading.name), limit: null, includes: [], skills: [], entries: [], cases: [], problems: [] };
    for (const line of lines.slice(heading.index + 1, end)) {
      const limit = line.match(/^Limit:\s*([\d,]+)\s+characters/i);
      if (limit) list.limit = Number(limit[1].replace(/,/g, ""));
      const includes = line.match(/^Includes:\s*(.+)$/i);
      if (includes) list.includes = includes[1].split(",").map(plain).filter(Boolean);
      const skill = line.match(/^Skill:\s*(.*)$/i);
      if (skill) {
        const parts = skill[1].match(/^`?([a-z0-9][a-z0-9-]*)`?\s+—\s+(\S.*)$/);
        if (parts) list.skills.push({ name: parts[1], when: parts[2].trim() });
        else list.problems.push(`not a skill and when it is read: ${skill[1]}`);
      }
      const bullet = line.match(/^- (.+)$/);
      if (bullet) {
        const entry = parseEntry(bullet[1]);
        if (entry && !entry.list) list.entries.push(entry);
        else list.problems.push(`not a section: ${bullet[1]}`);
      }
      if (/^\|/.test(line) && !/^\|[\s:|-]+\|?\s*$/.test(line)) {
        const cells = line.replace(/^\|/, "").replace(/\|\s*$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim());
        if (cells.length < 2 || /^when$/i.test(cells[0])) continue;
        const needs = cells[1].split(";").map((part) => part.trim()).filter(Boolean).map((part) => ({ raw: part, entry: parseEntry(part) }));
        for (const need of needs) if (!need.entry) list.problems.push(`not a section or a list: ${need.raw}`);
        list.cases.push({ when: cells[0], needs: needs.filter((need) => need.entry).map((need) => need.entry) });
      }
    }
    lists.push(list);
  });
  return lists;
}

// The skill as this script sees it: its lists and a reader for its reference files.
export function loadSkill(dir = SKILL_DIR) {
  const references = path.join(dir, "references");
  const cache = new Map();
  const read = (file) => {
    if (!cache.has(file)) {
      let text = null;
      try {
        text = fs.readFileSync(path.join(references, path.basename(file)), "utf8");
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      cache.set(file, text);
    }
    return cache.get(file);
  };
  const text = read(LIST_FILE);
  if (text === null) throw new UsageError(`No references/${LIST_FILE} in ${dir}`);
  const files = fs.readdirSync(references).filter((name) => name.endsWith(".md")).sort();
  // Where another skill's SKILL.md is when it sits beside this one, or null.
  const locate = (name) => {
    const file = path.join(path.resolve(dir), "..", name, "SKILL.md");
    return fs.existsSync(file) ? file : null;
  };
  return { lists: parseReadingList(text), read, files, locate };
}

function findList(skill, name) {
  const list = skill.lists.find((candidate) => candidate.name.toLowerCase() === plain(name).toLowerCase());
  if (!list) throw new UsageError(`No list named "${name}". The lists are: ${skill.lists.map((candidate) => candidate.name).join(", ")}`);
  return list;
}

// One entry as text with the lines it covers, or an error naming what is missing.
export function resolveEntry(skill, entry) {
  const text = skill.read(entry.file);
  if (text === null) throw new UsageError(`${entry.file} is not a reference file of this skill`);
  if (!entry.heading) {
    const body = text.replace(/\n+$/, "");
    return { file: entry.file, heading: null, label: entry.file, start: 0, end: text.split("\n").length, text: body };
  }
  const section = extractSection(text, entry.heading);
  if (!section) throw new UsageError(`${entry.file} has no section "${entry.heading}"`);
  return { file: entry.file, heading: entry.heading, label: `${entry.file} › ${entry.heading}`, ...section };
}

// The entries of a list in order: those of the lists it starts with, then its own.
function entriesOf(skill, name, seen = new Set()) {
  const list = findList(skill, name);
  if (seen.has(list.name)) return [];
  seen.add(list.name);
  return [...list.includes.flatMap((included) => entriesOf(skill, included, seen)), ...list.entries];
}

// The other skills a list names, with those of the lists it starts with.
function skillsOf(skill, name, seen = new Set()) {
  const list = findList(skill, name);
  if (seen.has(list.name)) return [];
  seen.add(list.name);
  return [...list.includes.flatMap((included) => skillsOf(skill, included, seen)), ...list.skills];
}

// Adds a section unless lines already taken hold all of it. Returns the sections already taken
// that lie inside it, or null when it was not added.
function take(taken, section) {
  const ranges = taken.get(section.file) ?? [];
  if (ranges.some((range) => range.start <= section.start && section.end <= range.end)) return null;
  const inside = ranges.filter((range) => section.start <= range.start && range.end <= section.end);
  ranges.push({ start: section.start, end: section.end, label: section.label });
  taken.set(section.file, ranges);
  return inside;
}

// A section without the parts printed before it: one line names each part that was left out.
function without(skill, section, inside) {
  if (inside.length === 0) return section;
  const lines = skill.read(section.file).split("\n");
  const kept = [];
  let at = section.start;
  for (const range of [...inside].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (range.start < at) continue;
    kept.push(...lines.slice(at, range.start), `(already printed: ${range.label})`, "");
    at = range.end;
  }
  kept.push(...lines.slice(at, section.end));
  while (kept.length > 0 && kept[kept.length - 1].trim() === "") kept.pop();
  return { ...section, text: kept.join("\n") };
}

// What a list prints: its sections, each once, without those the `after` lists already printed.
// A section that holds one printed before it is printed without that part.
export function collect(skill, name, after = []) {
  const taken = new Map();
  const skipped = [];
  for (const earlier of after) for (const entry of entriesOf(skill, earlier)) take(taken, resolveEntry(skill, entry));
  const before = new Set([...taken.values()].flat());
  const sections = [];
  for (const entry of entriesOf(skill, name)) {
    const section = resolveEntry(skill, entry);
    const inside = take(taken, section);
    if (inside === null) {
      const holder = taken.get(section.file).find((range) => range.start <= section.start && section.end <= range.end);
      if (before.has(holder)) skipped.push(section.label);
      continue;
    }
    for (const range of inside) if (before.has(range)) skipped.push(range.label);
    sections.push(without(skill, section, inside));
  }
  const list = findList(skill, name);
  // A case names only what is still to read: a section printed here or by an `after` list is left
  // out of it, and a case with nothing left is not named.
  const held = (need) => {
    if (need.list) return false;
    const section = resolveEntry(skill, need);
    return (taken.get(section.file) ?? []).some((range) => range.start <= section.start && section.end <= range.end);
  };
  const cases = [...list.cases, ...list.includes.flatMap((included) => findList(skill, included).cases)]
    .map((item) => ({ ...item, needs: item.needs.filter((need) => !held(need)) }))
    .filter((item) => item.needs.length > 0);
  return { list, sections, skipped, cases, characters: sections.reduce((sum, section) => sum + count(section.text), 0) };
}

// For each list: what it holds, what reading its files whole would cost, and its limit.
export function sizes(skill) {
  return skill.lists.map((list) => {
    const { sections, characters } = collect(skill, list.name);
    const files = [...new Set(sections.map((section) => section.file))];
    return {
      list: list.name,
      sections: sections.length,
      files: files.length,
      characters,
      wholeFiles: files.reduce((sum, file) => sum + count(skill.read(file)), 0),
      limit: list.limit,
    };
  });
}

// What is wrong with the list file: an entry that names nothing, a list over its limit, and a
// section of a reference file that no list and no case names, so that it could never be read.
export function problems(skill) {
  const out = [];
  const named = new Map();
  const isList = (name) => skill.lists.some((list) => list.name.toLowerCase() === plain(name).toLowerCase());
  for (const list of skill.lists) {
    for (const problem of list.problems) out.push(`${list.name}: ${problem}`);
    if (list.limit === null) out.push(`${list.name}: no Limit line`);
    for (const included of list.includes) if (!isList(included)) out.push(`${list.name}: includes "${included}", which is not a list`);
    for (const entry of [...list.entries, ...list.cases.flatMap((item) => item.needs)]) {
      if (entry.list) {
        if (!isList(entry.list)) out.push(`${list.name}: "${entry.list}" is not a list`);
        continue;
      }
      try {
        const section = resolveEntry(skill, entry);
        if (!named.has(entry.file)) named.set(entry.file, []);
        named.get(entry.file).push({ start: section.start, end: section.end });
      } catch (error) {
        if (!(error instanceof UsageError)) throw error;
        out.push(`${list.name}: ${error.message}`);
      }
    }
  }
  if (out.length === 0) {
    for (const row of sizes(skill)) {
      if (row.limit !== null && row.characters > row.limit) out.push(`${row.list} holds ${number(row.characters)} characters; its limit is ${number(row.limit)}`);
    }
  }
  for (const file of skill.files ?? []) {
    if (file === LIST_FILE) continue;
    const { lines, found } = headingLines(skill.read(file));
    const ranges = named.get(file) ?? [];
    const held = (start, end) => ranges.some((range) => range.start <= start && end <= range.end);
    const endOf = (at) => (found.slice(at + 1).find((heading) => heading.level <= found[at].level) ?? { index: lines.length }).index;
    found.forEach((heading, at) => {
      if (heading.level !== 2 || /^when to read$/i.test(heading.name)) return;
      const end = endOf(at);
      if (held(heading.index, end)) return;
      const children = found.map((child, index) => ({ child, index })).filter(({ child }) => child.level === 3 && child.index > heading.index && child.index < end);
      if (children.length > 0 && children.every(({ child, index }) => held(child.index, endOf(index)))) return;
      out.push(`${file} › ${heading.name} is named by no list and no case`);
    });
  }
  return out;
}

const number = (value) => value.toLocaleString("en-US");
const quote = (value) => `"${value}"`;
const plural = (value, noun) => `${number(value)} ${noun}${value === 1 ? "" : "s"}`;


export function format(skill, name, after, script) {
  const result = collect(skill, name, after);
  const files = new Set(result.sections.map((section) => section.file)).size;
  const out = [
    `uiux-director reading list: ${result.list.name}`,
    `${plural(result.sections.length, "section")} from ${plural(files, "reference file")}, ${number(result.characters)} characters.`,
    `This is all the reference text this request needs: do not open these files as well. SKILL.md and the project's product-design/ documents are read as usual.`,
    `Where this output is cut short as you read it, send it to a temporary file and read that file whole.`,
  ];
  if (result.skipped.length > 0) out.push(`Already printed for ${after.join(", ")} and not repeated: ${result.skipped.join("; ")}.`);
  const ran = [...after, result.list.name].join(",");
  out.push(`A later request in this session that resolves another mode: run its list with --after ${ran}, so that nothing here is printed twice.`);
  const others = skillsOf(skill, name);
  if (others.length > 0) {
    out.push("", "OTHER SKILLS, decide now and again when the request grows. When one applies, read its SKILL.md whole and follow it, unless this session has read it or the project's SKILLS.md replaces or disables it. Do not ask the person whether to use it, and do not announce it.");
    for (const other of others) {
      const file = skill.locate ? skill.locate(other.name) : null;
      out.push(`- ${other.name}: ${other.when} ${file ? `File: ${quote(file)}` : "It is not beside this skill: load it when this session has it; otherwise companion-skills.md › Is A Companion Present applies."}`);
    }
  }
  if (result.cases.length > 0) {
    out.push("", `Read more only when one of these happens. Each line ends with the arguments for: node ${quote(script)}`);
    for (const item of result.cases) {
      const sections = item.needs.filter((need) => !need.list);
      const commands = item.needs.filter((need) => need.list).map((need) => `${need.list} --after ${ran}`);
      if (sections.length > 0) commands.unshift(sections.map((need) => `--section ${quote(need.heading ? `${need.file} › ${need.heading}` : need.file)}`).join(" "));
      out.push(`- ${item.when}: ${commands.join("  and then  ")}`);
    }
  }
  for (const section of result.sections) out.push("", `===== ${section.label} =====`, section.text);
  return out.join("\n");
}

function formatSizes(rows) {
  const table = [["list", "sections", "characters", "whole files", "limit"], ...rows.map((row) => [row.list, String(row.sections), number(row.characters), number(row.wholeFiles), row.limit === null ? "none" : number(row.limit)])];
  const widths = table[0].map((_, column) => Math.max(...table.map((row) => row[column].length)));
  const lines = table.map((row) => row.map((cell, column) => (column === 0 ? cell.padEnd(widths[column]) : cell.padStart(widths[column]))).join("  "));
  const over = rows.filter((row) => row.limit !== null && row.characters > row.limit);
  for (const row of over) lines.push(`over its limit: ${row.list} holds ${number(row.characters)} characters; the limit is ${number(row.limit)}`);
  return lines.join("\n");
}

export function main(argv, { skill = null, script = process.argv[1] ?? "reading-list.mjs", write = (text) => console.log(text) } = {}) {
  const names = [];
  const sections = [];
  let after = [];
  let wantSizes = false;
  let wantCheck = false;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--sizes") wantSizes = true;
    else if (arg === "--check") wantCheck = true;
    else if (arg === "--json") json = true;
    else if (arg === "--after" || arg === "--section") {
      const value = argv[++i];
      if (value === undefined) throw new UsageError(`${arg} needs a value`);
      if (arg === "--after") after = value.split(",").map(plain).filter(Boolean);
      else sections.push(value);
    } else if (arg.startsWith("--")) throw new UsageError(`Unknown option ${arg}`);
    else names.push(arg);
  }
  const loaded = skill ?? loadSkill();
  if (wantCheck) {
    const found = problems(loaded);
    if (found.length > 0) throw new UsageError(found.join("\n"));
    write("reading-list.md: every entry names a section, every list is within its limit, and every section has a place");
    return;
  }
  if (wantSizes) {
    const rows = sizes(loaded);
    write(json ? JSON.stringify(rows, null, 2) : formatSizes(rows));
    return;
  }
  if (sections.length > 0 && names.length === 0) {
    const resolved = sections.map((raw) => {
      const entry = parseEntry(raw);
      if (!entry || entry.list) throw new UsageError(`Not a section: ${raw}. Write it as "file.md › Heading"`);
      return resolveEntry(loaded, entry);
    });
    write(resolved.map((section) => `===== ${section.label} =====\n${section.text}`).join("\n\n"));
    return;
  }
  if (names.length !== 1 || sections.length > 0) {
    throw new UsageError(`Usage: node reading-list.mjs <list> [--after <list>[,<list>]] | --section "<file> › <Heading>" | --sizes [--json] | --check. The lists are: ${loaded.lists.map((list) => list.name).join(", ")}`);
  }
  for (const earlier of after) findList(loaded, earlier);
  write(format(loaded, names[0], after, script));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  }
}
