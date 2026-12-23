// Tests for story-slides.mjs: gathering the snapshots and log entries of a screen or a feature into a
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
import { add } from "./screen-history.mjs";
import { FADE, LONG_STORY, SECONDS, build, contrast, draft, ffmpegArgs, findChrome, findFfmpeg, frames, main, readEntries, reportFilm, slideCount, validate, video, videoLength } from "./story-slides.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "story-slides.mjs");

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
  "| 2026-12-04 | build | 購物車首頁右上角加上「說明」：`EXPERIENCE_MAP.md` › Screens And States。 | 年長顧客分不清紅色是特價還是缺貨。 | PM in the conversation |",
  "| 2026-12-04 | build | 新增商品面板加上搜尋。 | PM 要求。 | PM in the conversation |",
  "| 2026-12-08 | build | 降價提醒面板的標題改成「我的提醒」。 | PM 指定。 | PM in the conversation |",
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

// Three snapshots of the home screen and one of a sheet, as screen-history.mjs keeps them.
function withHistory(root = project()) {
  const keep = (options) => add(root, { commit: "0d8385b", ...options });
  keep({ screen: "購物車首頁", feature: "購物車清單", mode: "baseline", folder: "home", date: "2026-12-04", image: image(png(390, 844, 1)), change: "改動前的樣子。" });
  keep({ screen: "購物車首頁", feature: "特價顏色說明", mode: "build", date: "2026-12-04", image: image(png(390, 844, 2)), change: "右上角多了「說明」。" });
  keep({ screen: "降價提醒面板", state: "沒有提醒", feature: "降價提醒", mode: "build", folder: "alerts", date: "2026-12-08", image: image(png(390, 844, 3)), change: "空狀態只剩一句話。" });
  keep({ screen: "購物車首頁", feature: "降價提醒", mode: "build", date: "2026-12-09", image: image(png(390, 844, 4)), change: "右上角多了「提醒」。" });
  return root;
}

const stories = (root, ...parts) => path.join(root, "product-design", "stories", ...parts);
const readStory = (root, name) => JSON.parse(fs.readFileSync(stories(root, name), "utf8"));

function drafted(root, options = { screen: "購物車首頁" }) {
  const result = draft(root, { date: "2026-12-10", ...options });
  return { result, file: path.join(root, result.file) };
}

function run(argv) {
  const out = [];
  const code = main(argv, { write: (text) => out.push(text) });
  return { code, out: out.join("\n") };
}

// A stand-in for the browser: writes a PNG where --screenshot says. And one for ffmpeg: answers
// the filter question and writes the file its last argument names.
function tools({ filters = " ... xfade            VV->V      Cross fade", fail = "", failAt = 1 } = {}) {
  const dir = temporary("story-tools-");
  const script = (name, body) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, `#!/usr/bin/env node\n${body}\n`, { mode: 0o755 });
    return file;
  };
  const calls = path.join(dir, "calls.jsonl");
  const note = `require("fs").appendFileSync(${JSON.stringify(calls)}, JSON.stringify(process.argv.slice(2)) + "\\n");`;
  return {
    chrome: script("chrome", `${note}\nconst shot = process.argv.find((word) => word.startsWith("--screenshot="));\nif (${JSON.stringify(fail)} === "chrome" && Number(process.argv[process.argv.length - 1].split("#still-")[1]) >= ${failAt}) process.exit(1);\nrequire("fs").writeFileSync(shot.slice(13), "png");`),
    ffmpeg: script("ffmpeg", `${note}\nif (${JSON.stringify(fail)} === "ffmpeg-broken") { console.error("cannot execute"); process.exit(126); }\nif (process.argv.includes("-filters")) { console.log(${JSON.stringify(filters)}); process.exit(0); }\nif (${JSON.stringify(fail)} === "ffmpeg") { console.error("Unknown encoder"); process.exit(1); }\nif (${JSON.stringify(fail)} === "ffmpeg-late") { require("fs").writeFileSync(process.argv[process.argv.length - 1], "half"); console.error("Disk full"); process.exit(1); }\nrequire("fs").writeFileSync(process.argv[process.argv.length - 1], "mp4");`),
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
  assert.equal(story.title, "購物車首頁");
  assert.equal(story.language, "zh-Hant");
  assert.equal(story.seconds, SECONDS);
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
  const { result } = drafted(root, { feature: "降價提醒" });
  assert.equal(result.file, "product-design/stories/2026-12-10-alerts.json");
  const story = readStory(root, "2026-12-10-alerts.json");
  assert.equal(story.title, "降價提醒");
  assert.deepEqual(
    story.steps.map((step) => [step.screen, step.state, step.before]),
    [
      ["降價提醒面板", "沒有提醒", null],
      ["購物車首頁", "default", "history/home/2026-12-04-2.png"],
    ],
  );
});

test("a draft comes with the log entries of its dates, the ones that name the screen first", () => {
  const root = withHistory();
  fs.mkdirSync(path.join(root, "product-design", "log"));
  fs.writeFileSync(path.join(root, "product-design", "log", "2026.md"), "# 2026\n\n## Entries\n\n- 2026-12-09：（build）購物車首頁補上「提醒」，照慣例 LAY-1 往左加。\n");
  const { result } = drafted(root);
  assert.deepEqual(
    result.log.map((day) => [day.date, day.named, day.entries.map((entry) => entry.source)]),
    [
      ["2026-12-04", true, ["DECISION_LOG.md"]],
      ["2026-12-09", true, ["log/2026.md"]],
    ],
  );
  assert.match(result.log[0].entries[0].text, /^build｜購物車首頁右上角加上「說明」.*｜年長顧客分不清紅色是特價還是缺貨。｜PM in the conversation$/);
  assert.match(result.log[1].entries[0].text, /照慣例 LAY-1 往左加。$/);
});

test("a date whose entries do not name the screen gives every entry of that date, and says so", () => {
  const root = withHistory();
  const { result } = drafted(root, { screen: "降價提醒面板" });
  assert.deepEqual(result.log.map((day) => [day.date, day.named, day.entries.length]), [["2026-12-08", true, 1]]);
  const other = withHistory(project(LOG.replace("降價提醒面板的標題", "面板的標題")));
  const second = drafted(other, { screen: "降價提醒面板" }).result;
  assert.deepEqual(second.log.map((day) => [day.named, day.entries.length]), [[false, 1]]);
  assert.match(run(["draft", withHistory(project(LOG.replace("降價提醒面板的標題", "面板的標題"))), "--screen", "降價提醒面板"]).out, /no entry names the screen or the feature/);
});

test("the state narrows a screen's story, the name sets the file, and a second draft of a day gets its own file", () => {
  const root = withHistory();
  assert.equal(draft(root, { screen: "降價提醒面板", state: "沒有提醒", name: "empty-alerts", date: "2026-12-10" }).file, "product-design/stories/2026-12-10-empty-alerts.json");
  assert.equal(draft(root, { screen: "降價提醒面板", state: "新增表單" }).outcome, "no-match");
  assert.equal(drafted(root).result.file, "product-design/stories/2026-12-10-home.json");
  assert.equal(drafted(root).result.file, "product-design/stories/2026-12-10-home-2.json");
});

test("without a history, or without a matching snapshot, nothing is written", () => {
  const root = project();
  assert.deepEqual(draft(root, { screen: "購物車首頁" }), { outcome: "no-history", subject: "購物車首頁", entries: 1, first: "2026-12-04", last: "2026-12-04", keptSince: null, declined: false });
  assert.equal(fs.existsSync(stories(root)), false);
  const kept = withHistory();
  assert.deepEqual(draft(kept, { feature: "沒有這個功能" }), { outcome: "no-match", subject: "沒有這個功能", entries: 0, first: null, last: null, keptSince: "2026-12-04", declined: false });
  assert.equal(fs.existsSync(stories(kept)), false);
  const said = run(["draft", root, "--screen", "購物車首頁"]).out;
  assert.match(said, /^no screen history yet: this project keeps no snapshot\. 1 log entry names 購物車首頁 \(2026-12-04\)\. Nothing was written: ask which way to go/);
  assert.match(said, /draft again with --log/);
  assert.match(run(["draft", kept, "--feature", "沒有這個功能"]).out, /^no snapshot matches 沒有這個功能: the project keeps snapshots of other screens since 2026-12-04, and no log entry names 沒有這個功能 either/);
  assert.match(run(["draft", kept, "--feature", "沒有這個功能", "--log"]).out, /nothing was written$/);
  assert.equal(fs.existsSync(stories(kept)), false);
});

const OLDER = LOG.replace("| 2026-12-04 | build | 購物車首頁右上角", "| 2026-11-21 | feature-change | 購物車首頁新增「編輯」，可以移除商品。 | PM 要求。 | PM in the conversation |\n| 2026-12-04 | build | 購物車首頁右上角");

test("a log entry that names the subject on a date without a snapshot becomes a step without a picture", () => {
  const root = withHistory(project(OLDER));
  fs.mkdirSync(path.join(root, "product-design", "log"));
  fs.writeFileSync(path.join(root, "product-design", "log", "2025.md"), "# 2025\n\n## Entries\n\n- 2025-10-02：（build）做好購物車首頁：今日優惠放最上面。\n- 2025-10-02：新增商品面板列為 planned。\n");
  const { result } = drafted(root);
  const story = readStory(root, "2026-12-10-home.json");
  assert.deepEqual(
    story.steps.map((step) => [step.date, step.mode, step.screen, step.image, step.headline === "" ? "" : "set"]),
    [
      ["2025-10-02", "build", "購物車首頁", "", ""],
      ["2026-11-21", "feature-change", "購物車首頁", "", ""],
      ["2026-12-04", "baseline", "購物車首頁", "history/home/2026-12-04-1.png", "set"],
      ["2026-12-04", "build", "購物車首頁", "history/home/2026-12-04-2.png", "set"],
      ["2026-12-09", "build", "購物車首頁", "history/home/2026-12-09-1.png", "set"],
    ],
  );
  assert.deepEqual([result.pictured, result.fromLog, result.since, result.older], [3, 2, "2026-12-04", 2]);
  assert.deepEqual(result.log.map((day) => [day.date, day.entries.length]), [["2025-10-02", 1], ["2026-11-21", 1], ["2026-12-04", 1], ["2026-12-09", 0]]);
  const said = run(["draft", root, "--screen", "購物車首頁"]).out;
  assert.match(said, /\(5 steps: 3 with a picture, 2 from the log alone\)/);
  assert.match(said, /^1\. 2025-10-02  build  購物車首頁  no picture; from the entry "（build）做好購物車首頁：今日優惠放最上面。": /m);
  assert.deepEqual(result.entries.map((entry) => entry && entry.source), ["log/2025.md", "DECISION_LOG.md", null, null, null]);
  assert.match(said, /^pictures start on 2026-12-04: the 2 steps before it are told from the log, and the reply offers to rebuild those screens from git/m);
  assert.match(said, /and the headline of each step without a picture,/);
  // A step without its headline cannot be built, and the page says so once it has one.
  assert.throws(() => build(root, stories(root, "2026-12-10-home.json")), /step 1: headline is missing\nstep 2: headline is missing/);
});

test("a baseline in the middle of the story is marked, because the next step of its state shows it as the picture before", () => {
  const root = project(null);
  const keep = (options) => add(root, { commit: "0d8385b", screen: "購物車首頁", feature: "新增商品", date: "2026-12-08", ...options });
  keep({ mode: "baseline", folder: "home", image: image(png(390, 844, 1)), change: "改動前的樣子。" });
  keep({ mode: "baseline", state: "沒有購物車", image: image(png(390, 844, 2)), change: "改動前的樣子。" });
  keep({ mode: "build", image: image(png(390, 844, 3)), change: "按鈕固定在最下面。" });
  keep({ mode: "build", state: "沒有購物車", image: image(png(390, 844, 4)), change: "按鈕也移到最下面。" });
  const lines = run(["draft", root, "--screen", "購物車首頁"]).out.split("\n");
  assert.ok(!lines[1].includes("(baseline:"), "the baseline that opens the story stays");
  assert.match(lines[2], /^2\. 2026-12-08  baseline  購物車首頁 \[沒有購物車\].*\(baseline: step 4 shows this picture as its picture before, so leave this step out\)$/);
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
  "| 2026-12-04 | build | 購物車首頁的商品名稱放大。 | PM 要求。 | PM |",
  "| 2026-12-08 | build | 購物車首頁的今日優惠移到最上面。 | 年長顧客先看這個數字。 | PM |",
  "| 2026-12-08 | build | 購物車首頁的「新增商品」按鈕固定在最下面。 | 清單長了以後找不到。 | PM |",
  "| 2026-12-08 | build | 購物車首頁的標題改成「我的購物車」。 | PM 指定。 | PM |",
  "",
].join("\n");

function busyDay() {
  const root = project(BUSY_DAY);
  const keep = (options) => add(root, { commit: "0d8385b", screen: "購物車首頁", feature: "新增商品", date: "2026-12-08", ...options });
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
  const from = ["商品名稱放大", "今日優惠", null, null, "標題改成"];
  assert.deepEqual(result.entries.map((entry, at) => (entry === null ? null : entry.text.includes(from[at]))), [true, true, null, null, true]);
  assert.deepEqual([result.pictured, result.fromLog, result.since, result.older], [2, 3, "2026-12-08", 1]);
});

test("a day with no more entries than photographed features has every entry told by its pictures", () => {
  const root = project(BUSY_DAY.split("\n").filter((line) => !line.includes("今日優惠") && !line.includes("標題改成")).join("\n").replace("「新增商品」按鈕", "按鈕"));
  const keep = (options) => add(root, { commit: "0d8385b", screen: "購物車首頁", feature: "新增商品", date: "2026-12-08", ...options });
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
  const said = run(["draft", root, "--screen", "購物車首頁", "--name", "again"]).out.split("\n");
  assert.ok(!said[1].includes("(rebuilt:"), "no step of 2026-12-04 lacks a picture");
  assert.match(said[5], /^5\. 2026-12-08  rebuilt  .*\(rebuilt: when a step of this date without a picture tells the change this picture shows, give that step this picture and leave this one out\)$/);
  // A rebuilt picture without a reason shows a state: the page does not say that a reason is missing.
  const story = JSON.parse(fs.readFileSync(file, "utf8"));
  story.steps[1].headline = "今日優惠移到最上面";
  story.steps[1].why = "年長顧客先看這個數字。";
  story.steps[3].why = "清單長了以後找不到。";
  story.steps[4].why = "PM 指定。";
  fs.writeFileSync(file, JSON.stringify(story));
  const built = build(root, file);
  assert.deepEqual(built.notes, ["no-picture: step 2 (2026-12-08 購物車首頁) has no image; the slide says so"]);
  assert.deepEqual(pageData(fs.readFileSync(path.join(root, built.file), "utf8")).steps.map((step) => step.start), [true, false, true, false, false]);
});

test("a feature's story takes a log-only step only from an entry that names the feature, and a state's only from one that names the state", () => {
  const root = withHistory(project(OLDER.replace("| 2026-12-08 | build |", "| 2026-12-05 | feature-change | 降價提醒列為 planned，入口放在購物車首頁右上。 | PM 決定。 | PM |\n| 2026-12-08 | build |")));
  const story = (options, name) => (drafted(root, options), readStory(root, name));
  assert.deepEqual(
    story({ feature: "降價提醒" }, "2026-12-10-alerts.json").steps.map((step) => [step.date, step.screen, step.image === "" ? "log" : "picture"]),
    [
      ["2026-12-05", "購物車首頁", "log"],
      ["2026-12-08", "降價提醒面板", "picture"],
      ["2026-12-09", "購物車首頁", "picture"],
    ],
  );
  assert.deepEqual(story({ screen: "降價提醒面板", state: "沒有提醒", name: "empty" }, "2026-12-10-empty.json").steps.map((step) => step.date), ["2026-12-08"]);
});

test("--log tells a subject without any snapshot from the log alone", () => {
  const root = project(OLDER);
  const result = draft(root, { screen: "購物車首頁", log: true, date: "2026-12-10" });
  assert.deepEqual([result.outcome, result.pictured, result.fromLog, result.since, result.older], ["drafted", 0, 2, null, 0]);
  const story = JSON.parse(fs.readFileSync(path.join(root, result.file), "utf8"));
  assert.deepEqual(story.steps.map((step) => [step.date, step.image, step.before]), [["2026-11-21", "", null], ["2026-12-04", "", null]]);
  assert.match(result.file, /stories\/2026-12-10-story\.json$/);
  const said = run(["draft", root, "--screen", "購物車首頁", "--log", "--name", "home"]).out;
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
  assert.throws(() => draft(root, { screen: "購物車首頁", name: "Home Page" }), /lowercase letters, digits, and hyphens/);
  assert.throws(() => draft(temporary(), { screen: "購物車首頁" }), /does not exist/);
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
  story.steps[1].why = "年長顧客分不清紅色是特價還是缺貨。";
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
  assert.equal(result.slides, 5);
  const html = fs.readFileSync(path.join(root, result.file), "utf8");
  assert.equal(result.bytes, Buffer.byteLength(html));
  assert.match(html, /<html lang="zh-Hant">/);
  assert.match(html, /<title>購物車 · 購物車首頁<\/title>/);
  assert.match(html, /<meta name="uiux-director-story" content="slides=5;seconds=6">/);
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
    { value: "3 步", label: "一步一頁" },
  ]);
  assert.equal(data.labels.why, "為什麼改");
});

test("build says which steps have no reason or no picture, and the page says so too", () => {
  const root = withHistory();
  const { file, story } = filledStory(root);
  story.steps.push({ date: "2026-12-10", mode: "build", screen: "購物車首頁", headline: "標題改成「我的購物車」", why: "PM 指定。" });
  fs.writeFileSync(file, JSON.stringify(story));
  const result = build(root, file);
  assert.deepEqual(result.notes, [
    "no-reason: step 3 (2026-12-09 購物車首頁) has no why; the slide says that the log gives none",
    "no-picture: step 4 (2026-12-10 購物車首頁) has no image; the slide says so",
  ]);
  const data = pageData(fs.readFileSync(path.join(root, result.file), "utf8"));
  assert.deepEqual([data.steps[2].why, data.steps[3].image, data.steps[3].state], ["", null, "default"]);
  assert.equal(data.labels.noReason, "紀錄裡沒有寫原因。");
  const { out } = run(["build", root, file]);
  assert.match(out, /^built: product-design\/stories\/2026-12-10-home\.html \(6 slides, \d+ bytes\)\nno-reason: step 3/);
});

test("an English story gets English labels, a light theme, and its accent when it can be seen", () => {
  const root = withHistory(project(LOG.replace("zh-Hant (繁體中文)", "en (English)")));
  const { file, story } = filledStory(root);
  Object.assign(story, { theme: "light", accent: "#1f5c4d", now: [], open: [] });
  fs.writeFileSync(file, JSON.stringify(story));
  const result = build(root, file);
  assert.equal(result.slides, 4);
  const html = fs.readFileSync(path.join(root, result.file), "utf8");
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<body data-theme="light">/);
  assert.match(html, /--md-sys-color-primary: #1f5c4d;/);
  const data = pageData(html);
  assert.deepEqual([data.labels.before, data.steps[0].modeLabel, data.steps[1].status, data.facts[1].value], ["Before", "Before the change", "Confirmed", "3"]);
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
  story.accent = "#24484f";
  fs.writeFileSync(file, JSON.stringify(story));
  const result = build(root, file);
  assert.match(result.notes[0], /^accent: #24484f has a contrast of 1\.\d\d on the page's background, under 3; the neutral mark is used$/);
  assert.match(fs.readFileSync(path.join(root, result.file), "utf8"), /--md-sys-color-primary: #c0c6cc;/);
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
    now: ["ok", ""],
    steps: [
      { ...story.steps[0], date: "2026-13-40", headline: "" },
      { ...story.steps[1], image: "history/home/none.png" },
      { ...story.steps[1], image: "../../outside.png" },
      { ...story.steps[1], image: "notes.png" },
      { ...story.steps[1], image: null },
    ],
  };
  assert.deepEqual(validate(broken, dir), [
    "title is missing",
    'theme "sepia" is neither "dark" nor "light"',
    "accent teal is not a color written as #rgb or #rrggbb",
    "seconds is not a number from 2 to 30",
    "now is not a list of sentences",
    "step 1: date is not written as YYYY-MM-DD",
    "step 1: headline is missing",
    "step 2: image history/home/none.png does not exist",
    "step 3: image ../../outside.png is outside product-design/",
    "step 4: image notes.png is not a PNG",
    "step 5: before is given without image",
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

test("the number of slides is the title, the steps, and a closing slide when there is something to close with", () => {
  assert.equal(slideCount({ steps: [1, 2, 3] }), 4);
  assert.equal(slideCount({ steps: [1, 2, 3], now: [], open: ["a"] }), 5);
});

// ---------- frames and video ----------

function builtPage() {
  const root = withHistory();
  const { file } = filledStory(root);
  return path.join(root, build(root, file).file);
}

test("the ffmpeg arguments hold each picture and blend it into the next", () => {
  const args = ffmpegArgs(["a.png", "b.png", "c.png"], { seconds: 6, out: "film.mp4" });
  assert.deepEqual(args.slice(0, 11), ["-y", "-loglevel", "error", "-loop", "1", "-framerate", "30", "-t", "6", "-i", "a.png"]);
  assert.equal(args[args.indexOf("-filter_complex") + 1], "[0:v][1:v]xfade=transition=fade:duration=0.6:offset=5.4[v1];[v1][2:v]xfade=transition=fade:duration=0.6:offset=10.8[v2];[v2]format=yuv420p[film]");
  assert.deepEqual(args.slice(-9), ["-map", "[film]", "-r", "30", "-c:v", "libx264", "-movflags", "+faststart", "film.mp4"]);
  assert.equal(videoLength(3, 6), 16.8);
  assert.equal(FADE, 0.6);
});

test("without the blend filter the pictures are joined as they are, and one picture needs no joining", () => {
  const cut = ffmpegArgs(["a.png", "b.png"], { seconds: 5, blend: false, out: "film.mp4" });
  assert.equal(cut[cut.indexOf("-filter_complex") + 1], "[0:v][1:v]concat=n=2:v=1:a=0[joined];[joined]format=yuv420p[film]");
  assert.equal(videoLength(2, 5, FADE, false), 10);
  const one = ffmpegArgs(["a.png"], { out: "film.mp4" });
  assert.equal(one[one.indexOf("-filter_complex") + 1], "[0:v]format=yuv420p[film]");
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

test("frames photographs every slide at 1920 by 1080 with its own browser profile", { skip: !posix }, () => {
  const page = builtPage();
  const stand = tools();
  const result = frames(page, { chrome: stand.chrome, env: { PATH: process.env.PATH } });
  assert.equal(result.outcome, "frames");
  assert.equal(result.folder, page.replace(/\.html$/, "-slides"));
  assert.deepEqual(result.files.map((file) => path.basename(file)), ["slide-01.png", "slide-02.png", "slide-03.png", "slide-04.png", "slide-05.png"]);
  assert.ok(result.files.every((file) => fs.existsSync(file)));
  const calls = stand.calls();
  assert.equal(calls.length, 5);
  assert.ok(calls[0].includes("--window-size=1920,1080") && calls[0].includes("--headless=new"));
  assert.match(calls[2].at(-1), /^file:\/\/.*2026-12-10-home\.html#still-3$/);
  const profile = calls[0].find((word) => word.startsWith("--user-data-dir=")).slice(16);
  assert.equal(fs.existsSync(profile), false);
});

test("video films the page into an MP4 next to it and leaves no pictures behind", { skip: !posix }, () => {
  const page = builtPage();
  const stand = tools();
  const result = video(page, { chrome: stand.chrome, ffmpeg: stand.ffmpeg, env: { PATH: process.env.PATH } });
  assert.deepEqual([result.outcome, result.file, result.slides, result.length, result.blend], ["video", page.replace(/\.html$/, ".mp4"), 5, videoLength(5, SECONDS), true]);
  assert.equal(fs.readFileSync(result.file, "utf8"), "mp4");
  assert.equal(fs.existsSync(page.replace(/\.html$/, "-slides")), false);
  const encode = stand.calls().at(-1);
  assert.equal(encode.filter((word) => word === "-i").length, 5);
  assert.match(encode[encode.indexOf("-filter_complex") + 1], /xfade/);
  assert.equal(fs.existsSync(path.dirname(encode[encode.indexOf("-i") + 1])), false);
});

test("an ffmpeg without the blend filter still makes the video, and the answer says the slides cut", { skip: !posix }, () => {
  const page = builtPage();
  const stand = tools({ filters: " ... concat           N->N" });
  const out = path.join(temporary(), "talk", "home.mp4");
  const { code, out: text } = run(["video", page, "--chrome", stand.chrome, "--ffmpeg", stand.ffmpeg, "--out", out, "--seconds", "4"]);
  assert.equal(code, 0);
  assert.match(text, /^video: .*home\.mp4 \(5 slides, 20 seconds, 3 bytes\)\ncuts: this ffmpeg has no xfade filter/);
  assert.match(stand.calls().at(-1).join(" "), /concat=n=5:v=1:a=0/);
});

test("without ffmpeg or a browser nothing is made, the answer says what to do, and the exit code is 2", { skip: !posix }, () => {
  const page = builtPage();
  const stand = tools();
  const bare = { PATH: "" };
  assert.deepEqual(video(page, { chrome: stand.chrome, env: bare }), { outcome: "no-ffmpeg" });
  assert.equal(stand.calls().length, 0);
  const env = process.env;
  const saved = { PATH: env.PATH, FFMPEG_PATH: env.FFMPEG_PATH };
  try {
    env.PATH = "";
    delete env.FFMPEG_PATH;
    const { code, out } = run(["video", page, "--chrome", stand.chrome]);
    assert.equal(code, 2);
    assert.match(out, /^no-ffmpeg: ffmpeg was not found, so no video was made\. The page is ready to present from.*ask before installing ffmpeg\.$/);
  } finally {
    env.PATH = saved.PATH;
    if (saved.FFMPEG_PATH !== undefined) env.FFMPEG_PATH = saved.FFMPEG_PATH;
  }
  assert.equal(fs.existsSync(page.replace(/\.html$/, ".mp4")), false);
  // No browser: nothing is photographed, and ffmpeg is never started.
  const none = () => null;
  assert.deepEqual(frames(page, { find: none }), { outcome: "no-chrome" });
  assert.deepEqual(video(page, { ffmpeg: stand.ffmpeg, env: { PATH: process.env.PATH }, find: none }), { outcome: "no-chrome" });
  assert.equal(stand.calls().length, 0);
  const told = reportFilm({ outcome: "no-chrome" });
  assert.equal(told.code, 2);
  assert.match(told.text, /^no-chrome: no Chrome, Chromium, Edge, or Brave was found.*install nothing without asking\.$/);
});

test("a browser or an ffmpeg that fails is reported with what it said, and no half-made video stays", { skip: !posix }, () => {
  const page = builtPage();
  const badChrome = tools({ fail: "chrome" });
  const failed = frames(page, { chrome: badChrome.chrome, env: { PATH: process.env.PATH } });
  assert.deepEqual([failed.outcome, failed.slide], ["chrome-failed", 1]);
  assert.deepEqual(reportFilm(failed), { code: 2, text: "chrome-failed: slide 1: no output was written" });
  const badEncoder = tools({ fail: "ffmpeg" });
  const result = video(page, { chrome: badEncoder.chrome, ffmpeg: badEncoder.ffmpeg, env: { PATH: process.env.PATH } });
  assert.deepEqual([result.outcome, result.detail], ["ffmpeg-failed", "Unknown encoder"]);
  assert.equal(fs.existsSync(page.replace(/\.html$/, ".mp4")), false);
  assert.equal(run(["video", page, "--chrome", badEncoder.chrome, "--ffmpeg", badEncoder.ffmpeg]).code, 2);
});

test("frames leaves every picture or none, and no picture of an earlier, longer story", { skip: !posix }, () => {
  const page = builtPage();
  const folder = page.replace(/\.html$/, "-slides");
  const env = { PATH: process.env.PATH };
  const late = tools({ fail: "chrome", failAt: 3 });
  const failed = frames(page, { chrome: late.chrome, env });
  assert.deepEqual([failed.outcome, failed.slide], ["chrome-failed", 3]);
  assert.equal(fs.existsSync(folder), false);
  // An earlier run of a longer story left its pictures, next to a file of the person's own.
  fs.mkdirSync(folder);
  for (const name of ["slide-01.png", "slide-06.png", "slide-07.png", "notes.txt"]) fs.writeFileSync(path.join(folder, name), "old");
  assert.equal(frames(page, { chrome: late.chrome, env }).outcome, "chrome-failed");
  assert.deepEqual(fs.readdirSync(folder).sort(), ["notes.txt", "slide-01.png", "slide-06.png", "slide-07.png"]);
  assert.equal(fs.readFileSync(path.join(folder, "slide-01.png"), "utf8"), "old");
  const result = frames(page, { chrome: tools().chrome, env });
  assert.equal(result.outcome, "frames");
  assert.deepEqual(fs.readdirSync(folder).sort(), ["notes.txt", "slide-01.png", "slide-02.png", "slide-03.png", "slide-04.png", "slide-05.png"]);
  assert.equal(fs.readFileSync(result.files[0], "utf8"), "png");
});

test("a film that fails halfway leaves the earlier film in place, and an ffmpeg that does not run is found before any slide is photographed", { skip: !posix }, () => {
  const page = builtPage();
  const target = page.replace(/\.html$/, ".mp4");
  const env = { PATH: process.env.PATH };
  fs.writeFileSync(target, "the earlier film");
  const late = tools({ fail: "ffmpeg-late" });
  const failed = video(page, { chrome: late.chrome, ffmpeg: late.ffmpeg, env });
  assert.deepEqual([failed.outcome, failed.detail], ["ffmpeg-failed", "Disk full"]);
  assert.equal(fs.readFileSync(target, "utf8"), "the earlier film");
  assert.deepEqual(fs.readdirSync(path.dirname(target)).filter((name) => !/\.(json|html)$/.test(name)), [path.basename(target)]);
  const broken = tools({ fail: "ffmpeg-broken" });
  const early = video(page, { chrome: broken.chrome, ffmpeg: broken.ffmpeg, env });
  assert.deepEqual([early.outcome, early.detail], ["ffmpeg-failed", "cannot execute"]);
  assert.equal(broken.calls().length, 1, "only the question about its filters was asked");
  assert.equal(fs.readFileSync(target, "utf8"), "the earlier film");
  // A whole film takes the place of the earlier one.
  const good = tools();
  assert.equal(video(page, { chrome: good.chrome, ffmpeg: good.ffmpeg, env }).outcome, "video");
  assert.equal(fs.readFileSync(target, "utf8"), "mp4");
});

test("frames and video refuse a page that story-slides.mjs did not build, and seconds out of range", () => {
  const dir = temporary();
  const other = path.join(dir, "page.html");
  fs.writeFileSync(other, "<html></html>");
  assert.throws(() => frames(other), /is not a page that story-slides\.mjs built/);
  assert.throws(() => frames(path.join(dir, "missing.html")), /does not exist/);
  assert.throws(() => video(builtPage(), { seconds: 1 }), /--seconds is not a number from 2 to 30/);
  assert.equal(run(["frames"]).code, 1);
  assert.equal(run(["film", other]).code, 1);
  assert.equal(run(["video", other, "--speed", "2"]).code, 1);
});

// ---------- Command line ----------

test("the command line drafts and builds, and answers in JSON when asked", () => {
  const root = withHistory();
  const text = spawnSync(process.execPath, [SCRIPT, "draft", root, "--screen", "購物車首頁", "--name", "home"], { encoding: "utf8" });
  assert.equal(text.status, 0);
  const lines = text.stdout.trim().split("\n");
  assert.match(lines[0], /^drafted: product-design\/stories\/\d{4}-\d{2}-\d{2}-home\.json \(3 steps\)$/);
  assert.equal(lines[2], "2. 2026-12-04  build  購物車首頁 [default]  右上角多了「說明」。  history/home/2026-12-04-2.png  (before: history/home/2026-12-04-1.png)");
  assert.match(text.stdout, /\n2026-12-04:\n- \[DECISION_LOG\.md\] build｜購物車首頁右上角加上「說明」/);
  assert.match(text.stdout, /\n2026-12-09: no entry\n/);
  assert.match(lines.at(-1), /^next: fill title, subtitle, why, decidedBy, status, now, and open/);
  const file = path.join(root, lines[0].match(/^drafted: (\S+)/)[1]);
  const built = spawnSync(process.execPath, [SCRIPT, "build", root, file, "--json"], { encoding: "utf8" });
  assert.equal(built.status, 0);
  assert.equal(JSON.parse(built.stdout).slides, 4);
  // The path draft printed starts at the project root, and build finds it from any folder.
  const fromRoot = spawnSync(process.execPath, [SCRIPT, "build", root, lines[0].match(/^drafted: (\S+)/)[1]], { encoding: "utf8", cwd: os.tmpdir() });
  assert.equal(fromRoot.status, 0);
  assert.match(fromRoot.stdout, /^built: product-design\/stories\/\d{4}-\d{2}-\d{2}-home\.html \(4 slides, /);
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
  const empty = spawnSync(process.execPath, [SCRIPT, "draft", project(), "--screen", "購物車首頁"], { encoding: "utf8" });
  assert.equal(empty.status, 0);
  assert.match(empty.stdout, /^no screen history yet: /);
});

test("entries are read in the order they were made: the yearly files first, and a log written newest first from its end", () => {
  const root = project(["# Decision Log", "", "## Entries", "", "- 2026-12-08：（build）購物車首頁的標題改成「我的購物車」。", "- 2026-12-08：（build）購物車首頁的今日優惠移到最上面。", "- 2026-12-04：（build）購物車首頁的商品名稱放大。", ""].join("\n"));
  fs.mkdirSync(path.join(root, "product-design", "log"));
  fs.writeFileSync(path.join(root, "product-design", "log", "2026.md"), "# 2026\n\n## Entries\n\n- 2026-12-04：（build）做好購物車首頁。\n");
  assert.deepEqual(
    readEntries(path.join(root, "product-design")).map((entry) => [entry.date, entry.source, entry.text.replace(/^.*）/, "").slice(0, 8)]),
    [
      ["2026-12-04", "log/2026.md", "做好購物車首頁。"],
      ["2026-12-04", "DECISION_LOG.md", "購物車首頁的商品"],
      ["2026-12-08", "DECISION_LOG.md", "購物車首頁的今日"],
      ["2026-12-08", "DECISION_LOG.md", "購物車首頁的標題"],
    ],
  );
  // The steps of one day follow that order too.
  drafted(root, { screen: "購物車首頁", log: true });
  assert.deepEqual(readStory(root, "2026-12-10-story.json").steps.map((step) => step.date), ["2026-12-04", "2026-12-04", "2026-12-08", "2026-12-08"]);
});

test("a project that keeps no screen history is not told to offer rebuilding", () => {
  const root = withHistory(project(OLDER));
  fs.appendFileSync(path.join(root, "product-design", "DECISION_LOG.md"), "\nScreen history: declined\n");
  assert.equal(drafted(root).result.declined, true);
  const said = run(["draft", root, "--screen", "購物車首頁", "--name", "again"]).out;
  assert.match(said, /^pictures start on 2026-12-04: the 1 step before it is told from the log, and the reply offers no rebuilding, because this project keeps no screen history \(story\.md › Without Snapshots\)$/m);
  const none = run(["draft", root, "--screen", "新增商品面板"]);
  assert.equal(none.code, 0);
  assert.match(none.out, /Nothing was written: this project keeps no screen history, so rebuilding is not offered; ask whether to tell it from the log alone \(story\.md › Without Snapshots\)/);
  assert.equal(drafted(withHistory(project(OLDER))).result.declined, false);
});

// ---------- the project's look ----------

test("draft takes the project's look into the story file, and build dresses the page in it", () => {
  const root = project();
  fs.mkdirSync(path.join(root, "src"));
  fs.writeFileSync(path.join(root, "src", "app.css"), 'html, body { background: #f6f4ef; color: #3b3340; font-family: "Helvetica Neue", sans-serif; }\n:root { --brand: #f2c14e; }');
  withHistory(root);
  const { result, file } = drafted(root);
  assert.deepEqual(result.style, { background: "#f6f4ef", text: "#3b3340", accent: "#f2c14e", font: '"Helvetica Neue", sans-serif', source: "src/app.css" });
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).style.background, "#f6f4ef");
  assert.match(run(["draft", root, "--screen", "購物車首頁", "--name", "again"]).out, /\nstyle: background #f6f4ef \(src\/app\.css:1\), .*check it against a kept picture of the product \(story\.md › The Project's Look\)\nnext:/);
  const story = JSON.parse(fs.readFileSync(file, "utf8"));
  story.steps[1].why = "年長顧客分不清紅色是特價還是缺貨。";
  fs.writeFileSync(file, JSON.stringify(story));
  const built = build(root, file);
  const html = fs.readFileSync(path.join(root, built.file), "utf8");
  assert.match(html, /<body data-theme="light">/, "a light background gives a light page");
  assert.match(html, /<style id="project-style">:root, body\[data-theme\] \{ --md-sys-color-background: #f6f4ef;.*--font: "Helvetica Neue", .*sans-serif;/);
  assert.ok(!html.includes("__STYLE__"));
  assert.match(built.notes.join("\n"), /accent: #f2c14e has a contrast of .* the same hue moved toward the text, is used/);
});

test("a story without a look keeps the page's own, and style prints where a look was found without writing", () => {
  const root = withHistory();
  const { result, file } = drafted(root);
  assert.deepEqual(result.style, {});
  const html = fs.readFileSync(path.join(root, build(root, file).file), "utf8");
  assert.match(html, /<body data-theme="dark">/);
  assert.match(html, /<style id="project-style"><\/style>/);
  fs.mkdirSync(path.join(root, "src"));
  fs.writeFileSync(path.join(root, "src", "theme.ts"), "export const INK = '#1b1c1a';\n");
  const before = fs.readdirSync(path.join(root, "product-design", "stories")).sort();
  const answer = run(["style", root]);
  assert.equal(answer.code, 0);
  assert.match(answer.out, /- text: #1b1c1a {2}INK at src\/theme\.ts:1/);
  assert.deepEqual(fs.readdirSync(path.join(root, "product-design", "stories")).sort(), before);
  assert.equal(JSON.parse(run(["style", root, "--json"]).out).style.text, "#1b1c1a");
});
