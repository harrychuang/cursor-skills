#!/usr/bin/env node
// Tells how a screen or a feature came to look the way it does. It gathers the snapshots kept in
// product-design/history/ and the log entries of their dates into a story file, builds one
// self-contained page to present from, in the product's own colors, type, shape, and motion, and
// photographs that page or films it. What goes into a story, and how its sentences are written, is
// in references/story-legacy.md; this script does the mechanical part.
//
//   node story.mjs draft <project root> (--feature "<name>" | --screen "<name>") [--state "<state>"] [--name <slug>] [--log]
//   node story.mjs build <project root> <story.json>
//   node story.mjs frames <story.html> [--out <folder>] [--chrome <path>]
//   node story.mjs video <story.html> [--out <file.mp4>] [--speed <n>] [--music <file>] [--chrome <path>] [--ffmpeg <path>]
//
// `draft` and `build` write only inside <project root>/product-design/stories/; `draft` also reads
// the project's style sheets for its design tokens. `frames` and `video` write next to the page,
// or where --out says. The film is the page's own film view, played: the people's words, the AI's
// work, and uiux-director's records beside the screen as it changes, on the story's time line. A
// browser draws it frame by frame through its DevTools pipe and ffmpeg joins the frames, with the
// team's own music under it when --music names a track. Nothing is downloaded or installed.
// Exit code 1: an argument or a story file that is not valid. Exit code 2: the browser or ffmpeg
// that `frames` and `video` need was not found, or did not finish.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cells, sectionItems, splitSections } from "./project-memory.mjs";
import { MODES, UsageError, keepsNone, list, readPng } from "./screen-history.mjs";

const TEMPLATE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets", "story.template.html");
const STAGE = { width: 1920, height: 1080 };
// Defaults with no measurement behind them: the film's frame rate, how fast a viewer is taken to
// read (1 is about five Chinese characters or three words a second; 0.8 gives a fifth more time),
// and past how many steps a story is reported as long.
export const FPS = 30;
export const SPEED = 1;
export const LONG_STORY = 12;
const NONE = "—";

// The page's own labels, by the script the story file's language names. A bare `zh` is read as
// Traditional, the language this skill offers first; every other language gets English.
const LABELS = {
  hant: {
    before: "之前",
    now: "這一版",
    why: "為什麼改",
    what: "改了什麼",
    basis: "依據",
    options: "考慮過的做法",
    start: "起點",
    decidedBy: "誰決定",
    noReason: "紀錄裡沒有寫原因。",
    noPicture: "這一步沒有留下畫面",
    nowTitle: "現在",
    openTitle: "還在等的決定",
    timelineTitle: "決策時間軸",
    decisionCount: (n) => `${n} 個決定`,
    rail: "投影片",
    play: "播放影片",
    pause: "暫停",
    keys: "← → 下一步　P 播放影片　F 全螢幕",
    reelKeys: "空白鍵 暫停／播放　← → 上一步／下一步　Esc 回到簡報",
    period: "期間",
    pictures: "留下的畫面",
    steps: "決定",
    count: (n) => `${n} 張`,
    stepCount: (n) => `${n} 個`,
    status: { confirmed: "已確認", unconfirmed: "待確認" },
    film: {
      team: "團隊",
      legendPeople: "提出想法、做決定",
      legendAi: "動手做",
      legendDirector: "記下每一個決定",
      records: "決策紀錄",
      convention: "寫成設計慣例",
      startCard: "起點",
      nowCard: "現在的樣子",
      openCard: "還在等的決定",
      thisVersion: "這一版",
      before: "之前",
      basis: "依據：",
      stats: {
        decisions: ["決策紀錄", "每個決定：哪一天、為什麼、誰決定"],
        conventions: ["設計慣例", "說過一次的規則，之後照著做"],
        pending: ["待確認", "還等著有人點頭的決定"],
      },
      saidEach: { designer: "設計師說的每一句", team: "團隊說的每一句" },
      recordedEach: "uiux-director 記下的每一筆",
      closing: { designer: "想法來自設計師，uiux-director 記住每一個決定。", team: "想法來自團隊，uiux-director 記住每一個決定。" },
    },
    modes: {
      discover: "定方向",
      build: "做畫面",
      review: "健檢",
      fix: "修正",
      "feature-change": "功能調整",
      "designer-check": "設計師確認",
      handoff: "交接",
      baseline: "改動前",
      rebuilt: "從舊版重建",
    },
  },
  hans: {
    before: "之前",
    now: "这一版",
    why: "为什么改",
    what: "改了什么",
    basis: "依据",
    options: "考虑过的做法",
    start: "起点",
    decidedBy: "谁决定",
    noReason: "记录里没有写原因。",
    noPicture: "这一步没有留下画面",
    nowTitle: "现在",
    openTitle: "还在等的决定",
    timelineTitle: "决策时间轴",
    decisionCount: (n) => `${n} 个决定`,
    rail: "幻灯片",
    play: "播放视频",
    pause: "暂停",
    keys: "← → 下一步　P 播放视频　F 全屏",
    reelKeys: "空格 暂停／播放　← → 上一步／下一步　Esc 回到幻灯片",
    period: "期间",
    pictures: "留下的画面",
    steps: "决定",
    count: (n) => `${n} 张`,
    stepCount: (n) => `${n} 个`,
    status: { confirmed: "已确认", unconfirmed: "待确认" },
    film: {
      team: "团队",
      legendPeople: "提出想法、做决定",
      legendAi: "动手做",
      legendDirector: "记下每一个决定",
      records: "决策记录",
      convention: "写成设计惯例",
      startCard: "起点",
      nowCard: "现在的样子",
      openCard: "还在等的决定",
      thisVersion: "这一版",
      before: "之前",
      basis: "依据：",
      stats: {
        decisions: ["决策记录", "每个决定：哪一天、为什么、谁决定"],
        conventions: ["设计惯例", "说过一次的规则，之后照着做"],
        pending: ["待确认", "还等着有人点头的决定"],
      },
      saidEach: { designer: "设计师说的每一句", team: "团队说的每一句" },
      recordedEach: "uiux-director 记下的每一笔",
      closing: { designer: "想法来自设计师，uiux-director 记住每一个决定。", team: "想法来自团队，uiux-director 记住每一个决定。" },
    },
    modes: {
      discover: "定方向",
      build: "做画面",
      review: "体检",
      fix: "修正",
      "feature-change": "功能调整",
      "designer-check": "设计师确认",
      handoff: "交接",
      baseline: "改动前",
      rebuilt: "从旧版重建",
    },
  },
  en: {
    before: "Before",
    now: "This version",
    why: "Why",
    what: "What changed",
    basis: "Based on",
    options: "Options considered",
    start: "Starting point",
    decidedBy: "Decided by",
    noReason: "The log gives no reason.",
    noPicture: "No picture was kept of this step",
    nowTitle: "Now",
    openTitle: "Still open",
    timelineTitle: "Decision timeline",
    decisionCount: (n) => `${n} ${n === 1 ? "decision" : "decisions"}`,
    rail: "Slides",
    play: "Play the film",
    pause: "Pause",
    keys: "← → next　P play the film　F full screen",
    reelKeys: "Space pause or play　← → step back or on　Esc back to the slides",
    period: "Period",
    pictures: "Pictures kept",
    steps: "Decisions",
    count: (n) => String(n),
    stepCount: (n) => String(n),
    status: { confirmed: "Confirmed", unconfirmed: "Unconfirmed" },
    film: {
      team: "The team",
      legendPeople: "brings the ideas, makes the calls",
      legendAi: "does the work",
      legendDirector: "writes down every decision",
      records: "decisions",
      convention: "Written into the conventions",
      startCard: "Starting point",
      nowCard: "Where it stands",
      openCard: "Still open",
      thisVersion: "this version",
      before: "before",
      basis: "Based on: ",
      stats: {
        decisions: ["decisions", "each with its day, its reason, and who made it"],
        conventions: ["conventions", "said once, followed from then on"],
        pending: ["to confirm", "waiting for someone to agree"],
      },
      saidEach: { designer: "every line the designer said", team: "every line the team said" },
      recordedEach: "every record uiux-director kept",
      closing: { designer: "The ideas come from the designer; uiux-director remembers every decision.", team: "The ideas come from the team; uiux-director remembers every decision." },
    },
    modes: {
      discover: "Direction",
      build: "Build",
      review: "Review",
      fix: "Fix",
      "feature-change": "Feature change",
      "designer-check": "Designer check",
      handoff: "Handoff",
      baseline: "Before the change",
      rebuilt: "Rebuilt from an old commit",
    },
  },
};

function labelsFor(language) {
  const tag = (language ?? "").trim();
  if (/^zh-(hans|cn|sg)\b/i.test(tag)) return LABELS.hans;
  return /^zh\b/i.test(tag) ? LABELS.hant : LABELS.en;
}

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) && new Date(`${text}T00:00:00Z`).toISOString().startsWith(text);
const relative = (root, file) => path.relative(root, file).split(path.sep).join("/");

function designDir(root) {
  const dir = path.join(root, "product-design");
  if (!fs.existsSync(dir)) throw new UsageError(`${dir} does not exist: there is nothing to tell a story from`);
  return dir;
}

function readIfPresent(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") return null;
    throw error;
  }
}

// ---------- draft ----------

// Every entry of the decision log and of the yearly files under log/, as one line of text each,
// in the order they were made: the yearly files hold what was moved out of the log, so they come
// first, and a file written newest first is read from its end.
export function readEntries(dir) {
  const files = [];
  const logDir = path.join(dir, "log");
  if (fs.existsSync(logDir)) {
    for (const name of fs.readdirSync(logDir).sort()) if (name.endsWith(".md")) files.push([`log/${name}`, path.join(logDir, name)]);
  }
  files.push(["DECISION_LOG.md", path.join(dir, "DECISION_LOG.md")]);
  const entries = [];
  for (const [source, file] of files) {
    const text = readIfPresent(file);
    if (text === null) continue;
    const parsed = splitSections(text);
    const section = parsed.sections.find((candidate) => candidate.key === "entries");
    if (!section) continue;
    const items = sectionItems(parsed.lines, section).items.filter((item) => item.date);
    if (items.length > 1 && items[0].date > items[items.length - 1].date) items.reverse();
    for (const item of items) {
      const line =
        item.kind === "row"
          ? cells(item.text[0]).filter((cell) => cell !== "" && cell !== item.date).join("｜")
          : item.text.map((part) => part.trim()).join(" ").replace(/^[-*]\s+/, "");
      entries.push({ date: item.date, source, text: line.replace(/\\\|/g, "|") });
    }
  }
  return entries;
}

// The time of day a step was made, HH:MM: its commit's, when the commit is in the repository and
// was made on the step's date, or else the picture's own, when the file was written that day.
// Empty when neither tells it.
function timeOf(root, commit, file, date) {
  const pad = (n) => String(n).padStart(2, "0");
  if (/^[0-9a-f]{4,40}$/i.test(commit ?? "")) {
    const result = spawnSync("git", ["-C", root, "show", "-s", "--format=%cI", commit], { encoding: "utf8", timeout: 10_000 });
    // The committer's own date and clock, as the history's date was written in them.
    const found = (result.stdout ?? "").trim().match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
    if (result.status === 0 && found && found[1] === date) return found[2];
  }
  try {
    const when = fs.statSync(file).mtime;
    if (`${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}` === date) return `${pad(when.getHours())}:${pad(when.getMinutes())}`;
  } catch {
    // No file: no time.
  }
  return "";
}

function slugOf(text) {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).join("-");
}

// The mode a log entry starts with, when it names one: "2026-12-04：（build）…", "(fix) …", or a
// row's cell.
const ENTRY_MODE = new RegExp(`^(?:\\d{4}-\\d{2}-\\d{2}\\s*[：:]\\s*)?[（(]?\\s*(${MODES.filter((mode) => mode !== "baseline" && mode !== "rebuilt").join("|")})(?=[\\s）)｜,，、:：]|$)`);

// The snapshots of one feature or one screen, oldest first, as the steps of a story file, with
// the log entries of their dates. A log entry that names the subject and that no snapshot tells
// becomes a step without a picture. Writes product-design/stories/<date>-<slug>.json.
// Without any snapshot of the subject nothing is written, unless `log` asks for a story told from
// the log alone.
export function draft(root, { feature, screen, state, name, log: fromLogAlone = false, date = today() } = {}) {
  const dir = designDir(root);
  if ((feature === undefined) === (screen === undefined)) throw new UsageError("give --feature or --screen, one of the two");
  if (name !== undefined && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) throw new UsageError(`--name ${name} holds something other than lowercase letters, digits, and hyphens`);
  const subject = (feature ?? screen).trim();
  const entries = readEntries(dir);
  const all = list(root);
  const wanted = (state ?? "").trim();
  const before = new Map();
  const steps = [];
  // What the snapshots of a day can tell: one change for each feature they were kept for. A
  // baseline shows what was there before a change, so it tells no entry. A rebuilt picture was
  // kept for the step it shows, whatever mode that step's entry states.
  const tellers = [];
  for (const row of all ?? []) {
    const key = `${row.screen}\n${row.state}`;
    const image = `history/${row.file}`;
    const chosen = (feature === undefined ? row.screen === screen.trim() : row.feature === feature.trim()) && (wanted === "" || row.state === wanted);
    if (chosen) {
      steps.push({
        date: row.date,
        mode: row.mode,
        screen: row.screen,
        state: row.state,
        image,
        // A baseline is where a state starts: it is never set against an older picture.
        before: row.mode === "baseline" ? null : (before.get(key) ?? null),
        headline: row.change,
        why: "",
        basis: "",
        decidedBy: "",
        status: "",
        said: "",
        saidBy: "",
        chapter: row.feature !== NONE && row.feature !== "" ? row.feature : row.screen,
        at: timeOf(root, row.commit, path.join(dir, image), row.date),
        convention: false,
        commit: row.commit === NONE ? "" : row.commit,
      });
      if (row.mode !== "baseline") tellers.push({ date: row.date, mode: row.mode === "rebuilt" ? "" : row.mode, feature: row.feature === NONE ? "" : row.feature });
    }
    before.set(key, image);
  }
  // An entry is about a step when it names the subject or one of the story's screens. It is a
  // step of its own only when it names the subject itself, and the state when one was asked for.
  const names = [...new Set([subject, ...steps.map((step) => step.screen)])];
  const naming = (entry) => names.some((word) => entry.text.includes(word));
  const telling = (entry) => entry.text.includes(subject) && (wanted === "" || entry.text.includes(wanted));
  const pictured = steps.length;
  const since = pictured > 0 ? steps[0].date : null;
  // A project that keeps no screen history gets no rebuilt picture, so none is offered.
  const declined = keepsNone(readIfPresent(path.join(dir, "DECISION_LOG.md")));
  const screens = [...new Set((all ?? []).map((row) => row.screen))];
  const modeOf = (entry) => (entry.text.match(ENTRY_MODE) ?? [])[1] ?? "";
  // The entries of a day that its snapshots tell. When the day has no more entries than features
  // with a picture, each entry is told. Otherwise only an entry that names the feature a snapshot
  // was kept for, in its mode when both state one, and the others become steps without a
  // picture: before the day's pictures when the log holds them before the first told entry,
  // after the pictures otherwise. Counting features, not snapshots, errs toward a step too many,
  // which the draft shows, and not toward an entry that silently has no step.
  const shown = new Set();
  const place = new Map();
  for (const day of new Set(entries.map((entry) => entry.date))) {
    const ofDay = entries.filter((entry) => entry.date === day && telling(entry));
    const changes = tellers.filter((teller) => teller.date === day);
    if (changes.length === 0) continue;
    const kinds = new Set(changes.map((teller) => (teller.feature !== "" ? teller.feature : `\n${teller.mode}`))).size;
    const tells = (teller, entry) => teller.feature !== "" && entry.text.includes(teller.feature) && (teller.mode === "" || modeOf(entry) === "" || modeOf(entry) === teller.mode);
    let seen = false;
    for (const entry of ofDay) {
      if (ofDay.length <= kinds || changes.some((teller) => tells(teller, entry))) {
        shown.add(entry);
        seen = true;
      } else place.set(entry, seen ? 2 : 0);
    }
  }
  const entryOf = new Map();
  const rank = new Map();
  const told = entries
    .filter((entry) => telling(entry) && !shown.has(entry))
    .map((entry) => ({
      entry,
      date: entry.date,
      mode: modeOf(entry),
      screen: screen !== undefined ? screen.trim() : (screens.find((known) => entry.text.includes(known)) ?? ""),
      state: "",
      image: "",
      before: null,
      headline: "",
      why: "",
      basis: "",
      decidedBy: "",
      status: "",
      said: "",
      saidBy: "",
      chapter: "",
      at: "",
      convention: false,
      commit: "",
    }))
    .map(({ entry, ...step }) => (entryOf.set(step, entry), rank.set(step, place.get(entry) ?? 0), step));
  if (pictured === 0 && (!fromLogAlone || told.length === 0)) {
    const dated = entries.filter(telling).map((entry) => entry.date).sort();
    return {
      outcome: all === null ? "no-history" : "no-match",
      subject,
      entries: dated.length,
      first: dated[0] ?? null,
      last: dated[dated.length - 1] ?? null,
      keptSince: all && all.length > 0 ? all.map((row) => row.date).sort()[0] : null,
      declined,
    };
  }
  // Oldest first. Within a date: the steps told before its pictures, the pictures, the steps told
  // after them. The sort is stable, so each group stays in the order it was found.
  steps.push(...told);
  const order = (step) => rank.get(step) ?? 1;
  steps.sort((first, second) => (first.date < second.date ? -1 : first.date > second.date ? 1 : order(first) - order(second)));

  const dates = [...new Set(steps.map((step) => step.date))];
  const log = dates.map((day) => {
    const ofDay = entries.filter((entry) => entry.date === day);
    const about = ofDay.filter(naming);
    return { date: day, entries: about.length > 0 ? about : ofDay, named: about.length > 0 };
  });

  const language = (readIfPresent(path.join(dir, "DECISION_LOG.md")) ?? "").match(/^Document Language:\s*([A-Za-z-]+)/m);
  const title = subject;
  // The page takes the product's own tokens; without any, it is neutral, with an accent to fill.
  const found = readStyle(root);
  const story = {
    title,
    product: "",
    subtitle: "",
    language: language ? language[1] : "en",
    ...(found ? { style: found.style } : { theme: "light", accent: "" }),
    speed: SPEED,
    steps,
    now: [],
    open: [],
  };
  const storiesDir = path.join(dir, "stories");
  fs.mkdirSync(storiesDir, { recursive: true });
  const base = `${date}-${name ?? (slugOf(title) || (steps.find((step) => step.image) ?? { image: "" }).image.split("/")[1] || "story")}`;
  let file = path.join(storiesDir, `${base}.json`);
  for (let n = 2; fs.existsSync(file); n++) file = path.join(storiesDir, `${base}-${n}.json`);
  fs.writeFileSync(file, `${JSON.stringify(story, null, 2)}\n`, { flag: "wx" });
  const older = since === null ? 0 : told.filter((step) => step.date < since).length;
  // For each step, the log entry it was made from; null for a step that has a picture.
  const madeFrom = steps.map((step) => entryOf.get(step) ?? null);
  return { outcome: "drafted", file: relative(root, file), steps, entries: madeFrom, log, long: steps.length > LONG_STORY, pictured, fromLog: told.length, since, older, declined, style: found?.style ?? null, styleNotes: found?.notes ?? [] };
}

// ---------- the product's style ----------

// Folders that hold no style sheet of the product's own.
const SKIPPED_FOLDERS = new Set(["node_modules", ".git", "dist", "build", "out", ".next", ".nuxt", ".svelte-kit", ".output", ".vercel", ".turbo", ".cache", "coverage", "storybook-static", "product-design", "vendor", "Pods", "DerivedData"]);
const SHEET = /\.(css|scss|sass|less|pcss|postcss)$/i;
const MAX_SHEETS = 4000;
const MAX_SHEET_BYTES = 1_000_000;
// A font file the page carries inside itself: each one this large at most, and all of them together.
const MAX_FONT_BYTES = 2_500_000;
const MAX_FONTS_BYTES = 6_000_000;
const MAX_FONT_FILES = 12;
const FONT_FILE = /\.(woff2|woff|ttf|otf)$/i;

// The style sheets of a project, the likeliest homes of its tokens first.
function styleSheets(root) {
  const found = [];
  const pending = [[root, 0]];
  while (pending.length > 0 && found.length < MAX_SHEETS) {
    const [dir, depth] = pending.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < 10 && !SKIPPED_FOLDERS.has(entry.name) && (!entry.name.startsWith(".") || entry.name === ".storybook")) pending.push([full, depth + 1]);
      } else if (entry.isFile() && SHEET.test(entry.name)) found.push(full);
    }
  }
  const score = (file) => {
    const name = relative(root, file).toLowerCase();
    return (/token/.test(name) ? 4 : 0) + (/theme/.test(name) ? 2 : 0) + (/(variable|global|base|root)/.test(name) ? 1 : 0);
  };
  return found.sort((a, b) => score(b) - score(a) || a.localeCompare(b));
}

// The custom properties a style sheet declares, each with the selectors and at-rules around it,
// and its @font-face rules. A small reader, not a CSS parser: comments are dropped, strings and
// parentheses are kept whole, and blocks are followed by their braces.
export function readSheet(text) {
  const source = text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|\s)\/\/[^\n]*/g, "$1");
  const declarations = [];
  const faces = [];
  const stack = [];
  let buffer = "";
  let quote = null;
  let depth = 0;
  let face = null;
  const flush = () => {
    const match = buffer.match(/^\s*([-\w]+)\s*:\s*([\s\S]*?)\s*(?:!important)?\s*$/);
    if (match) {
      if (face && /^@font-face\b/i.test(stack[stack.length - 1] ?? "")) face[match[1].toLowerCase()] = match[2];
      else if (match[1].startsWith("--")) declarations.push({ name: match[1], value: match[2], context: [...stack] });
    }
    buffer = "";
  };
  for (const ch of source) {
    if (quote) {
      buffer += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buffer += ch;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth > 0) {
      buffer += ch;
      continue;
    }
    if (ch === "{") {
      const prelude = buffer.trim();
      stack.push(prelude);
      if (/^@font-face\b/i.test(prelude)) face = {};
      buffer = "";
    } else if (ch === "}") {
      flush();
      const closed = stack.pop();
      if (face && closed !== undefined && /^@font-face\b/i.test(closed)) {
        faces.push(face);
        face = null;
      }
    } else if (ch === ";") flush();
    else buffer += ch;
  }
  return { declarations, faces };
}

// Whether a declaration sets a theme for the whole page, and for which scheme as the sheet names
// it: a :root, html, body, :host, or theme selector, inside any at-rule. Component selectors are
// left out. Which scheme the colors really are is decided later by their background.
const PAGE_SELECTOR = /(:root|(^|[\s,>+~(])html\b|(^|[\s,>+~(])body\b|:host|\[data-[\w-]*(theme|mode|scheme)|\.(dark|light)\b|theme)/i;
function sheetScheme(context) {
  const selectors = context.filter((part) => !part.startsWith("@"));
  if (selectors.length === 0 || !PAGE_SELECTOR.test(selectors[selectors.length - 1])) return null;
  return /dark/i.test(context.join(" ")) ? "dark" : "light";
}

const NAMED = { white: "#ffffff", black: "#000000" };
const channel = (text, scale = 255) => (/%$/.test(text) ? (parseFloat(text) / 100) * scale : parseFloat(text));
// A color as #rrggbb, or null for one that is not opaque or not written in a way this reads.
export function toHex(value) {
  const text = String(value ?? "").trim().toLowerCase();
  if (NAMED[text]) return NAMED[text];
  let match = text.match(/^#([0-9a-f]{3,8})$/);
  if (match) {
    let digits = match[1];
    if (digits.length === 3 || digits.length === 4) digits = [...digits].map((digit) => digit + digit).join("");
    if (digits.length === 8) return digits.endsWith("ff") ? `#${digits.slice(0, 6)}` : null;
    return digits.length === 6 ? `#${digits}` : null;
  }
  const hex = (r, g, b) => `#${[r, g, b].map((part) => Math.round(Math.min(255, Math.max(0, part))).toString(16).padStart(2, "0")).join("")}`;
  match = text.match(/^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (match) {
    if (match[4] !== undefined && channel(match[4], 1) < 1) return null;
    return hex(channel(match[1]), channel(match[2]), channel(match[3]));
  }
  match = text.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (match) {
    if (match[4] !== undefined && channel(match[4], 1) < 1) return null;
    const h = (((parseFloat(match[1]) % 360) + 360) % 360) / 360;
    const s = parseFloat(match[2]) / 100;
    const l = parseFloat(match[3]) / 100;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const part = (t) => {
      const u = ((t % 1) + 1) % 1;
      if (u < 1 / 6) return p + (q - p) * 6 * u;
      if (u < 1 / 2) return q;
      if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
      return p;
    };
    return hex(part(h + 1 / 3) * 255, part(h) * 255, part(h - 1 / 3) * 255);
  }
  return null;
}

// Two colors mixed: `amount` of the second in the first.
function mix(first, second, amount) {
  const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [a, b] = [rgb(first), rgb(second)];
  return `#${a.map((part, i) => Math.round(part + (b[i] - part) * amount).toString(16).padStart(2, "0")).join("")}`;
}

const pixels = (value) => {
  const match = String(value ?? "").trim().match(/^(\d+(?:\.\d+)?)(px|rem|em)?$/);
  if (!match) return null;
  return Math.round(parseFloat(match[1]) * (match[2] === "rem" || match[2] === "em" ? 16 : 1));
};
const milliseconds = (value) => {
  const match = String(value ?? "").trim().match(/^(\d+(?:\.\d+)?)(ms|s)$/);
  return match ? Math.round(parseFloat(match[1]) * (match[2] === "s" ? 1000 : 1)) : null;
};
// A font stack that can be written into the page as it is.
const safeStack = (value) => typeof value === "string" && value.trim() !== "" && value.length <= 300 && !/[;{}<>\\]/.test(value);
const firstFamilies = (stack) => stack.split(",").map((part) => part.trim().replace(/^["']|["']$/g, "")).filter(Boolean);

// The colors the page uses, by the roles M3 gives them, and the tokens each is read from, first
// found first. A role the product does not have is derived from the others when the page is built.
const ROLES = {
  background: ["background", "surface"],
  surface: ["surface-container", "surface-container-low", "surface-variant"],
  surfaceHigh: ["surface-container-highest", "surface-container-high", "surface-variant"],
  onBackground: ["on-background", "on-surface"],
  onSurfaceVariant: ["on-surface-variant"],
  outline: ["outline"],
  primary: ["primary"],
  onPrimary: ["on-primary"],
  // The film's: the cards uiux-director's records sit on, the people's words in the inverse
  // colors, the rings on what was wrong, and the chip of what still waits for an answer.
  card: ["surface-container-lowest", "surface-bright"],
  inverseSurface: ["inverse-surface"],
  inverseOnSurface: ["inverse-on-surface"],
  error: ["error"],
  pending: ["tertiary-container", "secondary-container"],
  onPending: ["on-tertiary-container", "on-secondary-container"],
};

// The product's design tokens, read from its style sheets: colors for the light and the dark
// scheme, the two typefaces, the corner sizes, the easing curves and the medium duration, and
// the font files its own @font-face rules load. Null when no sheet declares an M3 system token.
export function readStyle(root) {
  const values = { light: new Map(), dark: new Map() };
  const faces = [];
  const from = [];
  for (const file of styleSheets(root)) {
    let text;
    try {
      if (fs.statSync(file).size > MAX_SHEET_BYTES) continue;
      text = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    if (!text.includes("--") && !/@font-face/i.test(text)) continue;
    const sheet = readSheet(text);
    let used = false;
    for (const declaration of sheet.declarations) {
      const scheme = sheetScheme(declaration.context);
      if (!scheme || values[scheme].has(declaration.name)) continue;
      values[scheme].set(declaration.name, declaration.value);
      if (declaration.name.startsWith("--md-sys-")) used = true;
    }
    for (const face of sheet.faces) faces.push({ ...face, sheet: file });
    if (used) from.push(relative(root, file));
  }
  if (from.length === 0) return null;
  const resolve = (name, scheme, seen = new Set()) => {
    if (seen.has(name) || seen.size > 12) return null;
    seen.add(name);
    const value = values[scheme].get(name) ?? values.light.get(name);
    if (value === undefined) return null;
    let text = value;
    for (let guard = 0; guard < 12 && /var\(/.test(text); guard++) {
      text = text.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/, (all, inner, fallback) => resolve(inner, scheme, new Set(seen)) ?? (fallback ?? "").trim());
    }
    return /var\(/.test(text) ? null : text.trim();
  };
  const colorsOf = (scheme) => {
    const colors = {};
    for (const [role, names] of Object.entries(ROLES)) {
      for (const name of names) {
        const hex = toHex(resolve(`--md-sys-color-${name}`, scheme));
        if (hex) {
          colors[role] = hex;
          break;
        }
      }
    }
    return colors;
  };
  const schemes = {};
  const light = colorsOf("light");
  const hasDark = [...values.dark.keys()].some((name) => name.startsWith("--md-sys-color-"));
  const dark = hasDark ? colorsOf("dark") : null;
  // Each set of colors is named by how dark its background is, whatever the sheet called it.
  const named = (colors) => (colors.background && luminance(colors.background) < 0.2 ? "dark" : "light");
  if (Object.keys(light).length > 0) schemes[named(light)] = light;
  if (dark && Object.keys(dark).length > 0 && !schemes[named(dark)]) schemes[named(dark)] = dark;
  const first = (names, check) => {
    for (const name of names) {
      const value = resolve(name, "light");
      if (value !== null && check(value)) return value;
    }
    return null;
  };
  const display = first(["--md-sys-typescale-brand-font", "--md-ref-typeface-brand", "--md-sys-typescale-display-large-font", "--md-sys-typescale-headline-large-font", "--md-sys-typescale-plain-font", "--md-ref-typeface-plain"], safeStack);
  const textFont = first(["--md-sys-typescale-plain-font", "--md-ref-typeface-plain", "--md-sys-typescale-body-large-font", "--md-sys-typescale-brand-font", "--md-ref-typeface-brand"], safeStack);
  const large = first(["--md-sys-shape-corner-extra-large", "--md-sys-shape-corner-large", "--md-sys-shape-corner-medium"], (value) => pixels(value) !== null);
  const small = first(["--md-sys-shape-corner-small", "--md-sys-shape-corner-extra-small", "--md-sys-shape-corner-medium"], (value) => pixels(value) !== null);
  const curve = (value) => readEasing(value) !== null;
  const easing = first(["--md-sys-motion-easing-standard", "--md-sys-motion-easing-emphasized"], curve);
  const enter = first(["--md-sys-motion-easing-standard-decelerate", "--md-sys-motion-easing-emphasized-decelerate"], curve);
  const leave = first(["--md-sys-motion-easing-standard-accelerate", "--md-sys-motion-easing-emphasized-accelerate"], curve);
  const duration = first(["--md-sys-motion-duration-medium2", "--md-sys-motion-duration-medium1", "--md-sys-motion-duration-medium3", "--md-sys-motion-duration-medium4"], (value) => milliseconds(value) !== null);

  // The font files the product's own @font-face rules load, for the families its stacks name.
  const wanted = new Set([display, textFont].filter(Boolean).flatMap(firstFamilies).map((name) => name.toLowerCase()));
  const fontFiles = [];
  const fontNotes = [];
  let total = 0;
  for (const face of faces) {
    const family = String(face["font-family"] ?? "").trim().replace(/^["']|["']$/g, "");
    if (!wanted.has(family.toLowerCase())) continue;
    const sources = [...String(face.src ?? "").matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((match) => match[1]);
    const local = sources.filter((source) => !/^(https?:|data:)/i.test(source) && FONT_FILE.test(source.split(/[?#]/)[0]));
    if (local.length === 0) {
      const remote = sources.find((source) => /^https?:/i.test(source));
      if (remote) fontNotes.push(`fonts: "${family}" is loaded from ${remote}, which the page cannot carry; it shows a fallback unless the font is installed`);
      continue;
    }
    const order = ["woff2", "woff", "ttf", "otf"];
    local.sort((a, b) => order.indexOf(a.split(/[?#]/)[0].split(".").pop().toLowerCase()) - order.indexOf(b.split(/[?#]/)[0].split(".").pop().toLowerCase()));
    const source = local[0].split(/[?#]/)[0];
    const candidates = source.startsWith("/") ? [path.join(root, "public", source), path.join(root, "static", source), path.join(root, source)] : [path.resolve(path.dirname(face.sheet), source)];
    const file = candidates.find((place) => fs.existsSync(place) && fs.statSync(place).isFile());
    if (!file) continue;
    const size = fs.statSync(file).size;
    if (size > MAX_FONT_BYTES || total + size > MAX_FONTS_BYTES || fontFiles.length >= MAX_FONT_FILES) {
      fontNotes.push(`fonts: ${relative(root, file)} is too large to carry inside the page; "${family}" shows a fallback unless it is installed`);
      continue;
    }
    total += size;
    const entry = { family, file: relative(root, file) };
    if (face["font-weight"]) entry.weight = String(face["font-weight"]).trim();
    if (face["font-style"]) entry.style = String(face["font-style"]).trim();
    if (face["unicode-range"]) entry.unicodeRange = String(face["unicode-range"]).trim();
    fontFiles.push(entry);
  }

  const style = {
    from: from.slice(0, 3).join(", "),
    scheme: schemes.light ? "light" : "dark",
  };
  if (schemes.light) style.light = schemes.light;
  if (schemes.dark) style.dark = schemes.dark;
  if (light.background && dark?.background && named(light) === "dark") style.scheme = "dark";
  const fonts = {};
  if (display) fonts.display = display;
  if (textFont) fonts.text = textFont;
  if (Object.keys(fonts).length > 0) style.fonts = fonts;
  if (fontFiles.length > 0) style.fontFiles = fontFiles;
  const corner = {};
  if (large !== null) corner.large = pixels(large);
  if (small !== null) corner.small = pixels(small);
  if (Object.keys(corner).length > 0) style.corner = corner;
  const motion = {};
  if (easing) motion.easing = easing;
  if (enter) motion.enter = enter;
  if (leave) motion.leave = leave;
  if (duration) motion.duration = milliseconds(duration);
  if (Object.keys(motion).length > 0) style.motion = motion;
  return { style, notes: fontNotes };
}

// ---------- the pictures ----------

// The pixels of a PNG as RGBA, or null for one this reader does not take: interlaced, a palette
// of fewer than eight bits, or broken. Enough for the screenshots a browser writes.
export function decodePng(buffer) {
  if (!readPng(buffer)) return null;
  let at = 8;
  const data = [];
  let header = null;
  let palette = null;
  let transparency = null;
  while (at + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(at);
    const kind = buffer.toString("latin1", at + 4, at + 8);
    if (at + 12 + length > buffer.length) return null;
    const body = buffer.subarray(at + 8, at + 8 + length);
    if (kind === "IHDR") header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], type: body[9], interlace: body[12] };
    else if (kind === "PLTE") palette = body;
    else if (kind === "tRNS") transparency = body;
    else if (kind === "IDAT") data.push(body);
    else if (kind === "IEND") break;
    at += 12 + length;
  }
  if (!header || header.interlace !== 0) return null;
  const { width, height, depth, type } = header;
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!channels || !(depth === 8 || (depth === 16 && type !== 3)) || (type === 3 && !palette)) return null;
  const step = (channels * depth) / 8;
  const stride = width * step;
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(data));
  } catch {
    return null;
  }
  if (raw.length < height * (stride + 1)) return null;
  const out = new Uint8Array(width * height * 4);
  let previous = new Uint8Array(stride);
  let line = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1);
    const filter = raw[start];
    for (let x = 0; x < stride; x++) {
      const a = x >= step ? line[x - step] : 0;
      const b = previous[x];
      const c = x >= step ? previous[x - step] : 0;
      let value = raw[start + 1 + x];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) return null;
      line[x] = value & 255;
    }
    const byte = (x, index) => line[x * step + index * (depth / 8)];
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (type === 6) [out[o], out[o + 1], out[o + 2], out[o + 3]] = [byte(x, 0), byte(x, 1), byte(x, 2), byte(x, 3)];
      else if (type === 2) [out[o], out[o + 1], out[o + 2], out[o + 3]] = [byte(x, 0), byte(x, 1), byte(x, 2), 255];
      else if (type === 0) [out[o], out[o + 1], out[o + 2], out[o + 3]] = [byte(x, 0), byte(x, 0), byte(x, 0), 255];
      else if (type === 4) [out[o], out[o + 1], out[o + 2], out[o + 3]] = [byte(x, 0), byte(x, 0), byte(x, 0), byte(x, 1)];
      else {
        const index = line[x];
        [out[o], out[o + 1], out[o + 2]] = [palette[index * 3] ?? 0, palette[index * 3 + 1] ?? 0, palette[index * 3 + 2] ?? 0];
        out[o + 3] = transparency && index < transparency.length ? transparency[index] : 255;
      }
    }
    [previous, line] = [line, previous];
  }
  return { width, height, pixels: out };
}

// Defaults with no measurement behind them: how far apart two pixels have to be to count as
// changed, the cells the pictures are compared in, how close two changes are to be one area,
// and past which share of the picture a change is everywhere rather than in one place.
const CHANGE_THRESHOLD = 40;
const CELL = 8;
const JOIN_CELLS = 3;
const EVERYWHERE = 0.45;
const MAX_MARKS = 4;
const ROW = 0.6;

// Where two pictures of the same screen differ, as up to four boxes [x, y, width, height] in the
// pictures' pixels, the largest first. Null when they cannot be compared; `everywhere` when the
// change covers most of the screen (a new theme, a new layout), where marking one area misleads.
export function changedAreas(first, second) {
  if (!first || !second || first.width !== second.width || first.height !== second.height) return null;
  const { width, height } = first;
  const columns = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const counts = new Uint16Array(columns * rows);
  const a = first.pixels;
  const b = second.pixels;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const difference = Math.max(Math.abs(a[o] - b[o]), Math.abs(a[o + 1] - b[o + 1]), Math.abs(a[o + 2] - b[o + 2]), Math.abs(a[o + 3] - b[o + 3]));
      if (difference > CHANGE_THRESHOLD) counts[Math.floor(y / CELL) * columns + Math.floor(x / CELL)]++;
    }
  }
  const changed = new Uint8Array(columns * rows);
  let total = 0;
  for (let i = 0; i < counts.length; i++) if (counts[i] >= 3) (changed[i] = 1), total++;
  if (total === 0) return { boxes: [], everywhere: false };
  if (total > EVERYWHERE * columns * rows) return { boxes: [], everywhere: true };
  // Changed cells close to each other are one area: grow each by a few cells, then group.
  const grown = new Uint8Array(columns * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      if (!changed[r * columns + c]) continue;
      for (let dr = -JOIN_CELLS; dr <= JOIN_CELLS; dr++) {
        for (let dc = -JOIN_CELLS; dc <= JOIN_CELLS; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && rr < rows && cc >= 0 && cc < columns) grown[rr * columns + cc] = 1;
        }
      }
    }
  }
  const group = new Int32Array(columns * rows).fill(-1);
  const boxes = [];
  for (let i = 0; i < grown.length; i++) {
    if (!grown[i] || group[i] >= 0) continue;
    const box = { left: Infinity, top: Infinity, right: -1, bottom: -1, cells: 0 };
    const queue = [i];
    group[i] = boxes.length;
    while (queue.length > 0) {
      const at = queue.pop();
      const r = Math.floor(at / columns);
      const c = at % columns;
      if (changed[at]) {
        box.left = Math.min(box.left, c);
        box.top = Math.min(box.top, r);
        box.right = Math.max(box.right, c);
        box.bottom = Math.max(box.bottom, r);
        box.cells++;
      }
      for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
        const next = nr * columns + nc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < columns && grown[next] && group[next] < 0) {
          group[next] = boxes.length;
          queue.push(next);
        }
      }
    }
    boxes.push(box);
  }
  let areas = boxes
    .filter((box) => box.cells >= 2)
    .map((box) => {
      const x = box.left * CELL;
      const y = box.top * CELL;
      return [x, y, Math.min(width, (box.right + 1) * CELL) - x, Math.min(height, (box.bottom + 1) * CELL) - y];
    })
    .sort((p, q) => q[2] * q[3] - p[2] * p[3]);
  // More areas than a viewer can follow are shown as the one area that holds them all.
  if (areas.length > MAX_MARKS) {
    const left = Math.min(...areas.map((box) => box[0]));
    const top = Math.min(...areas.map((box) => box[1]));
    const right = Math.max(...areas.map((box) => box[0] + box[2]));
    const bottom = Math.max(...areas.map((box) => box[1] + box[3]));
    if ((right - left) * (bottom - top) > EVERYWHERE * width * height) return { boxes: [], everywhere: true };
    areas = [[left, top, right - left, bottom - top]];
  }
  // A change across most of the width is a row of the screen, a section that moved or a list that
  // shifted: it is marked from edge to edge, so the ring does not cut through the row.
  areas = areas.map((box) => (box[2] >= ROW * width ? [0, box[1], width, box[3]] : box));
  return { boxes: areas, everywhere: false };
}

// ---------- build ----------

function luminance(hex) {
  const value = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, (digit) => digit + digit) : hex;
  const part = (at) => {
    const level = parseInt(value.slice(at, at + 2), 16) / 255;
    return level <= 0.04045 ? level / 12.92 : ((level + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
}
export function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

// The neutral page, used for every role the product's tokens do not give: a warm paper light
// page with a green for uiux-director's records, and a dark one.
const NEUTRAL = {
  dark: { background: "#101214", surface: "#1b1e21", surfaceHigh: "#2b3035", onBackground: "#f3f4f5", onSurfaceVariant: "#c0c6cc", outline: "#9aa1a8", primary: "#7fd19b", onPrimary: "#0d2416", card: "#23272b", inverseSurface: "#e8eaed", inverseOnSurface: "#16191c", error: "#ff8a80", pending: "#4a4120", onPending: "#f6e7a8" },
  light: { background: "#f4f0ea", surface: "#ebe5dc", surfaceHigh: "#e0d9ce", onBackground: "#2e2a31", onSurfaceVariant: "#57525b", outline: "#6b6570", primary: "#2f7d4c", onPrimary: "#ffffff", card: "#ffffff", inverseSurface: "#39343f", inverseOnSurface: "#ffffff", error: "#c2453a", pending: "#f3e4a2", onPending: "#57470a" },
};
const CSS_NAMES = { background: "background", surface: "surface", surfaceHigh: "surface-high", onBackground: "on-background", onSurfaceVariant: "on-surface-variant", outline: "outline", primary: "primary", onPrimary: "on-primary", primaryText: "primary-text", card: "card", inverseSurface: "inverse-surface", inverseOnSurface: "inverse-on-surface", error: "error", pending: "pending", onPending: "on-pending" };
const MARK_CONTRAST = 3;
const TEXT_CONTRAST = 4.5;
// The pairs the page sets one on the other, and the contrast each needs: text 4.5, marks 3.
const PAIRS = [
  ["onBackground", "background", TEXT_CONTRAST],
  ["onSurfaceVariant", "background", TEXT_CONTRAST],
  ["outline", "background", TEXT_CONTRAST],
  ["outline", "surface", TEXT_CONTRAST],
  ["onBackground", "surfaceHigh", TEXT_CONTRAST],
  ["primary", "background", MARK_CONTRAST],
  ["primary", "surface", MARK_CONTRAST],
  ["onPrimary", "primary", TEXT_CONTRAST],
  ["onBackground", "card", TEXT_CONTRAST],
  ["onSurfaceVariant", "card", TEXT_CONTRAST],
  ["inverseOnSurface", "inverseSurface", TEXT_CONTRAST],
  ["error", "background", MARK_CONTRAST],
  ["onPending", "pending", TEXT_CONTRAST],
];
const EASINGS = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], "ease-in": [0.42, 0, 1, 1], "ease-out": [0, 0, 0.58, 1], "ease-in-out": [0.42, 0, 0.58, 1] };
// An easing curve as its four numbers, or null for one this does not read.
export function readEasing(value) {
  const text = String(value ?? "").trim().toLowerCase();
  if (EASINGS[text]) return EASINGS[text];
  const match = text.match(/^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/);
  if (!match) return null;
  const numbers = match.slice(1).map(Number);
  if (numbers.some((n) => !Number.isFinite(n)) || numbers[0] < 0 || numbers[0] > 1 || numbers[2] < 0 || numbers[2] > 1) return null;
  return numbers;
}
// Defaults when the product records no curve: Material 3's standard family.
const MOTION = { easing: [0.2, 0, 0, 1], enter: [0, 0, 0, 1], leave: [0.3, 0, 1, 1], duration: 300 };

const isText = (value) => typeof value === "string";
const isClock = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
// A person's own words in the film are one short sentence; a chapter is a few words.
const SAID_LENGTH = 60;
const CHAPTER_LENGTH = 16;
const filled = (value) => isText(value) && value.trim() !== "";
const isHex = (value) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
const expand = (hex) => (hex.length === 4 ? `#${[...hex.slice(1)].map((digit) => digit + digit).join("")}` : hex).toLowerCase();

function validateStyle(style, root, problems) {
  if (style === null || typeof style !== "object" || Array.isArray(style)) return problems.push("style is not an object");
  if (style.scheme !== undefined && style.scheme !== "light" && style.scheme !== "dark") problems.push(`style.scheme ${JSON.stringify(style.scheme)} is neither "light" nor "dark"`);
  for (const scheme of ["light", "dark"]) {
    const colors = style[scheme];
    if (colors === undefined) continue;
    if (colors === null || typeof colors !== "object" || Array.isArray(colors)) {
      problems.push(`style.${scheme} is not an object`);
      continue;
    }
    for (const [role, value] of Object.entries(colors)) {
      if (!(role in ROLES)) problems.push(`style.${scheme}.${role} is not a role the page uses (${Object.keys(ROLES).join(", ")})`);
      else if (!isText(value) || !isHex(value.trim())) problems.push(`style.${scheme}.${role} ${value} is not a color written as #rgb or #rrggbb`);
    }
  }
  if (style.fonts !== undefined) {
    for (const key of ["display", "text"]) if (style.fonts?.[key] !== undefined && !safeStack(style.fonts[key])) problems.push(`style.fonts.${key} is not a font stack that can be written into the page`);
  }
  if (style.fontFiles !== undefined) {
    if (!Array.isArray(style.fontFiles)) problems.push("style.fontFiles is not a list");
    else {
      let total = 0;
      style.fontFiles.forEach((face, index) => {
        const at = `style.fontFiles ${index + 1}`;
        if (!face || typeof face !== "object") return problems.push(`${at} is not an object`);
        if (!filled(face.family) || /["';{}<>\\]/.test(face.family)) problems.push(`${at}: family is missing or holds a quote, brace, or angle bracket`);
        if (face.weight !== undefined && !/^(normal|bold|\d{1,4}(\s+\d{1,4})?)$/.test(String(face.weight).trim())) problems.push(`${at}: weight ${face.weight} is not a font weight`);
        if (face.style !== undefined && !/^(normal|italic|oblique)$/.test(String(face.style).trim())) problems.push(`${at}: style ${face.style} is not normal, italic, or oblique`);
        if (face.unicodeRange !== undefined && !/^[\sUu+0-9A-Fa-f?,-]+$/.test(String(face.unicodeRange))) problems.push(`${at}: unicodeRange is not a unicode range`);
        if (!filled(face.file)) return problems.push(`${at}: file is missing`);
        const file = path.resolve(root, face.file);
        if (path.relative(root, file).startsWith("..") || path.isAbsolute(path.relative(root, file))) return problems.push(`${at}: ${face.file} is outside the project`);
        if (!FONT_FILE.test(file)) return problems.push(`${at}: ${face.file} is not a woff2, woff, ttf, or otf file`);
        if (!fs.existsSync(file)) return problems.push(`${at}: ${face.file} does not exist`);
        total += fs.statSync(file).size;
        if (fs.statSync(file).size > MAX_FONT_BYTES) problems.push(`${at}: ${face.file} is larger than ${MAX_FONT_BYTES / 1_000_000} MB`);
      });
      if (style.fontFiles.length > MAX_FONT_FILES) problems.push(`style.fontFiles holds more than ${MAX_FONT_FILES} files`);
      else if (total > MAX_FONTS_BYTES) problems.push(`style.fontFiles add up to more than ${MAX_FONTS_BYTES / 1_000_000} MB`);
    }
  }
  if (style.corner !== undefined) {
    for (const key of ["large", "small"]) {
      const value = style.corner?.[key];
      if (value !== undefined && !(typeof value === "number" && value >= 0 && value <= 64)) problems.push(`style.corner.${key} is not a number of pixels from 0 to 64`);
    }
  }
  if (style.motion !== undefined) {
    for (const key of ["easing", "enter", "leave"]) if (style.motion?.[key] !== undefined && readEasing(style.motion[key]) === null) problems.push(`style.motion.${key} ${style.motion[key]} is not a cubic-bezier() curve or an easing keyword`);
    const duration = style.motion?.duration;
    if (duration !== undefined && !(typeof duration === "number" && duration >= 50 && duration <= 2000)) problems.push("style.motion.duration is not a number of milliseconds from 50 to 2000");
  }
}

// What is wrong with a story file, one sentence each. An empty list means it can be built.
export function validate(story, dir) {
  const problems = [];
  if (story === null || typeof story !== "object" || Array.isArray(story)) return ["the story file does not hold one JSON object"];
  if (!filled(story.title)) problems.push("title is missing");
  for (const key of ["product", "subtitle", "language", "accent", "closing"]) if (story[key] !== undefined && !isText(story[key])) problems.push(`${key} is not text`);
  if (story.theme !== undefined && !(story.theme in NEUTRAL)) problems.push(`theme ${JSON.stringify(story.theme)} is neither "dark" nor "light"`);
  if (filled(story.accent) && !isHex(story.accent.trim())) problems.push(`accent ${story.accent} is not a color written as #rgb or #rrggbb`);
  // Story files from before the film keep `seconds`; it is read and no longer used.
  if (story.seconds !== undefined && !(typeof story.seconds === "number" && story.seconds >= 2 && story.seconds <= 30)) problems.push("seconds is not a number from 2 to 30");
  if (story.speed !== undefined && !(typeof story.speed === "number" && story.speed >= 0.5 && story.speed <= 2)) problems.push("speed is not a number from 0.5 to 2");
  if (story.style !== undefined) validateStyle(story.style, path.dirname(dir), problems);
  for (const key of ["now", "open"]) {
    if (story[key] !== undefined && !(Array.isArray(story[key]) && story[key].every(filled))) problems.push(`${key} is not a list of sentences`);
  }
  if (!Array.isArray(story.steps) || story.steps.length === 0) return [...problems, "steps holds no step"];
  story.steps.forEach((step, index) => {
    const at = `step ${index + 1}`;
    if (step === null || typeof step !== "object") return problems.push(`${at} is not an object`);
    if (!isText(step.date) || !isDate(step.date)) problems.push(`${at}: date is not written as YYYY-MM-DD`);
    if (!filled(step.headline)) problems.push(`${at}: headline is missing`);
    if (!filled(step.screen)) problems.push(`${at}: screen is missing`);
    for (const key of ["mode", "state", "why", "basis", "decidedBy", "status", "commit", "said", "saidBy", "chapter"]) if (step[key] !== undefined && !isText(step[key])) problems.push(`${at}: ${key} is not text`);
    if (filled(step.said) && [...step.said.trim()].length > SAID_LENGTH) problems.push(`${at}: said is longer than ${SAID_LENGTH} characters; keep the person's own words to one short sentence`);
    if (filled(step.said) && !filled(step.saidBy)) problems.push(`${at}: said is given without saidBy, who said it`);
    if (filled(step.chapter) && [...step.chapter.trim()].length > CHAPTER_LENGTH) problems.push(`${at}: chapter is longer than ${CHAPTER_LENGTH} characters`);
    if (filled(step.at) && !isClock(step.at.trim())) problems.push(`${at}: at ${step.at} is not a time of day written as HH:MM`);
    else if (step.at !== undefined && !isText(step.at)) problems.push(`${at}: at is not text`);
    if (step.convention !== undefined && typeof step.convention !== "boolean") problems.push(`${at}: convention is neither true nor false`);
    let size = null;
    for (const key of ["image", "before"]) {
      const value = step[key];
      if (value === undefined || value === null || value === "") continue;
      if (!isText(value)) {
        problems.push(`${at}: ${key} is not a path`);
        continue;
      }
      const file = path.resolve(dir, value);
      if (path.relative(dir, file).startsWith("..") || path.isAbsolute(path.relative(dir, file))) problems.push(`${at}: ${key} ${value} is outside product-design/`);
      else if (!fs.existsSync(file)) problems.push(`${at}: ${key} ${value} does not exist`);
      else {
        const read = readPng(fs.readFileSync(file));
        if (read === null) problems.push(`${at}: ${key} ${value} is not a PNG`);
        else if (key === "image") size = read;
      }
    }
    if (filled(step.before) && !filled(step.image)) problems.push(`${at}: before is given without image`);
    if (step.options !== undefined) {
      if (!(Array.isArray(step.options) && step.options.length >= 2 && step.options.length <= 4 && step.options.every(filled))) problems.push(`${at}: options is not a list of two to four short texts`);
      else if (step.chosen !== undefined && !(Number.isInteger(step.chosen) && step.chosen >= 0 && step.chosen < step.options.length)) problems.push(`${at}: chosen is not the number of one of the options, counted from 0`);
    } else if (step.chosen !== undefined) problems.push(`${at}: chosen is given without options`);
    if (step.focus !== undefined) {
      const boxes = Array.isArray(step.focus) ? step.focus : null;
      const fits = (box) => Array.isArray(box) && box.length === 4 && box.every((n) => typeof n === "number" && n >= 0) && box[2] > 0 && box[3] > 0 && (!size || (box[0] + box[2] <= size.width && box[1] + box[3] <= size.height));
      if (!filled(step.image)) problems.push(`${at}: focus is given without image`);
      else if (!boxes || boxes.length === 0 || boxes.length > MAX_MARKS || !boxes.every(fits)) problems.push(`${at}: focus is not a list of one to ${MAX_MARKS} boxes [x, y, width, height] inside the picture's pixels`);
    }
  });
  return problems;
}

const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The title, the decision timeline when there are two steps or more, a slide for each step, and a
// closing slide when there is something to close with.
export function slideCount(story) {
  return 1 + (story.steps.length >= 2 ? 1 : 0) + story.steps.length + ((story.now ?? []).length + (story.open ?? []).length > 0 ? 1 : 0);
}

// The page's colors: the product's for the scheme the story names, a derived value for a role the
// product does not give, and a neutral one for a role whose contrast is too low to read.
function palette(story, notes) {
  const style = story.style;
  if (!style) {
    // A story file without the product's style: the neutral page, with its accent when one is given.
    const theme = story.theme ?? "dark";
    const colors = { ...NEUTRAL[theme] };
    if (filled(story.accent)) {
      const accent = expand(story.accent.trim());
      const ratio = contrast(accent, colors.background);
      if (ratio < MARK_CONTRAST) notes.push(`accent: ${story.accent.trim()} has a contrast of ${ratio.toFixed(2)} on the page's background, under ${MARK_CONTRAST}; the neutral mark is used`);
      else {
        colors.primary = accent;
        colors.onPrimary = contrast("#ffffff", accent) >= contrast("#000000", accent) ? "#ffffff" : "#000000";
      }
    }
    colors.primaryText = textOf(colors.primary, colors);
    return { scheme: theme, colors };
  }
  const scheme = style.scheme ?? (style.light ? "light" : "dark");
  const given = Object.fromEntries(Object.entries(style[scheme] ?? {}).map(([role, value]) => [role, expand(value.trim())]));
  const base = NEUTRAL[scheme];
  const colors = { ...base };
  if (given.background) {
    colors.background = given.background;
    colors.onBackground = given.onBackground ?? (contrast("#ffffff", given.background) >= contrast("#000000", given.background) ? "#ffffff" : "#16191c");
    colors.surface = given.surface ?? mix(colors.background, colors.onBackground, 0.05);
    colors.surfaceHigh = given.surfaceHigh ?? mix(colors.background, colors.onBackground, 0.12);
    colors.onSurfaceVariant = given.onSurfaceVariant ?? mix(colors.onBackground, colors.background, 0.25);
    colors.outline = given.outline ?? mix(colors.onBackground, colors.background, 0.4);
  }
  if (given.primary) colors.primary = given.primary;
  if (given.onPrimary) colors.onPrimary = given.onPrimary;
  else if (given.primary) colors.onPrimary = contrast("#ffffff", given.primary) >= contrast("#000000", given.primary) ? "#ffffff" : "#000000";
  // The film's roles: the product's own when it has them, else made from its other colors.
  const light = scheme === "light";
  colors.card = given.card ?? (given.background ? (light ? mix(colors.background, "#ffffff", 0.85) : mix(colors.background, colors.onBackground, 0.08)) : base.card);
  colors.inverseSurface = given.inverseSurface ?? (given.background ? mix(colors.onBackground, colors.background, 0.1) : base.inverseSurface);
  colors.inverseOnSurface = given.inverseOnSurface ?? (given.inverseSurface ? (contrast("#ffffff", given.inverseSurface) >= contrast("#000000", given.inverseSurface) ? "#ffffff" : "#000000") : given.background ? colors.background : base.inverseOnSurface);
  if (given.error) colors.error = given.error;
  if (given.pending) {
    colors.pending = given.pending;
    colors.onPending = given.onPending ?? (contrast("#ffffff", given.pending) >= contrast("#000000", given.pending) ? "#ffffff" : "#000000");
  }
  // A role that cannot be read on what it sits on is moved, in small steps, toward the color that
  // reads best on it: on-background for the product's own text and marks, black or white for
  // on-background and on-primary. The hue stays the product's; each change is reported.
  for (const [role, under, minimum] of PAIRS) {
    const ratio = contrast(colors[role], colors[under]);
    if (ratio >= minimum) continue;
    const toward = ["onBackground", "onPrimary", "inverseOnSurface", "onPending"].includes(role) || (role === "primary" && contrast(colors.onBackground, colors.background) < minimum)
      ? (contrast("#ffffff", colors[under]) >= contrast("#000000", colors[under]) ? "#ffffff" : "#000000")
      : colors.onBackground;
    const reads = (candidate) => PAIRS.filter((pair) => pair[0] === role).every(([, other, need]) => contrast(candidate, colors[other]) >= need);
    let replacement = toward;
    for (let step = 1; step <= 10; step++) {
      const candidate = mix(colors[role], toward, step / 10);
      if (reads(candidate)) {
        replacement = candidate;
        break;
      }
    }
    notes.push(`style: ${role} ${colors[role]} has a contrast of ${ratio.toFixed(2)} on ${under} ${colors[under]}, under ${minimum}; ${replacement} is used, moved toward ${toward}`);
    colors[role] = replacement;
  }
  colors.primaryText = textOf(colors.primary, colors);
  return { scheme, colors };
}

// The primary as small text: the product's primary, moved toward on-background just as far as it
// takes to read on the background and on the cards. Rings and fills keep the primary itself.
function textOf(primary, colors) {
  const reads = (candidate) => contrast(candidate, colors.background) >= TEXT_CONTRAST && contrast(candidate, colors.card) >= TEXT_CONTRAST;
  if (reads(primary)) return primary;
  for (let step = 1; step <= 10; step++) {
    const candidate = mix(primary, colors.onBackground, step / 10);
    if (reads(candidate)) return candidate;
  }
  return colors.onBackground;
}

const DAY = 86_400_000;
const pad2 = (n) => String(n).padStart(2, "0");
const minutesOf = (at) => (filled(at) && isClock(at.trim()) ? Number(at.trim().slice(0, 2)) * 60 + Number(at.trim().slice(3, 5)) : null);
const hhmm = (minutes) => `${pad2(Math.floor(minutes / 60))}:${pad2(Math.floor(minutes % 60))}`;

// A step without its time takes its neighbours': between two that give theirs, it sits between
// them; before the first or after the last, it sits on it.
function between(values) {
  const known = values.map((value, index) => (value === null ? null : index)).filter((index) => index !== null);
  return values.map((value, index) => {
    if (value !== null) return value;
    const before = known.filter((at) => at < index).pop();
    const after = known.find((at) => at > index);
    if (before === undefined) return values[after];
    if (after === undefined) return values[before];
    return values[before] + ((values[after] - values[before]) * (index - before)) / (after - before);
  });
}

// Where each step sits on the film's time line, from 0 at its left end to 1 at its right, and what
// the clock above it reads there: the hours of the day when every step is of one date and two or
// more give their time; the days from the first date to the last when the steps span several;
// otherwise the steps one after another.
export function placeOnTimeline(steps) {
  const dates = [...new Set(steps.map((step) => step.date))].sort();
  const minutes = steps.map((step) => minutesOf(step.at));
  const timed = minutes.filter((value) => value !== null);
  if (dates.length === 1 && timed.length >= 2) {
    let low = Math.floor(Math.min(...timed) / 60) * 60;
    let high = Math.ceil(Math.max(...timed) / 60) * 60;
    // At least two hours, so that a short day does not race across the line.
    if (high - low < 120) high = low + 120;
    if (high > 24 * 60) [low, high] = [24 * 60 - 120, 24 * 60];
    const values = between(minutes);
    const every = high - low > 600 ? 120 : 60;
    const ticks = [];
    for (let at = low; at <= high; at += every) ticks.push({ x: (at - low) / (high - low), label: hhmm(at) });
    return { kind: "hours", low, high, ticks, steps: values.map((value) => ({ x: (value - low) / (high - low), value, clock: hhmm(value) })) };
  }
  if (dates.length > 1) {
    const dayOf = (date) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY);
    const first = dayOf(dates[0]);
    const span = dayOf(dates[dates.length - 1]) - first + 1;
    // Within its day a step sits at its time, or the day's steps share it evenly.
    const values = steps.map((step, index) => {
      const base = dayOf(step.date) - first;
      if (minutes[index] !== null) return base + minutes[index] / 1440;
      const same = steps.filter((other) => other.date === step.date);
      return base + (same.indexOf(step) + 1) / (same.length + 1);
    });
    const every = Math.max(1, Math.ceil(span / 10));
    const ticks = [];
    for (let day = 0; day < span; day += every) ticks.push({ x: day / span, label: new Date((first + day) * DAY).toISOString().slice(5, 10) });
    return { kind: "days", start: dates[0], span, ticks, steps: values.map((value, index) => ({ x: value / span, value, clock: steps[index].date.slice(5) })) };
  }
  return {
    kind: "steps",
    ticks: [{ x: 0, label: dates[0].slice(5) }],
    steps: steps.map((step, index) => ({ x: (index + 0.5) / steps.length, value: index, clock: minutes[index] !== null ? hhmm(minutes[index]) : step.date.slice(5) })),
  };
}

const MIME = { woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf" };
const FORMAT = { woff2: "woff2", woff: "woff", ttf: "truetype", otf: "opentype" };

// The CSS that sets the product's tokens on the page: colors, corners, typefaces, and the font
// files themselves, carried inside the page.
function themeCss(story, colors, root) {
  const style = story.style ?? {};
  const lines = ["  :root {"];
  for (const [role, name] of Object.entries(CSS_NAMES)) lines.push(`    --md-sys-color-${name}: ${colors[role]};`);
  if (style.corner?.large !== undefined) lines.push(`    --md-sys-shape-large: ${style.corner.large}px;`);
  if (style.corner?.small !== undefined) lines.push(`    --md-sys-shape-small: ${style.corner.small}px;`);
  const fallback = 'system-ui, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  if (filled(style.fonts?.display)) lines.push(`    --font-display: ${style.fonts.display.trim()}, ${fallback};`);
  if (filled(style.fonts?.text)) lines.push(`    --font-text: ${style.fonts.text.trim()}, ${fallback};`);
  lines.push("  }");
  for (const face of style.fontFiles ?? []) {
    const file = path.resolve(root, face.file);
    const kind = file.split(".").pop().toLowerCase();
    const parts = [`font-family: "${face.family.trim()}"`, `src: url(data:${MIME[kind]};base64,${fs.readFileSync(file).toString("base64")}) format("${FORMAT[kind]}")`, "font-display: block"];
    if (face.weight !== undefined) parts.push(`font-weight: ${String(face.weight).trim()}`);
    if (face.style !== undefined) parts.push(`font-style: ${String(face.style).trim()}`);
    if (face.unicodeRange !== undefined) parts.push(`unicode-range: ${String(face.unicodeRange).trim()}`);
    lines.push(`  @font-face { ${parts.join("; ")}; }`);
  }
  return lines.join("\n");
}

// Builds the page of a story file next to it, with every picture and font inside the page.
export function build(root, storyFile, { template = TEMPLATE } = {}) {
  const dir = designDir(root);
  if (!storyFile) throw new UsageError("the story file is missing");
  // The path draft printed starts at the project root, which is not always the current folder.
  const file = [path.resolve(storyFile), path.resolve(root, storyFile)].find((place) => fs.existsSync(place));
  if (!file) throw new UsageError(`${storyFile} does not exist, in the current folder or in ${root}`);
  const home = path.join(dir, "stories");
  if (!fs.existsSync(home) || fs.realpathSync(path.dirname(file)) !== fs.realpathSync(home)) throw new UsageError(`${storyFile} is not in ${relative(root, home)}/: a story and its page are kept there`);
  let story;
  try {
    story = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new UsageError(`${storyFile} cannot be read as JSON: ${error.message}`);
  }
  const problems = validate(story, dir);
  if (problems.length > 0) throw new UsageError(problems.join("\n"));

  const words = labelsFor(story.language);
  const notes = [];
  const { scheme, colors } = palette(story, notes);

  const images = {};
  const sizes = {};
  const decoded = {};
  const keyOf = (value) => {
    if (!filled(value)) return null;
    const key = value.trim();
    if (!(key in images)) {
      const bytes = fs.readFileSync(path.resolve(dir, key));
      images[key] = `data:image/png;base64,${bytes.toString("base64")}`;
      sizes[key] = readPng(bytes);
      decoded[key] = () => {
        const pixels = decodePng(bytes);
        decoded[key] = () => pixels;
        return pixels;
      };
    }
    return key;
  };
  const steps = story.steps.map((step, index) => {
    const image = keyOf(step.image);
    const before = keyOf(step.before);
    const at = `step ${index + 1} (${step.date} ${step.screen})`;
    // A baseline, and a rebuilt picture that no entry explains, show a state and not a change.
    const start = step.mode === "baseline" || (step.mode === "rebuilt" && !filled(step.why));
    if (!filled(step.why) && !start) notes.push(`no-reason: ${at} has no why; the slide says that the log gives none`);
    if (!image) notes.push(`no-picture: ${at} has no image; the slide says so`);
    const size = image ? sizes[image] : null;
    // The areas the film rings and moves in on: the ones given by hand, or where the two pictures differ.
    let marks = [];
    let everywhere = false;
    if (Array.isArray(step.focus)) marks = step.focus.map((box) => box.map((n) => Math.round(n)));
    else if (image && before && !start) {
      if (sizes[image].width !== sizes[before].width || sizes[image].height !== sizes[before].height) notes.push(`marks: ${at}: the two pictures are not the same size, so no area is ringed; give focus by hand to ring one`);
      else {
        const areas = changedAreas(decoded[before](), decoded[image]());
        if (areas?.everywhere) {
          everywhere = true;
          notes.push(`marks: ${at}: the two pictures differ almost everywhere, so no single area is ringed`);
        } else if (areas) marks = areas.boxes;
      }
    }
    return {
      date: step.date,
      modeLabel: filled(step.mode) ? (words.modes[step.mode] ?? step.mode) : "",
      start,
      status: filled(step.status) ? (words.status[step.status.trim()] ?? step.status.trim()) : "",
      screen: step.screen.trim(),
      state: filled(step.state) ? step.state.trim() : "default",
      image,
      before,
      shape: size && size.width > size.height * 1.1 ? "wide" : "tall",
      size: size ? { w: size.width, h: size.height } : null,
      marks,
      everywhere,
      // A headline is set large; the full stop that ends the index's sentence is left off.
      headline: step.headline.trim().replace(/[。.]$/, ""),
      why: filled(step.why) ? step.why.trim() : "",
      basis: filled(step.basis) ? step.basis.trim() : "",
      options: Array.isArray(step.options) ? step.options.map((option) => option.trim()) : [],
      chosen: Number.isInteger(step.chosen) ? step.chosen : -1,
      decidedBy: filled(step.decidedBy) ? step.decidedBy.trim() : "",
      commit: filled(step.commit) ? step.commit.trim() : "",
      said: filled(step.said) ? step.said.trim().replace(/^[「“"]|[」”"]$/g, "") : "",
      saidBy: filled(step.saidBy) ? step.saidBy.trim() : "",
      chapter: filled(step.chapter) ? step.chapter.trim() : step.screen.trim(),
      at: filled(step.at) ? step.at.trim() : "",
      convention: step.convention === true,
      waiting: !start && step.status?.trim() === "unconfirmed",
    };
  });
  const placed = placeOnTimeline(steps);
  steps.forEach((step, index) => Object.assign(step, placed.steps[index]));
  // Who brings the words in the film, and whether a designer is among those who decide.
  const people = [...new Set(steps.map((step) => step.saidBy).filter(Boolean))];
  const designerLed = steps.some((step) => /設計師|设计师|designer/i.test(`${step.saidBy} ${step.decidedBy}`));
  const dates = steps.map((step) => step.date).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  const period = first === last ? first : first.slice(0, 4) === last.slice(0, 4) ? `${first} – ${last.slice(5)}` : `${first} – ${last}`;
  const motion = story.style?.motion ?? {};
  const duration = motion.duration ?? MOTION.duration;
  // The starting point is where the story begins, not a decision.
  const decisions = steps.filter((step) => !step.start).length;
  const page = {
    title: story.title.trim(),
    product: filled(story.product) ? story.product.trim() : "",
    subtitle: filled(story.subtitle) ? story.subtitle.trim() : "",
    speed: story.speed ?? SPEED,
    // The product's curves, and how much longer or shorter than a 300 ms medium step it moves.
    motion: {
      ease: readEasing(motion.easing) ?? MOTION.easing,
      enter: readEasing(motion.enter) ?? MOTION.enter,
      leave: readEasing(motion.leave) ?? MOTION.leave,
      scale: Math.round(Math.min(1.35, Math.max(0.75, duration / MOTION.duration)) * 100) / 100,
    },
    film: {
      ...words.film,
      people: people.length > 0 ? people.slice(0, 3).join(words === LABELS.en ? ", " : "、") : words.film.team,
      saidEach: words.film.saidEach[designerLed ? "designer" : "team"],
      closing: filled(story.closing) ? story.closing.trim() : words.film.closing[designerLed ? "designer" : "team"],
      modes: words.modes,
    },
    axis: { kind: placed.kind, low: placed.low ?? 0, high: placed.high ?? 0, start: placed.start ?? "", span: placed.span ?? 0, ticks: placed.ticks },
    counts: {
      decisions,
      conventions: steps.filter((step) => step.convention && !step.start).length,
      pending: steps.filter((step) => step.waiting).length + (story.open ?? []).length,
    },
    labels: {
      before: words.before,
      now: words.now,
      why: words.why,
      what: words.what,
      basis: words.basis,
      options: words.options,
      start: words.start,
      decidedBy: words.decidedBy,
      noReason: words.noReason,
      noPicture: words.noPicture,
      nowTitle: words.nowTitle,
      openTitle: words.openTitle,
      timelineTitle: words.timelineTitle,
      decisionCount: words.decisionCount(decisions),
      play: words.play,
      pause: words.pause,
      keys: words.keys,
      reelKeys: words.reelKeys,
    },
    facts: [
      { value: period, label: words.period },
      { value: words.count(Object.keys(images).length), label: words.pictures },
      { value: words.stepCount(decisions), label: words.steps },
    ],
    images,
    sizes: Object.fromEntries(Object.entries(sizes).map(([key, size]) => [key, { w: size.width, h: size.height }])),
    steps,
    now: story.now ?? [],
    open: story.open ?? [],
  };
  const slides = slideCount(story);
  const html = fs
    .readFileSync(template, "utf8")
    .replace(/__LANG__/g, () => escapeHtml(filled(story.language) ? story.language.trim() : "en"))
    .replace(/__TITLE__/g, () => escapeHtml(page.product ? `${page.product} · ${page.title}` : page.title))
    .replace(/__THEME_CSS__/g, () => themeCss(story, colors, root))
    .replace(/__THEME__/g, () => scheme)
    .replace(/__SLIDES__/g, () => String(slides))
    .replace(/__STORY_DATA__/g, () => JSON.stringify(page).replace(/</g, "\\u003c"));
  const out = file.replace(/\.json$/i, "") + ".html";
  fs.writeFileSync(out, html);
  if (steps.length > LONG_STORY) notes.push(`long: ${steps.length} steps; a talk holds about ${LONG_STORY}, so leave out the steps a viewer would not notice`);
  return { outcome: "built", file: relative(root, out), slides, bytes: Buffer.byteLength(html), style: story.style ? story.style.from ?? "given" : null, notes };
}

// ---------- the browser ----------

function onPath(names, env) {
  const folders = (env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const endings = process.platform === "win32" ? [".exe", ".cmd", ""] : [""];
  for (const name of names) {
    for (const folder of folders) {
      for (const ending of endings) {
        const file = path.join(folder, name + ending);
        if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
      }
    }
  }
  return null;
}

function given(file, option) {
  if (!fs.existsSync(file)) throw new UsageError(`${option} ${file} does not exist`);
  return file;
}

// A Chromium browser to draw the page with: --chrome, then CHROME_PATH, then the usual places.
export function findChrome({ chrome, env = process.env, platform = process.platform, home = os.homedir() } = {}) {
  if (chrome) return given(chrome, "--chrome");
  if (env.CHROME_PATH && fs.existsSync(env.CHROME_PATH)) return env.CHROME_PATH;
  const places = [];
  if (platform === "darwin") {
    for (const app of ["Google Chrome.app/Contents/MacOS/Google Chrome", "Chromium.app/Contents/MacOS/Chromium", "Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "Brave Browser.app/Contents/MacOS/Brave Browser"]) {
      places.push(path.join("/Applications", app), path.join(home, "Applications", app));
    }
  } else if (platform === "win32") {
    for (const base of [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter(Boolean)) {
      places.push(path.join(base, "Google", "Chrome", "Application", "chrome.exe"), path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"));
    }
  }
  return places.find((place) => fs.existsSync(place)) ?? onPath(["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "chrome"], env);
}

// ffmpeg to join the frames with: --ffmpeg, then FFMPEG_PATH, then the PATH. Never installed here.
export function findFfmpeg({ ffmpeg, env = process.env } = {}) {
  if (ffmpeg) return given(ffmpeg, "--ffmpeg");
  if (env.FFMPEG_PATH && fs.existsSync(env.FFMPEG_PATH)) return env.FFMPEG_PATH;
  return onPath(["ffmpeg"], env);
}

export const BROWSER_FLAGS = ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--mute-audio", "--no-first-run", "--no-default-browser-check", "--force-device-scale-factor=1", "--remote-debugging-pipe"];
const ANSWER_SECONDS = 60;

// A browser driven through its DevTools pipe, which needs nothing beyond Node: it reads commands
// on its fourth file descriptor and writes answers on its fifth, each a JSON text ended by a NUL
// byte. It runs with a profile of its own, removed when it closes.
export function openBrowser(executable, { launch = spawn, seconds = ANSWER_SECONDS } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "story-browser-"));
  const child = launch(executable, [...BROWSER_FLAGS, `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
  let said = "";
  child.stdio[2]?.on("data", (chunk) => {
    said = (said + chunk).slice(-4000);
  });
  const writer = child.stdio[3];
  const reader = child.stdio[4];
  const waiting = new Map();
  const listeners = new Set();
  let counter = 0;
  let broken = null;
  let pending = Buffer.alloc(0);
  const fail = (error) => {
    broken = broken ?? error;
    for (const waiter of waiting.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(broken);
    }
    waiting.clear();
  };
  reader.on("data", (chunk) => {
    pending = Buffer.concat([pending, chunk]);
    for (let end = pending.indexOf(0); end >= 0; end = pending.indexOf(0)) {
      let message = null;
      try {
        message = JSON.parse(pending.subarray(0, end).toString("utf8"));
      } catch {
        message = null;
      }
      pending = pending.subarray(end + 1);
      if (!message) continue;
      if (message.id !== undefined && waiting.has(message.id)) {
        const waiter = waiting.get(message.id);
        waiting.delete(message.id);
        clearTimeout(waiter.timer);
        if (message.error) waiter.reject(new Error(message.error.message));
        else waiter.resolve(message.result ?? {});
      } else if (message.method) for (const listener of [...listeners]) listener(message);
    }
  });
  reader.on("error", fail);
  writer.on("error", fail);
  child.on("error", fail);
  child.on("exit", (code, signal) => fail(new Error(`the browser stopped (${signal ?? `exit code ${code}`})`)));
  const send = (method, params = {}, sessionId) => {
    if (broken) return Promise.reject(broken);
    const id = ++counter;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new Error(`${method} got no answer in ${seconds} seconds`));
      }, seconds * 1000);
      waiting.set(id, { resolve, reject, timer });
      writer.write(`${JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })}\0`);
    });
  };
  const event = (method, sessionId) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        listeners.delete(listener);
        reject(new Error(`${method} did not come in ${seconds} seconds`));
      }, seconds * 1000);
      const listener = (message) => {
        if (message.method !== method || (sessionId && message.sessionId !== sessionId)) return;
        clearTimeout(timer);
        listeners.delete(listener);
        resolve(message.params ?? {});
      };
      listeners.add(listener);
    });
  // Opens a page at the stage's size, and returns what can be asked of it.
  async function open(url) {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    await send("Page.enable", {}, sessionId);
    await send("Emulation.setDeviceMetricsOverride", { width: STAGE.width, height: STAGE.height, deviceScaleFactor: 1, mobile: false }, sessionId);
    const loaded = event("Page.loadEventFired", sessionId);
    await send("Page.navigate", { url }, sessionId);
    await loaded;
    return {
      async evaluate(expression) {
        const answer = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
        if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text ?? "the page answered with an error");
        return answer.result?.value;
      },
      async shoot() {
        const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId);
        return Buffer.from(data, "base64");
      },
    };
  }
  async function close() {
    if (!broken) send("Browser.close").catch(() => {});
    if (child.exitCode === null && child.signalCode === null) {
      await new Promise((resolve) => {
        const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return { open, close, said: () => said.trim().split("\n").slice(-3).join(" ") };
}

function readPage(htmlFile) {
  if (!htmlFile) throw new UsageError("the story page is missing");
  const text = readIfPresent(htmlFile);
  if (text === null) throw new UsageError(`${htmlFile} does not exist`);
  const meta = text.match(/<meta name="uiux-director-story" content="slides=(\d+)([^"]*)">/);
  if (!meta) throw new UsageError(`${htmlFile} is not a page that story.mjs built`);
  if (!/;film=/.test(meta[2])) throw new UsageError(`${htmlFile} was built by an earlier story.mjs, which could not film: build it again from its story file`);
  return { slides: Number(meta[1]) };
}

const tail = (text) => (text ?? "").trim().split("\n").slice(-3).join(" ");
const failure = (error, browser) => [error?.message, browser?.said()].filter(Boolean).join(" — ");

// One picture of each slide at rest, 1920 by 1080, without the key hints.
export async function frames(htmlFile, { out, chrome, env = process.env, find = findChrome, launch } = {}) {
  const page = readPage(htmlFile);
  const executable = find({ chrome, env });
  if (!executable) return { outcome: "no-chrome" };
  const html = path.resolve(htmlFile);
  const folder = path.resolve(out ?? html.replace(/\.html$/i, "") + "-slides");
  // Photographed somewhere else first: the folder gets every picture or none, and a picture of
  // an earlier, longer story does not stay among them.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "story-shots-"));
  const browser = openBrowser(executable, { launch });
  const names = [];
  try {
    let view;
    try {
      view = await browser.open(`${pathToFileURL(html).href}#still-1`);
      await view.evaluate("window.storyFilm.ready()");
    } catch (error) {
      return { outcome: "chrome-failed", slide: 1, detail: failure(error, browser) };
    }
    for (let n = 1; n <= page.slides; n++) {
      try {
        await view.evaluate(`window.storyFilm.still(${n})`);
        const name = `slide-${String(n).padStart(2, "0")}.png`;
        fs.writeFileSync(path.join(work, name), await view.shoot());
        names.push(name);
      } catch (error) {
        return { outcome: "chrome-failed", slide: n, detail: failure(error, browser) };
      }
    }
    fs.mkdirSync(folder, { recursive: true });
    for (const old of fs.readdirSync(folder)) if (/^slide-\d+\.png$/.test(old)) fs.rmSync(path.join(folder, old), { force: true });
    for (const name of names) fs.copyFileSync(path.join(work, name), path.join(folder, name));
  } finally {
    await browser.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
  return { outcome: "frames", folder, files: names.map((name) => path.join(folder, name)) };
}

// What this ffmpeg answers when asked for its encoders: whether it runs at all, and whether it
// writes H.264, or else MPEG-4.
function askFfmpeg(encoder, run) {
  const result = run(encoder, ["-hide_banner", "-encoders"], { encoding: "utf8", timeout: 30_000 });
  const listing = result.stdout ?? "";
  const codec = /\blibx264\b/.test(listing) ? "libx264" : /\bmpeg4\b/.test(listing) ? "mpeg4" : null;
  return { runs: result.status === 0, codec, detail: tail(result.stderr) || (result.error ? result.error.message : "") };
}

// The ffmpeg arguments that take PNG frames on its standard input and write the film. With music,
// the track plays under the whole film, again from its start when it is shorter, fading in at the
// start and out at the end.
export function filmArgs({ fps = FPS, codec = "libx264", out, music, length }) {
  const args = ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "png", "-i", "-"];
  if (music) args.push("-stream_loop", "-1", "-t", length.toFixed(2), "-i", music);
  if (codec === "libx264") args.push("-c:v", "libx264", "-preset", "medium", "-crf", "18");
  else args.push("-c:v", "mpeg4", "-q:v", "2");
  if (music) {
    const fade = Math.min(MUSIC_FADE, length / 4);
    args.push("-map", "0:v:0", "-map", "1:a:0", "-af", `afade=t=in:st=0:d=${Math.min(1, fade).toFixed(2)},afade=t=out:st=${(length - fade).toFixed(2)}:d=${fade.toFixed(2)}`, "-c:a", "aac", "-b:a", "192k", "-shortest");
  }
  args.push("-pix_fmt", "yuv420p", "-r", String(fps), "-movflags", "+faststart", out);
  return args;
}
const MUSIC_FADE = 2.5;

// The page as an MP4: the film the page plays, drawn frame by frame. A frame in which nothing
// moves is the frame before it again, so only the moving ones are drawn.
export async function video(htmlFile, { out, speed, music, chrome, ffmpeg, env = process.env, find = findChrome, launch, run = spawnSync, encode = spawn } = {}) {
  readPage(htmlFile);
  if (speed !== undefined && !(typeof speed === "number" && speed >= 0.5 && speed <= 2)) throw new UsageError("--speed is not a number from 0.5 to 2");
  const track = music === undefined ? null : path.resolve(music);
  if (track && !(fs.existsSync(track) && fs.statSync(track).isFile())) throw new UsageError(`--music ${music} is not a file`);
  const encoder = findFfmpeg({ ffmpeg, env });
  if (!encoder) return { outcome: "no-ffmpeg" };
  const executable = find({ chrome, env });
  if (!executable) return { outcome: "no-chrome" };
  // An ffmpeg that does not run, or cannot write a film, is found out before the browser starts.
  const asked = askFfmpeg(encoder, run);
  if (!asked.runs) return { outcome: "ffmpeg-failed", detail: asked.detail };
  if (!asked.codec) return { outcome: "ffmpeg-failed", detail: "this ffmpeg has neither the libx264 nor the mpeg4 encoder" };
  const target = path.resolve(out ?? path.resolve(htmlFile).replace(/\.html$/i, "") + ".mp4");
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "story-film-"));
  const film = path.join(work, "film.mp4");
  const browser = openBrowser(executable, { launch });
  let plan;
  let drawn = 0;
  try {
    let view;
    try {
      view = await browser.open(`${pathToFileURL(path.resolve(htmlFile)).href}#film`);
      await view.evaluate("window.storyFilm.ready()");
      if (speed !== undefined) await view.evaluate(`window.storyFilm.setSpeed(${speed})`);
      plan = await view.evaluate(`window.storyFilm.plan(${FPS})`);
    } catch (error) {
      return { outcome: "chrome-failed", detail: failure(error, browser) };
    }
    // Filmed somewhere else first: a film that fails halfway never stands where a whole one is
    // expected, and the film of an earlier run stays until this one is whole.
    const child = encode(encoder, filmArgs({ fps: FPS, codec: asked.codec, out: film, music: track, length: plan.length }), { stdio: ["pipe", "ignore", "pipe"] });
    let said = "";
    child.stderr?.on("data", (chunk) => {
      said = (said + chunk).slice(-4000);
    });
    const finished = new Promise((resolve) => {
      child.on("error", (error) => resolve({ code: -1, error }));
      child.on("close", (code) => resolve({ code }));
    });
    let stopped = null;
    child.stdin.on("error", (error) => {
      stopped = error;
    });
    const write = (buffer) =>
      new Promise((resolve) => {
        if (stopped || child.stdin.destroyed) return resolve(false);
        if (child.stdin.write(buffer)) return resolve(true);
        const go = () => {
          child.stdin.off("error", go);
          resolve(!stopped);
        };
        child.stdin.once("drain", go);
        child.stdin.once("error", go);
      });
    let last = null;
    try {
      for (let i = 0; i < plan.frames.length; i++) {
        if (plan.frames[i] === "D" || last === null) {
          await view.evaluate(`window.storyFilm.seek(${(i / FPS).toFixed(4)})`);
          last = await view.shoot();
          drawn++;
        }
        if (!(await write(last))) break;
      }
    } catch (error) {
      child.stdin.destroy();
      await finished;
      return { outcome: "chrome-failed", detail: failure(error, browser) };
    }
    child.stdin.end();
    const result = await finished;
    if (result.code !== 0 || !fs.existsSync(film)) return { outcome: "ffmpeg-failed", detail: tail(said) || result.error?.message || stopped?.message || "no film was written" };
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(film, target);
  } finally {
    await browser.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
  return { outcome: "video", file: target, steps: plan.steps, length: Math.round(plan.length * 10) / 10, frames: plan.frames.length, drawn, codec: asked.codec, music: track, bytes: fs.statSync(target).size };
}

// ---------- command line ----------

const USAGE =
  'Usage: node story.mjs draft <project root> (--feature "<name>" | --screen "<name>") [--state "<state>"] [--name <slug>] [--log] | build <project root> <story.json> | frames <story.html> [--out <folder>] [--chrome <path>] | video <story.html> [--out <file.mp4>] [--speed <n>] [--music <file>] [--chrome <path>] [--ffmpeg <path>]. Add --json for JSON.';
const VALUE_OPTIONS = ["feature", "screen", "state", "name", "out", "chrome", "ffmpeg", "speed", "music"];

function parse(argv) {
  const positional = [];
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i];
    if (word === "--json") options.json = true;
    else if (word === "--log") options.log = true;
    else if (word.startsWith("--")) {
      const name = word.slice(2);
      if (!VALUE_OPTIONS.includes(name)) throw new UsageError(`unknown option ${word}`);
      if (i + 1 >= argv.length) throw new UsageError(`${word} needs a value`);
      options[name] = argv[++i];
    } else positional.push(word);
  }
  return { positional, options };
}

const MISSING = {
  "no-chrome": "no-chrome: no Chrome, Chromium, Edge, or Brave was found, so the page cannot be drawn. The page itself is ready to present from. Give --chrome <path> or set CHROME_PATH; install nothing without asking.",
  "no-ffmpeg": "no-ffmpeg: ffmpeg was not found, so no video was made. The page is ready to present from, and `frames` still makes one picture of each slide. Give --ffmpeg <path> or set FFMPEG_PATH; ask before installing ffmpeg.",
};

// What `frames` and `video` answer, as the text to print and the exit code.
export function reportFilm(result) {
  if (result.outcome === "frames") return { code: 0, text: `frames: ${result.files.length} pictures of ${STAGE.width}×${STAGE.height} in ${result.folder}` };
  if (result.outcome === "video") {
    const lines = [`video: ${result.file} (${result.steps} ${result.steps === 1 ? "step" : "steps"}, ${result.length} seconds, ${result.frames} frames of which ${result.drawn} drawn, ${result.bytes} bytes)`];
    lines.push(result.music ? `music: ${result.music}, under the whole film` : "music: none; give --music <file> with a track the team may use to play one under the film");
    if (result.codec !== "libx264") lines.push("mpeg4: this ffmpeg has no H.264 encoder, so the film is MPEG-4, which some players do not open");
    return { code: 0, text: lines.join("\n") };
  }
  if (result.outcome in MISSING) return { code: 2, text: MISSING[result.outcome] };
  return { code: 2, text: `${result.outcome}: ${result.slide ? `slide ${result.slide}: ` : ""}${result.detail || "no output was written"}` };
}

// What draft says when no snapshot of the subject is kept and nothing was written.
function formatNothing(result, askedForLog) {
  const kept =
    result.outcome === "no-history"
      ? "no screen history yet: this project keeps no snapshot"
      : `no snapshot matches ${result.subject}: ${result.keptSince ? `the project keeps snapshots of other screens since ${result.keptSince}` : "the index holds no row"}`;
  if (result.entries === 0) return `${kept}, and no log entry names ${result.subject} either, so there is nothing to tell. Check the name against EXPERIENCE_MAP.md; nothing was written`;
  const span = result.first === result.last ? result.first : `${result.first} to ${result.last}`;
  const entries = `${result.entries} log ${result.entries === 1 ? "entry names" : "entries name"} ${result.subject} (${span})`;
  const ways = result.declined ? "this project keeps no screen history, so rebuilding is not offered; ask whether to tell it from the log alone" : "ask which way to go";
  return `${kept}. ${entries}. Nothing was written: ${ways} (story.md › Without Snapshots)${askedForLog ? "" : ", and draft again with --log for a story told from the log alone"}`;
}

// The start of a log entry, without its date, enough to tell it from the others of its date.
const excerpt = (text) => {
  const words = [...text.replace(/^\d{4}-\d{2}-\d{2}\s*[：:]\s*/, "")];
  return words.length > 40 ? `${words.slice(0, 40).join("")}…` : words.join("");
};

// What draft found of the product's style, in one line, and the fonts the page cannot carry.
function formatStyle(result) {
  if (!result.style) return ["style: no --md-sys-* tokens were found in the project's style sheets; fill style from DESIGN_DIRECTION.md › Material Design 3 Token Plan, or leave it out for a neutral page (story-legacy.md › The Product's Style)"];
  const style = result.style;
  const schemes = ["light", "dark"].filter((scheme) => style[scheme]);
  const parts = [`${schemes.join(" and ")} colors`];
  if (style[style.scheme]?.primary) parts.push(`primary ${style[style.scheme].primary}`);
  if (style.fonts) parts.push(`typefaces ${[...new Set(Object.values(style.fonts).map((stack) => firstFamilies(stack)[0]))].join(", ")}`);
  if (style.fontFiles) parts.push(`${style.fontFiles.length} font ${style.fontFiles.length === 1 ? "file" : "files"} carried in the page`);
  if (style.motion) parts.push("motion");
  return [`style: the product's tokens from ${style.from} (${parts.join("; ")}), the ${style.scheme} scheme first; check them against DESIGN_DIRECTION.md › Material Design 3 Token Plan`, ...result.styleNotes];
}

function formatDraft(result) {
  const count = (n) => `${n} ${n === 1 ? "step" : "steps"}`;
  const parts = result.fromLog === 0 ? "" : result.pictured === 0 ? ", all from the log alone" : `: ${result.pictured} with a picture, ${result.fromLog} from the log alone`;
  const lines = [`drafted: ${result.file} (${count(result.steps.length)}${parts})`];
  result.steps.forEach((step, index) => {
    if (step.image) {
      // A baseline in the middle of the story is the picture before of a later step.
      const shownBy = index > 0 && step.mode === "baseline" ? result.steps.findIndex((later, at) => at > index && later.before === step.image) : -1;
      // A rebuilt picture next to steps without one of its date may be the picture of one of them.
      const untold = step.mode === "rebuilt" && result.steps.some((other) => !other.image && other.date === step.date);
      const again =
        shownBy > 0
          ? `  (baseline: step ${shownBy + 1} shows this picture as its picture before, so leave this step out)`
          : untold
            ? `  (rebuilt: when a step of this date without a picture tells the change this picture shows, give that step this picture and leave this one out)`
            : "";
      lines.push(`${index + 1}. ${step.date}  ${step.mode}  ${step.screen} [${step.state}]  ${step.headline}  ${step.image}${step.before ? `  (before: ${step.before})` : ""}${again}`);
    }
    else lines.push(`${index + 1}. ${step.date}  ${step.mode || "log"}  ${step.screen || "(screen to fill)"}  no picture; from the entry "${excerpt(result.entries[index].text)}": write its headline from that entry, or leave the step out when the entry did not change what the screen shows`);
  });
  if (result.fromLog > 0 && result.pictured === 0) lines.push("no picture of this subject is kept: every slide will say so");
  else if (result.older > 0) lines.push(`pictures start on ${result.since}: the ${count(result.older)} before it ${result.older === 1 ? "is" : "are"} told from the log, and ${result.declined ? "the reply offers no rebuilding, because this project keeps no screen history" : `the reply offers to rebuild ${result.older === 1 ? "that screen" : "those screens"} from git`} (story.md › Without Snapshots)`);
  lines.push(...formatStyle(result));
  lines.push("log entries of those dates; the reason of a step is in the entry of its date and mode that names its screen, and an entry that changed the screen and has no step is added by hand as a step without a picture:");
  for (const day of result.log) {
    if (day.entries.length === 0) lines.push(`${day.date}: no entry`);
    else {
      lines.push(`${day.date}${day.named ? "" : " (no entry names the screen or the feature; every entry of that date follows)"}:`);
      for (const entry of day.entries) lines.push(`- [${entry.source}] ${entry.text}`);
    }
  }
  if (result.long) lines.push(`long: ${result.steps.length} steps; a talk holds about ${LONG_STORY}, so leave out the steps a viewer would not notice`);
  lines.push(`next: fill title, subtitle, why, decidedBy, status, now, and open${result.fromLog > 0 ? ", and the headline of each step without a picture," : ""} in that file from the entries above; said and saidBy where an entry keeps a person's own words, and at, basis, options, and convention where the documents give them; then run build (story-legacy.md › Writing The Story)`);
  return lines.join("\n");
}

// Draft and build answer at once; frames and video answer once the browser and ffmpeg are done.
export function main(argv, { write = (text) => console.log(text) } = {}) {
  const fail = (error) => {
    if (!(error instanceof UsageError)) throw error;
    console.error(error.message);
    return 1;
  };
  try {
    const [command, ...rest] = argv;
    const { positional, options } = parse(rest);
    const show = (result, text) => write(options.json ? JSON.stringify(result, null, 2) : text);
    if (command === "draft") {
      if (!positional[0]) throw new UsageError(USAGE);
      const result = draft(positional[0], options);
      if (result.outcome === "drafted") show(result, formatDraft(result));
      else show(result, formatNothing(result, options.log === true));
      return 0;
    }
    if (command === "build") {
      if (!positional[0] || !positional[1]) throw new UsageError(USAGE);
      const result = build(positional[0], positional[1]);
      show(result, [`built: ${result.file} (${result.slides} slides, ${result.bytes} bytes)`, ...result.notes].join("\n"));
      return 0;
    }
    if (command === "frames" || command === "video") {
      if (!positional[0]) throw new UsageError(USAGE);
      const speed = options.speed === undefined ? undefined : Number(options.speed);
      const pending = command === "frames" ? frames(positional[0], options) : video(positional[0], { ...options, speed });
      return pending.then((result) => {
        const { code, text } = reportFilm(result);
        show(result, text);
        return code;
      }, fail);
    }
    throw new UsageError(USAGE);
  } catch (error) {
    return fail(error);
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2));
}
