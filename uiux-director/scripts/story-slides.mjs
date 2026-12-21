#!/usr/bin/env node
// Tells how a screen or a feature came to look the way it does. It gathers the snapshots kept in
// product-design/history/ and the log entries of their dates into a story file, builds one
// self-contained page to present from, and photographs or films that page. What goes into a
// story, and how its sentences are written, is in references/story.md; this script does the
// mechanical part.
//
//   node story-slides.mjs draft <project root> (--feature "<name>" | --screen "<name>") [--state "<state>"] [--name <slug>] [--log]
//   node story-slides.mjs build <project root> <story.json>
//   node story-slides.mjs frames <story.html> [--out <folder>] [--chrome <path>]
//   node story-slides.mjs video <story.html> [--out <file.mp4>] [--seconds <n>] [--chrome <path>] [--ffmpeg <path>]
//   node story-slides.mjs style <project root>
//
// `style` reads the project's own look (story-style.mjs) and writes nothing; `draft` puts what it
// finds into the story file's `style`, and `build` dresses the page in it.
// `draft` and `build` write only inside <project root>/product-design/stories/. `frames` and
// `video` write next to the page, or where --out says. Nothing is downloaded or installed.
// Exit code 1: an argument or a story file that is not valid. Exit code 2: the browser or ffmpeg
// that `frames` and `video` need was not found, or did not finish.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cells, sectionItems, splitSections } from "./project-memory.mjs";
import { MODES, UsageError, keepsNone, list, readPng } from "./screen-history.mjs";
import { contrast, findStyle, formatStyle, resolveStyle, validateStyle } from "./story-style.mjs";

export { contrast };

const TEMPLATE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets", "story-slides.template.html");
const STAGE = { width: 1920, height: 1080 };
// Defaults with no measurement behind them: how long a slide stays in a video and in the page's
// own playback, how long two slides blend, and past how many steps a story is reported as long.
export const SECONDS = 6;
export const FADE = 0.6;
export const LONG_STORY = 12;
const NONE = "—";

// The page's own labels, by the script the story file's language names. A bare `zh` is read as
// Traditional, the language this skill offers first; every other language gets English.
const LABELS = {
  hant: {
    before: "之前",
    now: "這一版",
    why: "為什麼改",
    decidedBy: "誰決定",
    noReason: "紀錄裡沒有寫原因。",
    noPicture: "這一步沒有留下畫面",
    nowTitle: "現在",
    openTitle: "還在等的決定",
    rail: "投影片",
    play: "播放",
    pause: "暫停",
    keys: "← → 換頁　P 播放　F 全螢幕",
    period: "期間",
    pictures: "留下的畫面",
    steps: "一步一頁",
    count: (n) => `${n} 張`,
    stepCount: (n) => `${n} 步`,
    status: { confirmed: "已確認", unconfirmed: "待確認" },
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
    decidedBy: "谁决定",
    noReason: "记录里没有写原因。",
    noPicture: "这一步没有留下画面",
    nowTitle: "现在",
    openTitle: "还在等的决定",
    rail: "幻灯片",
    play: "播放",
    pause: "暂停",
    keys: "← → 换页　P 播放　F 全屏",
    period: "期间",
    pictures: "留下的画面",
    steps: "一步一页",
    count: (n) => `${n} 张`,
    stepCount: (n) => `${n} 步`,
    status: { confirmed: "已确认", unconfirmed: "待确认" },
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
    decidedBy: "Decided by",
    noReason: "The log gives no reason.",
    noPicture: "No picture was kept of this step",
    nowTitle: "Now",
    openTitle: "Still open",
    rail: "Slides",
    play: "Play",
    pause: "Pause",
    keys: "← → move　P play　F full screen",
    period: "Period",
    pictures: "Pictures kept",
    steps: "Steps, one slide each",
    count: (n) => String(n),
    stepCount: (n) => String(n),
    status: { confirmed: "Confirmed", unconfirmed: "Unconfirmed" },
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
        decidedBy: "",
        status: "",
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
      decidedBy: "",
      status: "",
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
  const look = findStyle(root);
  const story = {
    title,
    product: "",
    subtitle: "",
    language: language ? language[1] : "en",
    theme: "dark",
    accent: "",
    style: look.style,
    seconds: SECONDS,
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
  return { outcome: "drafted", file: relative(root, file), steps, entries: madeFrom, log, long: steps.length > LONG_STORY, pictured, fromLog: told.length, since, older, declined, style: look.style, styleFrom: look.chosen };
}

// ---------- build ----------

// The page's own background and the neutral mark that stands in for a missing or faint accent.
const PAGE = { dark: { background: "#101214", mark: "#c0c6cc" }, light: { background: "#f3f4f5", mark: "#454b51" } };
const MARK_CONTRAST = 3;

const isText = (value) => typeof value === "string";
// A style that says something about the look: any color or face, not only where it came from.
export const hasStyle = (style) => Boolean(style) && typeof style === "object" && Object.entries(style).some(([key, value]) => key !== "source" && (Array.isArray(value) ? value.length > 0 : typeof value === "string" && value.trim() !== ""));
const filled = (value) => isText(value) && value.trim() !== "";

// What is wrong with a story file, one sentence each. An empty list means it can be built.
export function validate(story, dir) {
  const problems = [];
  if (story === null || typeof story !== "object" || Array.isArray(story)) return ["the story file does not hold one JSON object"];
  if (!filled(story.title)) problems.push("title is missing");
  for (const key of ["product", "subtitle", "language", "accent"]) if (story[key] !== undefined && !isText(story[key])) problems.push(`${key} is not text`);
  problems.push(...validateStyle(story.style, path.dirname(dir)));
  if (story.theme !== undefined && !(story.theme in PAGE)) problems.push(`theme ${JSON.stringify(story.theme)} is neither "dark" nor "light"`);
  if (filled(story.accent) && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(story.accent.trim())) problems.push(`accent ${story.accent} is not a color written as #rgb or #rrggbb`);
  if (story.seconds !== undefined && !(typeof story.seconds === "number" && story.seconds >= 2 && story.seconds <= 30)) problems.push("seconds is not a number from 2 to 30");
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
    for (const key of ["mode", "state", "why", "decidedBy", "status", "commit"]) if (step[key] !== undefined && !isText(step[key])) problems.push(`${at}: ${key} is not text`);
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
      else if (readPng(fs.readFileSync(file)) === null) problems.push(`${at}: ${key} ${value} is not a PNG`);
    }
    if (filled(step.before) && !filled(step.image)) problems.push(`${at}: before is given without image`);
  });
  return problems;
}

const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function slideCount(story) {
  return 1 + story.steps.length + ((story.now ?? []).length + (story.open ?? []).length > 0 ? 1 : 0);
}

// Builds the page of a story file next to it, with every picture inside the page.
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
  // The project's look, when the story file holds one; otherwise the page's own, with the accent.
  const dressed = hasStyle(story.style) ? resolveStyle(story.style, { theme: story.theme ?? "dark", accent: story.accent, root: path.dirname(dir) }) : null;
  const theme = dressed ? dressed.theme : (story.theme ?? "dark");
  let accent = filled(story.accent) ? story.accent.trim() : PAGE[theme].mark;
  if (dressed) {
    notes.push(...dressed.notes);
    accent = dressed.colors.accent;
  } else if (filled(story.accent)) {
    const ratio = contrast(accent, PAGE[theme].background);
    if (ratio < MARK_CONTRAST) {
      notes.push(`accent: ${accent} has a contrast of ${ratio.toFixed(2)} on the page's background, under ${MARK_CONTRAST}; the neutral mark is used`);
      accent = PAGE[theme].mark;
    }
  }

  const images = {};
  const sizes = {};
  const keyOf = (value) => {
    if (!filled(value)) return null;
    const key = value.trim();
    if (!(key in images)) {
      const bytes = fs.readFileSync(path.resolve(dir, key));
      images[key] = `data:image/png;base64,${bytes.toString("base64")}`;
      sizes[key] = readPng(bytes);
    }
    return key;
  };
  const steps = story.steps.map((step, index) => {
    const image = keyOf(step.image);
    const before = keyOf(step.before);
    // A baseline, and a rebuilt picture that no entry explains, show a state and not a change.
    const start = step.mode === "baseline" || (step.mode === "rebuilt" && !filled(step.why));
    if (!filled(step.why) && !start) notes.push(`no-reason: step ${index + 1} (${step.date} ${step.screen}) has no why; the slide says that the log gives none`);
    if (!image) notes.push(`no-picture: step ${index + 1} (${step.date} ${step.screen}) has no image; the slide says so`);
    const size = image ? sizes[image] : null;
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
      // A headline is set large; the full stop that ends the index's sentence is left off.
      headline: step.headline.trim().replace(/[。.]$/, ""),
      why: filled(step.why) ? step.why.trim() : "",
      decidedBy: filled(step.decidedBy) ? step.decidedBy.trim() : "",
      commit: filled(step.commit) ? step.commit.trim() : "",
    };
  });
  const dates = steps.map((step) => step.date).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  const period = first === last ? first : first.slice(0, 4) === last.slice(0, 4) ? `${first} – ${last.slice(5)}` : `${first} – ${last}`;
  const page = {
    title: story.title.trim(),
    product: filled(story.product) ? story.product.trim() : "",
    subtitle: filled(story.subtitle) ? story.subtitle.trim() : "",
    seconds: story.seconds ?? SECONDS,
    labels: { before: words.before, now: words.now, why: words.why, decidedBy: words.decidedBy, noReason: words.noReason, noPicture: words.noPicture, nowTitle: words.nowTitle, openTitle: words.openTitle, rail: words.rail, play: words.play, pause: words.pause, keys: words.keys },
    facts: [
      { value: period, label: words.period },
      { value: words.count(Object.keys(images).length), label: words.pictures },
      { value: words.stepCount(steps.length), label: words.steps },
    ],
    images,
    steps,
    now: story.now ?? [],
    open: story.open ?? [],
  };
  const slides = slideCount(story);
  const html = fs
    .readFileSync(template, "utf8")
    .replace(/__LANG__/g, () => escapeHtml(filled(story.language) ? story.language.trim() : "en"))
    .replace(/__TITLE__/g, () => escapeHtml(page.product ? `${page.product} · ${page.title}` : page.title))
    .replace(/__ACCENT__/g, () => accent)
    .replace(/__THEME__/g, () => theme)
    .replace(/__STYLE__/g, () => (dressed ? dressed.css.replace(/<\//g, "<\\/") : ""))
    .replace(/__SLIDES__/g, () => String(slides))
    .replace(/__SECONDS__/g, () => String(page.seconds))
    .replace(/__STORY_DATA__/g, () => JSON.stringify(page).replace(/</g, "\\u003c"));
  const out = file.replace(/\.json$/i, "") + ".html";
  fs.writeFileSync(out, html);
  if (steps.length > LONG_STORY) notes.push(`long: ${steps.length} steps; a talk holds about ${LONG_STORY}, so leave out the steps a viewer would not notice`);
  return { outcome: "built", file: relative(root, out), slides, bytes: Buffer.byteLength(html), notes };
}

// ---------- frames and video ----------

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

// A Chromium browser to photograph the page with: --chrome, then CHROME_PATH, then the usual places.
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

// ffmpeg to join the pictures with: --ffmpeg, then FFMPEG_PATH, then the PATH. Never installed here.
export function findFfmpeg({ ffmpeg, env = process.env } = {}) {
  if (ffmpeg) return given(ffmpeg, "--ffmpeg");
  if (env.FFMPEG_PATH && fs.existsSync(env.FFMPEG_PATH)) return env.FFMPEG_PATH;
  return onPath(["ffmpeg"], env);
}

function readPage(htmlFile) {
  if (!htmlFile) throw new UsageError("the story page is missing");
  const text = readIfPresent(htmlFile);
  if (text === null) throw new UsageError(`${htmlFile} does not exist`);
  const meta = text.match(/<meta name="uiux-director-story" content="slides=(\d+);seconds=([\d.]+)">/);
  if (!meta) throw new UsageError(`${htmlFile} is not a page that story-slides.mjs built`);
  return { slides: Number(meta[1]), seconds: Number(meta[2]) };
}

const tail = (text) => (text ?? "").trim().split("\n").slice(-3).join(" ");

// One picture of each slide, 1920 by 1080, without motion and without the key hints.
export function frames(htmlFile, { out, chrome, env = process.env, run = spawnSync, find = findChrome } = {}) {
  const page = readPage(htmlFile);
  const browser = find({ chrome, env });
  if (!browser) return { outcome: "no-chrome" };
  const html = path.resolve(htmlFile);
  const folder = path.resolve(out ?? html.replace(/\.html$/i, "") + "-slides");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "story-browser-"));
  // Photographed somewhere else first: the folder gets every picture or none, and a picture of
  // an earlier, longer story does not stay among them.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "story-shots-"));
  const files = [];
  try {
    for (let n = 1; n <= page.slides; n++) {
      const name = `slide-${String(n).padStart(2, "0")}.png`;
      const file = path.join(work, name);
      const result = run(
        browser,
        ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--force-device-scale-factor=1", `--user-data-dir=${profile}`, `--window-size=${STAGE.width},${STAGE.height}`, `--screenshot=${file}`, `${pathToFileURL(html).href}#still-${n}`],
        { encoding: "utf8", timeout: 120_000 },
      );
      if (result.status !== 0 || !fs.existsSync(file)) return { outcome: "chrome-failed", slide: n, detail: tail(result.stderr) || (result.error ? result.error.message : "") };
      files.push(name);
    }
    fs.mkdirSync(folder, { recursive: true });
    for (const old of fs.readdirSync(folder)) if (/^slide-\d+\.png$/.test(old)) fs.rmSync(path.join(folder, old), { force: true });
    for (const name of files) fs.copyFileSync(path.join(work, name), path.join(folder, name));
  } finally {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    fs.rmSync(work, { recursive: true, force: true });
  }
  files.splice(0, files.length, ...files.map((name) => path.join(folder, name)));
  return { outcome: "frames", folder, files, seconds: page.seconds };
}

// The ffmpeg arguments that show each picture for `seconds`. With `blend`, each one blends into
// the next for `fade`; without it (an ffmpeg built without the xfade filter) they change at once.
export function ffmpegArgs(files, { seconds = SECONDS, fade = FADE, blend = true, out }) {
  const args = ["-y", "-loglevel", "error"];
  for (const file of files) args.push("-loop", "1", "-framerate", "30", "-t", String(seconds), "-i", file);
  const chain = [];
  let last = "0:v";
  if (blend) {
    for (let n = 1; n < files.length; n++) {
      const offset = Math.round(n * (seconds - fade) * 1000) / 1000;
      chain.push(`[${last}][${n}:v]xfade=transition=fade:duration=${fade}:offset=${offset}[v${n}]`);
      last = `v${n}`;
    }
  } else if (files.length > 1) {
    chain.push(`${files.map((_, n) => `[${n}:v]`).join("")}concat=n=${files.length}:v=1:a=0[joined]`);
    last = "joined";
  }
  chain.push(`[${last}]format=yuv420p[film]`);
  args.push("-filter_complex", chain.join(";"), "-map", "[film]", "-r", "30", "-c:v", "libx264", "-movflags", "+faststart", out);
  return args;
}

export const videoLength = (slides, seconds = SECONDS, fade = FADE, blend = true) => Math.round((slides * seconds - (blend ? (slides - 1) * fade : 0)) * 10) / 10;

// What this ffmpeg answers when asked for its filters: whether it runs at all, and whether it
// can blend two pictures. A build without the filter still joins them.
function askFfmpeg(encoder, run) {
  const result = run(encoder, ["-hide_banner", "-filters"], { encoding: "utf8", timeout: 30_000 });
  return { runs: result.status === 0, blend: /\bxfade\b/.test(result.stdout ?? ""), detail: tail(result.stderr) || (result.error ? result.error.message : "") };
}

// The page as an MP4: the pictures of `frames`, each held for a while and blended into the next.
export function video(htmlFile, { out, seconds, chrome, ffmpeg, env = process.env, run = spawnSync, find = findChrome } = {}) {
  const page = readPage(htmlFile);
  const hold = seconds ?? page.seconds;
  if (!(typeof hold === "number" && hold >= 2 && hold <= 30)) throw new UsageError("--seconds is not a number from 2 to 30");
  const encoder = findFfmpeg({ ffmpeg, env });
  if (!encoder) return { outcome: "no-ffmpeg" };
  if (!find({ chrome, env })) return { outcome: "no-chrome" };
  // An ffmpeg that does not run is found out before the browser photographs every slide.
  const asked = askFfmpeg(encoder, run);
  if (!asked.runs) return { outcome: "ffmpeg-failed", detail: asked.detail };
  const blend = asked.blend;
  const target = path.resolve(out ?? path.resolve(htmlFile).replace(/\.html$/i, "") + ".mp4");
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "story-frames-"));
  try {
    const shot = frames(htmlFile, { out: work, chrome, env, run, find });
    if (shot.outcome !== "frames") return shot;
    // Filmed somewhere else first: a film that fails halfway never stands where a whole one is
    // expected, and the film of an earlier run stays until this one is whole.
    const film = path.join(work, "film.mp4");
    const result = run(encoder, ffmpegArgs(shot.files, { seconds: hold, blend, out: film }), { encoding: "utf8", timeout: 600_000 });
    if (result.status !== 0 || !fs.existsSync(film)) return { outcome: "ffmpeg-failed", detail: tail(result.stderr) || (result.error ? result.error.message : "") };
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(film, target);
    return { outcome: "video", file: target, slides: shot.files.length, length: videoLength(shot.files.length, hold, FADE, blend), blend, bytes: fs.statSync(target).size };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// ---------- command line ----------

const USAGE =
  'Usage: node story-slides.mjs draft <project root> (--feature "<name>" | --screen "<name>") [--state "<state>"] [--name <slug>] [--log] | build <project root> <story.json> | frames <story.html> [--out <folder>] [--chrome <path>] | video <story.html> [--out <file.mp4>] [--seconds <n>] [--chrome <path>] [--ffmpeg <path>] | style <project root>. Add --json for JSON.';
const VALUE_OPTIONS = ["feature", "screen", "state", "name", "out", "chrome", "ffmpeg", "seconds"];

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
  "no-chrome": "no-chrome: no Chrome, Chromium, Edge, or Brave was found, so the slides cannot be photographed. The page itself is ready to present from. Give --chrome <path> or set CHROME_PATH; install nothing without asking.",
  "no-ffmpeg": "no-ffmpeg: ffmpeg was not found, so no video was made. The page is ready to present from, and `frames` still makes one picture of each slide. Give --ffmpeg <path> or set FFMPEG_PATH; ask before installing ffmpeg.",
};

// What `frames` and `video` answer, as the text to print and the exit code.
export function reportFilm(result) {
  if (result.outcome === "frames") return { code: 0, text: `frames: ${result.files.length} pictures of ${STAGE.width}×${STAGE.height} in ${result.folder}` };
  if (result.outcome === "video") {
    const lines = [`video: ${result.file} (${result.slides} slides, ${result.length} seconds, ${result.bytes} bytes)`];
    if (!result.blend) lines.push("cuts: this ffmpeg has no xfade filter, so one slide changes to the next without a blend");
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
  lines.push("log entries of those dates; the reason of a step is in the entry of its date and mode that names its screen, and an entry that changed the screen and has no step is added by hand as a step without a picture:");
  for (const day of result.log) {
    if (day.entries.length === 0) lines.push(`${day.date}: no entry`);
    else {
      lines.push(`${day.date}${day.named ? "" : " (no entry names the screen or the feature; every entry of that date follows)"}:`);
      for (const entry of day.entries) lines.push(`- [${entry.source}] ${entry.text}`);
    }
  }
  if (result.long) lines.push(`long: ${result.steps.length} steps; a talk holds about ${LONG_STORY}, so leave out the steps a viewer would not notice`);
  const found = Object.entries(result.styleFrom ?? {}).map(([role, item]) => `${role} ${item.value} (${item.file}:${item.line})`);
  lines.push(found.length > 0 ? `style: ${found.join(", ")}; the page takes this look: check it against a kept picture of the product (story.md › The Project's Look)` : "style: the project names no color or face; the page keeps its own look");
  lines.push(`next: fill title, subtitle, why, decidedBy, status, now, and open${result.fromLog > 0 ? ", and the headline of each step without a picture," : ""} in that file from the entries above, then run build (story.md › Writing The Story)`);
  return lines.join("\n");
}

export function main(argv, { write = (text) => console.log(text) } = {}) {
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
    if (command === "style") {
      if (!positional[0]) throw new UsageError(USAGE);
      if (!fs.existsSync(positional[0])) throw new UsageError(`${positional[0]} does not exist`);
      const found = findStyle(positional[0]);
      show({ style: found.style, chosen: found.chosen, palette: found.palette, faces: found.faces, scanned: found.scanned }, formatStyle(found));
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
      const seconds = options.seconds === undefined ? undefined : Number(options.seconds);
      const result = command === "frames" ? frames(positional[0], options) : video(positional[0], { ...options, seconds });
      const { code, text } = reportFilm(result);
      show(result, text);
      return code;
    }
    throw new UsageError(USAGE);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
