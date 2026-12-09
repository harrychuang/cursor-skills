// Tests for screen-history.mjs: keeping one screenshot and its row, what is not kept, the folder
// and file names, listing a timeline, and checking the index against the files.
// Run with: node --test uiux-director/scripts/test_screen_history.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";
import { LARGE_BYTES, UsageError, add, check, list, main, parseIndex, readCommit, readPng } from "./screen-history.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "screen-history.mjs");

// ---------- Temporary projects and images ----------

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

function temporary(prefix = "screen-history-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(dir);
  return dir;
}

// A project with product-design/ and, when given, a decision log.
function project(log = "# Decision Log\n\nDocument Language: zh-Hant (繁體中文)\n") {
  const root = temporary();
  fs.mkdirSync(path.join(root, "product-design"));
  if (log !== null) fs.writeFileSync(path.join(root, "product-design", "DECISION_LOG.md"), log);
  return root;
}

// Bytes that start as a PNG of the given pixel size. `fill` makes two images differ; `bytes` sets the length.
function png(width, height, fill = 0, bytes = 64) {
  const buffer = Buffer.alloc(Math.max(bytes, 33), fill);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer, 0);
  buffer.writeUInt32BE(13, 8);
  buffer.write("IHDR", 12, "latin1");
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
}

function image(buffer, name = "shot.png") {
  const file = path.join(temporary("screen-history-image-"), name);
  fs.writeFileSync(file, buffer);
  return file;
}

const history = (root, ...parts) => path.join(root, "product-design", "history", ...parts);
const indexText = (root) => fs.readFileSync(history(root, "INDEX.md"), "utf8");
const rowsOf = (root) => parseIndex(indexText(root));
const home = (root, extra = {}) => add(root, { screen: "購物車頁", feature: "收藏清單", change: "改動前的樣子", date: "2026-12-08", commit: "0d8385b", folder: "home", ...extra });

function run(argv) {
  const out = [];
  const code = main(argv, { write: (text) => out.push(text) });
  return { code, out: out.join("\n") };
}

// ---------- Reading a PNG ----------

test("the pixel size comes from the PNG header, and other bytes are not a PNG", () => {
  assert.deepEqual(readPng(png(390, 844)), { width: 390, height: 844 });
  assert.equal(readPng(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), null);
  assert.equal(readPng(Buffer.from("not an image")), null);
});

// ---------- What add reports (the specification's example table) ----------

test("the first snapshot creates the index and says it is the first", () => {
  const root = project();
  const result = home(root, { image: image(png(390, 844)), mode: "baseline" });
  assert.equal(result.outcome, "kept");
  assert.equal(result.first, true);
  assert.equal(result.file, "home/2026-12-08-1.png");
  assert.deepEqual(result.totals, { snapshots: 1, screens: 1, bytes: 64 });
  assert.ok(fs.readFileSync(history(root, "home", "2026-12-08-1.png")).equals(png(390, 844)));
  assert.deepEqual(rowsOf(root), [
    { date: "2026-12-08", screen: "購物車頁", state: "default", feature: "收藏清單", mode: "baseline", change: "改動前的樣子", size: "390×844", commit: "0d8385b", file: "home/2026-12-08-1.png" },
  ]);
});

test("an identical image is not stored twice", () => {
  const root = project();
  home(root, { image: image(png(390, 844)) });
  const before = indexText(root);
  const result = home(root, { image: image(png(390, 844)), change: "沒有變" });
  assert.deepEqual(result, { outcome: "unchanged", file: "home/2026-12-08-1.png" });
  assert.equal(indexText(root), before);
  assert.deepEqual(fs.readdirSync(history(root, "home")), ["2026-12-08-1.png"]);
});

test("a different pixel size is not kept, and says the size to render at", () => {
  const root = project();
  home(root, { image: image(png(390, 844)) });
  const before = indexText(root);
  const result = home(root, { image: image(png(780, 1688, 1)), change: "右上角多了「提醒」" });
  assert.deepEqual(result, { outcome: "size-mismatch", size: { width: 780, height: 1688 }, previous: "390×844", file: "home/2026-12-08-1.png" });
  assert.equal(indexText(root), before);
  assert.deepEqual(fs.readdirSync(history(root, "home")), ["2026-12-08-1.png"]);
});

test("a viewport changed on purpose is kept with --resized, and the earlier size is reported", () => {
  const root = project();
  home(root, { image: image(png(390, 844)) });
  const result = home(root, { image: image(png(780, 1688, 1)), change: "右上角多了「提醒」", resized: true });
  assert.equal(result.outcome, "kept");
  assert.equal(result.first, false);
  assert.equal(result.sizeChanged, "390×844");
  assert.equal(result.file, "home/2026-12-08-2.png");
  assert.equal(rowsOf(root).length, 2);
  assert.equal(home(root, { image: image(png(780, 1688, 2)), change: "同一個尺寸", resized: true }).sizeChanged, null);
});

test("another state of the same screen is another timeline", () => {
  const root = project();
  const same = png(390, 844);
  home(root, { image: image(same) });
  const result = home(root, { image: image(same), state: "sheet open" });
  assert.equal(result.outcome, "kept");
  assert.equal(result.sizeChanged, null);
  assert.deepEqual(rowsOf(root).map((row) => [row.state, row.file]), [["default", "home/2026-12-08-1.png"], ["sheet open", "home/2026-12-08-2.png"]]);
  // Another state may have another size: only the same screen and state are compared.
  assert.equal(home(root, { image: image(png(390, 600, 3)), state: "沒有商品" }).outcome, "kept");
});

test("a declined project keeps nothing", () => {
  const root = project("# Decision Log\n\nDocument Language: zh-Hant (繁體中文)\n\nScreen history: declined 2026-12-08\n");
  assert.deepEqual(home(root, { image: image(png(390, 844)) }), { outcome: "declined" });
  assert.equal(fs.existsSync(history(root)), false);
});

test("an image past the size limit is kept and reported as large", () => {
  const root = project();
  const result = home(root, { image: image(png(390, 844, 0, 1_600_000)) });
  assert.equal(result.outcome, "kept");
  assert.equal(result.large, true);
  assert.equal(home(root, { image: image(png(390, 844, 1, LARGE_BYTES)), change: "剛好在上限" }).large, false);
});

// ---------- What add refuses ----------

test("a file that is not a PNG, and missing or invalid arguments, write nothing", () => {
  const root = project();
  const jpeg = image(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), "shot.jpg");
  const good = image(png(390, 844));
  assert.throws(() => home(root, { image: jpeg }), (error) => error instanceof UsageError && /shot\.jpg is not a PNG file/.test(error.message));
  assert.throws(() => home(root, { image: path.join(root, "nowhere.png") }), /No image at/);
  assert.throws(() => add(root, { image: good, change: "x" }), /add needs --screen/);
  assert.throws(() => add(root, { screen: "首頁", change: "x" }), /add needs --image/);
  assert.throws(() => add(root, { screen: "首頁", image: good }), /add needs --change/);
  assert.throws(() => home(root, { image: good, folder: "Home Page" }), /is not lowercase letters and digits joined by single hyphens, such as alerts-sheet/);
  assert.throws(() => home(root, { image: good, mode: "polish" }), /--mode polish is not one of/);
  assert.throws(() => home(root, { image: good, date: "12/08" }), /not a date written as YYYY-MM-DD/);
  assert.throws(() => home(root, { image: good, date: "2026-02-31" }), /not a date written as YYYY-MM-DD/);
  assert.equal(fs.existsSync(history(root)), false);
  assert.throws(() => home(temporary(), { image: good }), /No product-design\/ folder/);
});

// ---------- Folders, file names, and cells ----------

test("a screen keeps its folder, and files of one date are numbered from 1", () => {
  const root = project();
  home(root, { image: image(png(390, 844, 1)) });
  home(root, { image: image(png(390, 844, 2)), folder: "another-name", change: "第二張" });
  home(root, { image: image(png(390, 844, 3)), date: "2026-12-09", change: "隔天" });
  assert.deepEqual(rowsOf(root).map((row) => row.file), ["home/2026-12-08-1.png", "home/2026-12-08-2.png", "home/2026-12-09-1.png"]);
});

test("without --folder the name comes from the screen's letters and digits, or is numbered", () => {
  const root = project();
  const base = { change: "x", date: "2026-12-08", commit: "abc1234" };
  assert.equal(add(root, { ...base, screen: "Settings / Profile", image: image(png(1, 1, 1)) }).file, "settings-profile/2026-12-08-1.png");
  assert.equal(add(root, { ...base, screen: "降價通知面板", image: image(png(1, 1, 2)) }).file, "screen-2/2026-12-08-1.png");
  assert.equal(add(root, { ...base, screen: "settings.profile", image: image(png(1, 1, 3)) }).file, "settings-profile-2/2026-12-08-1.png");
  assert.throws(() => add(root, { ...base, screen: "另一個畫面", folder: "screen-2", image: image(png(1, 1, 4)) }), /already holds the screenshots of another screen/);
});

test("a cell keeps a vertical bar and loses its line breaks, and an absent feature is a dash", () => {
  const root = project();
  add(root, { screen: "A | B", change: "第一行\n第二行 | 之後", image: image(png(2, 2)), date: "2026-12-08", commit: "abc1234" });
  assert.match(indexText(root), /\| A \\\| B \| default \| — \| build \| 第一行 第二行 \\\| 之後 \|/);
  const [row] = rowsOf(root);
  assert.equal(row.screen, "A | B");
  assert.equal(row.change, "第一行 第二行 | 之後");
  assert.equal(row.feature, "—");
  assert.equal(list(root, { screen: "A | B" }).length, 1);
});

test("the index is headed in English alone unless the document language is Chinese", () => {
  const english = project("# Decision Log\n\nDocument Language: en (English)\n");
  home(english, { image: image(png(390, 844)) });
  assert.match(indexText(english), /^# Screen History\n/);
  assert.match(indexText(english), /\n\| Date \| Screen \| State \| Feature \| Mode \| Change \| Size \| Commit \| File \|\n/);
  const chinese = project();
  home(chinese, { image: image(png(390, 844)) });
  assert.match(indexText(chinese), /^# Screen History（畫面歷史）\n/);
  assert.match(indexText(chinese), /\n## Snapshots（畫面紀錄）\n/);
  assert.equal(rowsOf(chinese).length, 1, "a translated header row is not read as a snapshot");
});

test("a Simplified Chinese project gets Simplified headings, and a bare zh is read as Traditional", () => {
  const simplified = project("# Decision Log\n\nDocument Language: zh-Hans (简体中文)\n");
  home(simplified, { image: image(png(390, 844)) });
  assert.match(indexText(simplified), /^# Screen History（画面历史）\n/);
  assert.match(indexText(simplified), /\| Change（看得出来的改变） \| Size（尺寸） \| Commit \| File（文件） \|/);
  assert.equal(rowsOf(simplified).length, 1);
  const bare = project("# Decision Log\n\nDocument Language: zh\n");
  home(bare, { image: image(png(390, 844)) });
  assert.match(indexText(bare), /^# Screen History（畫面歷史）\n/);
  const japanese = project("# Decision Log\n\nDocument Language: ja (日本語)\n");
  home(japanese, { image: image(png(390, 844)) });
  assert.match(indexText(japanese), /^# Screen History\n/);
});

test("a file name is not given twice after a snapshot's file was deleted", () => {
  const root = project();
  home(root, { image: image(png(390, 844, 1)) });
  home(root, { image: image(png(390, 844, 2)), change: "第二張" });
  fs.rmSync(history(root, "home", "2026-12-08-2.png"));
  const result = home(root, { image: image(png(390, 844, 3)), change: "重拍" });
  assert.equal(result.file, "home/2026-12-08-3.png");
  assert.deepEqual(check(root).missing.map((row) => row.file), ["home/2026-12-08-2.png"]);
});

test("a folder that a hand-edited index points outside history/ is refused", () => {
  const root = project();
  home(root, { image: image(png(390, 844, 1)) });
  const file = history(root, "INDEX.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("home/2026-12-08-1.png", "../../src/2026-12-08-1.png"));
  assert.throws(() => home(root, { image: image(png(390, 844, 2)), change: "第二張" }), /is not a folder inside history\/\. Nothing was kept/);
  assert.equal(fs.existsSync(path.join(root, "src")), false);
  assert.equal(rowsOf(root).length, 1);
});

test("rows written by hand after the table are still read, and the next row is appended after them", () => {
  const root = project();
  home(root, { image: image(png(390, 844, 1)) });
  fs.appendFileSync(history(root, "INDEX.md"), "\n\n");
  home(root, { image: image(png(390, 844, 2)), change: "第二張" });
  assert.equal(rowsOf(root).length, 2);
  assert.ok(!/\|\n\n+\|/.test(indexText(root)), "no blank line splits the table");
});

// ---------- The commit ----------

test("the commit is the short HEAD, with a plus when files outside product-design/ changed", () => {
  const root = project();
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  assert.equal(readCommit(root), "—");
  git("init", "-q");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Test");
  git("config", "commit.gpgsign", "false");
  fs.writeFileSync(path.join(root, "index.html"), "<p>one</p>");
  git("add", ".");
  git("commit", "-q", "-m", "first");
  const head = git("rev-parse", "--short", "HEAD");
  assert.equal(readCommit(root), head);
  fs.writeFileSync(path.join(root, "product-design", "DECISION_LOG.md"), "# Decision Log\n\nchanged\n");
  assert.equal(readCommit(root), head, "a change inside product-design/ alone is not a change to the product");
  fs.writeFileSync(path.join(root, "index.html"), "<p>two</p>");
  assert.equal(readCommit(root), `${head}+`);
  const result = add(root, { screen: "首頁", change: "x", image: image(png(2, 2)), date: "2026-12-08" });
  assert.equal(rowsOf(root)[0].commit, `${head}+`);
  assert.equal(result.outcome, "kept");
});

// ---------- list ----------

function three() {
  const root = project();
  const base = { date: "2026-12-08", commit: "abc1234" };
  add(root, { ...base, screen: "降價通知面板", feature: "降價通知", change: "第一版", folder: "alerts", image: image(png(2, 2, 1)) });
  add(root, { ...base, screen: "購物車頁", feature: "收藏清單", change: "多了入口", folder: "home", image: image(png(2, 2, 2)) });
  add(root, { ...base, screen: "訂單紀錄面板", feature: "訂單紀錄", change: "第一版", folder: "orders", image: image(png(2, 2, 3)) });
  add(root, { ...base, screen: "降價通知面板", feature: "降價通知", change: "空狀態只剩一句話", state: "沒有提醒", image: image(png(2, 2, 4)) });
  add(root, { ...base, screen: "降價通知面板", feature: "降價通知", change: "從舊版重建", mode: "rebuilt", date: "2026-11-30", image: image(png(2, 2, 5)) });
  return root;
}

test("the history of one feature or one screen, oldest first", () => {
  const root = three();
  assert.deepEqual(list(root, { feature: "降價通知" }).map((row) => [row.date, row.change]), [["2026-11-30", "從舊版重建"], ["2026-12-08", "第一版"], ["2026-12-08", "空狀態只剩一句話"]]);
  assert.deepEqual(list(root, { screen: "購物車頁" }).map((row) => row.file), ["home/2026-12-08-1.png"]);
  assert.equal(list(root).length, 5);
  assert.equal(list(root)[0].mode, "rebuilt");
  assert.deepEqual(list(root, { feature: "沒有這個功能" }), []);
  assert.equal(list(project()), null);
});

test("list prints one line a row, or JSON, and says so when there is nothing", () => {
  const root = three();
  const text = run(["list", root, "--feature", "降價通知"]);
  assert.equal(text.code, 0);
  assert.deepEqual(text.out.split("\n").map((line) => line.split("  ")[0]), ["2026-11-30", "2026-12-08", "2026-12-08"]);
  assert.match(text.out, /降價通知面板 \[沒有提醒\]  build  空狀態只剩一句話  history\/alerts\/2026-12-08-2\.png  \(2×2, abc1234, 降價通知\)/);
  assert.equal(JSON.parse(run(["list", root, "--screen", "訂單紀錄面板", "--json"]).out)[0].file, "orders/2026-12-08-1.png");
  assert.equal(run(["list", root, "--feature", "沒有這個功能"]).out, "no snapshot matches");
  assert.equal(run(["list", project()]).out, "no screen history yet");
  assert.equal(run(["list", project(), "--json"]).out, "[]");
});

// ---------- check ----------

test("check names a row without its file and a file without a row, and exits with 1", () => {
  const root = three();
  assert.deepEqual(run(["check", root]), { code: 0, out: "ok: every row has its file and every file has a row\nhistory: 5 snapshots of 3 screens, 320 bytes" });
  fs.rmSync(history(root, "home", "2026-12-08-1.png"));
  fs.writeFileSync(history(root, "orders", "stray.png"), png(2, 2, 9));
  const result = check(root);
  assert.deepEqual(result.missing.map((row) => row.file), ["home/2026-12-08-1.png"]);
  assert.deepEqual(result.unlisted, ["orders/stray.png"]);
  // A PNG directly under history/, or deeper than a screen's folder, is found as well.
  const loose = three();
  fs.writeFileSync(history(loose, "after-P0-1.png"), png(2, 2, 8));
  fs.mkdirSync(history(loose, "home", "old"));
  fs.writeFileSync(history(loose, "home", "old", "first.PNG"), png(2, 2, 7));
  assert.deepEqual(check(loose).unlisted, ["after-P0-1.png", "home/old/first.PNG"]);
  assert.equal(run(["check", loose]).code, 1);
  const text = run(["check", root]);
  assert.equal(text.code, 1);
  assert.match(text.out, /^missing: history\/home\/2026-12-08-1\.png \(the row of 2026-12-08, 購物車頁 \[default\]\)\nnot in the index: history\/orders\/stray\.png\nhistory: 5 snapshots of 3 screens, 256 bytes$/);
  assert.deepEqual(JSON.parse(run(["check", root, "--json"]).out), { missing: ["home/2026-12-08-1.png"], unlisted: ["orders/stray.png"], totals: { snapshots: 5, screens: 3, bytes: 256 } });
  assert.deepEqual(run(["check", project()]), { code: 0, out: "no screen history yet" });
});

// ---------- The command line ----------

test("add prints what was kept, the first-time note, and the totals", () => {
  const root = project();
  const first = run(["add", root, "--screen", "購物車頁", "--image", image(png(390, 844)), "--change", "改動前的樣子", "--mode", "baseline", "--folder", "home", "--date", "2026-12-08", "--commit", "0d8385b"]);
  assert.deepEqual(first, {
    code: 0,
    out: "kept: history/home/2026-12-08-1.png (390×844, 64 bytes)\nfirst: this is the project's first snapshot; say so once (screen-history.md › Saying It Once)\nhistory: 1 snapshot of 1 screen, 64 bytes",
  });
  const again = run(["add", root, "--screen", "購物車頁", "--image", image(png(390, 844)), "--change", "一樣"]);
  assert.deepEqual(again, { code: 0, out: "unchanged: the image is the same as history/home/2026-12-08-1.png; nothing was kept" });
  const big = ["add", root, "--screen", "購物車頁", "--image", image(png(780, 1688, 1, 1_600_000)), "--change", "放大", "--date", "2026-12-08", "--commit", "0d8385b"];
  assert.deepEqual(run(big), {
    code: 0,
    out: "size-mismatch: this image is 780×1688 and the previous snapshot of this screen and state (history/home/2026-12-08-1.png) is 390×844; nothing was kept. Render at 390×844 and add again, or add --resized when the viewport was changed on purpose",
  });
  const bigger = run([...big, "--resized"]);
  assert.match(bigger.out, /^kept: history\/home\/2026-12-08-2\.png \(780×1688, 1,600,000 bytes\)\nsize-changed: the previous snapshot of this screen and state is 390×844; kept because --resized was given\nlarge: over 1,500,000 bytes; .+\nhistory: 2 snapshots of 1 screen, 1,600,064 bytes$/);
  assert.equal(JSON.parse(run(["add", root, "--screen", "另一頁", "--image", image(png(2, 2)), "--change", "x", "--json"]).out).outcome, "kept");
});

test("a declined project is reported on the command line with exit code 0", () => {
  const root = project("Document Language: en (English)\n\nScreen history: declined 2026-12-08\n");
  assert.deepEqual(run(["add", root, "--screen", "Home", "--image", image(png(2, 2)), "--change", "x"]), {
    code: 0,
    out: "declined: this project keeps no screen history (DECISION_LOG.md, Screen history: declined); nothing was kept",
  });
});

test("an unknown command, an unknown option, and a missing value are usage errors", () => {
  const root = project();
  assert.throws(() => run([]), /Usage: node screen-history\.mjs add/);
  assert.throws(() => run(["remove", root]), /Usage:/);
  assert.throws(() => run(["list"]), /Usage:/);
  assert.throws(() => run(["list", root, "--colour", "x"]), /Unknown option --colour/);
  assert.throws(() => run(["add", root, "--screen"]), /--screen needs a value/);
});

test("run as a process: an error goes to stderr with exit code 1, also through a symlink", () => {
  const root = project();
  const failed = spawnSync(process.execPath, [SCRIPT, "add", root, "--screen", "Home", "--image", image(Buffer.from("plain text"), "note.png"), "--change", "x"], { encoding: "utf8" });
  assert.equal(failed.status, 1);
  assert.equal(failed.stdout, "");
  assert.match(failed.stderr, /note\.png is not a PNG file/);
  const link = path.join(temporary("screen-history-link-"), "screen-history.mjs");
  fs.symlinkSync(SCRIPT, link);
  const listed = spawnSync(process.execPath, [link, "list", root], { encoding: "utf8" });
  assert.equal(listed.status, 0);
  assert.equal(listed.stdout.trim(), "no screen history yet");
});
