# Screen History

How a screen came to look the way it does can only be shown with pictures of how it looked. The decision log keeps why each change was made; this file keeps what each change looked like: one screenshot of every screen a request changed, in the target project's `product-design/history/`, with one row each in `history/INDEX.md`. The script `scripts/screen-history.mjs` stores the image, names the file, writes the row, and records the commit. The index is not read, and never edited by hand, in the course of UI work.

## When To Read

| Moment | Read |
| --- | --- |
| `build`, `fix`, or `feature-change` is about to change a screen, or `review` has rendered the core-task screens | Keeping A Snapshot |
| The person does not want screenshots kept, wants them kept again, or asks to delete them | Declining |
| Someone asks how a screen or a feature came to look the way it does | Reading The History |

## Keeping A Snapshot

A snapshot is the screen as it is handed over: taken after the result has been looked at and corrected ([visual-craft.md](visual-craft.md) › Look At The Result), never a state in between.

1. **Before changing a screen that exists,** list what is kept of it:

   ```
   node <this skill's folder>/scripts/screen-history.mjs list <project root> --screen "<screen>"
   ```

   When no row holds the state about to change and the screen can be rendered, render it as it is and add that image with `--mode baseline` and a Change sentence saying that this is the screen before the change (「改動前的樣子」). A screen this request makes new has no baseline, and a state that already has a row needs none.
2. **After the self-check,** add one snapshot for each screen the request changed, in the state where the change shows:

   ```
   node <this skill's folder>/scripts/screen-history.mjs add <project root> --screen "<screen>" --state "<state>" --feature "<feature>" --mode <mode> --image <png> --change "<one sentence>"
   ```

- **Which screens.** In `build`, in `fix`, and in a `feature-change` that changes what a screen shows: every screen the request changed. In `fix` the `after-<ID>.png` of an applied finding serves, and its `before-<ID>.png` is the baseline when the screen has none. In `review`: each core-task screen that was rendered, in its default state, with `--mode review`. At most six snapshots for one request, the screens of core tasks first.
- **Which state.** The state where the change shows. A change inside a sheet, a dialog, an expanded row, an empty list, or an error is taken with that state on screen, and `--state` names it as `EXPERIENCE_MAP.md` › Screens And States does (「優惠券面板開啟」, 「沒有提醒」). The state a screen opens in is `default`, which `--state` holds when left out. Each state of a screen has its own timeline. When one change shows in several states of a screen, keep the state it opens in and at most one other, the one where the change shows most.
- **Names.** Write `--screen`, `--state`, and `--feature` as `EXPERIENCE_MAP.md` writes them in Screens And States and the Feature Registry, without what a cell adds in parentheses, so that every snapshot of one screen is found under one name. With a screen's first snapshot give `--folder <name>` in lowercase letters, digits, and hyphens (`home`, `alerts-sheet`); later ones find the folder themselves.
- **Same view.** Render at the pixel size of the screen's earlier snapshots, which `list` shows. For a first one, render at the target viewport from the brief, at that size and not a multiple of it; when the brief gives a range or no height, use the size the project's other snapshots have, and otherwise 390 by 844 for a phone screen and 1440 by 900 for a desktop one. When the script answers `size-mismatch`, it kept nothing: render again at the size it names and add again. Only when the viewport was changed on purpose, add `--resized`.
- **Sample data.** Take snapshots with sample or test data only. Keep none of a screen that shows real customer data, and say so.
- **The Change sentence.** One sentence, in the document language, on what a viewer sees on this snapshot that the one before it did not show: 「右上角多了『提醒』」, 「空狀態只剩一句話和一個按鈕」. Not which documents changed, and not why: the reason stays in `DECISION_LOG.md`, in the entry of the same date and mode that names the screen.
- **What the script answers.** `kept` with the file. `unchanged` when the image is the one already kept for that screen and state, and `declined` when the project keeps no history: neither needs anything more. `size-mismatch` as above. A `large` line asks for a render at the viewport's own size next time. The reply says nothing about snapshots, except the one sentence below.
- **Cannot render.** No snapshot and no row; never draw or simulate a screen. The Check sentence already says that the screen could not be rendered.
- **Never blocks.** A snapshot that cannot be taken or stored does not hold back the requested change.

### Saying It Once

When the script answers `first`, the project has just started keeping its history. Say so once, in one sentence after the Check sentence of the reply:

「已開始把改過的畫面留在 `product-design/history/`，之後可以整理成這個功能的演變；不想留的話說一聲。」

Never say it again in that project.

## Declining

- **The person does not want screenshots kept.** Add the line `Screen history: declined <YYYY-MM-DD>` to `DECISION_LOG.md`, after its other header lines and separated from them by a blank line. This resolves no mode and appends no log entry: the line is the record. Reply in two sentences: that no more are kept, and that the ones already kept (say how many) stay until the person asks to delete them. From then on skip the listing, the baseline, and `add` altogether, and do not ask again; the script answering `declined` only guards a session that missed the line.
- **They want them deleted as well.** Delete `product-design/history/` only when asked to in words, and say what was deleted.
- **They want them kept again.** Remove the line. The next changed screen starts with a baseline where it has none.

## Reading The History

`history/INDEX.md` is not one of the core documents and is not read before UI work. When someone asks how a screen or a feature came to look the way it does, list its rows, oldest first:

```
node <this skill's folder>/scripts/screen-history.mjs list <project root> --feature "<feature>"
```

Open the images the answer needs, and take the reason for each step from the `DECISION_LOG.md` entry of the same date and mode that names the screen, looking in `log/<YYYY>.md` for dates the log no longer holds. A step without a snapshot is told from its log entry alone, and said to have no picture. `check <project root>` reports a row without its file and a file without a row. A request to present or film that history is the mode `story` ([story.md](story.md)).
