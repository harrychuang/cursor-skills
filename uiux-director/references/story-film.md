# Story Film

The video of a story. Not the slides played one after another: a film with a beat, in which the people who decided are heard on the left, the product changes on the right as each decision lands, the day's clock runs along the bottom, and the decision log counts up at the top. Every film made with this skill has the same format, so that a team learns to read it once. The film tells the same steps as the story's slides ([story.md](story.md)), and holds nothing more: the decisions the log records, in the words of the person who made them, and the pictures the project keeps.

A film file (`product-design/stories/<story>.film.json`) says what happens, chapter by chapter. `scripts/story-film.mjs` times it on the beat, builds the page that draws any moment of it, photographs that page frame by frame with the browser already on the machine, and joins the frames with ffmpeg, or with Blender's own encoder where there is no ffmpeg.

## When To Read

| Moment | Read |
| --- | --- |
| A video of a story is asked for, or the offer of one is accepted | The Format, Making The Film |
| The film file is being written | Writing The Film |
| The film should show the product running, as it does today | A Clip Of The Product |
| The film is rendered, or a tool it needs is missing | Rendering |

## The Format

One stage of 1920 by 1080, in the product's own colors and faces ([story.md](story.md) › The Project's Look). Its parts, in the order a viewer meets them:

- **Opening** (12 beats). The product's name, large, in its display face; under it one line on what the film shows; then the three who act in it, one on each beat, each with its shape and what it does: the person who decides (a dot in the text color), the AI (a triangle in the quiet color), and uiux-director (a square in the accent). When the decisions were put into words (Writing The Film), the line that says so stands under them.
- **Chapters.** One for each stage of the work, three to eight, each starting on a bar line, its number and name small at the top left (`01 ── 初版探索`).
- **The conversation**, on the left, 600 pixels wide, growing upward from the bottom, older lines fading out at the top:
  - *A decision*: a bubble in the text color, its words typed in at 24 characters a second (never longer than 1.4 seconds), under a line that names who decided, the kind of decision as a small chip, and the time. A numbered badge on the bubble matches the ring it draws on the canvas.
  - *What the AI did*: one quiet line behind a triangle.
  - *What uiux-director wrote*: a card with the accent along its left edge: what was done (「寫入設計慣例」), what it says, and a chip, 「已確認」 or 「待確認」. A later decision that confirms it turns the chip, with a small pulse.
- **The canvas**, on the right, 1040 by 760, centered at (1280, 510). Only the product's own pictures, moved and never drawn: a grid of tiles that pop in on sixteenths; the tiles that changed flipping to their new picture; rings that draw themselves around what a decision is about (the attention color for something to change, the accent for something to keep) with the bubble's number; one picture wiped into the next, left to right; the earlier picture shrinking into a corner, marked 「之前」, when the change is one of size; one picture for each beat when a state is toggled (day, night, rain); a page scrolling inside a browser frame; a flash for a photo; a ripple for a click; a few seconds of the product running, with the cursor. Each picture carries a stamp at its top left: the time it was made and what it shows.
- **The record's count**, top right: uiux-director's square, 「決策紀錄」, and a two-digit number that rolls to the real entry number each time a beat records one. When the AI chose something nobody confirmed, a 「待確認」 tag flies from the canvas into it, and stays beside the number from then on.
- **The day's clock**, along the bottom: a line with the day's hours, a dot that moves to the time of each decision, AI line, and record, a small dot above the line for each decision and a small square in the accent below it for each record.
- **Totals** (8 beats): up to four numbers counted from the documents today (decisions, conventions in use, open questions), counting up, the first in the accent, each with a word and a plain caption; under them, the key to the clock's marks.
- **Closing card** (10 beats): one sentence, the product's name, the date, and the line about the words.

**Rhythm.** Everything happens on a beat: a chapter on a bar line, a picture on a beat, a tile on a sixteenth. The beat is the film file's `bpm`; with music, the music's tempo, so that the cuts fall on the music. A decision is held three to seven beats by its length, a picture two to four, an AI line two, a note three. A film runs one to two minutes; past 150 seconds `build` says `long`.

## Making The Film

1. **The story first.** A film tells a story file's steps: make the story by [story.md](story.md) › Making A Story, and look at its slides, before the film.
2. **Draft.**

   ```
   node <this skill's folder>/scripts/story-film.mjs draft <project root> <the story file>
   ```

   writes `<story>.film.json` next to the story file: one chapter for each step, with its headline as a decision, its pictures (the one before, wiped into this one), and its reason as a note; the totals counted from the documents; the story's look; the closing line.
3. **Write it** by Writing The Film.
4. **Build.**

   ```
   node <this skill's folder>/scripts/story-film.mjs build <project root> <the film file>
   ```

   writes `<story>.film.html` next to it and prints the length, when each chapter starts, and what it could not do as written: a color of the look that does not read on the page and what took its place, a clock that would run backwards, a film that is `long`. Fix the film file and build again when a line names a mistake.
5. **Look at it.** `stills <the film page> --at <seconds,...>` photographs the moments named: take the start of each chapter and the busiest beat of each (the most lines on the left and a picture moving on the right), and look: no line cut off or broken inside a word, every picture sharp, no stamp over a ring, the clock never running backwards, the colors and faces the product's. Correct the film file, build, and look again, once.
6. **Render**, by Rendering.
7. **Hand it over.** The film's path, its length, the encoder that joined it, whether it has music, which moments were looked at (the film itself was not watched), and its size, with the same note on keeping videos in git as story.md › The Video.

A film is rebuilt, not edited: change the film file and run `build` and `render` again.

## Writing The Film

Nothing in a film is invented, as in a story. The film file holds:

- **`chapters`.** The story's steps grouped into the stages the log shows (three to eight), in their order. A chapter's `title` names what the stage did, in at most six Chinese characters or 24 letters (「造型收斂」, "Shape language").
- **`say`**, a decision: what the person decided, in their words from this session's conversation when it holds them, otherwise the entry's Change in plain words. One decision for each line; at most about 28 Chinese characters, broken with `\n` between phrases, never inside a word or a name. `category` is the kind of decision in two to four characters (專案方向, 世界觀, 造型語言, 設計審查, 角色設計, 配色, 互動, 版面, 鏡頭, 確認); `time` is the time the conversation gives, and is left out when nothing gives one; `by` names who decided when it was someone other than `people.decider`. A decision that confirms a waiting note has `confirms`, true or the words of the turned chip.
- **Putting decisions into words.** A person's words may be shortened and made plainer, with the time and the meaning unchanged; never given a reason the log does not hold, never made to say what they did not. When any line was reworded, set `wording` to `edited` and `disclosure` to one sentence that says so (「片中的設計師決策依當日對話整理，時間與原意不變」): `build` refuses an edited film without it, and the opening and the closing show it. Words that should not leave the team stay out, as in a story's sample data.
- **`ai`**: what the AI did, in one line, from the entry or the commit. `open: true` when it chose something nobody has confirmed, as the log's Open Questions say: the 「待確認」 tag flies.
- **`note`**: what uiux-director wrote down. `label` is the act (「建立決策紀錄」, 「寫入設計慣例」, 「標記 AI 的自行判斷」, 「慣例只停用、不覆寫」), the text what it says, `status` its status in the document today; a note left `unconfirmed` sends the tag too.
- **`record`**: the numbers of the entries a beat added, counting the entries of `log/` first, as the log holds them; on a beat of its own or beside another action. The count shows nothing a beat does not record.
- **The canvas.** Every picture is a path under `product-design/`: a snapshot in `history/`, a picture rebuilt by story.md › Without Snapshots, or a clip. `{ "src": ..., "crop": [x, y, width, height] }` shows a part of one, in parts of its size. Never a drawn, generated, or retouched picture. The move follows what changed:

  | What changed | Beat |
  | --- | --- |
  | Many objects at once | `grid` of their pictures, then `flip` the tiles that changed (`[[tile, picture], ...]`, tiles counted from 0) |
  | What a decision points at | `mark` `{ "tile": n }`, or an area `[x, y, width, height]` of the picture, with the bubble's `number`; `tone` `keep` for what stays |
  | One screen, before and after | `show` the after with `transition` `wipe` |
  | Its size or its scale | `show` with `transition` `shrink` |
  | A state switched back and forth | `cycle` of its pictures, with `labels` |
  | A web page | `show` a list of its pictures with `frame` `browser`: it scrolls from one to the next |
  | A photo taken, a place clicked | `flash`; `tap` `[x, y]` |
  | How it behaves today | `clip` (A Clip Of The Product) |

  `label` and `time` on a picture are its stamp; a picture's time is when it was made, and does not move the clock. `together: true` starts a beat with the one before it: the picture that answers a decision arrives while the decision is typed.
- **Rhythm.** `bpm`: the music's tempo when there is music (ask the person when the file does not say), otherwise leave it out. Leave `beats` to the script; give `beats` or a `pause` only where a viewer needs a breath, before the turn of a chapter.
- **`totals`, `closing`, `people`, `title`, `subtitle`, `date`.** The totals `draft` counted, each with a plain caption; one closing sentence on what the record did for this team, claiming nothing the documents do not show; `people` as the team calls them (`decider` 「設計師」 or 「PM」, as the log's Designer line and Team say); the product's name as the product writes it; one line on what the film shows; the date of the last step.
- **Language.** The document language. The product's own names stay as the product writes them.

## A Clip Of The Product

A few seconds of the product as it runs today, as the browser paints it, optionally with a drag across it, so that the film can end on the real thing.

```
node <this skill's folder>/scripts/story-film.mjs clip <address> --out <project root>/product-design/stories/<story>-clip --seconds 5 --drag "x0,y0 x1,y1"
```

- Only a page on this machine (`localhost`, `127.0.0.1`, or a file). Use the product's preview when it is running; when it is not, start it the way the project starts it, on a port nobody uses, and stop it afterwards. Never start, stop, or reload a server someone else is running.
- The drag's points are pixels of the page at `--size` (1440x900 by default). `--settle` gives a slow page time to load.
- The folder holds about 30 pictures a second and `clip.json`; name it in a `clip` beat by its path under `product-design/`.

## Rendering

```
node <this skill's folder>/scripts/story-film.mjs render <the film page> [--music <file>]
```

writes `<story>.film.mp4` next to the page: H.264, 1920 by 1080, 30 frames a second.

- **What it needs.** A Chromium browser and Node 22 or later, and an encoder: ffmpeg, or Blender, which carries its own. Both are looked for where they are usually installed and on the PATH; `--ffmpeg` and `--blender` name one. Nothing is installed.
- **Music** only from a file the person gives, or names among the project's files. It is cut to the film's length and faded out over the last two seconds. Never download, generate, or choose music; without a file the film is silent, and the reply says so.
- **What it answers.**

  | Answer | What happened | Say |
  | --- | --- | --- |
  | `film:` | The film was made | Its path, length, encoder, music or silent |
  | `no-encoder` | No ffmpeg and no Blender: the frames were kept in a folder | That no film was made, where the frames are, and ask whether to install ffmpeg, naming a command that works here |
  | `no-chrome`, `old-node` | Nothing was photographed | What is missing; install nothing without asking |
  | `chrome-failed`, `encoder-failed` | The tool stopped, with what it said | That and the next step; no half-made film is left |

- **Not watched.** The agent cannot watch a film. Report the stills that were looked at in Making The Film, and that the film itself was not watched.
