// Tests for story-film.mjs: drafting a film file from a story, checking and timing it on the beat,
// building its page in the project's look, and photographing and joining it with a browser and an
// encoder that the tests stand in for.
// Run with: node --test uiux-director/scripts/test_story_film.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import {
  BLENDER_SCRIPT,
  END_BEATS,
  INTRO_BEATS,
  LONG_FILM,
  TOTALS_BEATS,
  buildFilm,
  clip,
  countDocuments,
  draftFilm,
  ffmpegFilmArgs,
  findBlender,
  labelsFor,
  main,
  musicEnd,
  musicLength,
  readJpeg,
  render,
  reportRun,
  schedule,
  stills,
  validateFilm,
} from "./story-film.mjs";

// ---------- Temporary projects, pictures, and stand-in tools ----------

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

function temporary(prefix = "story-film-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(dir);
  return dir;
}

function png(width, height, fill = 0) {
  const buffer = Buffer.alloc(64, fill);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer, 0);
  buffer.writeUInt32BE(13, 8);
  buffer.write("IHDR", 12, "latin1");
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
}

// A JPEG header with its frame: enough for its size to be read.
function jpeg(width, height) {
  const buffer = Buffer.alloc(32, 0);
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08]).copy(buffer, 0);
  buffer.writeUInt16BE(height, 13);
  buffer.writeUInt16BE(width, 15);
  return buffer;
}

function wav(seconds, rate = 8000) {
  const data = Math.round(seconds * rate);
  const buffer = Buffer.alloc(44 + data);
  buffer.write("RIFF", 0, "latin1");
  buffer.writeUInt32LE(36 + data, 4);
  buffer.write("WAVEfmt ", 8, "latin1");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate, 28);
  buffer.writeUInt16LE(1, 32);
  buffer.writeUInt16LE(8, 34);
  buffer.write("data", 36, "latin1");
  buffer.writeUInt32LE(data, 40);
  return buffer;
}

const LOG = (designer = "none") =>
  [
    "# Decision Log（決策紀錄）",
    "",
    "Document Language: zh-Hant (繁體中文)",
    `Designer: ${designer}`,
    "",
    "## Entries（決策紀錄）",
    "",
    "| Date（日期） | Mode（模式） | Change（改了什麼） | Reason（為什麼） | Confirmed by（誰確認） |",
    "| --- | --- | --- | --- | --- |",
    "| 2026-12-14 | discover | 定下低多邊形的小世界。 | 讓角色一眼可辨。 | PM in the conversation |",
    "| 2026-12-15 | build | 首頁加上旋轉的小世界。 | 第一眼看見產品本身。 | PM in the conversation |",
    "| 2026-12-15 | build | 屋頂改成尖頂。 | 與其他房子區分。 | AI，未確認 |",
    "",
    "## Open Questions（待確認）",
    "",
    "| Opened | Question | Document and entry | Owner |",
    "| --- | --- | --- | --- |",
    "| 2026-12-15 | 屋頂的斜度要不要再陡一點？ | DESIGN_CONVENTIONS.md › Layout | PM |",
    "",
  ].join("\n");

const CONVENTIONS = [
  "# Design Conventions",
  "",
  "## Layout",
  "",
  "| ID | Convention | Example | Exceptions | Source | Confirmation | Since |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  "| LAY-2 | 角色站在格子中央 | 羊 | | PM | confirmed | 2026-12-14 |",
  "| LAY-3 | 鏡頭預設旋轉 | 世界 | | PM | confirmed | 2026-12-15 |",
  "",
  "## Retired",
  "",
  "| ID | Convention | Example | Exceptions | Source | Confirmation | Since |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  "| LAY-1 | 鏡頭固定 | 世界 | | PM | confirmed | 2026-12-14 |",
  "",
].join("\n");

// A project with a log, conventions, three pictures, a clip, and a story of its home screen.
function project({ designer = "none", files = {} } = {}) {
  const root = temporary();
  const design = path.join(root, "product-design");
  const write = (name, data) => {
    const file = path.join(design, ...name.split("/"));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  };
  write("DECISION_LOG.md", LOG(designer));
  write("DESIGN_CONVENTIONS.md", CONVENTIONS);
  write("history/home/2026-12-14 first.png", png(1440, 900, 1));
  write("history/home/2026-12-15-second.png", png(1440, 900, 2));
  write("stories/film-pictures/world.jpg", jpeg(1200, 800));
  write("stories/rotate-clip/frame-0000.jpg", jpeg(1440, 900));
  write("stories/rotate-clip/frame-0001.jpg", jpeg(1440, 900));
  write("stories/rotate-clip/clip.json", JSON.stringify({ url: "http://127.0.0.1:6117/", width: 1440, height: 900, seconds: 3, frames: [{ file: "frame-0000.jpg", t: 0 }, { file: "frame-0001.jpg", t: 1.5 }], cursor: [{ t: 0.5, x: 700, y: 400, down: true }] }));
  write(
    "stories/2026-12-15-home.json",
    JSON.stringify({
      title: "首頁",
      product: "Fantasy Little World",
      subtitle: "給設計團隊：首頁怎麼變成現在的樣子",
      language: "zh-Hant",
      style: { background: "#f6f4ef", text: "#3b3340", accent: "#3e9b5f" },
      steps: [
        { date: "2026-12-14", screen: "首頁", headline: "低多邊形的小世界", image: "history/home/2026-12-14 first.png", why: "讓角色一眼可辨。", decidedBy: "PM（對話中）", status: "confirmed" },
        { date: "2026-12-15", screen: "首頁", headline: "世界會自己旋轉", image: "history/home/2026-12-15-second.png", before: "history/home/2026-12-14 first.png", why: "", status: "" },
      ],
    }),
  );
  for (const [name, data] of Object.entries(files)) write(name, data);
  return root;
}

const stories = (root, ...parts) => path.join(root, "product-design", "stories", ...parts);

// A film file that holds every kind of beat once.
function film(overrides = {}) {
  return {
    title: "Fantasy Little World",
    subtitle: "一個 3D 小世界從發想到上線",
    date: "2026-12-15",
    language: "zh-Hant",
    bpm: 120,
    style: { background: "#f6f4ef", text: "#3b3340", accent: "#3e9b5f", font: '"Helvetica Neue", sans-serif' },
    people: { decider: "設計師", ai: "AI", recorder: "uiux-director" },
    wording: "edited",
    disclosure: "片中的設計師決策依當日對話整理，時間與原意不變",
    chapters: [
      {
        title: "初版探索",
        beats: [
          { say: "做一個低多邊形的小世界", category: "專案方向", time: "10:00", badge: 1 },
          { show: "history/home/2026-12-14 first.png", label: "初版", time: "09:00", together: true },
          { ai: "先做了九個物件", time: "10:05", open: true, record: 1 },
          { record: [2, 3] },
        ],
      },
      {
        title: "造型收斂",
        beats: [
          { grid: ["history/home/2026-12-14 first.png", "history/home/2026-12-15-second.png", { src: "stories/film-pictures/world.jpg", crop: [0, 0, 0.5, 0.5] }] },
          { mark: { tile: 1 }, number: 1, tone: "change" },
          { flip: [[1, "stories/film-pictures/world.jpg"]] },
          { note: "角色站在格子中央", label: "寫入設計慣例", status: "unconfirmed", time: "09:30" },
          { show: "history/home/2026-12-15-second.png", transition: "wipe" },
          { say: "對，就這樣", confirms: true, time: "10:40" },
          { cycle: ["history/home/2026-12-14 first.png", "history/home/2026-12-15-second.png"], labels: ["白天", "夜晚"] },
          { flash: true },
          { tap: [0.5, 0.5] },
          { clip: "stories/rotate-clip" },
          { pause: 2 },
        ],
      },
    ],
    totals: [{ value: 3, label: "決策紀錄", caption: "每項決策" }],
    closing: "設計師做決策，uiux-director 讓每個決策有跡可循。",
    ...overrides,
  };
}

function writeFilm(root, data = film(), name = "2026-12-15-home.film.json") {
  const file = stories(root, name);
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  return file;
}

const size = () => ({ width: 16, height: 10 });
const clipOf = () => ({ seconds: 3 });

// A browser that draws nothing: it answers every call, and writes a small file for each picture.
function fakeBrowser(log = []) {
  return async (chrome, options) => {
    log.push({ chrome, options });
    const listeners = {};
    return {
      async open(url) {
        log.push({ open: url });
      },
      async evaluate(expression) {
        log.push({ evaluate: expression });
      },
      async shot(file) {
        fs.writeFileSync(file, jpeg(1920, 1080));
      },
      on(method, listener) {
        listeners[method] = listener;
      },
      async send(method, params) {
        log.push({ send: method, params });
        if (method === "Page.startScreencast") {
          for (let n = 0; n < 4; n++) listeners["Page.screencastFrame"]?.({ data: jpeg(1440, 900).toString("base64"), sessionId: n, metadata: { timestamp: 1000 + n * 0.02 } });
        }
        return {};
      },
      async close() {
        log.push({ close: true });
      },
    };
  };
}
const fakeFind = () => "/fake/chrome";

// ---------- the basics ----------

test("labels follow the film's language, and a bare zh is read as Traditional", () => {
  assert.equal(labelsFor("zh-Hant").waiting, "待確認");
  assert.equal(labelsFor("zh").waiting, "待確認");
  assert.equal(labelsFor("zh-Hans").waiting, "待确认");
  assert.equal(labelsFor("zh-CN").confirmed, "已确认");
  assert.equal(labelsFor("en").waiting, "Waiting");
  assert.equal(labelsFor(undefined).before, "Before");
});

test("a JPEG's size is read from its frame header, and anything else is not a JPEG", () => {
  assert.deepEqual(readJpeg(jpeg(1200, 800)), { width: 1200, height: 800 });
  assert.equal(readJpeg(png(10, 10)), null);
  assert.equal(readJpeg(Buffer.from([0xff, 0xd8])), null);
});

test("the documents are counted: log entries, conventions in use, and open questions", () => {
  const root = project();
  assert.deepEqual(countDocuments(path.join(root, "product-design")), { decisions: 3, conventions: 2, open: 1 });
});

// ---------- timing on the beat ----------

test("a film is timed on its beat: the opening, each chapter from a bar line, then the totals and the closing card", () => {
  const timed = schedule(
    {
      bpm: 120,
      chapters: [
        { title: "一", beats: [{ say: "短句", time: "10:00" }, { show: "a.png", time: "09:00", together: true }, { ai: "做了", time: "10:05" }, { record: 1 }] },
        { title: "二", beats: [{ note: "記下", time: "09:30" }] },
      ],
    },
    size,
    clipOf,
  );
  assert.equal(timed.beat, 0.5);
  assert.deepEqual(timed.intro, { t0: 0, t1: INTRO_BEATS * 0.5 });
  // Chapter one: the decision (3 beats) with its picture beside it, the AI line (2), a record (0).
  assert.deepEqual(timed.items.map((item) => [item.kind, item.t0, item.t1]), [
    ["say", 6, 7.5],
    ["show", 6, 7.5],
    ["ai", 7.5, 8.5],
    ["record", 8.5, 8.5],
    ["note", 10, 11.5],
  ]);
  assert.deepEqual(timed.chapters.map((chapter) => [chapter.number, chapter.t0, chapter.t1]), [["01", 6, 10], ["02", 10, 12]]);
  assert.deepEqual(timed.totals, { t0: 12, t1: 12 + TOTALS_BEATS * 0.5 });
  assert.equal(timed.seconds, 12 + (TOTALS_BEATS + END_BEATS) * 0.5);
  // The clock follows the conversation; a picture's own time does not move it.
  assert.deepEqual(timed.timeline, { m0: 560, m1: 630 });
  assert.deepEqual(timed.notes, ["time: chapter 2 beat 1 (09:30) is earlier than the beat before it (10:05); the clock would run backwards"]);
});

test("a decision is held by its length, a picture by its move, and a given number of beats wins", () => {
  const lengths = (beats) => schedule({ bpm: 60, chapters: [{ title: "一", beats }] }, size, clipOf).items.map((item) => item.t1 - item.t0);
  assert.deepEqual(lengths([{ say: "短" }, { say: "長".repeat(50) }, { say: "x", beats: 5 }]), [3, 7, 5]);
  assert.deepEqual(lengths([{ show: "a.png" }, { show: "a.png", transition: "wipe" }, { show: "a.png", transition: "cut" }, { show: ["a.png", "b.png", "c.png"], frame: "browser" }]), [3, 4, 2, 7]);
  assert.deepEqual(lengths([{ grid: Array(12).fill("a.png") }, { flip: [[0, "a.png"], [1, "a.png"]] }, { cycle: ["a.png", "b.png", "c.png"] }, { tap: [0.5, 0.5] }, { clip: "c" }, { pause: 4 }, { flash: true }]), [3, 2, 3, 2, 4, 4, 1]);
});

test("a film may ask for a longer end card, never a shorter film", () => {
  const base = { bpm: 120, chapters: [{ title: "一", beats: [{ say: "好" }] }] };
  const natural = schedule(base, size, clipOf).seconds;
  assert.equal(schedule({ ...base, length: natural + 10 }, size, clipOf).seconds, natural + 10);
  const short = schedule({ ...base, length: 3 }, size, clipOf);
  assert.equal(short.seconds, natural);
  assert.match(short.notes.join("\n"), /length: the film needs .* more than the 3 its file asks for/);
});

// ---------- checking a film file ----------

test("a film with every kind of beat passes its check", () => {
  const root = project();
  assert.deepEqual(validateFilm(film(), path.join(root, "product-design")), []);
});

test("the check names every problem, beat by beat", () => {
  const root = project();
  const bad = film({
    wording: "edited",
    disclosure: "",
    bpm: 400,
    chapters: [
      {
        title: "",
        beats: [
          { say: "兩個動作", show: "history/home/2026-12-14 first.png" },
          {},
          { show: "../outside.png" },
          { show: "history/home/missing.png" },
          { show: "DECISION_LOG.md" },
          { show: { src: "stories/film-pictures/world.jpg", crop: [0.6, 0, 0.6, 1] } },
          { show: "history/home/2026-12-14 first.png", transition: "zoom" },
          { show: ["history/home/2026-12-14 first.png", "history/home/2026-12-15-second.png"] },
          { grid: ["history/home/2026-12-14 first.png"] },
          { mark: [0, 0, 2, 1] },
          { tap: [1.5, 0] },
          { clip: "stories/film-pictures" },
          { note: "x", status: "maybe" },
          { say: "x", time: "25:00" },
        ],
      },
    ],
  });
  const problems = validateFilm(bad, path.join(root, "product-design")).join("\n");
  for (const expected of [
    /wording is edited, so disclosure must say how the decisions were put into words/,
    /bpm is not a number from 60 to 200/,
    /chapter 1: title is missing/,
    /beat 1 holds 2 actions \(say, show\)/,
    /beat 2 holds no action/,
    /beat 3 picture 1: \.\.\/outside\.png is outside product-design\//,
    /beat 4 picture 1: history\/home\/missing\.png does not exist/,
    /beat 5 picture 1: DECISION_LOG\.md is neither a PNG nor a JPEG/,
    /beat 6 picture 1: crop \[0\.6,0,0\.6,1\] is not \[x, y, width, height\]/,
    /beat 7: transition zoom is not one of/,
    /beat 8: several pictures in one show scroll only inside frame "browser"/,
    /beat 9: grid holds 1 pictures; it takes 2 to 16/,
    /beat 10: mark is neither/,
    /beat 11: tap is not \[x, y\]/,
    /beat 12: stories\/film-pictures holds no clip\.json/,
    /beat 13: status is neither "confirmed" nor "unconfirmed"/,
    /beat 14: time "25:00" is not written as HH:MM/,
  ]) assert.match(problems, expected);
});

test("a record beside another action says which entries that beat added; alone it is the beat's action", () => {
  const root = project();
  const dir = path.join(root, "product-design");
  assert.deepEqual(validateFilm(film({ chapters: [{ title: "一", beats: [{ say: "好", record: 4 }, { record: [5, 6] }] }] }), dir), []);
  assert.match(validateFilm(film({ chapters: [{ title: "一", beats: [{ record: 0 }] }] }), dir).join("\n"), /record is not an entry number/);
});

test("the film's style is checked as a story's is", () => {
  const root = project();
  const problems = validateFilm(film({ style: { background: "beige", fonts: [{ family: "X", file: "missing.woff2" }] } }), path.join(root, "product-design"));
  assert.match(problems.join("\n"), /style: background "beige" is not a color/);
  assert.match(problems.join("\n"), /style: fonts 1: missing\.woff2 does not exist/);
});

// ---------- building the page ----------

test("build writes the page next to the film file, in the project's look, with its pictures linked", () => {
  const root = project();
  const file = writeFilm(root);
  const result = buildFilm(root, file);
  assert.equal(result.outcome, "built");
  assert.equal(result.file, "product-design/stories/2026-12-15-home.film.html");
  assert.deepEqual(result.chapters.map((chapter) => chapter.title), ["初版探索", "造型收斂"]);
  assert.equal(result.pictures, 3);
  const html = fs.readFileSync(stories(root, "2026-12-15-home.film.html"), "utf8");
  assert.match(html, /<html lang="zh-Hant"/);
  assert.match(html, new RegExp(`<meta name="uiux-director-film" content="seconds=${result.seconds};fps=30">`));
  assert.match(html, /--md-sys-color-background: #f6f4ef;/);
  assert.match(html, /--md-sys-color-primary: #3e9b5f;/);
  assert.match(html, /--font: "Helvetica Neue", .*sans-serif;/);
  assert.ok(!/__(STYLE|FILM_DATA|TITLE|LANG|SECONDS)__/.test(html), "every placeholder is filled");
  assert.match(html, /"url":"\.\.\/history\/home\/2026-12-14%20first\.png","width":1440,"height":900/);
  assert.match(html, /"url":"\.\.\/stories\/film-pictures\/world\.jpg","width":1200,"height":800/);
  assert.match(html, /"url":"\.\.\/stories\/rotate-clip\/frame-0001\.jpg","t":1\.5/);
  assert.match(html, /"disclosure":"片中的設計師決策依當日對話整理，時間與原意不變"/);
  assert.match(html, /"confirms":"已確認"/);
  assert.deepEqual(result.notes, ["time: chapter 2 beat 4 (09:30) is earlier than the beat before it (10:05); the clock would run backwards"]);
});

test("build says when a brand color is too faint for the page, and which color took its place", () => {
  const root = project();
  const result = buildFilm(root, writeFilm(root, film({ style: { background: "#f6f4ef", text: "#3b3340", accent: "#f2c14e" } })));
  assert.match(result.notes.join("\n"), /accent: #f2c14e has a contrast of .* the same hue moved toward the text, is used/);
});

test("words in a film cannot break out of the page", () => {
  const root = project();
  const data = film({ title: "</script><script>alert(1)</script>" });
  data.chapters[0].beats[0].say = "</script><img src=x onerror=alert(1)>";
  buildFilm(root, writeFilm(root, data));
  const html = fs.readFileSync(stories(root, "2026-12-15-home.film.html"), "utf8");
  assert.ok(!html.includes("</script><script>alert(1)"), "no script is closed by the film's words");
  assert.ok(!html.includes("<img src=x"), "no element is made by the film's words");
  assert.match(html, /<title>&lt;\/script&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/title>/);
});

test("a film past two and a half minutes is built, and reported as long", () => {
  const root = project();
  const chapters = Array.from({ length: 6 }, (_, n) => ({ title: `第 ${n + 1} 章`, beats: [{ pause: 32 }] }));
  const result = buildFilm(root, writeFilm(root, film({ bpm: 60, chapters })));
  assert.ok(result.seconds > LONG_FILM);
  assert.match(result.notes.join("\n"), /^long: \d+ seconds; a film past 150 seconds loses its audience/m);
});

test("build refuses a film file outside stories/, and one that fails its check, and writes nothing", () => {
  const root = project();
  const outside = path.join(root, "product-design", "film.json");
  fs.writeFileSync(outside, JSON.stringify(film()));
  assert.throws(() => buildFilm(root, outside), /is not in product-design\/stories\/: a film and its page are kept there/);
  const file = writeFilm(root, film({ chapters: [] }));
  assert.throws(() => buildFilm(root, file), /chapters holds no chapter/);
  assert.ok(!fs.existsSync(file.replace(/\.json$/, ".html")));
  fs.writeFileSync(file, "{ not json");
  assert.throws(() => buildFilm(root, file), /cannot be read as JSON/);
});

// ---------- drafting from a story ----------

test("draft makes one chapter for each step, with the step's pictures and reason, and counts the documents", () => {
  const root = project();
  const result = draftFilm(root, stories(root, "2026-12-15-home.json"));
  assert.equal(result.file, "product-design/stories/2026-12-15-home.film.json");
  assert.deepEqual(result.counts, { decisions: 3, conventions: 2, open: 1 });
  const drafted = JSON.parse(fs.readFileSync(stories(root, "2026-12-15-home.film.json"), "utf8"));
  assert.equal(drafted.title, "Fantasy Little World");
  assert.equal(drafted.date, "2026-12-15");
  assert.equal(drafted.wording, "verbatim");
  assert.deepEqual(drafted.style, { background: "#f6f4ef", text: "#3b3340", accent: "#3e9b5f" }, "the story's own look is kept");
  assert.equal(drafted.people.decider, "PM", "with no designer, the PM decides");
  assert.deepEqual(drafted.chapters[0].beats, [
    { say: "低多邊形的小世界", category: "", time: "" },
    { show: "history/home/2026-12-14 first.png", label: "低多邊形的小世界" },
    { note: "讓角色一眼可辨。", label: "", status: "confirmed" },
  ]);
  assert.deepEqual(drafted.chapters[1].beats.slice(1), [
    { show: "history/home/2026-12-14 first.png", label: "之前" },
    { show: "history/home/2026-12-15-second.png", transition: "wipe", label: "世界會自己旋轉" },
  ]);
  assert.deepEqual(drafted.totals.map((item) => item.value), [3, 2, 1]);
  assert.equal(drafted.closing, "PM做決策，uiux-director 讓每個決策有跡可循。");
  assert.deepEqual(validateFilm(drafted, path.join(root, "product-design")), [], "a draft can be built as it is");
});

test("with a designer, the designer decides; a second draft gets its own file; a story without style takes the project's", () => {
  const root = project({ designer: "Amy", files: { "../src/app.css": "body { background: #101418; color: #e6e1e5; }" } });
  const storyFile = stories(root, "2026-12-15-home.json");
  const story = JSON.parse(fs.readFileSync(storyFile, "utf8"));
  delete story.style;
  fs.writeFileSync(storyFile, JSON.stringify(story));
  draftFilm(root, storyFile);
  const second = draftFilm(root, storyFile, { name: "again" });
  assert.equal(second.file, "product-design/stories/2026-12-15-again.film.json");
  const third = draftFilm(root, storyFile);
  assert.equal(third.file, "product-design/stories/2026-12-15-home.film-2.json");
  const drafted = JSON.parse(fs.readFileSync(stories(root, "2026-12-15-home.film.json"), "utf8"));
  assert.equal(drafted.people.decider, "設計師");
  assert.equal(drafted.style.background, "#101418");
  assert.equal(drafted.style.text, "#e6e1e5");
  assert.throws(() => draftFilm(root, storyFile, { name: "Not A Slug" }), /--name/);
  assert.throws(() => draftFilm(root, "missing.json"), /does not exist/);
});

// ---------- joining the frames ----------

test("ffmpeg joins the frames with the music, faded out where the film ends, or where the music does", () => {
  const silent = ffmpegFilmArgs({ frames: "/f", seconds: 20, out: "/o.mp4" });
  assert.deepEqual(silent.slice(0, 7), ["-y", "-loglevel", "error", "-framerate", "30", "-i", path.join("/f", "%05d.jpg")]);
  assert.ok(!silent.includes("-c:a"));
  assert.deepEqual(silent.slice(silent.indexOf("-t"), silent.indexOf("-t") + 2), ["-t", "20"]);
  const scored = ffmpegFilmArgs({ frames: "/f", music: "/m.wav", seconds: 20, out: "/o.mp4" });
  assert.ok(scored.includes("[1:a]afade=t=out:st=18:d=2[music]"));
  assert.deepEqual(scored.slice(-7), ["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "/o.mp4"]);
  const short = ffmpegFilmArgs({ frames: "/f", music: "/m.wav", seconds: 20, musicSeconds: 12.5, out: "/o.mp4" });
  assert.ok(short.includes("[1:a]afade=t=out:st=10.5:d=2[music]"));
  assert.equal(musicEnd(20, null), 20);
  assert.equal(musicEnd(20, 30), 20);
});

test("a WAV's length is read from its header, and any other file's is not known", () => {
  const dir = temporary();
  fs.writeFileSync(path.join(dir, "a.wav"), wav(2.5));
  fs.writeFileSync(path.join(dir, "b.mp3"), Buffer.from("ID3 not a wav"));
  assert.equal(musicLength(path.join(dir, "a.wav")), 2.5);
  assert.equal(musicLength(path.join(dir, "b.mp3")), null);
  assert.equal(musicLength(path.join(dir, "missing.wav")), null);
});

test("Blender's script reads the frames, the music, the film, the rate, and where the music ends", () => {
  assert.match(BLENDER_SCRIPT, /frames, music, out, fps, end = \(sys\.argv\[sys\.argv\.index\("--"\) \+ 1:\] \+ \[""\]\)\[:5\]/);
  assert.match(BLENDER_SCRIPT, /scene\.render\.resolution_x = 1920/);
  assert.match(BLENDER_SCRIPT, /encoder\.codec = "H264"/);
  assert.match(BLENDER_SCRIPT, /last = min\(len\(files\), int\(end\)\) if end else len\(files\)/);
  assert.match(BLENDER_SCRIPT, /sound\.keyframe_insert\("volume", frame=last\)/);
});

test("Blender is looked for where it was named, then in the environment, the usual places, and the PATH", () => {
  const dir = temporary();
  const named = path.join(dir, "blender");
  fs.writeFileSync(named, "");
  assert.equal(findBlender({ blender: named, env: {} }), named);
  assert.throws(() => findBlender({ blender: path.join(dir, "none"), env: {} }), /--blender .* does not exist/);
  assert.equal(findBlender({ env: { BLENDER_PATH: named }, platform: "linux", home: dir }), named);
  assert.equal(findBlender({ env: { PATH: dir }, platform: "linux", home: dir }), named);
  const app = path.join(dir, "Applications", "Blender.app", "Contents", "MacOS", "Blender");
  fs.mkdirSync(path.dirname(app), { recursive: true });
  fs.writeFileSync(app, "");
  assert.ok([app, "/Applications/Blender.app/Contents/MacOS/Blender"].includes(findBlender({ env: {}, platform: "darwin", home: dir })));
  assert.equal(findBlender({ env: { PATH: "" }, platform: "linux", home: path.join(dir, "nobody") }), null);
});

// ---------- stills, render, and clip, with stand-ins ----------

function builtPage() {
  const root = project();
  buildFilm(root, writeFilm(root, film({ chapters: [{ title: "一", beats: [{ say: "好" }] }] })));
  return stories(root, "2026-12-15-home.film.html");
}

test("stills photographs the moments asked for, with the browser's own session, and closes it", async () => {
  const page = builtPage();
  const log = [];
  const result = await stills(page, { at: "0,3.5", launch: fakeBrowser(log), find: fakeFind });
  assert.equal(result.outcome, "stills");
  assert.deepEqual(result.files.map((file) => path.basename(file)), ["still-000.00.png", "still-003.50.png"]);
  assert.ok(log.some((entry) => entry.open?.endsWith(".film.html#render")));
  assert.deepEqual(log.filter((entry) => entry.evaluate).map((entry) => entry.evaluate.match(/window\.__film\.seek\(([\d.]+)\)/)[1]), ["0", "3.5"]);
  assert.ok(log.at(-1).close);
  assert.equal(reportRun(result).code, 0);
  await assert.rejects(stills(page, { at: "", launch: fakeBrowser(), find: fakeFind }), /--at names no moment/);
  assert.deepEqual(await stills(page, { at: "1", find: () => null }), { outcome: "no-chrome" });
});

test("render photographs every frame and joins them with ffmpeg, leaving only the film", async () => {
  const page = builtPage();
  const seconds = Number(fs.readFileSync(page, "utf8").match(/seconds=([\d.]+)/)[1]);
  const ffmpeg = path.join(temporary(), "ffmpeg");
  fs.writeFileSync(ffmpeg, "");
  const music = path.join(temporary(), "music.wav");
  fs.writeFileSync(music, wav(4));
  let called = null;
  const run = (program, args) => {
    called = { program, args, frames: fs.readdirSync(path.dirname(args[args.indexOf("-i") + 1])).length };
    fs.writeFileSync(args.at(-1), "mp4");
    return { status: 0, stdout: "", stderr: "" };
  };
  const result = await render(page, { ffmpeg, music, run, launch: fakeBrowser(), find: fakeFind, findSequencer: () => assert.fail("Blender is not looked for when ffmpeg is there") });
  assert.equal(result.outcome, "film");
  assert.equal(result.file, page.replace(/\.html$/, ".mp4"));
  assert.equal(result.frames, Math.round(seconds * 30));
  assert.equal(called.frames, result.frames);
  assert.equal(called.program, ffmpeg);
  assert.ok(called.args.includes("[1:a]afade=t=out:st=2:d=2[music]"), "the short music fades where it ends");
  assert.equal(result.musicSeconds, 4);
  assert.match(reportRun(result).text, /joined by ffmpeg, with music.*\nshort-music: the music plays 4 seconds and fades out there; the last [\d.]+ seconds are silent/);
  assert.equal(fs.readFileSync(result.file, "utf8"), "mp4");
});

test("without ffmpeg, Blender joins the frames with the script it is given", async () => {
  const page = builtPage();
  const blender = path.join(temporary(), "blender");
  fs.writeFileSync(blender, "");
  let called = null;
  const run = (program, args) => {
    called = { program, args, script: fs.readFileSync(args[args.indexOf("-P") + 1], "utf8") };
    fs.writeFileSync(args[args.indexOf("--") + 3], "mp4");
    return { status: 0 };
  };
  const result = await render(page, { blender, run, env: { PATH: "" }, launch: fakeBrowser(), find: fakeFind });
  assert.equal(result.outcome, "film");
  assert.equal(result.encoder, "blender");
  assert.equal(called.program, blender);
  assert.deepEqual(called.args.slice(0, 3), ["-b", "--factory-startup", "-P"]);
  assert.equal(called.script, BLENDER_SCRIPT);
  assert.equal(called.args[called.args.indexOf("--") + 2], "", "a silent film passes no music");
  assert.match(reportRun(result).text, /joined by blender, silent/);
});

test("without any encoder the frames are kept and the answer says so, and a failing encoder leaves no film", async () => {
  const page = builtPage();
  const kept = await render(page, { env: { PATH: "" }, launch: fakeBrowser(), find: fakeFind, findSequencer: () => null });
  assert.equal(kept.outcome, "no-encoder");
  assert.equal(fs.readdirSync(kept.frames).length, kept.count);
  const answer = reportRun(kept);
  assert.equal(answer.code, 2);
  assert.match(answer.text, /^no-encoder: neither ffmpeg nor Blender was found, so the \d+ frames were kept in .* ask before installing either/);
  const ffmpeg = path.join(temporary(), "ffmpeg");
  fs.writeFileSync(ffmpeg, "");
  const failed = await render(page, { ffmpeg, run: () => ({ status: 1, stderr: "x\ny\nUnknown encoder 'libx264'" }), launch: fakeBrowser(), find: fakeFind });
  assert.deepEqual(failed, { outcome: "encoder-failed", encoder: "ffmpeg", detail: "x y Unknown encoder 'libx264'" });
  assert.ok(!fs.existsSync(page.replace(/\.html$/, ".mp4")));
  assert.deepEqual(await render(page, { find: () => null }), { outcome: "no-chrome" });
  await assert.rejects(render(page, { music: "/no/such.wav", find: fakeFind }), /--music \/no\/such\.wav does not exist/);
  await assert.rejects(render(path.join(path.dirname(page), "2026-12-15-home.json")), /is not a page that story-film\.mjs built/);
});

test("a browser that fails is reported with what it said, and closed", async () => {
  const page = builtPage();
  const log = [];
  const failing = async (...args) => {
    const session = await fakeBrowser(log)(...args);
    session.open = async () => {
      throw Object.assign(new Error("the page did not become ready"), { outcome: "chrome-failed" });
    };
    return session;
  };
  const result = await render(page, { launch: failing, find: fakeFind, findSequencer: () => null, env: { PATH: "" } });
  assert.deepEqual(result, { outcome: "chrome-failed", detail: "the page did not become ready" });
  assert.ok(log.at(-1).close);
});

test("clip records only the product running on this machine, and checks its arguments first", async () => {
  const out = path.join(temporary(), "clip");
  await assert.rejects(clip("https://example.com/", { out }), /is not on this machine/);
  await assert.rejects(clip("not an address", { out }), /is not an address/);
  await assert.rejects(clip("http://localhost:6006/", {}), /--out names no folder/);
  await assert.rejects(clip("http://localhost:6006/", { out, size: "big" }), /--size big is not written as <width>x<height>/);
  await assert.rejects(clip("http://localhost:6006/", { out, seconds: 40 }), /--seconds is not a number from 1 to 20/);
  await assert.rejects(clip("http://localhost:6006/", { out, drag: "1,2" }), /--drag 1,2 is not written as "x0,y0 x1,y1"/);
  assert.deepEqual(await clip("http://127.0.0.1:6006/", { out, find: () => null }), { outcome: "no-chrome" });
});

test("clip keeps the frames the browser paints and the cursor's path, in one folder", { timeout: 20_000 }, async () => {
  const out = path.join(temporary(), "clip");
  const log = [];
  const result = await clip("http://127.0.0.1:6117/", { out, seconds: 1, settle: 0, drag: "100,200 300,200", size: "800x600", launch: fakeBrowser(log), find: fakeFind });
  assert.equal(result.outcome, "clip");
  assert.equal(result.frames, 2, "frames closer together than a frame of the film are dropped");
  const data = JSON.parse(fs.readFileSync(path.join(out, "clip.json"), "utf8"));
  assert.equal(data.width, 800);
  assert.deepEqual(data.frames.map((frame) => frame.file), ["frame-0000.jpg", "frame-0001.jpg"]);
  assert.deepEqual(data.cursor[0], { ...data.cursor[0], x: 100, y: 200, down: false });
  assert.deepEqual(data.cursor.at(-1), { ...data.cursor.at(-1), x: 300, y: 200, down: false });
  assert.ok(log.some((entry) => entry.send === "Input.dispatchMouseEvent" && entry.params.type === "mousePressed"));
  assert.deepEqual(log[0].options, { width: 800, height: 600 });
  assert.match(reportRun(result).text, /^clip: 2 frames/);
});

test("the answers name what is missing and ask before installing, with exit code 2", () => {
  for (const outcome of ["no-chrome", "old-node"]) {
    const answer = reportRun({ outcome });
    assert.equal(answer.code, 2);
    assert.match(answer.text, /install nothing without asking/i);
  }
  assert.deepEqual(reportRun({ outcome: "chrome-failed", detail: "" }), { code: 2, text: "chrome-failed: nothing was written" });
});

// ---------- the command line ----------

test("the command line drafts and builds, and answers in JSON when asked", async () => {
  const root = project();
  const lines = [];
  const write = (text) => lines.push(text);
  assert.equal(await main(["draft", root, stories(root, "2026-12-15-home.json")], { write }), 0);
  assert.match(lines.at(-1), /^drafted: product-design\/stories\/2026-12-15-home\.film\.json \(2 chapters, about [\d.]+ seconds before it is written; 3 decisions, 2 conventions, 1 open questions\)\nnext: /);
  assert.equal(await main(["build", root, stories(root, "2026-12-15-home.film.json"), "--json"], { write }), 0);
  const built = JSON.parse(lines.at(-1));
  assert.equal(built.outcome, "built");
  assert.equal(await main(["build", root, stories(root, "2026-12-15-home.film.json")], { write }), 0);
  assert.match(lines.at(-1), /^built: .* beats a minute, 2 chapters, 2 pictures\)\n01 .*\n02 .*\nnext: stills/);
  const quiet = console.error;
  console.error = () => {};
  try {
    assert.equal(await main(["film"], { write }), 1);
    assert.equal(await main(["render", "x.html", "--speed", "2"], { write }), 1);
  } finally {
    console.error = quiet;
  }
});
