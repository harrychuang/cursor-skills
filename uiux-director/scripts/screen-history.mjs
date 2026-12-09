#!/usr/bin/env node
// Keeps one screenshot of each changed screen in a project's product-design/history/, with an
// index, so that how a screen came to look the way it does can be told later. When to keep one,
// and what to write, is in references/screen-history.md; this script does the mechanical part.
//
//   node screen-history.mjs add <project root> --screen "<name>" --image <png> --change "<one sentence>"
//        [--state "<state>"] [--feature "<name>"] [--mode <mode>] [--folder <name>]
//        [--date <YYYY-MM-DD>] [--commit <text>] [--resized] [--json]
//   node screen-history.mjs list <project root> [--screen "<name>"] [--feature "<name>"] [--json]
//   node screen-history.mjs check <project root> [--json]
//
// It writes only inside <project root>/product-design/history/ and never rewrites or deletes a
// row or a file there. Exit code 1: an argument that is missing or not valid, a file that is not
// a PNG, a project without product-design/, or a problem that `check` found.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export class UsageError extends Error {}

export const INDEX_FILE = "INDEX.md";
export const MODES = ["discover", "build", "review", "fix", "feature-change", "designer-check", "handoff", "baseline", "rebuilt"];
// An image past this size is reported, not refused. A default: it has not been tuned on real projects.
export const LARGE_BYTES = 1_500_000;

const COLUMNS = ["date", "screen", "state", "feature", "mode", "change", "size", "commit", "file"];
const HEADERS = { date: "Date", screen: "Screen", state: "State", feature: "Feature", mode: "Mode", change: "Change", size: "Size", commit: "Commit", file: "File" };
// The headings of the index carry a translation when the document language is Chinese, in the
// script it names. A bare `zh` is read as Traditional, the language this skill offers first.
const TRANSLATIONS = {
  hant: { title: "畫面歷史", snapshots: "畫面紀錄", date: "日期", screen: "畫面", state: "狀態", feature: "功能", mode: "模式", change: "看得出來的改變", size: "尺寸", file: "檔案" },
  hans: { title: "画面历史", snapshots: "画面记录", date: "日期", screen: "画面", state: "状态", feature: "功能", mode: "模式", change: "看得出来的改变", size: "尺寸", file: "文件" },
};
const FOLDER_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NONE = "—";
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const number = (value) => value.toLocaleString("en-US");
const historyDir = (root) => path.join(root, "product-design", "history");

// The pixel size of a PNG, or null when the bytes are not a PNG.
export function readPng(buffer) {
  if (buffer.length < 24 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE) || buffer.toString("latin1", 12, 16) !== "IHDR") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

// A value as one line of text; an empty one is written as a dash.
const clean = (value) => {
  const text = String(value ?? "").replace(/\s*\n\s*/g, " ").trim();
  return text === "" ? NONE : text;
};
const escaped = (text) => text.replace(/\|/g, "\\|");
const cellsOf = (line) => line.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split(/(?<!\\)\|/).map((part) => part.replace(/\\\|/g, "|").trim());

// The rows of an index, in the order they were written.
export function parseIndex(text) {
  const rows = [];
  for (const line of text.split("\n")) {
    if (!/^\s*\|/.test(line) || /^\s*\|[\s:|-]+\|?\s*$/.test(line)) continue;
    const cells = cellsOf(line);
    if (/^date\b/i.test(cells[0])) continue;
    rows.push(Object.fromEntries(COLUMNS.map((name, at) => [name, cells[at] ?? NONE])));
  }
  return rows;
}

// Oldest first; rows of one date stay in the order they were written.
const byDate = (rows) => rows.map((row, at) => ({ row, at })).sort((a, b) => (a.row.date < b.row.date ? -1 : a.row.date > b.row.date ? 1 : a.at - b.at)).map(({ row }) => row);

function readIndex(root) {
  const file = path.join(historyDir(root), INDEX_FILE);
  return fs.existsSync(file) ? parseIndex(fs.readFileSync(file, "utf8")) : null;
}

function readLogText(root) {
  try {
    return fs.readFileSync(path.join(root, "product-design", "DECISION_LOG.md"), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return "";
  }
}

function translationFor(logText) {
  const tag = (logText.match(/^Document Language:\s*([A-Za-z-]+)/im) ?? [])[1] ?? "";
  if (/^zh-(hans|cn|sg)\b/i.test(tag)) return TRANSLATIONS.hans;
  return /^zh\b/i.test(tag) ? TRANSLATIONS.hant : {};
}

function newIndex(logText) {
  const words = translationFor(logText);
  const name = (english, translation) => (translation ? `${english}（${translation}）` : english);
  return [
    `# ${name("Screen History", words.title)}`,
    "",
    "<!--",
    "Written by uiux-director's scripts/screen-history.mjs: one row per screenshot kept after a screen changed. Rows are appended and never rewritten.",
    "- Screen, State, and Feature are named as EXPERIENCE_MAP.md names them; `default` is the state a screen opens in.",
    "- Change says what a viewer sees on this screenshot that differs from the one before it. Why it changed is in DECISION_LOG.md, in the entry of the same date and mode that names this screen.",
    "- Mode `baseline` is a screen as it was before its first recorded change; `rebuilt` is a screenshot made later from an old commit.",
    "- Commit is the project's commit when the screenshot was taken; a `+` after it means the change itself was not committed yet.",
    "- File is relative to this folder. This file is not read before UI work (uiux-director/references/screen-history.md › Reading The History).",
    "-->",
    "",
    `## ${name("Snapshots", words.snapshots)}`,
    "",
    `| ${COLUMNS.map((column) => name(HEADERS[column], words[column])).join(" | ")} |`,
    `| ${COLUMNS.map(() => "---").join(" | ")} |`,
    "",
  ].join("\n");
}

function git(root, args) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}

// The project's short HEAD, with a `+` when files outside product-design/ have uncommitted changes.
export function readCommit(root) {
  try {
    const head = git(root, ["rev-parse", "--short", "HEAD"]);
    const dirty = git(root, ["status", "--porcelain", "--", ".", ":(exclude)product-design"]) !== "";
    return `${head}${dirty ? "+" : ""}`;
  } catch {
    return NONE;
  }
}

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");

// The folder a screen's files go to: the one its earlier rows use, the one asked for, or one made from its name.
function folderFor(rows, screen, asked) {
  const earlier = rows.filter((row) => row.screen === screen).at(-1);
  if (earlier) {
    // The folder comes from a file a person can edit: it is used only when it is a plain folder name.
    const folder = path.posix.dirname(earlier.file);
    if (!FOLDER_NAME.test(folder)) throw new UsageError(`The index places ${screen} in "${folder}" (the row of ${earlier.date}), which is not a folder inside history/. Nothing was kept`);
    return folder;
  }
  const taken = new Set(rows.map((row) => path.posix.dirname(row.file)));
  if (asked) {
    if (taken.has(asked)) throw new UsageError(`The folder ${asked} already holds the screenshots of another screen. Give this screen another --folder`);
    return asked;
  }
  const base = slug(screen);
  if (base === "") {
    let n = taken.size + 1;
    while (taken.has(`screen-${n}`)) n++;
    return `screen-${n}`;
  }
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
  return name;
}

function totals(root, rows) {
  let bytes = 0;
  for (const row of rows) {
    try {
      bytes += fs.statSync(path.join(historyDir(root), row.file)).size;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  return { snapshots: rows.length, screens: new Set(rows.map((row) => row.screen)).size, bytes };
}

const isDate = (text) => {
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
};
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

// Whether the project's log says that it keeps no screen history.
export const keepsNone = (logText) => /^Screen history:\s*declined/im.test(logText ?? "");

// Stores one screenshot and its row, unless the project declined or the image is the one already kept.
export function add(root, options = {}) {
  const design = path.join(root, "product-design");
  if (!fs.existsSync(design) || !fs.statSync(design).isDirectory()) throw new UsageError(`No product-design/ folder in ${root}`);
  for (const name of ["screen", "image", "change"]) {
    if (!options[name] || String(options[name]).trim() === "") throw new UsageError(`add needs --${name}`);
  }
  const screen = clean(options.screen);
  const state = clean(options.state ?? "default");
  const mode = options.mode ?? "build";
  if (!MODES.includes(mode)) throw new UsageError(`--mode ${mode} is not one of: ${MODES.join(", ")}`);
  const date = options.date ?? today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isDate(date)) throw new UsageError(`--date ${date} is not a date written as YYYY-MM-DD`);
  if (options.folder !== undefined && !FOLDER_NAME.test(options.folder)) {
    throw new UsageError(`--folder ${options.folder} is not lowercase letters and digits joined by single hyphens, such as alerts-sheet`);
  }
  let image;
  try {
    image = fs.readFileSync(options.image);
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "EISDIR") throw error;
    throw new UsageError(`No image at ${options.image}`);
  }
  const size = readPng(image);
  if (!size) throw new UsageError(`${options.image} is not a PNG file`);

  const logText = readLogText(root);
  if (keepsNone(logText)) return { outcome: "declined" };

  const existing = readIndex(root);
  const rows = existing ?? [];
  const sizeText = `${size.width}×${size.height}`;
  const previous = byDate(rows.filter((row) => row.screen === screen && row.state === state)).at(-1) ?? null;
  if (previous) {
    try {
      if (fs.readFileSync(path.join(historyDir(root), previous.file)).equals(image)) return { outcome: "unchanged", file: previous.file };
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    // Two sizes of one screen cannot be compared, and a row cannot be taken back: say so before storing.
    if (previous.size !== sizeText && !options.resized) return { outcome: "size-mismatch", size, previous: previous.size, file: previous.file };
  }

  const folder = folderFor(rows, screen, options.folder);
  const target = path.join(historyDir(root), folder);
  fs.mkdirSync(target, { recursive: true });
  // The next number of that date, counted over the files and the rows, so that a deleted file's name is not given again.
  const numbered = new RegExp(`^${date}-(\\d+)\\.png$`);
  const names = [...fs.readdirSync(target), ...rows.filter((row) => path.posix.dirname(row.file) === folder).map((row) => path.posix.basename(row.file))];
  const taken = names.map((name) => name.match(numbered)).filter(Boolean).map((match) => Number(match[1]));
  const file = `${folder}/${date}-${Math.max(0, ...taken) + 1}.png`;
  fs.writeFileSync(path.join(historyDir(root), file), image, { flag: "wx" });

  const row = { date, screen, state, feature: clean(options.feature), mode, change: clean(options.change), size: sizeText, commit: clean(options.commit ?? readCommit(root)), file };
  const indexFile = path.join(historyDir(root), INDEX_FILE);
  const current = existing === null ? newIndex(logText) : fs.readFileSync(indexFile, "utf8");
  fs.writeFileSync(indexFile, `${current.replace(/\n*$/, "\n")}| ${COLUMNS.map((column) => escaped(row[column])).join(" | ")} |\n`);

  return {
    outcome: "kept",
    file,
    size,
    bytes: image.length,
    first: existing === null,
    sizeChanged: previous && previous.size !== sizeText ? previous.size : null,
    large: image.length > LARGE_BYTES,
    totals: totals(root, [...rows, row]),
  };
}

// The rows of the history, oldest first, of one screen or one feature when asked. Null without an index.
export function list(root, { screen, feature } = {}) {
  const rows = readIndex(root);
  if (rows === null) return null;
  return byDate(rows).filter((row) => (screen === undefined || row.screen === clean(screen)) && (feature === undefined || row.feature === clean(feature)));
}

// Rows without their file, files without a row, and the totals. Null without an index.
export function check(root) {
  const rows = readIndex(root);
  if (rows === null) return null;
  const dir = historyDir(root);
  const named = new Set(rows.map((row) => row.file));
  const missing = rows.filter((row) => !fs.existsSync(path.join(dir, row.file)));
  const unlisted = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(path.join(dir, folder), { withFileTypes: true })) {
      const name = folder === "" ? entry.name : `${folder}/${entry.name}`;
      if (entry.isDirectory()) walk(name);
      else if (entry.name.toLowerCase().endsWith(".png") && !named.has(name)) unlisted.push(name);
    }
  };
  walk("");
  return { missing, unlisted: unlisted.sort(), totals: totals(root, rows) };
}

const totalsLine = (sum) => `history: ${number(sum.snapshots)} snapshot${sum.snapshots === 1 ? "" : "s"} of ${number(sum.screens)} screen${sum.screens === 1 ? "" : "s"}, ${number(sum.bytes)} bytes`;

function formatAdd(result) {
  if (result.outcome === "declined") return "declined: this project keeps no screen history (DECISION_LOG.md, Screen history: declined); nothing was kept";
  if (result.outcome === "unchanged") return `unchanged: the image is the same as history/${result.file}; nothing was kept`;
  if (result.outcome === "size-mismatch") {
    return `size-mismatch: this image is ${result.size.width}×${result.size.height} and the previous snapshot of this screen and state (history/${result.file}) is ${result.previous}; nothing was kept. Render at ${result.previous} and add again, or add --resized when the viewport was changed on purpose`;
  }
  const out = [`kept: history/${result.file} (${result.size.width}×${result.size.height}, ${number(result.bytes)} bytes)`];
  if (result.first) out.push("first: this is the project's first snapshot; say so once (screen-history.md › Saying It Once)");
  if (result.sizeChanged) out.push(`size-changed: the previous snapshot of this screen and state is ${result.sizeChanged}; kept because --resized was given`);
  if (result.large) out.push(`large: over ${number(LARGE_BYTES)} bytes; render at the viewport's own size, not a multiple of it`);
  out.push(totalsLine(result.totals));
  return out.join("\n");
}

const formatRow = (row) => `${row.date}  ${row.screen} [${row.state}]  ${row.mode}  ${row.change}  history/${row.file}  (${row.size}, ${row.commit}${row.feature === NONE ? "" : `, ${row.feature}`})`;

const USAGE = 'Usage: node screen-history.mjs add <project root> --screen "<name>" --image <png> --change "<one sentence>" [--state "<state>"] [--feature "<name>"] [--mode <mode>] [--folder <name>] [--date <YYYY-MM-DD>] [--commit <text>] [--resized] | list <project root> [--screen "<name>"] [--feature "<name>"] | check <project root>. Add --json for JSON.';
const VALUE_OPTIONS = ["screen", "image", "change", "state", "feature", "mode", "folder", "date", "commit"];

export function main(argv, { write = (text) => console.log(text) } = {}) {
  const [command, ...rest] = argv;
  const options = {};
  const positional = [];
  let json = false;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === "--json") json = true;
    else if (arg === "--resized") options.resized = true;
    else if (arg.startsWith("--")) {
      const name = arg.slice(2);
      if (!VALUE_OPTIONS.includes(name)) throw new UsageError(`Unknown option ${arg}`);
      const value = rest[++i];
      if (value === undefined) throw new UsageError(`${arg} needs a value`);
      options[name] = value;
    } else positional.push(arg);
  }
  if (!["add", "list", "check"].includes(command) || positional.length !== 1) throw new UsageError(USAGE);
  const root = path.resolve(positional[0]);
  if (command === "add") {
    const result = add(root, options);
    write(json ? JSON.stringify(result, null, 2) : formatAdd(result));
    return 0;
  }
  if (command === "list") {
    const rows = list(root, { screen: options.screen, feature: options.feature });
    if (json) write(JSON.stringify(rows ?? [], null, 2));
    else if (rows === null) write("no screen history yet");
    else if (rows.length === 0) write("no snapshot matches");
    else write(rows.map(formatRow).join("\n"));
    return 0;
  }
  const result = check(root);
  if (result === null) {
    write(json ? JSON.stringify({ missing: [], unlisted: [], totals: { snapshots: 0, screens: 0, bytes: 0 } }, null, 2) : "no screen history yet");
    return 0;
  }
  if (json) write(JSON.stringify({ missing: result.missing.map((row) => row.file), unlisted: result.unlisted, totals: result.totals }, null, 2));
  else {
    const out = [
      ...result.missing.map((row) => `missing: history/${row.file} (the row of ${row.date}, ${row.screen} [${row.state}])`),
      ...result.unlisted.map((file) => `not in the index: history/${file}`),
      totalsLine(result.totals),
    ];
    if (result.missing.length === 0 && result.unlisted.length === 0) out.unshift("ok: every row has its file and every file has a row");
    write(out.join("\n"));
  }
  return result.missing.length > 0 || result.unlisted.length > 0 ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  }
}
