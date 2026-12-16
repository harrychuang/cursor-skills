// Tests for story.mjs: gathering the snapshots and log entries of a screen or a feature into a
// story file, building the page, and photographing and filming it with a browser and ffmpeg that
// the tests stand in for.
// Run with: node --test uiux-director/scripts/test_story.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { add } from "./screen-history.mjs";
import { BROWSER_FLAGS, FPS, LONG_STORY, SPEED, build, changedAreas, contrast, decodePng, draft, filmArgs, findChrome, findFfmpeg, frames, main, placeOnTimeline, readEntries, readStyle, reportFilm, slideCount, validate, video } from "./story.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "story.mjs");

// ---------- Temporary projects, images, and stand-in tools ----------

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

function temporary(prefix = "story-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(dir);
  return dir;
}

const LOG = [
  "# Decision Log（決策紀錄）",
  "",
  "Document Language: zh-Hant (繁體中文)",
  "",
  "## Entries（決策紀錄）",
  "",
  "| Date（日期） | Mode（模式） | Change（改了什麼） | Reason（為什麼） | Confirmed by（誰確認） |",
  "| --- | --- | --- | --- | --- |",
  "| 2026-12-04 | build | 購物車頁右上角加上「說明」：`EXPERIENCE_MAP.md` › Screens And States。 | 長輩分不清紅色是特價還是錯誤。 | PM in the conversation |",
  "| 2026-12-04 | build | 優惠券面板加上搜尋。 | PM 要求。 | PM in the conversation |",
  "| 2026-12-08 | build | 降價通知面板的標題改成「我的提醒」。 | PM 指定。 | PM in the conversation |",
  "",
].join("\n");

function project(log = LOG) {
  const root = temporary();
  fs.mkdirSync(path.join(root, "product-design"));
  if (log !== null) fs.writeFileSync(path.join(root, "product-design", "DECISION_LOG.md"), log);
  return root;
}

function png(width, height, fill = 0, bytes = 64) {
  const buffer = Buffer.alloc(Math.max(bytes, 33), fill);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer, 0);
  buffer.writeUInt32BE(13, 8);
  buffer.write("IHDR", 12, "latin1");
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
}

function image(buffer) {
  const file = path.join(temporary("story-image-"), "shot.png");
  fs.writeFileSync(file, buffer);
  return file;
}

// A whole PNG that a decoder can read: RGB, eight bits, each pixel the color paint gives it.
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function chunk(kind, body) {
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(kind, 4, "latin1");
  body.copy(out, 8);
  let c = 0xffffffff;
  for (const byte of out.subarray(4, 8 + body.length)) c = CRC[(c ^ byte) & 255] ^ (c >>> 8);
  out.writeUInt32BE((c ^ 0xffffffff) >>> 0, 8 + body.length);
  return out;
}
function picture(width, height, paint = () => [255, 255, 255]) {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) raw.set(paint(x, y), y * stride + 1 + x * 3);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const inBox = (x, y, [left, top, width, height]) => x >= left && x < left + width && y >= top && y < top + height;

// Three snapshots of the home screen and one of a sheet, as screen-history.mjs keeps them.
function withHistory(root = project()) {
  const keep = (options) => add(root, { commit: "0d8385b", ...options });
  keep({ screen: "購物車頁", feature: "收藏清單", mode: "baseline", folder: "home", date: "2026-12-04", image: image(png(390, 844, 1)), change: "改動前的樣子。" });
  keep({ screen: "購物車頁", feature: "特價顏色說明", mode: "build", date: "2026-12-04", image: image(png(390, 844, 2)), change: "右上角多了「說明」。" });
  keep({ screen: "降價通知面板", state: "沒有提醒", feature: "降價通知", mode: "build", folder: "alerts", date: "2026-12-08", image: image(png(390, 844, 3)), change: "空狀態只剩一句話。" });
  keep({ screen: "購物車頁", feature: "降價通知", mode: "build", date: "2026-12-09", image: image(png(390, 844, 4)), change: "右上角多了「提醒」。" });
  return root;
}

const stories = (root, ...parts) => path.join(root, "product-design", "stories", ...parts);
const readStory = (root, name) => JSON.parse(fs.readFileSync(stories(root, name), "utf8"));

function drafted(root, options = { screen: "購物車頁" }) {
  const result = draft(root, { date: "2026-12-10", ...options });
  return { result, file: path.join(root, result.file) };
}

// The command line; frames and video answer once the browser and ffmpeg are done, so their
// answer is awaited.
function run(argv) {
  const out = [];
  const code = main(argv, { write: (text) => out.push(text) });
  if (code instanceof Promise) return code.then((value) => ({ code: value, out: out.join("\n") }));
  return { code, out: out.join("\n") };
}

// A stand-in for the browser, driven through its DevTools pipe as story.mjs drives Chrome: it
// reads commands on its fourth file descriptor and answers on its fifth, each a JSON text ended by
// a NUL byte. It notes each command, answers the page's film plan with the one given, and stops as
// a crashing browser would: at the screenshot numbered failAt when fail is "shoot". And one for
// ffmpeg: it names its encoders, and writes what it read on its standard input to the file its last
// argument names.
const PLAN = { length: 0.2, frames: ["D", "H", "H", "D", "H", "H"], steps: 3 };
function tools({ fail = "", failAt = 1, encoders = " V....D libx264  H.264\n V....D mpeg4  MPEG-4 part 2", plan = PLAN } = {}) {
  const dir = temporary("story-tools-");
  const calls = path.join(dir, "calls.jsonl");
  const script = (name, body) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, `#!/usr/bin/env node\nconst fs = require("fs");\nconst note = (call) => fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify(call) + "\\n");\n${body}\n`, { mode: 0o755 });
    return file;
  };
  const chrome = script(
    "chrome",
    `note(["chrome", ...process.argv.slice(2)]);
const output = fs.createWriteStream(null, { fd: 4 });
const answer = (message) => output.write(JSON.stringify(message) + "\\0");
let pending = Buffer.alloc(0);
let shots = 0;
fs.createReadStream(null, { fd: 3 }).on("data", (chunk) => {
  pending = Buffer.concat([pending, chunk]);
  for (let end = pending.indexOf(0); end >= 0; end = pending.indexOf(0)) {
    const { id, method, params = {}, sessionId } = JSON.parse(pending.subarray(0, end).toString("utf8"));
    pending = pending.subarray(end + 1);
    note([method, params.url ?? params.expression ?? ""]);
    if (method === "Target.createTarget") answer({ id, result: { targetId: "page" } });
    else if (method === "Target.attachToTarget") answer({ id, result: { sessionId: "view" } });
    else if (method === "Page.navigate") {
      answer({ id, sessionId, result: {} });
      answer({ method: "Page.loadEventFired", sessionId, params: {} });
    } else if (method === "Runtime.evaluate") {
      if (${JSON.stringify(fail)} === "ready" && params.expression.includes("ready()")) answer({ id, sessionId, result: { exceptionDetails: { text: "the page did not load" } } });
      else answer({ id, sessionId, result: { result: { value: params.expression.includes(".plan(") ? ${JSON.stringify(plan)} : true } } });
    } else if (method === "Page.captureScreenshot") {
      shots += 1;
      if (${JSON.stringify(fail)} === "shoot" && shots >= ${failAt}) process.exit(1);
      answer({ id, sessionId, result: { data: Buffer.from("png " + shots).toString("base64") } });
    } else if (method === "Browser.close") {
      answer({ id, result: {} });
      setTimeout(() => process.exit(0), 20);
    } else answer({ id, sessionId, result: {} });
  }
});`,
  );
  const ffmpeg = script(
    "ffmpeg",
    `note(["ffmpeg", ...process.argv.slice(2)]);
if (${JSON.stringify(fail)} === "ffmpeg-broken") { console.error("cannot execute"); process.exit(126); }
if (process.argv.includes("-encoders")) { console.log(${JSON.stringify(encoders)}); process.exit(0); }
const read = [];
process.stdin.on("data", (chunk) => read.push(chunk));
process.stdin.on("end", () => {
  if (${JSON.stringify(fail)} === "ffmpeg") { console.error("Disk full"); process.exit(1); }
  fs.writeFileSync(process.argv[process.argv.length - 1], Buffer.concat(read));
});`,
  );
  return {
    chrome,
    ffmpeg,
    calls: () => (fs.existsSync(calls) ? fs.readFileSync(calls, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []),
  };
}
const posix = process.platform !== "win32";

// ---------- draft ----------

test("a screen's snapshots become the steps of a story file, oldest first, each with the one before it", () => {
  const root = withHistory();
  const { result } = drafted(root);
  assert.equal(result.outcome, "drafted");
  assert.equal(result.file, "product-design/stories/2026-12-10-home.json");
  const story = readStory(root, "2026-12-10-home.json");
  assert.equal(story.title, "購物車頁");
  assert.equal(story.language, "zh-Hant");
  assert.equal(story.speed, SPEED);
  // Without the product's tokens the page is neutral, with an accent to fill in.
  assert.deepEqual([story.theme, story.accent, story.style], ["light", "", undefined]);
  // The film's fields: the chapter is the feature a snapshot was kept for; the person's words,
  // the time, and whether it became a convention are left to fill from the log.
  assert.deepEqual(
    story.steps.map((step) => [step.chapter, step.said, step.saidBy, step.at, step.convention]),
    [
      ["收藏清單", "", "", "", false],
      ["特價顏色說明", "", "", "", false],
      ["降價通知", "", "", "", false],
    ],
  );
  assert.deepEqual(
    story.steps.map((step) => [step.date, step.mode, step.image, step.before, step.headline]),
    [
      ["2026-12-04", "baseline", "history/home/2026-12-04-1.png", null, "改動前的樣子。"],
      ["2026-12-04", "build", "history/home/2026-12-04-2.png", "history/home/2026-12-04-1.png", "右上角多了「說明」。"],
      ["2026-12-09", "build", "history/home/2026-12-09-1.png", "history/home/2026-12-04-2.png", "右上角多了「提醒」。"],
    ],
  );
  assert.deepEqual([story.steps[1].why, story.steps[1].decidedBy, story.steps[1].status, story.steps[1].commit], ["", "", "", "0d8385b"]);
  assert.deepEqual([story.now, story.open], [[], []]);
});

test("a feature's story takes its rows on every screen, and the picture before comes from the whole history", () => {
  const root = withHistory();
  const { result } = drafted(root, { feature: "降價通知" });
  assert.equal(result.file, "product-design/stories/2026-12-10-alerts.json");
  const story = readStory(root, "2026-12-10-alerts.json");
  assert.equal(story.title, "降價通知");
  assert.deepEqual(
    story.steps.map((step) => [step.screen, step.state, step.before]),
    [
      ["降價通知面板", "沒有提醒", null],
      ["購物車頁", "default", "history/home/2026-12-04-2.png"],
    ],
  );
});

test("a draft comes with the log entries of its dates, the ones that name the screen first", () => {
  const root = withHistory();
  fs.mkdirSync(path.join(root, "product-design", "log"));
  fs.writeFileSync(path.join(root, "product-design", "log", "2026.md"), "# 2026\n\n## Entries\n\n- 2026-12-09：（build）購物車頁補上「提醒」，照慣例 LAY-1 往左加。\n");
  const { result } = drafted(root);
  assert.deepEqual(
    result.log.map((day) => [day.date, day.named, day.entries.map((entry) => entry.source)]),
    [
      ["2026-12-04", true, ["DECISION_LOG.md"]],
      ["2026-12-09", true, ["log/2026.md"]],
    ],
  );
  assert.match(result.log[0].entries[0].text, /^build｜購物車頁右上角加上「說明」.*｜長輩分不清紅色是特價還是錯誤。｜PM in the conversation$/);
  assert.match(result.log[1].entries[0].text, /照慣例 LAY-1 往左加。$/);
});

test("a date whose entries do not name the screen gives every entry of that date, and says so", () => {
  const root = withHistory();
  const { result } = drafted(root, { screen: "降價通知面板" });
  assert.deepEqual(result.log.map((day) => [day.date, day.named, day.entries.length]), [["2026-12-08", true, 1]]);
  const other = withHistory(project(LOG.replace("降價通知面板的標題", "面板的標題")));
  const second = drafted(other, { screen: "降價通知面板" }).result;
  assert.deepEqual(second.log.map((day) => [day.named, day.entries.length]), [[false, 1]]);
  assert.match(run(["draft", withHistory(project(LOG.replace("降價通知面板的標題", "面板的標題"))), "--screen", "降價通知面板"]).out, /no entry names the screen or the feature/);
});

test("the state narrows a screen's story, the name sets the file, and a second draft of a day gets its own file", () => {
  const root = withHistory();
  assert.equal(draft(root, { screen: "降價通知面板", state: "沒有提醒", name: "empty-alerts", date: "2026-12-10" }).file, "product-design/stories/2026-12-10-empty-alerts.json");
  assert.equal(draft(root, { screen: "降價通知面板", state: "新增表單" }).outcome, "no-match");
  assert.equal(drafted(root).result.file, "product-design/stories/2026-12-10-home.json");
  assert.equal(drafted(root).result.file, "product-design/stories/2026-12-10-home-2.json");
});

test("without a history, or without a matching snapshot, nothing is written", () => {
  const root = project();
  assert.deepEqual(draft(root, { screen: "購物車頁" }), { outcome: "no-history", subject: "購物車頁", entries: 1, first: "2026-12-04", last: "2026-12-04", keptSince: null, declined: false });
  assert.equal(fs.existsSync(stories(root)), false);
  const kept = withHistory();
  assert.deepEqual(draft(kept, { feature: "沒有這個功能" }), { outcome: "no-match", subject: "沒有這個功能", entries: 0, first: null, last: null, keptSince: "2026-12-04", declined: false });
  assert.equal(fs.existsSync(stories(kept)), false);
  const said = run(["draft", root, "--screen", "購物車頁"]).out;
  assert.match(said, /^no screen history yet: this project keeps no snapshot\. 1 log entry names 購物車頁 \(2026-12-04\)\. Nothing was written: ask which way to go/);
  assert.match(said, /draft again with --log/);
  assert.match(run(["draft", kept, "--feature", "沒有這個功能"]).out, /^no snapshot matches 沒有這個功能: the project keeps snapshots of other screens since 2026-12-04, and no log entry names 沒有這個功能 either/);
  assert.match(run(["draft", kept, "--feature", "沒有這個功能", "--log"]).out, /nothing was written$/);
  assert.equal(fs.existsSync(stories(kept)), false);
});

const OLDER = LOG.replace("| 2026-12-04 | build | 購物車頁右上角", "| 2026-11-21 | feature-change | 購物車頁新增「編輯」，可以移除商品。 | PM 要求。 | PM in the conversation |\n| 2026-12-04 | build | 購物車頁右上角");

test("a log entry that names the subject on a date without a snapshot becomes a step without a picture", () => {
  const root = withHistory(project(OLDER));
  fs.mkdirSync(path.join(root, "product-design", "log"));
  fs.writeFileSync(path.join(root, "product-design", "log", "2025.md"), "# 2025\n\n## Entries\n\n- 2025-10-02：（build）做好購物車頁：免運差額放最上面。\n- 2025-10-02：優惠券面板列為 planned。\n");
  const { result } = drafted(root);
  const story = readStory(root, "2026-12-10-home.json");
  assert.deepEqual(
    story.steps.map((step) => [step.date, step.mode, step.screen, step.image, step.headline === "" ? "" : "set"]),
    [
      ["2025-10-02", "build", "購物車頁", "", ""],
      ["2026-11-21", "feature-change", "購物車頁", "", ""],
      ["2026-12-04", "baseline", "購物車頁", "history/home/2026-12-04-1.png", "set"],
      ["2026-12-04", "build", "購物車頁", "history/home/2026-12-04-2.png", "set"],
      ["2026-12-09", "build", "購物車頁", "history/home/2026-12-09-1.png", "set"],
    ],
  );
  assert.deepEqual([result.pictured, result.fromLog, result.since, result.older], [3, 2, "2026-12-04", 2]);
  assert.deepEqual(result.log.map((day) => [day.date, day.entries.length]), [["2025-10-02", 1], ["2026-11-21", 1], ["2026-12-04", 1], ["2026-12-09", 0]]);
  const said = run(["draft", root, "--screen", "購物車頁"]).out;
  assert.match(said, /\(5 steps: 3 with a picture, 2 from the log alone\)/);
  assert.match(said, /^1\. 2025-10-02  build  購物車頁  no picture; from the entry "（build）做好購物車頁：免運差額放最上面。": /m);
  assert.deepEqual(result.entries.map((entry) => entry && entry.source), ["log/2025.md", "DECISION_LOG.md", null, null, null]);
  assert.match(said, /^pictures start on 2026-12-04: the 2 steps before it are told from the log, and the reply offers to rebuild those screens from git/m);
  assert.match(said, /and the headline of each step without a picture,/);
  // A step without its headline cannot be built, and the page says so once it has one.
  assert.throws(() => build(root, stories(root, "2026-12-10-home.json")), /step 1: headline is missing\nstep 2: headline is missing/);
});

test("a baseline in the middle of the story is marked, because the next step of its state shows it as the picture before", () => {
  const root = project(null);
  const keep = (options) => add(root, { commit: "0d8385b", screen: "購物車頁", feature: "使用優惠券", date: "2026-12-08", ...options });
  keep({ mode: "baseline", folder: "home", image: image(png(390, 844, 1)), change: "改動前的樣子。" });
  keep({ mode: "baseline", state: "沒有商品", image: image(png(390, 844, 2)), change: "改動前的樣子。" });
  keep({ mode: "build", image: image(png(390, 844, 3)), change: "按鈕固定在最下面。" });
  keep({ mode: "build", state: "沒有商品", image: image(png(390, 844, 4)), change: "按鈕也移到最下面。" });
  const lines = run(["draft", root, "--screen", "購物車頁"]).out.split("\n");
  assert.ok(!lines[1].includes("(baseline:"), "the baseline that opens the story stays");
  assert.match(lines[2], /^2\. 2026-12-08  baseline  購物車頁 \[沒有商品\].*\(baseline: step 4 shows this picture as its picture before, so leave this step out\)$/);
  assert.ok(!lines[3].includes("(baseline:") && !lines[4].includes("(baseline:"));
});

// A day with three changes to the home screen, of which only the second was photographed.
const BUSY_DAY = [
  "# Decision Log",
  "",
  "## Entries",
  "",
  "| Date | Mode | Change | Reason | Confirmed by |",
  "| --- | --- | --- | --- | --- |",
  "| 2026-12-04 | build | 購物車頁的商品名稱放大。 | PM 要求。 | PM |",
  "| 2026-12-08 | build | 購物車頁的免運差額移到最上面。 | 長輩先看這個數字。 | PM |",
  "| 2026-12-08 | build | 購物車頁的「使用優惠券」按鈕固定在最下面。 | 清單長了以後找不到。 | PM |",
  "| 2026-12-08 | build | 購物車頁的標題改成「我的購物車」。 | PM 指定。 | PM |",
  "",
].join("\n");

function busyDay() {
  const root = project(BUSY_DAY);
  const keep = (options) => add(root, { commit: "0d8385b", screen: "購物車頁", feature: "使用優惠券", date: "2026-12-08", ...options });
  keep({ mode: "baseline", folder: "home", image: image(png(390, 844, 1)), change: "改動前的樣子。" });
  keep({ mode: "build", image: image(png(390, 844, 2)), change: "按鈕固定在最下面。" });
  return { root, keep };
}

const shape = (story) => story.steps.map((step) => [step.date, step.mode, step.image === "" ? "log" : step.image.slice(-16), step.before === null ? null : step.before.slice(-16)]);

test("a day whose pictures show one of its changes keeps the other entries as steps without a picture, before and after the pictures", () => {
  const { root } = busyDay();
  const { result } = drafted(root);
  assert.deepEqual(shape(readStory(root, "2026-12-10-home.json")), [
    ["2026-12-04", "build", "log", null],
    ["2026-12-08", "build", "log", null],
    ["2026-12-08", "baseline", "2026-12-08-1.png", null],
    ["2026-12-08", "build", "2026-12-08-2.png", "2026-12-08-1.png"],
    ["2026-12-08", "build", "log", null],
  ]);
  const from = ["商品名稱放大", "免運差額", null, null, "標題改成"];
  assert.deepEqual(result.entries.map((entry, at) => (entry === null ? null : entry.text.includes(from[at]))), [true, true, null, null, true]);
  assert.deepEqual([result.pictured, result.fromLog, result.since, result.older], [2, 3, "2026-12-08", 1]);
});

test("a day with no more entries than photographed features has every entry told by its pictures", () => {
  const root = project(BUSY_DAY.split("\n").filter((line) => !line.includes("免運差額") && !line.includes("標題改成")).join("\n").replace("「使用優惠券」按鈕", "按鈕"));
  const keep = (options) => add(root, { commit: "0d8385b", screen: "購物車頁", feature: "使用優惠券", date: "2026-12-08", ...options });
  keep({ mode: "baseline", folder: "home", image: image(png(390, 844, 1)), change: "改動前的樣子。" });
  keep({ mode: "build", image: image(png(390, 844, 2)), change: "按鈕固定在最下面。" });
  drafted(root);
  // The entry of 2026-12-08 does not name the feature, and is the day's only one: no step is added for it.
  assert.deepEqual(shape(readStory(root, "2026-12-10-home.json")).map((step) => step.slice(0, 3)), [
    ["2026-12-04", "build", "log"],
    ["2026-12-08", "baseline", "2026-12-08-1.png"],
    ["2026-12-08", "build", "2026-12-08-2.png"],
  ]);
});

test("a picture rebuilt from git tells the entry of the feature it was kept for, and a baseline is never set against it", () => {
  const { root, keep } = busyDay();
  keep({ mode: "rebuilt", feature: "商品名稱", date: "2026-12-04", commit: "ac84518", image: image(png(390, 844, 3)), change: "商品名稱放大之後的首頁。" });
  keep({ mode: "rebuilt", feature: "標題", commit: "3c75982", image: image(png(390, 844, 4)), change: "標題改成「我的購物車」之後的首頁。" });
  const { result, file } = drafted(root);
  assert.deepEqual(shape(readStory(root, "2026-12-10-home.json")), [
    ["2026-12-04", "rebuilt", "2026-12-04-1.png", null],
    ["2026-12-08", "build", "log", null],
    ["2026-12-08", "baseline", "2026-12-08-1.png", null],
    ["2026-12-08", "build", "2026-12-08-2.png", "2026-12-08-1.png"],
    ["2026-12-08", "rebuilt", "2026-12-08-3.png", "2026-12-08-2.png"],
  ]);
  assert.deepEqual([result.pictured, result.fromLog, result.since, result.older], [4, 1, "2026-12-04", 0]);
  // A rebuilt picture of a day that still has a step without one is pointed at that step.
  const said = run(["draft", root, "--screen", "購物車頁", "--name", "again"]).out.split("\n");
  assert.ok(!said[1].includes("(rebuilt:"), "no step of 2026-12-04 lacks a picture");
  assert.match(said[5], /^5\. 2026-12-08  rebuilt  .*\(rebuilt: when a step of this date without a picture tells the change this picture shows, give that step this picture and leave this one out\)$/);
  // A rebuilt picture without a reason shows a state: the page does not say that a reason is missing.
  const story = JSON.parse(fs.readFileSync(file, "utf8"));
  story.steps[1].headline = "免運差額移到最上面";
  story.steps[1].why = "長輩先看這個數字。";
  story.steps[3].why = "清單長了以後找不到。";
  story.steps[4].why = "PM 指定。";
  fs.writeFileSync(file, JSON.stringify(story));
  const built = build(root, file);
  assert.deepEqual(built.notes, ["no-picture: step 2 (2026-12-08 購物車頁) has no image; the slide says so"]);
  assert.deepEqual(pageData(fs.readFileSync(path.join(root, built.file), "utf8")).steps.map((step) => step.start), [true, false, true, false, false]);
});

test("a feature's story takes a log-only step only from an entry that names the feature, and a state's only from one that names the state", () => {
  const root = withHistory(project(OLDER.replace("| 2026-12-08 | build |", "| 2026-12-05 | feature-change | 降價通知列為 planned，入口放在購物車頁右上。 | PM 決定。 | PM |\n| 2026-12-08 | build |")));
  const story = (options, name) => (drafted(root, options), readStory(root, name));
  assert.deepEqual(
    story({ feature: "降價通知" }, "2026-12-10-alerts.json").steps.map((step) => [step.date, step.screen, step.image === "" ? "log" : "picture"]),
    [
      ["2026-12-05", "購物車頁", "log"],
      ["2026-12-08", "降價通知面板", "picture"],
      ["2026-12-09", "購物車頁", "picture"],
    ],
  );
  assert.deepEqual(story({ screen: "降價通知面板", state: "沒有提醒", name: "empty" }, "2026-12-10-empty.json").steps.map((step) => step.date), ["2026-12-08"]);
});

test("--log tells a subject without any snapshot from the log alone", () => {
  const root = project(OLDER);
  const result = draft(root, { screen: "購物車頁", log: true, date: "2026-12-10" });
  assert.deepEqual([result.outcome, result.pictured, result.fromLog, result.since, result.older], ["drafted", 0, 2, null, 0]);
  const story = JSON.parse(fs.readFileSync(path.join(root, result.file), "utf8"));
  assert.deepEqual(story.steps.map((step) => [step.date, step.image, step.before]), [["2026-11-21", "", null], ["2026-12-04", "", null]]);
  assert.match(result.file, /stories\/2026-12-10-story\.json$/);
  const said = run(["draft", root, "--screen", "購物車頁", "--log", "--name", "home"]).out;
  assert.match(said, /\(2 steps, all from the log alone\)/);
  assert.match(said, /^no picture of this subject is kept: every slide will say so$/m);
  story.steps.forEach((step) => (step.headline = "寫好的標題"));
  fs.writeFileSync(path.join(root, result.file), JSON.stringify(story));
  const built = build(root, path.join(root, result.file));
  assert.equal(built.notes.filter((note) => note.startsWith("no-picture")).length, 2);
});

test("draft refuses what it cannot use", () => {
  const root = withHistory();
  assert.throws(() => draft(root, {}), /--feature or --screen/);
  assert.throws(() => draft(root, { feature: "a", screen: "b" }), /--feature or --screen/);
  assert.throws(() => draft(root, { screen: "購物車頁", name: "Home Page" }), /lowercase letters, digits, and hyphens/);
  assert.throws(() => draft(temporary(), { screen: "購物車頁" }), /does not exist/);
  assert.equal(run(["draft", root]).code, 1);
});

test("the entries of a log are read from a table and from a list", () => {
  const root = project("# Decision Log\n\n## Decisions（決策）\n\n- 2026-11-20：PM 選定方向 B。\n- 沒有日期的一行\n\n## Open Questions\n\n| Question | Owner |\n| --- | --- |\n| 2026-11-21 要不要改 | PM |\n");
  assert.deepEqual(readEntries(path.join(root, "product-design")), [{ date: "2026-11-20", source: "DECISION_LOG.md", text: "2026-11-20：PM 選定方向 B。" }]);
  assert.equal(readEntries(path.join(project(), "product-design")).length, 3);
});

// ---------- build ----------

function filledStory(root) {
  const { file } = drafted(root);
  const story = JSON.parse(fs.readFileSync(file, "utf8"));
  story.product = "購物車";
  story.subtitle = "這一頁怎麼從一個入口長到三個。";
  story.steps[1].why = "長輩分不清紅色是特價還是錯誤。";
  story.steps[1].decidedBy = "PM（對話中）";
  story.steps[1].status = "confirmed";
  story.steps[2].status = "unconfirmed";
  story.now = ["右上角三個入口"];
  fs.writeFileSync(file, JSON.stringify(story, null, 2));
  return { file, story };
}

function pageData(html) {
  return JSON.parse(html.match(/<script type="application\/json" id="story-data">(.*?)<\/script>/s)[1]);
}

test("build writes one page next to the story file, with every picture inside it", () => {
  const root = withHistory();
  const { file } = filledStory(root);
  const result = build(root, file);
  assert.equal(result.outcome, "built");
  assert.equal(result.file, "product-design/stories/2026-12-10-home.html");
  assert.equal(result.slides, 6);
  const html = fs.readFileSync(path.join(root, result.file), "utf8");
  assert.equal(result.bytes, Buffer.byteLength(html));
  assert.match(html, /<html lang="zh-Hant">/);
  assert.match(html, /<title>購物車 · 購物車頁<\/title>/);
  assert.match(html, /<meta name="uiux-director-story" content="slides=6;film=1">/);
  assert.doesNotMatch(html, /__[A-Z_]+__/);
  assert.doesNotMatch(html, /(src|href)="https?:/);
  const data = pageData(html);
  assert.deepEqual(Object.keys(data.images), ["history/home/2026-12-04-1.png", "history/home/2026-12-04-2.png", "history/home/2026-12-09-1.png"]);
  assert.ok(Object.values(data.images).every((source) => source.startsWith("data:image/png;base64,")));
  assert.deepEqual(
    data.steps.map((step) => [step.modeLabel, step.start, step.status, step.image, step.before, step.shape, step.headline]),
    [
      ["改動前", true, "", "history/home/2026-12-04-1.png", null, "tall", "改動前的樣子"],
      ["做畫面", false, "已確認", "history/home/2026-12-04-2.png", "history/home/2026-12-04-1.png", "tall", "右上角多了「說明」"],
      ["做畫面", false, "待確認", "history/home/2026-12-09-1.png", "history/home/2026-12-04-2.png", "tall", "右上角多了「提醒」"],
    ],
  );
  assert.deepEqual(data.facts, [
    { value: "2026-12-04 – 12-09", label: "期間" },
    { value: "3 張", label: "留下的畫面" },
    { value: "2 個", label: "決定" },
  ]);
  assert.equal(data.labels.why, "為什麼改");
  // The film: the starting point is not counted as a decision, the step still waiting is, and
  // with no designer among the people the closing line thanks the team.
  assert.deepEqual(data.counts, { decisions: 2, conventions: 0, pending: 1 });
  assert.deepEqual([data.axis.kind, data.axis.span, data.axis.ticks.map((tick) => tick.label)], ["days", 6, ["12-04", "12-05", "12-06", "12-07", "12-08", "12-09"]]);
  assert.deepEqual(data.steps.map((step) => [step.chapter, step.clock, step.waiting]), [
    ["收藏清單", "12-04", false],
    ["特價顏色說明", "12-04", false],
    ["降價通知", "12-09", true],
  ]);
  assert.equal(data.film.closing, "想法來自團隊，uiux-director 記住每一個決定。");
  assert.equal(data.film.people, "團隊");
});

test("the film shows a person's own words beside the record in design terms, and counts the conventions", () => {
  const root = withHistory();
  const { file, story } = filledStory(root);
  Object.assign(story.steps[1], { said: "「長輩看不懂紅色是特價還是出錯」", saidBy: "設計師 Amy", chapter: "價格說明", at: "15:40", convention: true });
  story.steps[2].at = "09:30";
  story.open = ["紅色要不要只留給特價？"];
  fs.writeFileSync(file, JSON.stringify(story));
  const data = pageData(fs.readFileSync(path.join(root, build(root, file).file), "utf8"));
  assert.deepEqual([data.steps[1].said, data.steps[1].saidBy, data.steps[1].chapter, data.steps[1].convention], ["長輩看不懂紅色是特價還是出錯", "設計師 Amy", "價格說明", true]);
  assert.deepEqual(data.counts, { decisions: 2, conventions: 1, pending: 2 });
  assert.equal(data.film.people, "設計師 Amy");
  assert.equal(data.film.closing, "想法來自設計師，uiux-director 記住每一個決定。");
  assert.equal(data.film.saidEach, "設計師說的每一句");
  // A closing line of the story's own takes the place of the one the page offers.
  story.closing = "謝謝 Amy。";
  fs.writeFileSync(file, JSON.stringify(story));
  assert.equal(pageData(fs.readFileSync(path.join(root, build(root, file).file), "utf8")).film.closing, "謝謝 Amy。");
});

test("the time line runs through the hours of one day, the days of several, or the steps in order", () => {
  const day = placeOnTimeline([
    { date: "2026-12-15", at: "10:04" },
    { date: "2026-12-15", at: "" },
    { date: "2026-12-15", at: "11:50" },
  ]);
  assert.deepEqual([day.kind, day.low, day.high, day.ticks.map((tick) => tick.label)], ["hours", 600, 720, ["10:00", "11:00", "12:00"]]);
  assert.deepEqual(day.steps.map((step) => step.clock), ["10:04", "10:57", "11:50"]);
  assert.equal(day.steps[0].x, 4 / 120);
  // A long day is marked every two hours; a short one is shown two hours wide.
  assert.deepEqual(placeOnTimeline([{ date: "2026-12-15", at: "09:10" }, { date: "2026-12-15", at: "21:30" }]).ticks.map((tick) => tick.label), ["09:00", "11:00", "13:00", "15:00", "17:00", "19:00", "21:00"]);
  assert.deepEqual([placeOnTimeline([{ date: "2026-12-15", at: "23:10" }, { date: "2026-12-15", at: "23:20" }])].map((line) => [line.low, line.high]), [[1320, 1440]]);
  const days = placeOnTimeline([{ date: "2026-12-04" }, { date: "2026-12-04" }, { date: "2026-12-11", at: "12:00" }]);
  assert.deepEqual([days.kind, days.start, days.span, days.ticks.length], ["days", "2026-12-04", 8, 8]);
  assert.deepEqual(days.steps.map((step) => [Math.round(step.value * 1000) / 1000, step.clock]), [[0.333, "12-04"], [0.667, "12-04"], [7.5, "12-11"]]);
  // Past ten days, a tick marks every few days.
  assert.deepEqual(placeOnTimeline([{ date: "2026-10-01" }, { date: "2026-12-01" }]).ticks.map((tick) => tick.label).slice(0, 3), ["10-01", "10-08", "10-15"]);
  const one = placeOnTimeline([{ date: "2026-12-15", at: "" }, { date: "2026-12-15", at: "14:00" }]);
  assert.deepEqual([one.kind, one.ticks, one.steps.map((step) => [step.x, step.clock])], ["steps", [{ x: 0, label: "12-15" }], [[0.25, "12-15"], [0.75, "14:00"]]]);
});

test("build says which steps have no reason or no picture, and the page says so too", () => {
  const root = withHistory();
  const { file, story } = filledStory(root);
  story.steps.push({ date: "2026-12-10", mode: "build", screen: "購物車頁", headline: "標題改成「我的購物車」", why: "PM 指定。" });
  fs.writeFileSync(file, JSON.stringify(story));
  const result = build(root, file);
  assert.deepEqual(result.notes, [
    "no-reason: step 3 (2026-12-09 購物車頁) has no why; the slide says that the log gives none",
    "no-picture: step 4 (2026-12-10 購物車頁) has no image; the slide says so",
  ]);
  const data = pageData(fs.readFileSync(path.join(root, result.file), "utf8"));
  assert.deepEqual([data.steps[2].why, data.steps[3].image, data.steps[3].state], ["", null, "default"]);
  assert.equal(data.labels.noReason, "紀錄裡沒有寫原因。");
  const { out } = run(["build", root, file]);
  assert.match(out, /^built: product-design\/stories\/2026-12-10-home\.html \(7 slides, \d+ bytes\)\nno-reason: step 3/);
});

test("an English story gets English labels, a light theme, and its accent when it can be seen", () => {
  const root = withHistory(project(LOG.replace("zh-Hant (繁體中文)", "en (English)")));
  const { file, story } = filledStory(root);
  Object.assign(story, { theme: "light", accent: "#1f5c4d", now: [], open: [] });
  fs.writeFileSync(file, JSON.stringify(story));
  const result = build(root, file);
  assert.equal(result.slides, 5);
  const html = fs.readFileSync(path.join(root, result.file), "utf8");
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<body data-theme="light">/);
  assert.match(html, /--md-sys-color-primary: #1f5c4d;/);
  const data = pageData(html);
  assert.deepEqual([data.labels.before, data.steps[0].modeLabel, data.steps[1].status, data.facts[1].value], ["Before", "Before the change", "Confirmed", "3"]);
  assert.deepEqual([data.film.records, data.film.closing, data.labels.play], ["decisions", "The ideas come from the team; uiux-director remembers every decision.", "Play the film"]);
});

test("a Simplified Chinese story gets Simplified labels, and a bare zh is read as Traditional", () => {
  const root = withHistory();
  const { file, story } = filledStory(root);
  story.language = "zh-Hans";
  fs.writeFileSync(file, JSON.stringify(story));
  const simplified = pageData(fs.readFileSync(path.join(root, build(root, file).file), "utf8"));
  assert.deepEqual([simplified.labels.why, simplified.steps[1].modeLabel, simplified.steps[1].status, simplified.facts[1].label], ["为什么改", "做画面", "已确认", "留下的画面"]);
  story.language = "zh";
  fs.writeFileSync(file, JSON.stringify(story));
  assert.equal(pageData(fs.readFileSync(path.join(root, build(root, file).file), "utf8")).labels.why, "為什麼改");
  story.language = "ja";
  fs.writeFileSync(file, JSON.stringify(story));
  assert.equal(pageData(fs.readFileSync(path.join(root, build(root, file).file), "utf8")).labels.why, "Why");
});

test("an accent too faint for the page is replaced by the neutral mark, and build says so", () => {
  const root = withHistory();
  const { file, story } = filledStory(root);
  Object.assign(story, { theme: "dark", accent: "#24484f" });
  fs.writeFileSync(file, JSON.stringify(story));
  const result = build(root, file);
  assert.match(result.notes[0], /^accent: #24484f has a contrast of 1\.\d\d on the page's background, under 3; the neutral mark is used$/);
  assert.match(fs.readFileSync(path.join(root, result.file), "utf8"), /--md-sys-color-primary: #7fd19b;/);
  assert.ok(contrast("#ffffff", "#000000") > 20.9 && contrast("#fff", "#000") > 20.9);
  assert.equal(contrast("#777777", "#777777"), 1);
});

test("a story with more steps than a talk holds is built, and reported as long", () => {
  const root = withHistory();
  const { file, story } = filledStory(root);
  while (story.steps.length <= LONG_STORY) story.steps.push({ ...story.steps[1] });
  fs.writeFileSync(file, JSON.stringify(story));
  assert.match(build(root, file).notes.at(-1), new RegExp(`^long: ${LONG_STORY + 1} steps`));
});

test("text in a story cannot break out of the page", () => {
  const root = withHistory();
  const { file, story } = filledStory(root);
  story.title = "A <b>&</b> B";
  story.steps[1].why = "</script><script>alert(1)</script>";
  fs.writeFileSync(file, JSON.stringify(story));
  const html = fs.readFileSync(path.join(root, build(root, file).file), "utf8");
  assert.match(html, /<title>購物車 · A &lt;b&gt;&amp;&lt;\/b&gt; B<\/title>/);
  assert.equal(html.match(/<\/script>/g).length, 2);
  assert.equal(pageData(html).steps[1].why, "</script><script>alert(1)</script>");
});

test("build refuses a story file it cannot show, naming every problem, and writes nothing", () => {
  const root = withHistory();
  const dir = path.join(root, "product-design");
  const { file, story } = filledStory(root);
  fs.writeFileSync(path.join(dir, "notes.png"), "not a png");
  const broken = {
    ...story,
    title: " ",
    theme: "sepia",
    accent: "teal",
    seconds: 90,
    speed: 3,
    now: ["ok", ""],
    steps: [
      { ...story.steps[0], date: "2026-13-40", headline: "" },
      { ...story.steps[1], image: "history/home/none.png" },
      { ...story.steps[1], image: "../../outside.png" },
      { ...story.steps[1], image: "notes.png" },
      { ...story.steps[1], image: null },
      { ...story.steps[1], said: "長".repeat(61), chapter: "很長很長很長很長很長很長很長很長的章", at: "9:30", convention: "yes" },
    ],
  };
  assert.deepEqual(validate(broken, dir), [
    "title is missing",
    'theme "sepia" is neither "dark" nor "light"',
    "accent teal is not a color written as #rgb or #rrggbb",
    "seconds is not a number from 2 to 30",
    "speed is not a number from 0.5 to 2",
    "now is not a list of sentences",
    "step 1: date is not written as YYYY-MM-DD",
    "step 1: headline is missing",
    "step 2: image history/home/none.png does not exist",
    "step 3: image ../../outside.png is outside product-design/",
    "step 4: image notes.png is not a PNG",
    "step 5: before is given without image",
    "step 6: said is longer than 60 characters; keep the person's own words to one short sentence",
    "step 6: said is given without saidBy, who said it",
    "step 6: chapter is longer than 16 characters",
    "step 6: at 9:30 is not a time of day written as HH:MM",
    "step 6: convention is neither true nor false",
  ]);
  assert.deepEqual(validate({ title: "t", steps: [] }, dir), ["steps holds no step"]);
  assert.deepEqual(validate([], dir), ["the story file does not hold one JSON object"]);
  fs.writeFileSync(file, JSON.stringify(broken));
  assert.throws(() => build(root, file), /title is missing\ntheme/);
  assert.equal(fs.existsSync(file.replace(/\.json$/, ".html")), false);
  fs.writeFileSync(file, "{ not json");
  assert.throws(() => build(root, file), /cannot be read as JSON/);
  assert.equal(run(["build", root]).code, 1);
});

test("the number of slides is the title, the decision timeline, the steps, and a closing slide when there is something to close with", () => {
  assert.equal(slideCount({ steps: [1, 2, 3] }), 5);
  assert.equal(slideCount({ steps: [1, 2, 3], now: [], open: ["a"] }), 6);
  assert.equal(slideCount({ steps: [1] }), 2);
});

test("the film rings where two pictures differ, a whole row from edge to edge, and nothing when everything changed", () => {
  const white = decodePng(picture(400, 300));
  assert.deepEqual([white.width, white.height, white.pixels.length, [...white.pixels.slice(0, 4)]], [400, 300, 400 * 300 * 4, [255, 255, 255, 255]]);
  const box = decodePng(picture(400, 300, (x, y) => (inBox(x, y, [100, 60, 40, 30]) ? [40, 40, 40] : [255, 255, 255])));
  assert.deepEqual(changedAreas(white, box), { boxes: [[96, 56, 48, 40]], everywhere: false });
  const row = decodePng(picture(400, 300, (x, y) => (inBox(x, y, [20, 200, 360, 20]) ? [200, 80, 40] : [255, 255, 255])));
  assert.deepEqual(changedAreas(white, row), { boxes: [[0, 200, 400, 24]], everywhere: false });
  const black = decodePng(picture(400, 300, () => [0, 0, 0]));
  assert.deepEqual(changedAreas(white, black), { boxes: [], everywhere: true });
  assert.deepEqual(changedAreas(white, white), { boxes: [], everywhere: false });
  assert.equal(changedAreas(white, decodePng(picture(200, 300))), null);
  assert.equal(decodePng(png(390, 844)), null);
  assert.equal(decodePng(Buffer.from("not a png")), null);
});

test("build rings the change between a step's two pictures, and says when it cannot", () => {
  const root = project();
  const keep = (options) => add(root, { commit: "0d8385b", screen: "購物車頁", folder: "home", ...options });
  keep({ feature: "結帳按鈕", mode: "baseline", date: "2026-12-04", image: image(picture(400, 300)), change: "改動前的樣子。" });
  keep({ feature: "結帳按鈕", mode: "build", date: "2026-12-04", image: image(picture(400, 300, (x, y) => (inBox(x, y, [100, 60, 40, 30]) ? [40, 40, 40] : [255, 255, 255]))), change: "多了一個按鈕。" });
  keep({ feature: "新版面", mode: "build", date: "2026-12-08", image: image(picture(400, 300, () => [0, 0, 0])), change: "整頁換成深色。" });
  keep({ feature: "直式", mode: "build", date: "2026-12-09", image: image(picture(300, 400)), change: "改成直式。", resized: true });
  const { file } = drafted(root);
  const result = build(root, file);
  assert.deepEqual(result.notes.filter((note) => note.startsWith("marks:")), [
    "marks: step 3 (2026-12-08 購物車頁): the two pictures differ almost everywhere, so no single area is ringed",
    "marks: step 4 (2026-12-09 購物車頁): the two pictures are not the same size, so no area is ringed; give focus by hand to ring one",
  ]);
  const data = pageData(fs.readFileSync(path.join(root, result.file), "utf8"));
  assert.deepEqual(data.steps.map((step) => [step.marks, step.everywhere, step.shape]), [
    [[], false, "wide"],
    [[[96, 56, 48, 40]], false, "wide"],
    [[], true, "wide"],
    [[], false, "tall"],
  ]);
  assert.deepEqual(data.sizes["history/home/2026-12-09-1.png"], { w: 300, h: 400 });
});

test("draft takes the product's own tokens, and build keeps their hue while making every pair readable", () => {
  const root = withHistory();
  fs.mkdirSync(path.join(root, "src", "styles"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "src", "styles", "tokens.css"),
    [
      ":root {",
      "  --md-ref-palette-primary40: #8b4a2b;",
      "  --md-sys-color-primary: var(--md-ref-palette-primary40);",
      "  --md-sys-color-on-primary: #ffffff;",
      "  --md-sys-color-background: #fff8f6;",
      "  --md-sys-color-on-background: #231a16;",
      "  --md-sys-color-outline: #b8a49c;",
      "  --md-sys-color-error: #ba1a1a;",
      '  --md-ref-typeface-brand: "Avenir Next", sans-serif;',
      "  --md-sys-shape-corner-large: 24px;",
      "  --md-sys-motion-easing-standard: cubic-bezier(0.2, 0, 0, 1);",
      "  --md-sys-motion-duration-medium2: 300ms;",
      "}",
      '[data-theme="dark"] {',
      "  --md-sys-color-primary: #ffb59a;",
      "  --md-sys-color-background: #1a110e;",
      "  --md-sys-color-on-background: #f1dfd9;",
      "}",
      "",
    ].join("\n"),
  );
  const found = readStyle(root);
  assert.equal(found.style.from, "src/styles/tokens.css");
  assert.equal(found.style.scheme, "light");
  assert.deepEqual([found.style.light.primary, found.style.light.background, found.style.dark.primary], ["#8b4a2b", "#fff8f6", "#ffb59a"]);
  assert.deepEqual([found.style.fonts.display, found.style.corner.large, found.style.motion.duration], ['"Avenir Next", sans-serif', 24, 300]);
  assert.equal(readStyle(project()), null);
  const { file, result } = drafted(root);
  assert.equal(result.style.from, "src/styles/tokens.css");
  const story = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(story.style.light.primary, "#8b4a2b");
  assert.equal(story.accent, undefined);
  const said = run(["draft", root, "--screen", "購物車頁", "--name", "styled"]).out;
  assert.match(said, /\nstyle: the product's tokens from src\/styles\/tokens\.css \(light and dark colors; primary #8b4a2b; typefaces Avenir Next; motion\), the light scheme first; check them against DESIGN_DIRECTION\.md › Material Design 3 Token Plan\n/);
  // The outline is too faint to be read as text: it is darkened toward on-background, and said so.
  const built = build(root, file);
  assert.equal(built.style, "src/styles/tokens.css");
  assert.match(built.notes.find((note) => note.startsWith("style: outline")), /^style: outline #b8a49c has a contrast of 2\.\d\d on background #fff8f6, under 4\.5; #[0-9a-f]{6} is used, moved toward #231a16$/);
  const html = fs.readFileSync(path.join(root, built.file), "utf8");
  assert.match(html, /<body data-theme="light">/);
  assert.match(html, /--md-sys-color-primary: #8b4a2b;/);
  assert.match(html, /--md-sys-color-primary-text: #[0-9a-f]{6};/);
  assert.match(html, /--md-sys-shape-large: 24px;/);
  assert.match(html, /--font-display: "Avenir Next", sans-serif, /);
  const outline = built.notes.find((note) => note.startsWith("style: outline")).match(/; (#[0-9a-f]{6}) is used/)[1];
  assert.ok(html.includes(`--md-sys-color-outline: ${outline};`));
  assert.ok(contrast(outline, "#fff8f6") >= 4.5);
});

// ---------- frames and video ----------

function builtPage() {
  const root = withHistory();
  const { file } = filledStory(root);
  return path.join(root, build(root, file).file);
}

test("the ffmpeg arguments read the frames from the pipe, and put the team's music under the whole film", () => {
  assert.deepEqual(filmArgs({ out: "film.mp4", length: 12 }), ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "png", "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "30", "-movflags", "+faststart", "film.mp4"]);
  const scored = filmArgs({ out: "film.mp4", music: "/music/theme.m4a", length: 40 });
  assert.deepEqual(scored.slice(11, 17), ["-stream_loop", "-1", "-t", "40.00", "-i", "/music/theme.m4a"]);
  assert.deepEqual(scored.slice(scored.indexOf("-map"), scored.indexOf("-map") + 4), ["-map", "0:v:0", "-map", "1:a:0"]);
  assert.equal(scored[scored.indexOf("-af") + 1], "afade=t=in:st=0:d=1.00,afade=t=out:st=37.50:d=2.50");
  assert.ok(scored.includes("-shortest") && scored.includes("aac"));
  // A short film fades its music over a quarter of its length.
  assert.equal(filmArgs({ out: "f.mp4", music: "m.mp3", length: 4 }).find((word) => word.startsWith("afade")), "afade=t=in:st=0:d=1.00,afade=t=out:st=3.00:d=1.00");
  const plain = filmArgs({ out: "film.mp4", codec: "mpeg4", length: 2 });
  assert.deepEqual(plain.slice(11, 15), ["-c:v", "mpeg4", "-q:v", "2"]);
  assert.equal(FPS, 30);
});

test("the browser and ffmpeg are looked for where they were named, then in the environment, then on the PATH", () => {
  const dir = temporary();
  const named = path.join(dir, "my-chrome");
  fs.writeFileSync(named, "");
  fs.writeFileSync(path.join(dir, "chromium"), "");
  fs.writeFileSync(path.join(dir, "ffmpeg"), "");
  const nowhere = { PATH: "" };
  assert.equal(findChrome({ chrome: named, env: nowhere }), named);
  assert.throws(() => findChrome({ chrome: path.join(dir, "missing"), env: nowhere }), /--chrome .* does not exist/);
  assert.equal(findChrome({ env: { PATH: "", CHROME_PATH: named }, platform: "linux", home: dir }), named);
  assert.equal(findChrome({ env: { PATH: dir }, platform: "linux", home: dir }), path.join(dir, "chromium"));
  assert.equal(findChrome({ env: nowhere, platform: "linux", home: dir }), null);
  assert.equal(findFfmpeg({ env: { PATH: dir } }), path.join(dir, "ffmpeg"));
  assert.equal(findFfmpeg({ env: { PATH: "", FFMPEG_PATH: named } }), named);
  assert.equal(findFfmpeg({ env: nowhere }), null);
  assert.throws(() => findFfmpeg({ ffmpeg: path.join(dir, "missing"), env: nowhere }), /--ffmpeg .* does not exist/);
});

const commands = (calls) => calls.filter((call) => call[0] !== "chrome" && call[0] !== "ffmpeg");

test("frames photographs every slide at rest through the browser's DevTools pipe, with a profile of its own", { skip: !posix }, async () => {
  const page = builtPage();
  const stand = tools();
  const result = await frames(page, { chrome: stand.chrome, env: { PATH: process.env.PATH } });
  assert.equal(result.outcome, "frames");
  assert.equal(result.folder, page.replace(/\.html$/, "-slides"));
  assert.deepEqual(result.files.map((file) => path.basename(file)), ["slide-01.png", "slide-02.png", "slide-03.png", "slide-04.png", "slide-05.png", "slide-06.png"]);
  assert.deepEqual(result.files.map((file) => fs.readFileSync(file, "utf8")), ["png 1", "png 2", "png 3", "png 4", "png 5", "png 6"]);
  const calls = stand.calls();
  const launched = calls.find((call) => call[0] === "chrome");
  assert.ok(BROWSER_FLAGS.every((flag) => launched.includes(flag)) && launched.includes("--remote-debugging-pipe"));
  const asked = commands(calls);
  assert.match(asked.find((call) => call[0] === "Page.navigate")[1], /^file:\/\/.*2026-12-10-home\.html#still-1$/);
  assert.deepEqual(asked.filter((call) => call[0] === "Runtime.evaluate").map((call) => call[1]), ["window.storyFilm.ready()", ...[1, 2, 3, 4, 5, 6].map((n) => `window.storyFilm.still(${n})`)]);
  assert.equal(asked.find((call) => call[0] === "Emulation.setDeviceMetricsOverride") !== undefined, true);
  assert.equal(asked.at(-1)[0], "Browser.close");
  const profile = launched.find((word) => word.startsWith("--user-data-dir=")).slice(16);
  assert.equal(fs.existsSync(profile), false);
});

test("video draws only the frames in which something moves, and films the page into an MP4 next to it", { skip: !posix }, async () => {
  const page = builtPage();
  const stand = tools();
  const result = await video(page, { chrome: stand.chrome, ffmpeg: stand.ffmpeg, env: { PATH: process.env.PATH } });
  assert.deepEqual(result, { outcome: "video", file: page.replace(/\.html$/, ".mp4"), steps: 3, length: 0.2, frames: 6, drawn: 2, codec: "libx264", music: null, bytes: 30 });
  // A frame in which nothing moves is the one before it again.
  assert.equal(fs.readFileSync(result.file, "utf8"), "png 1png 1png 1png 2png 2png 2");
  const calls = stand.calls();
  assert.match(commands(calls).find((call) => call[0] === "Page.navigate")[1], /#film$/);
  assert.deepEqual(commands(calls).filter((call) => call[0] === "Runtime.evaluate").map((call) => call[1]), ["window.storyFilm.ready()", "window.storyFilm.plan(30)", "window.storyFilm.seek(0.0000)", "window.storyFilm.seek(0.1000)"]);
  const encode = calls.filter((call) => call[0] === "ffmpeg").at(-1);
  assert.deepEqual(encode.slice(1, 12), ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "png", "-i", "-"]);
  assert.equal(fs.existsSync(path.dirname(encode.at(-1))), false, "the film is made in a folder of its own, removed afterwards");
  assert.deepEqual(reportFilm(result), { code: 0, text: `video: ${result.file} (3 steps, 0.2 seconds, 6 frames of which 2 drawn, 30 bytes)\nmusic: none; give --music <file> with a track the team may use to play one under the film` });
});

test("the music plays under the film, the speed is the page's, and a track that is not there is refused", { skip: !posix }, async () => {
  const page = builtPage();
  const stand = tools();
  const track = path.join(temporary(), "theme.m4a");
  fs.writeFileSync(track, "music");
  const out = path.join(temporary(), "talk", "home.mp4");
  const { code, out: text } = await run(["video", page, "--chrome", stand.chrome, "--ffmpeg", stand.ffmpeg, "--out", out, "--speed", "0.8", "--music", track]);
  assert.equal(code, 0);
  assert.equal(text, `video: ${out} (3 steps, 0.2 seconds, 6 frames of which 2 drawn, 30 bytes)\nmusic: ${track}, under the whole film`);
  const calls = stand.calls();
  assert.ok(commands(calls).some((call) => call[1] === "window.storyFilm.setSpeed(0.8)"));
  const encode = calls.filter((call) => call[0] === "ffmpeg").at(-1);
  assert.deepEqual(encode.slice(12, 18), ["-stream_loop", "-1", "-t", "0.20", "-i", track]);
  await assert.rejects(video(page, { music: path.join(temporary(), "missing.mp3") }), /--music .*missing\.mp3 is not a file/);
  await assert.rejects(video(page, { speed: 3 }), /--speed is not a number from 0\.5 to 2/);
  assert.equal((await run(["video", page, "--music", "nowhere.mp3"])).code, 1);
});

test("an ffmpeg without H.264 films in MPEG-4 and says so, and one with neither encoder makes nothing", { skip: !posix }, async () => {
  const page = builtPage();
  const env = { PATH: process.env.PATH };
  const old = tools({ encoders: " V....D mpeg4  MPEG-4 part 2" });
  const result = await video(page, { chrome: old.chrome, ffmpeg: old.ffmpeg, env });
  assert.equal(result.codec, "mpeg4");
  assert.match(reportFilm(result).text, /\nmpeg4: this ffmpeg has no H\.264 encoder, so the film is MPEG-4, which some players do not open$/);
  assert.ok(old.calls().filter((call) => call[0] === "ffmpeg").at(-1).includes("mpeg4"));
  const none = tools({ encoders: " A....D aac  AAC" });
  assert.deepEqual(await video(page, { chrome: none.chrome, ffmpeg: none.ffmpeg, env }), { outcome: "ffmpeg-failed", detail: "this ffmpeg has neither the libx264 nor the mpeg4 encoder" });
  assert.equal(none.calls().filter((call) => call[0] === "chrome").length, 0, "the browser is not started for an ffmpeg that cannot film");
});

test("without ffmpeg or a browser nothing is made, the answer says what to do, and the exit code is 2", { skip: !posix }, async () => {
  const page = builtPage();
  const stand = tools();
  const bare = { PATH: "" };
  assert.deepEqual(await video(page, { chrome: stand.chrome, env: bare }), { outcome: "no-ffmpeg" });
  assert.equal(stand.calls().length, 0);
  const env = process.env;
  const saved = { PATH: env.PATH, FFMPEG_PATH: env.FFMPEG_PATH };
  try {
    env.PATH = "";
    delete env.FFMPEG_PATH;
    const { code, out } = await run(["video", page, "--chrome", stand.chrome]);
    assert.equal(code, 2);
    assert.match(out, /^no-ffmpeg: ffmpeg was not found, so no video was made\. The page is ready to present from.*ask before installing ffmpeg\.$/);
  } finally {
    env.PATH = saved.PATH;
    if (saved.FFMPEG_PATH !== undefined) env.FFMPEG_PATH = saved.FFMPEG_PATH;
  }
  assert.equal(fs.existsSync(page.replace(/\.html$/, ".mp4")), false);
  // No browser: nothing is photographed, and ffmpeg is never started.
  const none = () => null;
  assert.deepEqual(await frames(page, { find: none }), { outcome: "no-chrome" });
  assert.deepEqual(await video(page, { ffmpeg: stand.ffmpeg, env: { PATH: process.env.PATH }, find: none }), { outcome: "no-chrome" });
  assert.equal(stand.calls().length, 0);
  const told = reportFilm({ outcome: "no-chrome" });
  assert.equal(told.code, 2);
  assert.match(told.text, /^no-chrome: no Chrome, Chromium, Edge, or Brave was found.*install nothing without asking\.$/);
});

test("a browser or an ffmpeg that fails is reported with what it said, and no half-made video stays", { skip: !posix }, async () => {
  const page = builtPage();
  const env = { PATH: process.env.PATH };
  const broken = tools({ fail: "ready" });
  const failed = await frames(page, { chrome: broken.chrome, env });
  assert.deepEqual([failed.outcome, failed.slide, failed.detail], ["chrome-failed", 1, "the page did not load"]);
  assert.deepEqual(reportFilm(failed), { code: 2, text: "chrome-failed: slide 1: the page did not load" });
  const crashing = tools({ fail: "shoot", failAt: 2 });
  const crashed = await video(page, { chrome: crashing.chrome, ffmpeg: crashing.ffmpeg, env });
  assert.equal(crashed.outcome, "chrome-failed");
  assert.match(crashed.detail, /^the browser stopped \(exit code 1\)/);
  assert.equal(fs.existsSync(page.replace(/\.html$/, ".mp4")), false);
  const badEncoder = tools({ fail: "ffmpeg" });
  const result = await video(page, { chrome: badEncoder.chrome, ffmpeg: badEncoder.ffmpeg, env });
  assert.deepEqual([result.outcome, result.detail], ["ffmpeg-failed", "Disk full"]);
  assert.equal(fs.existsSync(page.replace(/\.html$/, ".mp4")), false);
  assert.equal((await run(["video", page, "--chrome", badEncoder.chrome, "--ffmpeg", badEncoder.ffmpeg])).code, 2);
});

test("frames leaves every picture or none, and no picture of an earlier, longer story", { skip: !posix }, async () => {
  const page = builtPage();
  const folder = page.replace(/\.html$/, "-slides");
  const env = { PATH: process.env.PATH };
  const late = tools({ fail: "shoot", failAt: 3 });
  const failed = await frames(page, { chrome: late.chrome, env });
  assert.deepEqual([failed.outcome, failed.slide], ["chrome-failed", 3]);
  assert.equal(fs.existsSync(folder), false);
  // An earlier run of a longer story left its pictures, next to a file of the person's own.
  fs.mkdirSync(folder);
  for (const name of ["slide-01.png", "slide-07.png", "slide-08.png", "notes.txt"]) fs.writeFileSync(path.join(folder, name), "old");
  assert.equal((await frames(page, { chrome: tools({ fail: "shoot", failAt: 3 }).chrome, env })).outcome, "chrome-failed");
  assert.deepEqual(fs.readdirSync(folder).sort(), ["notes.txt", "slide-01.png", "slide-07.png", "slide-08.png"]);
  assert.equal(fs.readFileSync(path.join(folder, "slide-01.png"), "utf8"), "old");
  const result = await frames(page, { chrome: tools().chrome, env });
  assert.equal(result.outcome, "frames");
  assert.deepEqual(fs.readdirSync(folder).sort(), ["notes.txt", "slide-01.png", "slide-02.png", "slide-03.png", "slide-04.png", "slide-05.png", "slide-06.png"]);
  assert.equal(fs.readFileSync(result.files[0], "utf8"), "png 1");
});

test("a film that fails halfway leaves the earlier film in place, and an ffmpeg that does not run is found before the browser starts", { skip: !posix }, async () => {
  const page = builtPage();
  const target = page.replace(/\.html$/, ".mp4");
  const env = { PATH: process.env.PATH };
  fs.writeFileSync(target, "the earlier film");
  const late = tools({ fail: "ffmpeg" });
  const failed = await video(page, { chrome: late.chrome, ffmpeg: late.ffmpeg, env });
  assert.deepEqual([failed.outcome, failed.detail], ["ffmpeg-failed", "Disk full"]);
  assert.equal(fs.readFileSync(target, "utf8"), "the earlier film");
  assert.deepEqual(fs.readdirSync(path.dirname(target)).filter((name) => !/\.(json|html)$/.test(name)), [path.basename(target)]);
  const broken = tools({ fail: "ffmpeg-broken" });
  const early = await video(page, { chrome: broken.chrome, ffmpeg: broken.ffmpeg, env });
  assert.deepEqual([early.outcome, early.detail], ["ffmpeg-failed", "cannot execute"]);
  assert.deepEqual(broken.calls().map((call) => call[0]), ["ffmpeg"], "only the question about its encoders was asked");
  assert.equal(fs.readFileSync(target, "utf8"), "the earlier film");
  // A whole film takes the place of the earlier one.
  const good = tools();
  assert.equal((await video(page, { chrome: good.chrome, ffmpeg: good.ffmpeg, env })).outcome, "video");
  assert.equal(fs.readFileSync(target, "utf8"), "png 1png 1png 1png 2png 2png 2");
});

test("frames and video refuse a page that story.mjs did not build, or built before it could film", async () => {
  const dir = temporary();
  const other = path.join(dir, "page.html");
  fs.writeFileSync(other, "<html></html>");
  await assert.rejects(frames(other), /is not a page that story\.mjs built/);
  await assert.rejects(frames(path.join(dir, "missing.html")), /does not exist/);
  const earlier = path.join(dir, "earlier.html");
  fs.writeFileSync(earlier, '<meta name="uiux-director-story" content="slides=5;seconds=6">');
  await assert.rejects(video(earlier), /was built by an earlier story\.mjs, which could not film: build it again from its story file/);
  assert.equal((await run(["frames"])).code, 1);
  assert.equal((await run(["film", other])).code, 1);
  assert.equal((await run(["video", other, "--seconds", "2"])).code, 1);
  assert.equal((await run(["video", other, "--speed", "2"])).code, 1);
});

// ---------- Command line ----------

test("the command line drafts and builds, and answers in JSON when asked", () => {
  const root = withHistory();
  const text = spawnSync(process.execPath, [SCRIPT, "draft", root, "--screen", "購物車頁", "--name", "home"], { encoding: "utf8" });
  assert.equal(text.status, 0);
  const lines = text.stdout.trim().split("\n");
  assert.match(lines[0], /^drafted: product-design\/stories\/\d{4}-\d{2}-\d{2}-home\.json \(3 steps\)$/);
  assert.equal(lines[2], "2. 2026-12-04  build  購物車頁 [default]  右上角多了「說明」。  history/home/2026-12-04-2.png  (before: history/home/2026-12-04-1.png)");
  assert.match(text.stdout, /\n2026-12-04:\n- \[DECISION_LOG\.md\] build｜購物車頁右上角加上「說明」/);
  assert.match(text.stdout, /\n2026-12-09: no entry\n/);
  assert.match(lines.at(-1), /^next: fill title, subtitle, why, decidedBy, status, now, and open/);
  const file = path.join(root, lines[0].match(/^drafted: (\S+)/)[1]);
  const built = spawnSync(process.execPath, [SCRIPT, "build", root, file, "--json"], { encoding: "utf8" });
  assert.equal(built.status, 0);
  assert.equal(JSON.parse(built.stdout).slides, 5);
  // The path draft printed starts at the project root, and build finds it from any folder.
  const fromRoot = spawnSync(process.execPath, [SCRIPT, "build", root, lines[0].match(/^drafted: (\S+)/)[1]], { encoding: "utf8", cwd: os.tmpdir() });
  assert.equal(fromRoot.status, 0);
  assert.match(fromRoot.stdout, /^built: product-design\/stories\/\d{4}-\d{2}-\d{2}-home\.html \(5 slides, /);
  const bad = spawnSync(process.execPath, [SCRIPT, "build", root, path.join(root, "missing.json")], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /missing\.json does not exist, in the current folder or in /);
  fs.writeFileSync(stories(root, "broken.json"), "{");
  assert.match(spawnSync(process.execPath, [SCRIPT, "build", root, stories(root, "broken.json")], { encoding: "utf8" }).stderr, /cannot be read as JSON/);
  // A story and its page live in product-design/stories/, and nowhere else.
  const elsewhere = path.join(root, "product-design", "copy.json");
  fs.copyFileSync(file, elsewhere);
  const refused = spawnSync(process.execPath, [SCRIPT, "build", root, elsewhere], { encoding: "utf8" });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /copy\.json is not in product-design\/stories\/: a story and its page are kept there/);
  assert.equal(fs.existsSync(path.join(root, "product-design", "copy.html")), false);
  // Nothing to tell from is an answer, not an error.
  const empty = spawnSync(process.execPath, [SCRIPT, "draft", project(), "--screen", "購物車頁"], { encoding: "utf8" });
  assert.equal(empty.status, 0);
  assert.match(empty.stdout, /^no screen history yet: /);
});

test("entries are read in the order they were made: the yearly files first, and a log written newest first from its end", () => {
  const root = project(["# Decision Log", "", "## Entries", "", "- 2026-12-08：（build）購物車頁的標題改成「我的購物車」。", "- 2026-12-08：（build）購物車頁的免運差額移到最上面。", "- 2026-12-04：（build）購物車頁的商品名稱放大。", ""].join("\n"));
  fs.mkdirSync(path.join(root, "product-design", "log"));
  fs.writeFileSync(path.join(root, "product-design", "log", "2026.md"), "# 2026\n\n## Entries\n\n- 2026-12-04：（build）做好購物車頁。\n");
  assert.deepEqual(
    readEntries(path.join(root, "product-design")).map((entry) => [entry.date, entry.source, entry.text.replace(/^.*）/, "").slice(0, 8)]),
    [
      ["2026-12-04", "log/2026.md", "做好購物車頁。"],
      ["2026-12-04", "DECISION_LOG.md", "購物車頁的商品名"],
      ["2026-12-08", "DECISION_LOG.md", "購物車頁的免運差"],
      ["2026-12-08", "DECISION_LOG.md", "購物車頁的標題改"],
    ],
  );
  // The steps of one day follow that order too.
  drafted(root, { screen: "購物車頁", log: true });
  assert.deepEqual(readStory(root, "2026-12-10-story.json").steps.map((step) => step.date), ["2026-12-04", "2026-12-04", "2026-12-08", "2026-12-08"]);
});

test("a project that keeps no screen history is not told to offer rebuilding", () => {
  const root = withHistory(project(OLDER));
  fs.appendFileSync(path.join(root, "product-design", "DECISION_LOG.md"), "\nScreen history: declined\n");
  assert.equal(drafted(root).result.declined, true);
  const said = run(["draft", root, "--screen", "購物車頁", "--name", "again"]).out;
  assert.match(said, /^pictures start on 2026-12-04: the 1 step before it is told from the log, and the reply offers no rebuilding, because this project keeps no screen history \(story\.md › Without Snapshots\)$/m);
  const none = run(["draft", root, "--screen", "優惠券面板"]);
  assert.equal(none.code, 0);
  assert.match(none.out, /Nothing was written: this project keeps no screen history, so rebuilding is not offered; ask whether to tell it from the log alone \(story\.md › Without Snapshots\)/);
  assert.equal(drafted(withHistory(project(OLDER))).result.declined, false);
});
