# Story

How a screen or a feature came to look the way it does, told to people who were not in the conversations: one page to present from, and a film of how the decisions were made. The slides give each step the screen before and after, what a viewer sees changed, why, and who decided. The film plays the same story as it happened: what a person said, in their own words, beside the screen it was about; what the AI changed; and the record uiux-director kept of it, in design terms, step by step along a time line. The pictures come from `product-design/history/` ([screen-history.md](screen-history.md)) and the words from `DECISION_LOG.md`; a story adds nothing to either. The script `scripts/story.mjs` gathers both, builds the page in the product's own style, and photographs and films it.

`story` changes no UI source files and no design document. It writes only to `product-design/stories/`, and appends no `DECISION_LOG.md` entry, because a story decides nothing. The one thing it may add to a design document is the Team row of the person in the conversation ([roles.md](roles.md) › Who Is In The Conversation).

## When To Read

| Moment | Read |
| --- | --- |
| Someone asks to present, show, or film how a screen or a feature evolved (迭代, 演變, 演化, 設計決策的過程, "how did this screen get here", for a talk or a team review) | Making A Story |
| No snapshot of it is kept, or the snapshots start later than the feature did | Without Snapshots |
| A video is asked for, or offered and accepted | The Video |

## Making A Story

1. **What it is about.** One feature, named as `EXPERIENCE_MAP.md` › Feature Registry names it, or one screen, named as Screens And States names it. A request that fits neither is asked one question that names the two closest. A feature's story follows it across every screen it touched; a screen's story follows that screen whatever feature changed it.
2. **Draft.**

   ```
   node <this skill's folder>/scripts/story.mjs draft <project root> --feature "<feature>"
   ```

   or `--screen "<screen>"`, with `--state "<state>"` for one state only and `--name <slug>` for the file name. It writes `product-design/stories/<YYYY-MM-DD>-<slug>.json` with one step per kept snapshot, oldest first, each with the snapshot before it, and prints the log entries of the steps' dates. It also reads the project's style sheets for its design tokens (The Product's Style) and fills each step's `chapter` and, where git or the snapshot gives it, `at`. A log entry that names the subject and that no snapshot tells becomes a step without a picture, its headline left to write. When it answers `no screen history yet` or `no snapshot matches`, nothing was written: go to Without Snapshots. When it answers `pictures start on <date>`, the story begins before its pictures do: write it as below, and close the reply as Without Snapshots says.
3. **Write it.** Fill the story file by Writing The Story below.
4. **Build.**

   ```
   node <this skill's folder>/scripts/story.mjs build <project root> <the story file>
   ```

   The page is written next to the story file with the same name and `.html`, every picture and font inside it, so that the one file can be sent or opened without the project. The paths `draft` and `build` print start at the project root. A `no-reason`, `no-picture`, `marks`, `style`, `accent`, or `long` line says what the page shows in its place; fix the story file and build again only when the line names a mistake.
5. **Look at it.** When the host can render a page, open the title slide, the step with the longest text, and the last slide (the address ends in `#still-1`, `#still-<n>`, which shows a slide at rest) at 1920 by 1080 and look: nothing cut off, the pictures sharp, the words readable from the back of a room, the rings on what changed. Correct the story file and build again, once. When it cannot be rendered, say that the page was not looked at.
6. **Hand it over.** In the reply: the page's path and how to open it (in a browser; `open <path>` on macOS), how to present from it (← → to move, F for full screen, P to play the film, Esc to come back to the slides), how many steps it has, and which steps have no reason or no picture. Then one offer, in one sentence: the video, unless it was asked for (The Video); or, when steps older than the first picture are told from the log, rebuilding those screens (Without Snapshots). The offer is a statement the person can take up (「要的話，我可以…」) and the reply's only offer: any other offer, the one pass through the open questions included, waits. A question that is due in this reply, such as the role question, is asked after it.

A story is rebuilt, not edited by hand: change the story file and run `build` again. A later story of the same subject is a new file with its own date; earlier ones stay.

### Writing The Story

Nothing in a story is invented. Every sentence is taken from the documents and shortened; a person's words are quoted, never made up.

- **`why`.** From the log entry of the step's date and mode that names its screen, among the entries `draft` printed: its Reason, in the design terms the log writes it in ([design-terms.md](design-terms.md)), shortened to one or two sentences. Keep each term with its plain meaning, so that a person outside the team follows it, and leave out the entry's `原話：…`, which becomes `said`. No token names, file names, check IDs, or convention IDs without their words (「照『按鈕用動詞開頭』的慣例」, not 「照 WORD-1」). An older entry written in plain words is used as it is: never rewrite a reason the log does not give in terms. When no entry gives a reason, leave it empty: the slide then says that the log gives none. Never write a likely reason.
- **`said` and `saidBy`.** The words that started the step, as the person said them: the entry's `原話：…`, the Answer of a designer check, or words the entry quotes. One sentence, at most 60 characters, without quotation marks; `saidBy` is who said it, as the Team names them (「設計師 Amy」, 「PM」). Leave both empty when the documents keep no such words: the film then shows the AI's change and the record without a person's line. Never put the `why` in someone's mouth.
- **`decidedBy`.** Who the entry names as confirming, as it says it (「PM（對話中）」, 「設計師 Amy」). When the entry says the agent chose and nobody has looked yet, say that (「AI 選的，還沒有人確認」).
- **`status`.** `confirmed` or `unconfirmed`, as the document that holds the decision says today, not as it was on the step's date. Empty when the documents do not say. When an entry confirms one part and leaves another open, give the status of what the headline says, and say the rest in `decidedBy`. An `unconfirmed` step is counted in the film as waiting.
- **`headline`.** What a viewer sees on this picture that the one before did not show, in at most 24 characters of Chinese or 60 of English. `draft` fills it from the snapshot's Change sentence; shorten it, and never widen it to something the picture does not show. The film shows it as the AI's line.
- **`chapter`.** The few words the film shows over the step, at most 16 characters. `draft` gives the feature the snapshot was kept for, or the screen; steps of one feature in a row share it.
- **`at`.** The time of day of the step, `HH:MM`, from the commit or the snapshot, as `draft` found it; fill it from the log when an entry gives a time, and leave it empty otherwise. With every step on one date, the film's time line runs through the hours of that day; across several dates it runs through the days.
- **`convention`.** `true` when the step's entry wrote a convention into `DESIGN_CONVENTIONS.md` (its Change names the convention's section). The film labels its record 「寫成設計慣例」 and counts it at the end.
- **`basis`, `options`, `chosen`.** Where the entry or the decision board names the principle or convention it followed (`basis`, in its words), and the options that were weighed (two to four short texts, `chosen` the one taken, counted from 0). Leave them out when the documents do not give them.
- **`focus`.** Left out. `build` rings where the two pictures differ; give boxes by hand (`[x, y, width, height]` in the picture's pixels) only when `build` says it could not, or rings the wrong place.
- **Steps.** Keep the order. Leave out a step whose two pictures a viewer could not tell apart from a seat in the room, and when `build` answers `long`, the steps that matter least to the story, until about twelve remain; say in the reply how many were left out. A `baseline` step in the middle of the story, which `draft` marks, is left out and not counted: the next step of that screen and state shows its picture as the one before. A `rebuilt` step that `draft` marks is the picture of a step of its date without one, when it shows that step's change: give that step its `image`, `before`, and `commit`, and leave the rebuilt step out, uncounted. Apart from that, never merge two steps into one, and never add a step that has neither a snapshot nor a log entry.
- **A step without a picture.** `draft` made it from one log entry, which its line names; its slide says that no picture was kept. Write its `headline` from that entry: what the screen showed afterwards that it had not shown before. An entry changed the screen when it says that something a person sees on it was added, removed, moved, reworded, or resized. Leave the step out when its entry did not (a plan, a token, a document) or when a step with a picture already tells that entry, and count it with the steps left out. An entry that did and has no step, because it does not name the screen or because the pictures of its date show another change, is added by hand: a step with its `date`, `screen`, and `headline`, the `mode` its entry gives, and no `image`.
- **The first step.** A `baseline` or `rebuilt` step that opens the story is where it starts, not a decision; its `why` says what the screen was for at that point, from the brief or the direction, or stays empty.
- **`title`, `product`, `subtitle`.** The feature or screen as the map names it; the product's name from `PRODUCT_BRIEF.md`, empty when the brief gives none; one sentence that says who uses this and for what, from the brief, and what the story shows.
- **`now`.** Up to four sentences on where it stands today, from `EXPERIENCE_MAP.md`: what is on the screen, and the counted steps of the core tasks it serves.
- **`open`.** The Open Questions rows that name this screen or feature, up to four, each in one plain sentence. This is what the audience can still change. With more than four, take the ones about a step of this story first, and say in the reply how many more the log holds.
- **`closing`.** Left out: the film closes with its own line, which credits the designer when one said or decided a step, and the team otherwise. Write one only when the person asks for other words.
- **Language.** The story is written in the document language. The script sets the page's own labels from the `language` line of the story file.
- **Sample data.** A story shows only what the snapshots hold, which is sample data ([screen-history.md](screen-history.md) › Keeping A Snapshot). When the person says the story is for people outside the company, check its words and pictures for names and numbers that should not leave it, and say in the reply that it was checked.

## The Product's Style

The slides and the film are dressed in the product's own design system, so that the story looks like the product it is about.

- **What `draft` reads.** The M3 system tokens in the project's style sheets: the colors of the light and the dark scheme (background, surfaces, text, outline, primary, error, the inverse colors the people's words sit on, and a container for what waits), the brand and plain typefaces and the font files the product's own `@font-face` rules load, the large and small corners, and the standard easing curves and medium duration. It writes them into the story file as `style`, with `from` naming the sheets, and says what it found in its `style:` line. Check them against `DESIGN_DIRECTION.md` › Material Design 3 Token Plan, and correct a value the sheet got wrong; the file holds colors as `#rrggbb`, by role.
- **No tokens.** When the sheets declare none, the file gets `theme` and `accent` instead: fill `accent` with the primary of the Token Plan (its dark-theme value when the page is dark), or leave it empty for a neutral page. `theme` is `light` unless the person says the room is dark.
- **The scheme.** `style.scheme` is the one the page uses: the light scheme when the product has one, unless the person asks for a dark page.
- **What `build` changes.** A color that cannot be read on what it sits on (text under 4.5:1, marks under 3:1) is moved, in small steps, toward the color that reads best there, keeping its hue; each `style:` line says which and to what. A typeface that the page cannot carry (loaded from a server, or too large) shows a fallback unless it is installed, and `draft` says so in a `fonts:` line. None of this is a mistake to fix.

## The Film

The page's film view, opened with P on the page or at the address ending in `#reel`, plays the story as a record of how it was decided. Nothing is said aloud: every line is on screen, timed to be read.

- **Opening.** The title, the product, the subtitle, and who did what: the people who brought the ideas and decided (from `saidBy`), the AI that changed the screens, and uiux-director that recorded each decision.
- **Each step,** on the left as a conversation and on the right as the screen: the chapter and its number; the screen before, with numbered rings in the product's error color on what the step is about; the person's words typed out, with the same number; the AI's change, as the screen becomes the new one and rings in its primary color mark what changed; the two side by side, labelled 之前 and the step's time; and uiux-director's record of the decision in design terms, with its basis, the options weighed, and who confirmed it. The counter of records goes up by one, and a step still waiting lights the 待確認 chip.
- **The time line** along the bottom shows where the story is: a dot for each thing a person said, a square for each record.
- **Closing.** Where it stands today and what is still open, then the count of decision records, conventions written, and decisions waiting, and the closing line.

A step takes about ten to fifteen seconds, set by how much there is to read; a story of twelve steps runs about three minutes. `speed` in the story file (0.5 to 2, default 1) is how fast a viewer is taken to read: 0.8 gives each line a fifth more time.

## Without Snapshots

Snapshots are kept from the day this skill first changed a screen in the project. What a subject went through before that is in the log, without pictures.

- **No picture of the subject at all.** `draft` answers `no screen history yet` or `no snapshot matches`, and says how many log entries name the subject. Say in one sentence that no picture of it is kept, and since when the project keeps pictures, or that it keeps none yet. Then offer the two ways, as the reply's one question: a story told from the log alone, every slide saying that no picture was kept (`draft ... --log`), or rebuilding the screens from the project's git history first, which takes longer and works only where the old versions can still be run. Write nothing before the answer. When no log entry names the subject either, there is nothing to tell: check the name against the map, and ask.
- **Pictures that start later than the log.** `draft` answers `pictures start on <date>` and has made the earlier entries steps without a picture. Tell the story with them. The reply says from which date pictures exist and how many steps have none, and its one offer is rebuilding those screens from git, in place of the video. Before offering, ask git what it holds (`git log -1 --format=%h --until="<date> 23:59"` for each day without a picture), and offer only the days that have a commit: one picture for each of those days, of the screen as the code stood at the end of that day.
- **Rebuilding,** after a yes. A commit holds the screen as it stood at the end of a day, so a day gives one picture for each state: it belongs to the day's last step in that state, and the day's earlier steps stay without one. For each such step: find the last commit of its date, export it to a temporary folder outside the project (`git archive <commit> | tar -x -C <folder>`), run that copy with what the project already has installed, render the screen at the pixel size of the kept snapshots, and look at it. When it shows the step's change, keep it with `screen-history.mjs add ... --mode rebuilt --date <the entry's date> --commit <commit>`, with the step's state, as `--feature` the feature its entry names, in the entry's words, so that a later draft finds the picture's entry by itself, and a Change sentence that says what the picture shows. When it does not, because the change was committed on a later day, the step stays without a picture. Then delete the temporary folder, write each kept picture into its step of the story file (`image`; as `before`, the picture of the earlier step of that screen and state, when there is one; and the next step of that screen and state takes the new picture as its `before`), and build again. The story is not drafted again.
- **A project that keeps no screen history.** With `Screen history: declined` in the log, `add` keeps nothing. Do not offer rebuilding: say in one sentence that pictures can be rebuilt once keeping is turned on again ([screen-history.md](screen-history.md) › Declining).
- **Limits.** Never check an old commit out in the working folder, never install anything to make an old version run, and never draw, simulate, or edit a picture. A commit that does not run, a state that can only be reached through an interaction the old version does not offer, and a date with no commit get no picture: the step stays, and says so. A state is reached by pressing the old version's own controls in the browser already on the machine, never by changing its code or its data. Rebuilt pictures show the screen as the code was on that date, which is not always what the team saw; the index marks them `rebuilt`, and the slide says so.

## The Video

```
node <this skill's folder>/scripts/story.mjs video <the story page>
```

writes the film (The Film) as an MP4 next to the page, 1920 by 1080 at 30 frames a second. `--speed <n>` sets how fast it reads for this video only; `--music <file>` plays a track under the whole film, from its start again when it is shorter, fading in and out. Without `--music` the film is silent. `frames <the story page>` writes one PNG of each slide instead, for a deck in Keynote, PowerPoint, or Google Slides. The page is the one this conversation built; when `stories/` holds several of the subject and none was built here, take the newest and name it in the reply.

- **What it needs.** A Chromium browser (Chrome, Edge, Brave) and `ffmpeg`, both already on the machine. The script looks for them and installs nothing. Drawing the film takes about as long as the film runs, or a little longer; run it where a long command is allowed to finish.
- **Music.** Only a track the team gives, or one they say they may use: never download one, and never take one from another project. Say in the reply that the film is silent when no track was given, and how to add one.
- **`no-ffmpeg` or `no-chrome`.** No video was made. Say so, say that the page is ready to present from and plays the film itself (P), that `frames` still works when only ffmpeg is missing, and ask whether to install what is missing, naming a command that works on this machine (`brew install ffmpeg` where Homebrew is there; where it is not, say that it is missing too). A path to an ffmpeg already on the machine does as well (`--ffmpeg <path>`). Install nothing before a yes.
- **`mpeg4`.** This ffmpeg has no H.264 encoder, so the film is MPEG-4. Say so in one sentence: some players do not open it.
- **Look at it.** The agent cannot watch a film, but it can look at moments of it: take three stills with the same ffmpeg (`ffmpeg -ss <seconds> -i <film> -frames:v 1 <still>.png`, in a temporary folder outside the project), at the first step's two pictures side by side, the record with the longest text, and the closing count, and look as in Making A Story step 5. Report what the script answered (steps, seconds, size) and say that the film was looked at only in those stills.
- **Size.** A video is larger than every other file in `product-design/`. Say where it is and that a team that keeps the folder in git may want to leave `.mp4` files out or use Git LFS.
