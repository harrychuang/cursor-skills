#!/usr/bin/env node
// Films how a screen or a feature came to be, in the one format references/story-film.md
// describes: the decisions on the left as a conversation, the product's own pictures changing on
// the right, the day's clock along the bottom, the decision log's count at the top, every cue on
// a beat. A film file (JSON) says what happens, chapter by chapter; this script times it on the
// beat, builds the page that draws any moment of it, photographs it frame by frame, and joins the
// frames with an encoder already on the machine.
//
//   node story-film.mjs draft <project root> <story.json> [--name <slug>]
//   node story-film.mjs build <project root> <film.json>
//   node story-film.mjs stills <film.html> --at <seconds,seconds,...> [--out <folder>] [--chrome <path>]
//   node story-film.mjs render <film.html> [--out <file.mp4>] [--music <file>] [--chrome <path>] [--ffmpeg <path>] [--blender <path>]
//   node story-film.mjs clip <url> --out <folder> [--seconds <n>] [--drag "x0,y0 x1,y1"] [--size 1440x900] [--settle <seconds>] [--chrome <path>]
//
// `draft` and `build` write only inside <project root>/product-design/stories/. `stills` and
// `render` write next to the page, or where --out says; `clip` writes the folder --out names.
// Nothing is downloaded or installed. Exit code 1: an argument or a file that is not valid.
// Exit code 2: the browser or the encoder was not found, or did not finish.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readConventions, readLog } from "./project-memory.mjs";
import { UsageError, readPng } from "./screen-history.mjs";
import { findChrome, findFfmpeg, readEntries } from "./story-slides.mjs";
import { findStyle, resolveStyle, validateStyle } from "./story-style.mjs";

const TEMPLATE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets", "story-film.template.html");
export const FPS = 30;
export const STAGE = { width: 1920, height: 1080 };
// The beat a film is timed on when its file names none, and the length of its fixed parts, in
// beats. Defaults with no measurement behind them, taken from the first film made this way.
export const BPM = 120;
export const INTRO_BEATS = 12;
export const TOTALS_BEATS = 8;
export const END_BEATS = 10;
export const LONG_FILM = 150;
export const ACTIONS = ["say", "ai", "note", "record", "show", "grid", "flip", "mark", "cycle", "flash", "tap", "clip", "pause"];
export const TRANSITIONS = ["pop", "fade", "cut", "wipe", "flip", "shrink"];
// The actions whose time moves the day's clock along the bottom.
export const CLOCKED = ["say", "ai", "note", "record"];

const LABELS = {
  hant: {
    decision: "{by}決策",
    confirmed: "已確認",
    waiting: "待確認",
    record: "決策紀錄",
    before: "之前",
    deciderDoes: "定方向、做決策",
    aiDoes: "提案與實作",
    recorderDoes: "記錄每項決策",
    legendDecider: "{by}的每項決策",
    legendRecorder: "{by} 的每筆紀錄",
    keys: "空白鍵 暫停　← → 前後五秒　Home 從頭",
    designer: "設計師",
    pm: "PM",
    totals: [["決策紀錄", "每項決策：日期、理由、決策者"], ["設計慣例", "定過一次的原則，後續一致遵循"], ["待確認", "等待決定的事項"]],
    closing: "{by}做決策，uiux-director 讓每個決策有跡可循。",
  },
  hans: {
    decision: "{by}决策",
    confirmed: "已确认",
    waiting: "待确认",
    record: "决策记录",
    before: "之前",
    deciderDoes: "定方向、做决策",
    aiDoes: "提案与实现",
    recorderDoes: "记录每项决策",
    legendDecider: "{by}的每项决策",
    legendRecorder: "{by} 的每条记录",
    keys: "空格 暂停　← → 前后五秒　Home 从头",
    designer: "设计师",
    pm: "PM",
    totals: [["决策记录", "每项决策：日期、理由、决策者"], ["设计惯例", "定过一次的原则，之后一致遵循"], ["待确认", "等待决定的事项"]],
    closing: "{by}做决策，uiux-director 让每个决策有迹可循。",
  },
  en: {
    decision: "Decision · {by}",
    confirmed: "Confirmed",
    waiting: "Waiting",
    record: "Decision log",
    before: "Before",
    deciderDoes: "sets the direction and decides",
    aiDoes: "proposes and builds",
    recorderDoes: "records every decision",
    legendDecider: "Each decision by the {by}",
    legendRecorder: "Each entry {by} wrote",
    keys: "Space pause   ← → five seconds   Home restart",
    designer: "designer",
    pm: "PM",
    totals: [["Decisions", "each with its date, reason, and who decided"], ["Conventions", "rules set once and followed after"], ["Open questions", "waiting for a decision"]],
    closing: "The {by} decides; uiux-director keeps every decision traceable.",
  },
};
export function labelsFor(language) {
  const tag = (language ?? "").trim();
  if (/^zh-(hans|cn|sg)\b/i.test(tag)) return LABELS.hans;
  return /^zh\b/i.test(tag) ? LABELS.hant : LABELS.en;
}

const isText = (value) => typeof value === "string";
const filled = (value) => isText(value) && value.trim() !== "";
const isTime = (value) => isText(value) && /^([01]?\d|2[0-3]):[0-5]\d$/.test(value);
const isDate = (value) => isText(value) && /^\d{4}-\d{2}-\d{2}$/.test(value);
const list = (value) => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const relative = (root, file) => path.relative(root, file).split(path.sep).join("/");
// The action of a beat. `record` is an action of its own only on a beat with no other action;
// beside one, it says which entries that beat added to the log.
const actionOf = (beat) => {
  const found = ACTIONS.filter((key) => beat && typeof beat === "object" && key in beat);
  return found.length > 1 ? found.filter((key) => key !== "record") : found;
};
const minutes = (hhmm) => {
  const [hours, mins] = hhmm.split(":").map(Number);
  return hours * 60 + mins;
};

function designDir(root) {
  const dir = path.join(root, "product-design");
  if (!fs.existsSync(dir)) throw new UsageError(`${dir} does not exist: there is nothing to film`);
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
// The width and height of a JPEG, from its first frame header.
export function readJpeg(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    const length = bytes.readUInt16BE(at + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
    at += 2 + length;
  }
  return null;
}
const readPicture = (bytes) => readPng(bytes) ?? readJpeg(bytes);

// ---------- draft ----------

// How many decisions, conventions in use, and open questions the documents hold today.
export function countDocuments(dir) {
  const log = readIfPresent(path.join(dir, "DECISION_LOG.md"));
  const conventions = readIfPresent(path.join(dir, "DESIGN_CONVENTIONS.md"));
  return {
    decisions: readEntries(dir).length,
    conventions: readConventions(conventions).active,
    open: log === null ? 0 : readLog(log).openQuestions.total,
  };
}

// A film file from a story file: one chapter for each step, with the step's words and pictures in
// the places they go, to be rewritten from the log and the conversation (story-film.md › Writing The Film).
export function draftFilm(root, storyFile, { name } = {}) {
  const dir = designDir(root);
  const file = [path.resolve(storyFile), path.resolve(root, storyFile)].find((place) => fs.existsSync(place));
  if (!file) throw new UsageError(`${storyFile} does not exist, in the current folder or in ${root}`);
  if (name !== undefined && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) throw new UsageError(`--name ${name} holds something other than lowercase letters, digits, and hyphens`);
  let story;
  try {
    story = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new UsageError(`${storyFile} cannot be read as JSON: ${error.message}`);
  }
  if (!story || !Array.isArray(story.steps) || story.steps.length === 0) throw new UsageError(`${storyFile} is not a story file with steps`);
  const words = labelsFor(story.language);
  const logText = readIfPresent(path.join(dir, "DECISION_LOG.md")) ?? "";
  const designer = logText.match(/^Designer:\s*(.+)$/m);
  const decider = designer && !/^none\b/i.test(designer[1].trim()) ? words.designer : words.pm;
  const counts = countDocuments(dir);
  const chapters = story.steps.map((step) => {
    const beats = [{ say: step.headline ?? "", category: "", time: "" }];
    if (step.before && step.image) beats.push({ show: step.before, label: words.before }, { show: step.image, transition: "wipe", label: step.headline ?? "" });
    else if (step.image) beats.push({ show: step.image, label: step.headline ?? "" });
    if (filled(step.why) || filled(step.status)) beats.push({ note: step.why || step.headline || "", label: "", status: step.status ?? "" });
    return { title: step.headline ?? step.screen ?? "", date: step.date, beats };
  });
  const dates = story.steps.map((step) => step.date).filter(Boolean).sort();
  const film = {
    title: filled(story.product) ? story.product : story.title,
    subtitle: story.subtitle ?? "",
    date: dates[dates.length - 1] ?? "",
    language: story.language ?? "en",
    bpm: BPM,
    style: story.style && Object.keys(story.style).length > 0 ? story.style : findStyle(root).style,
    people: { decider, ai: "AI", recorder: "uiux-director" },
    wording: "verbatim",
    disclosure: "",
    chapters,
    totals: [
      { value: counts.decisions, label: words.totals[0][0], caption: words.totals[0][1] },
      { value: counts.conventions, label: words.totals[1][0], caption: words.totals[1][1] },
      { value: counts.open, label: words.totals[2][0], caption: words.totals[2][1] },
    ].filter((item, index) => index === 0 || item.value > 0),
    closing: words.closing.replace("{by}", decider),
  };
  const base = name ? path.join(path.dirname(file), `${path.basename(file).slice(0, 10)}-${name}`) : file.replace(/\.json$/i, "");
  let out = `${base}.film.json`;
  for (let n = 2; fs.existsSync(out); n++) out = `${base}.film-${n}.json`;
  fs.writeFileSync(out, `${JSON.stringify(film, null, 2)}\n`, { flag: "wx" });
  return { outcome: "drafted", file: relative(root, out), chapters: chapters.length, counts, seconds: schedule(film, () => ({ width: 16, height: 10 }), () => ({ seconds: 4 })).seconds };
}

// ---------- checking and timing a film file ----------

const isFraction = (value) => typeof value === "number" && value >= 0 && value <= 1;
function refOf(value) {
  if (isText(value)) return { src: value.trim() };
  if (value && typeof value === "object" && isText(value.src)) return { src: value.src.trim(), ...(value.crop ? { crop: value.crop } : {}) };
  return null;
}

// What is wrong with a film file, one sentence each. An empty list means it can be built.
export function validateFilm(film, dir) {
  const root = path.dirname(dir);
  if (film === null || typeof film !== "object" || Array.isArray(film)) return ["the film file does not hold one JSON object"];
  const problems = [];
  if (!filled(film.title)) problems.push("title is missing");
  for (const key of ["subtitle", "language", "disclosure", "closing", "music"]) if (film[key] !== undefined && !isText(film[key])) problems.push(`${key} is not text`);
  if (film.date !== undefined && film.date !== "" && !isDate(film.date)) problems.push("date is not written as YYYY-MM-DD");
  if (film.bpm !== undefined && !(typeof film.bpm === "number" && film.bpm >= 60 && film.bpm <= 200)) problems.push("bpm is not a number from 60 to 200");
  if (film.length !== undefined && !(typeof film.length === "number" && film.length > 0 && film.length <= 600)) problems.push("length is not a number of seconds up to 600");
  if (film.wording !== undefined && !["verbatim", "edited"].includes(film.wording)) problems.push('wording is neither "verbatim" nor "edited"');
  if (film.wording === "edited" && !filled(film.disclosure)) problems.push("wording is edited, so disclosure must say how the decisions were put into words");
  if (film.people !== undefined) {
    if (!film.people || typeof film.people !== "object") problems.push("people is not an object");
    else for (const key of ["decider", "ai", "recorder"]) if (film.people[key] !== undefined && !filled(film.people[key])) problems.push(`people: ${key} is not text`);
  }
  problems.push(...validateStyle(film.style, root));
  if (film.totals !== undefined) {
    if (!Array.isArray(film.totals) || film.totals.length > 4) problems.push("totals is not a list of up to four numbers");
    else film.totals.forEach((item, index) => {
      if (!item || typeof item.value !== "number" || item.value < 0 || !filled(item.label) || (item.caption !== undefined && !isText(item.caption))) problems.push(`totals ${index + 1} is not { value, label, caption }`);
    });
  }
  const checkRef = (value, at) => {
    const ref = refOf(value);
    if (!ref || !ref.src) return problems.push(`${at}: a picture is given neither as a path nor as { src, crop }`);
    if (ref.crop !== undefined && !(Array.isArray(ref.crop) && ref.crop.length === 4 && ref.crop.every(isFraction) && ref.crop[2] > 0 && ref.crop[3] > 0 && ref.crop[0] + ref.crop[2] <= 1.0001 && ref.crop[1] + ref.crop[3] <= 1.0001)) problems.push(`${at}: crop ${JSON.stringify(ref.crop)} is not [x, y, width, height] as parts of the picture`);
    const file = path.resolve(dir, ref.src);
    const inside = path.relative(dir, file);
    if (inside.startsWith("..") || path.isAbsolute(inside)) return problems.push(`${at}: ${ref.src} is outside product-design/`);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return problems.push(`${at}: ${ref.src} does not exist`);
    if (readPicture(fs.readFileSync(file)) === null) problems.push(`${at}: ${ref.src} is neither a PNG nor a JPEG`);
  };
  if (!Array.isArray(film.chapters) || film.chapters.length === 0) return [...problems, "chapters holds no chapter"];
  film.chapters.forEach((chapter, c) => {
    const where = `chapter ${c + 1}`;
    if (!chapter || typeof chapter !== "object") return problems.push(`${where} is not an object`);
    if (!filled(chapter.title)) problems.push(`${where}: title is missing`);
    if (!Array.isArray(chapter.beats) || chapter.beats.length === 0) return problems.push(`${where}: beats holds no beat`);
    chapter.beats.forEach((beat, b) => {
      const at = `${where} beat ${b + 1}`;
      const actions = actionOf(beat);
      if (actions.length !== 1) return problems.push(`${at} holds ${actions.length === 0 ? "no action" : `${actions.length} actions (${actions.join(", ")})`}; give one of ${ACTIONS.join(", ")}`);
      const kind = actions[0];
      if (beat.time !== undefined && beat.time !== "" && !isTime(beat.time)) problems.push(`${at}: time ${JSON.stringify(beat.time)} is not written as HH:MM`);
      if (beat.beats !== undefined && !(typeof beat.beats === "number" && beat.beats >= 0 && beat.beats <= 32)) problems.push(`${at}: beats is not a number from 0 to 32`);
      if (beat.together !== undefined && typeof beat.together !== "boolean") problems.push(`${at}: together is not true or false`);
      if (beat.record !== undefined && !list(beat.record).every((n) => Number.isInteger(n) && n > 0)) problems.push(`${at}: record is not an entry number or a list of them`);
      for (const key of ["category", "label", "chip", "by", "address"]) if (beat[key] !== undefined && !isText(beat[key])) problems.push(`${at}: ${key} is not text`);
      if (["say", "ai", "note"].includes(kind) && !filled(beat[kind])) problems.push(`${at}: ${kind} holds no words`);
      if (beat.status !== undefined && !["confirmed", "unconfirmed", ""].includes(beat.status)) problems.push(`${at}: status is neither "confirmed" nor "unconfirmed"`);
      if (beat.tone !== undefined && !["change", "keep"].includes(beat.tone)) problems.push(`${at}: tone is neither "change" nor "keep"`);
      if (beat.confirms !== undefined && !(beat.confirms === true || filled(beat.confirms))) problems.push(`${at}: confirms is neither true nor the words of the confirmed chip`);
      if (kind === "show") {
        const refs = list(beat.show);
        if (refs.length === 0) problems.push(`${at}: show holds no picture`);
        refs.forEach((ref, k) => checkRef(ref, `${at} picture ${k + 1}`));
        if (beat.transition !== undefined && !TRANSITIONS.includes(beat.transition)) problems.push(`${at}: transition ${beat.transition} is not one of ${TRANSITIONS.join(", ")}`);
        if (beat.frame !== undefined && beat.frame !== "browser") problems.push(`${at}: frame is not "browser"`);
        if (refs.length > 1 && beat.frame !== "browser") problems.push(`${at}: several pictures in one show scroll only inside frame "browser"; use cycle to cut between them`);
      }
      if (kind === "grid") {
        const refs = list(beat.grid);
        if (refs.length < 2 || refs.length > 16) problems.push(`${at}: grid holds ${refs.length} pictures; it takes 2 to 16`);
        refs.forEach((ref, k) => checkRef(ref, `${at} tile ${k + 1}`));
      }
      if (kind === "cycle") {
        const refs = list(beat.cycle);
        if (refs.length < 2) problems.push(`${at}: cycle holds fewer than two pictures`);
        refs.forEach((ref, k) => checkRef(ref, `${at} picture ${k + 1}`));
        if (beat.labels !== undefined && !(Array.isArray(beat.labels) && beat.labels.every(isText))) problems.push(`${at}: labels is not a list of words`);
      }
      if (kind === "flip") {
        const flips = Array.isArray(beat.flip) ? beat.flip : beat.flip && typeof beat.flip === "object" ? Object.entries(beat.flip) : null;
        if (!flips || flips.length === 0) problems.push(`${at}: flip is neither { "<tile>": picture } nor [[tile, picture], ...]`);
        else flips.forEach(([index, ref], k) => {
          if (!Number.isInteger(Number(index)) || Number(index) < 0) problems.push(`${at} flip ${k + 1}: ${index} is not a tile number counted from 0`);
          checkRef(ref, `${at} flip ${k + 1}`);
        });
      }
      if (kind === "mark") {
        const byTile = beat.mark && typeof beat.mark === "object" && !Array.isArray(beat.mark) && Number.isInteger(beat.mark.tile);
        const byArea = Array.isArray(beat.mark) && beat.mark.length === 4 && beat.mark.every(isFraction);
        if (!byTile && !byArea) problems.push(`${at}: mark is neither { "tile": n } nor [x, y, width, height] as parts of the picture`);
        if (beat.number !== undefined && !(Number.isInteger(beat.number) || filled(beat.number))) problems.push(`${at}: number is neither a number nor text`);
      }
      if (kind === "tap" && !(Array.isArray(beat.tap) && beat.tap.length === 2 && beat.tap.every(isFraction))) problems.push(`${at}: tap is not [x, y] as parts of the picture`);
      if (kind === "flash" && beat.flash !== true) problems.push(`${at}: flash is not true`);
      if (kind === "record" && list(beat.record).length === 0) problems.push(`${at}: record holds no entry number`);
      if (kind === "pause" && !(typeof beat.pause === "number" && beat.pause > 0 && beat.pause <= 32)) problems.push(`${at}: pause is not a number of beats up to 32`);
      if (kind === "clip") {
        if (!filled(beat.clip)) problems.push(`${at}: clip names no folder`);
        else {
          const folder = path.resolve(dir, beat.clip);
          const inside = path.relative(dir, folder);
          if (inside.startsWith("..") || path.isAbsolute(inside)) problems.push(`${at}: ${beat.clip} is outside product-design/`);
          else if (!fs.existsSync(path.join(folder, "clip.json"))) problems.push(`${at}: ${beat.clip} holds no clip.json; record it with the clip command`);
        }
      }
    });
  });
  return problems;
}

function beatsOf(beat, kind, clipSeconds, beat1) {
  if (typeof beat.beats === "number") return beat.beats;
  switch (kind) {
    case "say":
      return Math.min(7, Math.max(3, 2 + Math.ceil([...beat.say].length / 8)));
    case "ai":
      return 2;
    case "note":
      return 3;
    case "record":
      return 0;
    case "show":
      if (beat.frame === "browser") return 3 + 2 * (list(beat.show).length - 1);
      return { wipe: 4, shrink: 4, cut: 2 }[beat.transition] ?? 3;
    case "grid":
      return Math.ceil(1.5 + list(beat.grid).length * 0.125);
    case "flip":
      return Math.ceil(1 + (Array.isArray(beat.flip) ? beat.flip : Object.keys(beat.flip)).length * 0.25);
    case "cycle":
      return list(beat.cycle).length;
    case "tap":
      return 2;
    case "clip":
      return Math.ceil(clipSeconds / beat1) + 1;
    case "pause":
      return beat.pause;
    default:
      return 1;
  }
}

// When every part of a film happens: the opening, each chapter from a bar line, each beat after
// the one before it (or with it, `together`), the totals, and the closing card.
export function schedule(film, sizeOf, clipOf) {
  const beat1 = 60 / (film.bpm ?? BPM);
  const words = labelsFor(film.language);
  let cursor = INTRO_BEATS;
  const items = [];
  const chapters = [];
  const notes = [];
  let lastTime = null;
  film.chapters.forEach((chapter, c) => {
    cursor = Math.ceil(cursor / 4) * 4;
    const start = cursor;
    let previous = null;
    chapter.beats.forEach((beat, b) => {
      const kind = actionOf(beat)[0];
      const clipSeconds = kind === "clip" ? clipOf(beat.clip).seconds : 0;
      const length = beatsOf(beat, kind, clipSeconds, beat1);
      const from = beat.together && previous !== null ? previous : cursor;
      cursor = Math.max(cursor, from + length);
      previous = from;
      // The clock follows the conversation and the record; a picture's time is when it was made,
      // which may be earlier, and is written on the picture only.
      if (filled(beat.time) && CLOCKED.includes(kind)) {
        if (lastTime !== null && minutes(beat.time) < minutes(lastTime)) notes.push(`time: chapter ${c + 1} beat ${b + 1} (${beat.time}) is earlier than the beat before it (${lastTime}); the clock would run backwards`);
        lastTime = beat.time;
      }
      const item = { kind, t0: round(from * beat1), t1: round((from + length) * beat1) };
      for (const key of ["time", "category", "by", "badge", "tone", "label", "status", "chip", "transition", "frame", "address", "number", "open"]) if (beat[key] !== undefined && beat[key] !== "") item[key] = beat[key];
      if (beat.record !== undefined) item.records = list(beat.record);
      if (kind === "say" || kind === "ai" || kind === "note") item.text = beat[kind].trim();
      if (kind === "say" && beat.confirms) item.confirms = beat.confirms === true ? words.confirmed : beat.confirms;
      if (kind === "show" || kind === "grid" || kind === "cycle") item.refs = list(beat[kind]).map(refOf);
      if (kind === "cycle" && beat.labels) item.labels = beat.labels;
      if (kind === "flip") item.flips = (Array.isArray(beat.flip) ? beat.flip : Object.entries(beat.flip)).map(([index, ref]) => ({ index: Number(index), ref: refOf(ref) }));
      if (kind === "mark") {
        if (Array.isArray(beat.mark)) item.area = beat.mark;
        else item.tile = beat.mark.tile;
      }
      if (kind === "tap") item.at = beat.tap;
      if (kind === "clip") item.ref = { src: beat.clip.trim() };
      items.push(item);
    });
    chapters.push({ number: String(c + 1).padStart(2, "0"), title: chapter.title.trim(), t0: round(start * beat1), t1: 0 });
  });
  const totalsStart = Math.ceil(cursor / 4) * 4;
  chapters.forEach((chapter, c) => {
    chapter.t1 = c + 1 < chapters.length ? chapters[c + 1].t0 : round(totalsStart * beat1);
  });
  const totals = { t0: round(totalsStart * beat1), t1: round((totalsStart + TOTALS_BEATS) * beat1) };
  const end = { t0: totals.t1, t1: round((totalsStart + TOTALS_BEATS + END_BEATS) * beat1) };
  if (typeof film.length === "number") {
    if (film.length > end.t1) end.t1 = round(film.length);
    else notes.push(`length: the film needs ${end.t1} seconds, more than the ${film.length} its file asks for; it keeps its own length`);
  }
  const times = items.filter((item) => item.time && CLOCKED.includes(item.kind)).map((item) => minutes(item.time));
  const distinct = new Set(times);
  const timeline = distinct.size >= 2 ? { m0: Math.floor((Math.min(...times) - 10) / 10) * 10, m1: Math.ceil((Math.max(...times) + 20) / 10) * 10 } : null;
  // The pictures each item names, so that the page knows their sizes.
  for (const item of items) for (const ref of [...(item.refs ?? []), ...(item.flips ?? []).map((flip) => flip.ref)]) sizeOf(ref.src);
  return { beat: round(beat1, 5), seconds: end.t1, intro: { t0: 0, t1: round(INTRO_BEATS * beat1) }, chapters, items, totals, end, timeline, notes };
}
const round = (value, places = 3) => Math.round(value * 10 ** places) / 10 ** places;

// ---------- build ----------

const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const urlOf = (fromStories) => fromStories.split("/").map((part) => encodeURIComponent(part)).join("/");

// Builds the page of a film file next to it. Its pictures stay where they are and are linked from
// the page, so the page is for making the film, and the film is what is sent.
export function buildFilm(root, filmFile, { template = TEMPLATE } = {}) {
  const dir = designDir(root);
  if (!filmFile) throw new UsageError("the film file is missing");
  const file = [path.resolve(filmFile), path.resolve(root, filmFile)].find((place) => fs.existsSync(place));
  if (!file) throw new UsageError(`${filmFile} does not exist, in the current folder or in ${root}`);
  const home = path.join(dir, "stories");
  if (!fs.existsSync(home) || fs.realpathSync(path.dirname(file)) !== fs.realpathSync(home)) throw new UsageError(`${filmFile} is not in ${relative(root, home)}/: a film and its page are kept there`);
  let film;
  try {
    film = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new UsageError(`${filmFile} cannot be read as JSON: ${error.message}`);
  }
  const problems = validateFilm(film, dir);
  if (problems.length > 0) throw new UsageError(problems.join("\n"));

  const images = {};
  const clips = {};
  const sizeOf = (src) => {
    if (!(src in images)) {
      const size = readPicture(fs.readFileSync(path.resolve(dir, src)));
      images[src] = { url: urlOf(`../${src}`), width: size.width, height: size.height };
    }
    return images[src];
  };
  const clipOf = (folder) => {
    if (!(folder in clips)) {
      const data = JSON.parse(fs.readFileSync(path.resolve(dir, folder, "clip.json"), "utf8"));
      clips[folder] = {
        width: data.width,
        height: data.height,
        seconds: data.seconds,
        frames: data.frames.map((frame) => ({ url: urlOf(`../${folder}/${frame.file}`), t: frame.t })),
        cursor: data.cursor ?? [],
      };
    }
    return clips[folder];
  };
  const timed = schedule(film, sizeOf, clipOf);
  const words = labelsFor(film.language);
  const look = resolveStyle(film.style ?? {}, { theme: "light", root });
  const notes = [...look.notes, ...timed.notes];
  if (timed.seconds > LONG_FILM) notes.push(`long: ${timed.seconds} seconds; a film past ${LONG_FILM} seconds loses its audience: leave out chapters a viewer would not miss`);
  const decider = film.people?.decider ?? words.designer;
  const page = {
    title: film.title.trim(),
    subtitle: filled(film.subtitle) ? film.subtitle.trim() : "",
    date: filled(film.date) ? film.date : "",
    disclosure: filled(film.disclosure) ? film.disclosure.trim() : "",
    closing: film.closing === undefined ? words.closing.replace("{by}", decider) : film.closing.trim(),
    labels: { decision: words.decision, confirmed: words.confirmed, waiting: words.waiting, record: words.record, before: words.before, deciderDoes: words.deciderDoes, aiDoes: words.aiDoes, recorderDoes: words.recorderDoes, legendDecider: words.legendDecider, legendRecorder: words.legendRecorder, keys: words.keys },
    people: { decider, ai: film.people?.ai ?? "AI", recorder: film.people?.recorder ?? "uiux-director" },
    beat: timed.beat,
    seconds: timed.seconds,
    intro: timed.intro,
    chapters: timed.chapters,
    items: timed.items,
    totals: { ...timed.totals, items: film.totals ?? [] },
    end: timed.end,
    timeline: timed.timeline,
    images,
    clips,
  };
  const html = fs
    .readFileSync(template, "utf8")
    .replace(/__LANG__/g, () => escapeHtml(filled(film.language) ? film.language.trim() : "en"))
    .replace(/__TITLE__/g, () => escapeHtml(page.title))
    .replace(/__SECONDS__/g, () => String(timed.seconds))
    .replace(/__STYLE__/g, () => look.css.replace(/<\//g, "<\\/"))
    .replace(/__FILM_DATA__/g, () => JSON.stringify(page).replace(/</g, "\\u003c"));
  const out = file.replace(/\.json$/i, "") + ".html";
  fs.writeFileSync(out, html);
  return { outcome: "built", file: relative(root, out), seconds: timed.seconds, beat: timed.beat, chapters: timed.chapters.map((chapter) => ({ number: chapter.number, title: chapter.title, at: chapter.t0 })), pictures: Object.keys(images).length, notes };
}

// ---------- the browser, driven through its DevTools protocol ----------

function readFilmPage(htmlFile) {
  if (!htmlFile) throw new UsageError("the film page is missing");
  const text = readIfPresent(htmlFile);
  if (text === null) throw new UsageError(`${htmlFile} does not exist`);
  const meta = text.match(/<meta name="uiux-director-film" content="seconds=([\d.]+);fps=(\d+)">/);
  if (!meta) throw new UsageError(`${htmlFile} is not a page that story-film.mjs built`);
  return { seconds: Number(meta[1]), fps: Number(meta[2]) };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A headless browser of its own (its own profile and a port it picks itself, read back from that
// profile), so that it never talks to a browser someone else started.
export async function launchBrowser(chrome, { width = STAGE.width, height = STAGE.height } = {}) {
  if (typeof WebSocket === "undefined") throw Object.assign(new Error("this Node has no WebSocket; Node 22 or later is needed"), { outcome: "old-node" });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "story-film-browser-"));
  const child = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, `--window-size=${width},${height}`, "--hide-scrollbars", "--force-device-scale-factor=1", "--mute-audio", "--no-first-run", "--no-default-browser-check", "--force-color-profile=srgb", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  // The profile is removed once the browser has let go of it.
  const cleanup = async () => {
    try {
      child.kill();
    } catch {
      // Already gone.
    }
    await Promise.race([exited, sleep(5000)]);
    // Chrome helpers can still flush profile files after the main process exits.
    try {
      await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
    } catch (error) {
      console.warn(`Temporary profile cleanup failed: ${error.message}`);
    }
  };
  let socketUrl = null;
  for (let tries = 0; tries < 200 && !socketUrl; tries++) {
    await sleep(100);
    try {
      const port = Number(fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]);
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const pageTarget = targets.find((target) => target.type === "page");
      if (pageTarget) socketUrl = pageTarget.webSocketDebuggerUrl;
    } catch {
      // Not up yet.
    }
  }
  if (!socketUrl) {
    await cleanup();
    throw Object.assign(new Error("the browser did not open its DevTools port"), { outcome: "chrome-failed" });
  }
  const socket = new WebSocket(socketUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(Object.assign(new Error("the browser refused the DevTools connection"), { outcome: "chrome-failed" }));
  });
  let id = 0;
  const waiting = new Map();
  const listeners = new Map();
  socket.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.id && waiting.has(data.id)) {
      const { resolve, reject } = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) reject(new Error(data.error.message));
      else resolve(data.result);
    } else if (data.method) for (const listener of listeners.get(data.method) ?? []) listener(data.params);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      waiting.set(++id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const on = (method, listener) => listeners.set(method, [...(listeners.get(method) ?? []), listener]);
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const errors = [];
  on("Runtime.exceptionThrown", (params) => errors.push(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? "an error"));
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  return {
    send,
    on,
    evaluate,
    errors,
    async open(url, { ready = "window.__film && window.__film.ready", timeout = 120_000 } = {}) {
      await send("Page.navigate", { url });
      const started = Date.now();
      for (;;) {
        await sleep(200);
        if (await evaluate(`Boolean(${ready})`).catch(() => false)) return;
        if (Date.now() - started > timeout) throw Object.assign(new Error(`the page did not become ready${errors.length ? `: ${errors[0]}` : ""}`), { outcome: "chrome-failed" });
      }
    },
    async shot(file, { format = "jpeg", quality = 92 } = {}) {
      const result = await send("Page.captureScreenshot", { format, ...(format === "jpeg" ? { quality } : {}) });
      fs.writeFileSync(file, Buffer.from(result.data, "base64"));
    },
    async close() {
      try {
        if (socket.readyState === WebSocket.OPEN) {
          await Promise.race([send("Browser.close"), sleep(1000)]);
        }
        socket.close();
      } catch {
        // Already closed.
      }
      await cleanup();
    },
  };
}

// ---------- stills and render ----------

// Pictures of a film at the given moments, to look at before rendering it all.
export async function stills(htmlFile, { at, out, chrome, env = process.env, launch = launchBrowser, find = findChrome } = {}) {
  readFilmPage(htmlFile);
  const times = (Array.isArray(at) ? at : String(at ?? "").split(",")).map((value) => String(value).trim()).filter((value) => value !== "").map(Number).filter((value) => Number.isFinite(value) && value >= 0);
  if (times.length === 0) throw new UsageError("--at names no moment: give seconds separated by commas");
  const browser = find({ chrome, env });
  if (!browser) return { outcome: "no-chrome" };
  const html = path.resolve(htmlFile);
  const folder = path.resolve(out ?? html.replace(/\.html$/i, "") + "-stills");
  fs.mkdirSync(folder, { recursive: true });
  let session;
  try {
    session = await launch(browser);
    await session.open(`${pathToFileURL(html).href}#render`);
    const files = [];
    for (const time of times) {
      // Two painted frames after the seek, so that a still is never taken of a half-painted page.
      await session.evaluate(`Promise.resolve(window.__film.seek(${time})).then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))`);
      const file = path.join(folder, `still-${time.toFixed(2).padStart(6, "0")}.png`);
      await session.shot(file, { format: "png" });
      files.push(file);
    }
    return { outcome: "stills", folder, files };
  } catch (error) {
    return { outcome: error.outcome ?? "chrome-failed", detail: error.message };
  } finally {
    await session?.close();
  }
}

// Blender, which carries its own ffmpeg: --blender, then BLENDER_PATH, then the usual places.
export function findBlender({ blender, env = process.env, platform = process.platform, home = os.homedir() } = {}) {
  if (blender) {
    if (!fs.existsSync(blender)) throw new UsageError(`--blender ${blender} does not exist`);
    return blender;
  }
  if (env.BLENDER_PATH && fs.existsSync(env.BLENDER_PATH)) return env.BLENDER_PATH;
  const places = [];
  if (platform === "darwin") places.push("/Applications/Blender.app/Contents/MacOS/Blender", path.join(home, "Applications", "Blender.app", "Contents", "MacOS", "Blender"));
  if (platform === "win32") {
    for (const base of [env.PROGRAMFILES, env["PROGRAMFILES(X86)"]].filter(Boolean)) {
      const folder = path.join(base, "Blender Foundation");
      if (fs.existsSync(folder)) for (const name of fs.readdirSync(folder).sort().reverse()) places.push(path.join(folder, name, "blender.exe"));
    }
  }
  const found = places.find((place) => fs.existsSync(place));
  if (found) return found;
  for (const folder of (env.PATH ?? "").split(path.delimiter).filter(Boolean)) {
    const file = path.join(folder, platform === "win32" ? "blender.exe" : "blender");
    if (fs.existsSync(file)) return file;
  }
  return null;
}

// How long a WAV file plays, in seconds, from its header; null for any other file, whose length
// is not known before it is joined.
export function musicLength(file) {
  let data;
  try {
    data = fs.readFileSync(file);
  } catch {
    return null;
  }
  if (data.length < 12 || data.toString("latin1", 0, 4) !== "RIFF" || data.toString("latin1", 8, 12) !== "WAVE") return null;
  let rate = 0;
  for (let at = 12; at + 8 <= data.length; ) {
    const id = data.toString("latin1", at, at + 4);
    const size = data.readUInt32LE(at + 4);
    if (id === "fmt " && at + 16 <= data.length) rate = data.readUInt32LE(at + 16);
    if (id === "data") return rate > 0 ? Math.min(size, data.length - at - 8) / rate : null;
    at += 8 + size + (size % 2);
  }
  return null;
}

// Where the music fades out: over the last two seconds of the film, or of the music when it
// ends first.
export const musicEnd = (seconds, musicSeconds) => (musicSeconds > 0 ? Math.min(seconds, musicSeconds) : seconds);

// The ffmpeg arguments that join the frames, with the music when there is one, cut to the film's
// length and faded out over its last two seconds (or the music's, when it is shorter).
export function ffmpegFilmArgs({ frames, music, seconds, musicSeconds, fps = FPS, out }) {
  const args = ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(frames, "%05d.jpg")];
  const end = musicEnd(seconds, musicSeconds);
  if (music) args.push("-i", music, "-filter_complex", `[1:a]afade=t=out:st=${Math.max(0, +(end - 2).toFixed(3))}:d=2[music]`, "-map", "0:v", "-map", "[music]");
  args.push("-t", String(seconds), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium");
  if (music) args.push("-c:a", "aac", "-b:a", "192k");
  args.push("-movflags", "+faststart", out);
  return args;
}

// The script Blender runs to do the same with its own encoder, in its video sequencer.
export const BLENDER_SCRIPT = `import os, sys, bpy
frames, music, out, fps, end = (sys.argv[sys.argv.index("--") + 1:] + [""])[:5]
fps = int(fps)
files = sorted(f for f in os.listdir(frames) if f.endswith(".jpg"))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = fps
scene.render.fps_base = 1
scene.frame_start = 1
scene.frame_end = len(files)
scene.render.resolution_x = ${STAGE.width}
scene.render.resolution_y = ${STAGE.height}
scene.render.resolution_percentage = 100
scene.display_settings.display_device = "sRGB"
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.sequencer_colorspace_settings.name = "sRGB"
editor = scene.sequence_editor_create()
strips = editor.strips if hasattr(editor, "strips") else editor.sequences
image = strips.new_image("frames", os.path.join(frames, files[0]), 1, 1)
for name in files[1:]:
    image.elements.append(name)
settings = scene.render.image_settings
if hasattr(settings, "media_type"):
    settings.media_type = "VIDEO"
settings.file_format = "FFMPEG"
encoder = scene.render.ffmpeg
encoder.format = "MPEG4"
encoder.codec = "H264"
encoder.constant_rate_factor = "HIGH"
encoder.ffmpeg_preset = "GOOD"
encoder.gopsize = fps
if music:
    sound = strips.new_sound("music", music, 2, 1)
    last = min(len(files), int(end)) if end else len(files)
    sound.volume = 1.0
    sound.keyframe_insert("volume", frame=max(1, last - 2 * fps))
    sound.volume = 0.0
    sound.keyframe_insert("volume", frame=last)
    encoder.audio_codec = "AAC"
    encoder.audio_bitrate = 192
    encoder.audio_mixrate = 48000
    encoder.audio_channels = "STEREO"
else:
    encoder.audio_codec = "NONE"
scene.render.filepath = out
scene.render.use_file_extension = False
bpy.ops.render.render(animation=True)
print("film:", out, len(files), "frames")
`;

const tail = (text) => (text ?? "").trim().split("\n").slice(-3).join(" ");

// The film as an MP4: every frame photographed from the page, then joined by ffmpeg, or by
// Blender's own encoder where there is no ffmpeg. Without either, the frames are kept.
export async function render(htmlFile, { out, music, chrome, ffmpeg, blender, env = process.env, run = spawnSync, launch = launchBrowser, find = findChrome, findSequencer = findBlender, progress = () => {} } = {}) {
  const page = readFilmPage(htmlFile);
  if (music && !fs.existsSync(music)) throw new UsageError(`--music ${music} does not exist`);
  const musicSeconds = music ? musicLength(music) : null;
  const browser = find({ chrome, env });
  if (!browser) return { outcome: "no-chrome" };
  const encoder = findFfmpeg({ ffmpeg, env });
  const sequencer = encoder ? null : findSequencer({ blender, env });
  const html = path.resolve(htmlFile);
  const target = path.resolve(out ?? html.replace(/\.html$/i, "") + ".mp4");
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "story-film-frames-"));
  const frames = path.join(work, "frames");
  fs.mkdirSync(frames);
  const count = Math.round(page.seconds * page.fps);
  let session;
  try {
    try {
      session = await launch(browser);
      await session.open(`${pathToFileURL(html).href}#render`);
      for (let frame = 0; frame < count; frame++) {
        await session.evaluate(`window.__film.seek(${frame / page.fps})`);
        await session.shot(path.join(frames, `${String(frame).padStart(5, "0")}.jpg`));
        if (frame % (page.fps * 10) === 0) progress(frame, count);
      }
    } catch (error) {
      return { outcome: error.outcome ?? "chrome-failed", detail: error.message };
    } finally {
      await session?.close();
    }
    if (!encoder && !sequencer) {
      // Nothing to join them with: the frames are kept next to where the film would be.
      const kept = target.replace(/\.mp4$/i, "") + "-frames";
      fs.rmSync(kept, { recursive: true, force: true });
      fs.cpSync(frames, kept, { recursive: true });
      return { outcome: "no-encoder", frames: kept, count, seconds: page.seconds };
    }
    const film = path.join(work, "film.mp4");
    let result;
    if (encoder) result = run(encoder, ffmpegFilmArgs({ frames, music, seconds: page.seconds, musicSeconds, fps: page.fps, out: film }), { encoding: "utf8", timeout: 1_800_000 });
    else {
      const script = path.join(work, "encode.py");
      fs.writeFileSync(script, BLENDER_SCRIPT);
      result = run(sequencer, ["-b", "--factory-startup", "-P", script, "--", frames, music ? path.resolve(music) : "", film, String(page.fps), String(Math.round(musicEnd(page.seconds, musicSeconds) * page.fps))], { encoding: "utf8", timeout: 1_800_000 });
    }
    if (result.status !== 0 || !fs.existsSync(film) || fs.statSync(film).size === 0) return { outcome: "encoder-failed", encoder: encoder ? "ffmpeg" : "blender", detail: tail(result.stderr) || tail(result.stdout) || (result.error ? result.error.message : "") };
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(film, target);
    return { outcome: "film", file: target, seconds: page.seconds, frames: count, encoder: encoder ? "ffmpeg" : "blender", music: Boolean(music), ...(musicSeconds !== null && musicSeconds < page.seconds ? { musicSeconds: +musicSeconds.toFixed(3) } : {}), bytes: fs.statSync(target).size };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// ---------- clip ----------

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

// A few seconds of the product itself, running on this machine, as the browser paints it, with a
// drag across it when one is given. The frames and the cursor's path go to one folder.
export async function clip(url, { out, seconds = 4, drag, size = "1440x900", settle = 3, chrome, env = process.env, launch = launchBrowser, find = findChrome } = {}) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new UsageError(`${url} is not an address`);
  }
  if (!(parsed.protocol === "file:" || ((parsed.protocol === "http:" || parsed.protocol === "https:") && LOCAL.has(parsed.hostname)))) throw new UsageError(`${url} is not on this machine: a clip is taken of the product running here`);
  if (!out) throw new UsageError("--out names no folder");
  const dimensions = String(size).match(/^(\d{3,4})x(\d{3,4})$/);
  if (!dimensions) throw new UsageError(`--size ${size} is not written as <width>x<height>`);
  const [width, height] = [Number(dimensions[1]), Number(dimensions[2])];
  const length = Number(seconds);
  if (!(length >= 1 && length <= 20)) throw new UsageError("--seconds is not a number from 1 to 20");
  let path2 = null;
  if (drag) {
    const points = String(drag).trim().split(/\s+/).map((point) => point.split(",").map(Number));
    if (points.length !== 2 || points.some((point) => point.length !== 2 || point.some((value) => !Number.isFinite(value)))) throw new UsageError(`--drag ${drag} is not written as "x0,y0 x1,y1"`);
    path2 = points;
  }
  const browser = find({ chrome, env });
  if (!browser) return { outcome: "no-chrome" };
  const folder = path.resolve(out);
  let session;
  try {
    session = await launch(browser, { width, height });
    await session.send("Page.navigate", { url });
    await sleep(Number(settle) * 1000 + 1500);
    fs.rmSync(folder, { recursive: true, force: true });
    fs.mkdirSync(folder, { recursive: true });
    const frames = [];
    const cursor = [];
    let first = null;
    let kept = -Infinity;
    session.on("Page.screencastFrame", (params) => {
      const at = params.metadata.timestamp ?? Date.now() / 1000;
      session.send("Page.screencastFrameAck", { sessionId: params.sessionId }).catch(() => {});
      // At most one frame for each frame of the film: a faster screen adds nothing but size.
      if (at - kept < 1 / FPS - 0.002) return;
      kept = at;
      if (first === null) first = at;
      const file = `frame-${String(frames.length).padStart(4, "0")}.jpg`;
      fs.writeFileSync(path.join(folder, file), Buffer.from(params.data, "base64"));
      frames.push({ file, t: Math.round((at - first) * 1000) / 1000 });
    });
    await session.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: width, maxHeight: height, everyNthFrame: 1 });
    const begun = Date.now() / 1000;
    const mark = (x, y, down) => cursor.push({ t: Math.round((Date.now() / 1000 - (first ?? begun)) * 1000) / 1000, x, y, down });
    if (path2) {
      const [[x0, y0], [x1, y1]] = path2;
      await sleep(700);
      await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x0, y: y0, button: "none" });
      mark(x0, y0, false);
      await sleep(250);
      await session.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x0, y: y0, button: "left", buttons: 1, clickCount: 1 });
      mark(x0, y0, true);
      const steps = 60;
      const span = Math.max(0.6, length - 2) * 1000;
      for (let step = 1; step <= steps; step++) {
        const u = step / steps;
        const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        const x = x0 + (x1 - x0) * eased;
        const y = y0 + (y1 - y0) * eased;
        await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "left", buttons: 1 });
        mark(x, y, true);
        await sleep(span / steps);
      }
      await session.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x1, y: y1, button: "left", buttons: 0, clickCount: 1 });
      mark(x1, y1, false);
    }
    const rest = length * 1000 - (Date.now() / 1000 - begun) * 1000;
    if (rest > 0) await sleep(rest);
    await session.send("Page.stopScreencast");
    await sleep(200);
    if (frames.length < 2) return { outcome: "chrome-failed", detail: "the browser painted fewer than two frames" };
    const last = frames[frames.length - 1].t;
    fs.writeFileSync(path.join(folder, "clip.json"), `${JSON.stringify({ url, width, height, seconds: Math.round(Math.max(last, length) * 1000) / 1000, frames, cursor }, null, 2)}\n`);
    return { outcome: "clip", folder, frames: frames.length, seconds: last };
  } catch (error) {
    return { outcome: error.outcome ?? "chrome-failed", detail: error.message };
  } finally {
    await session?.close();
  }
}

// ---------- command line ----------

const USAGE =
  'Usage: node story-film.mjs draft <project root> <story.json> [--name <slug>] | build <project root> <film.json> | stills <film.html> --at <seconds,...> [--out <folder>] [--chrome <path>] | render <film.html> [--out <file.mp4>] [--music <file>] [--chrome <path>] [--ffmpeg <path>] [--blender <path>] | clip <url> --out <folder> [--seconds <n>] [--drag "x0,y0 x1,y1"] [--size <w>x<h>] [--settle <seconds>] [--chrome <path>]. Add --json for JSON.';
const VALUE_OPTIONS = ["name", "out", "at", "music", "chrome", "ffmpeg", "blender", "seconds", "drag", "size", "settle"];

function parse(argv) {
  const positional = [];
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i];
    if (word === "--json") options.json = true;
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
  "no-chrome": "no-chrome: no Chrome, Chromium, Edge, or Brave was found, so the film cannot be photographed. Give --chrome <path> or set CHROME_PATH; install nothing without asking.",
  "old-node": "old-node: this Node has no WebSocket, which driving the browser needs; Node 22 or later has it. Install nothing without asking.",
};

// What `stills`, `render`, and `clip` answer, as the text to print and the exit code.
export function reportRun(result) {
  if (result.outcome === "stills") return { code: 0, text: `stills: ${result.files.length} pictures in ${result.folder}` };
  if (result.outcome === "clip") return { code: 0, text: `clip: ${result.frames} frames, ${result.seconds} seconds, in ${result.folder}` };
  if (result.outcome === "film") return { code: 0, text: `film: ${result.file} (${result.seconds} seconds, ${result.frames} frames, joined by ${result.encoder}${result.music ? ", with music" : ", silent"}, ${result.bytes} bytes)${result.musicSeconds ? `\nshort-music: the music plays ${result.musicSeconds} seconds and fades out there; the last ${(result.seconds - result.musicSeconds).toFixed(1)} seconds are silent` : ""}` };
  if (result.outcome === "no-encoder") return { code: 2, text: `no-encoder: neither ffmpeg nor Blender was found, so the ${result.count} frames were kept in ${result.frames} and no film was made. Give --ffmpeg <path> or --blender <path>; ask before installing either.` };
  if (result.outcome in MISSING) return { code: 2, text: MISSING[result.outcome] };
  return { code: 2, text: `${result.outcome}: ${result.detail || "nothing was written"}` };
}

function formatBuild(result) {
  const lines = [`built: ${result.file} (${result.seconds} seconds at ${Math.round(60 / result.beat)} beats a minute, ${result.chapters.length} chapters, ${result.pictures} pictures)`];
  for (const chapter of result.chapters) lines.push(`${chapter.number}  ${chapter.at.toFixed(1).padStart(6)}s  ${chapter.title}`);
  lines.push(...result.notes);
  lines.push("next: stills at the moments the chapters change and at the busiest beat of each, look at them, then render (story-film.md › Making The Film)");
  return lines.join("\n");
}

export async function main(argv, { write = (text) => console.log(text) } = {}) {
  try {
    const [command, ...rest] = argv;
    const { positional, options } = parse(rest);
    const show = (result, text) => write(options.json ? JSON.stringify(result, null, 2) : text);
    if (command === "draft") {
      if (!positional[0] || !positional[1]) throw new UsageError(USAGE);
      const result = draftFilm(positional[0], positional[1], options);
      show(result, `drafted: ${result.file} (${result.chapters} chapters, about ${result.seconds} seconds before it is written; ${result.counts.decisions} decisions, ${result.counts.conventions} conventions, ${result.counts.open} open questions)\nnext: write each chapter from the log entries and the conversation, then run build (story-film.md › Writing The Film)`);
      return 0;
    }
    if (command === "build") {
      if (!positional[0] || !positional[1]) throw new UsageError(USAGE);
      const result = buildFilm(positional[0], positional[1]);
      show(result, formatBuild(result));
      return 0;
    }
    if (command === "stills" || command === "render" || command === "clip") {
      if (!positional[0]) throw new UsageError(USAGE);
      const result =
        command === "stills"
          ? await stills(positional[0], options)
          : command === "render"
            ? await render(positional[0], { ...options, progress: (frame, count) => process.stderr.write(`frame ${frame} of ${count}\n`) })
            : await clip(positional[0], options);
      const { code, text } = reportRun(result);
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
  process.exitCode = await main(process.argv.slice(2));
}
