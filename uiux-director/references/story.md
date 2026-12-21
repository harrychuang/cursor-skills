# Story

How a screen or a feature came to look the way it does, told to people who were not in the conversations: one page of slides to present from, and a film of it when one is asked for, both in the product's own colors, typefaces, and words. Each slide is one step: the screen before and after, what a viewer sees changed, why, and who decided. The pictures come from `product-design/history/` ([screen-history.md](screen-history.md)) and the reasons from `DECISION_LOG.md`; a story adds nothing to either. The script `scripts/story-slides.mjs` gathers both and builds the page; `scripts/story-film.mjs` makes the film ([story-film.md](story-film.md)).

`story` changes no UI source files and no design document. It writes only to `product-design/stories/`, and appends no `DECISION_LOG.md` entry, because a story decides nothing. The one thing it may add to a design document is the Team row of the person in the conversation ([roles.md](roles.md) › Who Is In The Conversation).

## When To Read

| Moment | Read |
| --- | --- |
| Someone asks to present, show, or film how a screen or a feature evolved (迭代, 演變, 演化, "how did this screen get here", for a talk or a team review) | Making A Story |
| No snapshot of it is kept, or the snapshots start later than the feature did | Without Snapshots |
| The page or the film is drafted, or its colors or typefaces look like another product's | The Project's Look |
| A video is asked for, or offered and accepted | The Video |

## Making A Story

Use the slide renderer for new stories. For an existing story built with `story.mjs`, follow [the original player guide](story-legacy.md) and keep its JSON and HTML together. When creating a new edition, draft a separate file. Never build a different renderer over an existing page.

1. **What it is about.** One feature, named as `EXPERIENCE_MAP.md` › Feature Registry names it, or one screen, named as Screens And States names it. A request that fits neither is asked one question that names the two closest. A feature's story follows it across every screen it touched; a screen's story follows that screen whatever feature changed it.
2. **Draft.**

   ```
   node <this skill's folder>/scripts/story-slides.mjs draft <project root> --feature "<feature>"
   ```

   or `--screen "<screen>"`, with `--state "<state>"` for one state only and `--name <slug>` for the file name. It writes `product-design/stories/<YYYY-MM-DD>-<slug>.json` with one step per kept snapshot, oldest first, each with the snapshot before it, and prints the log entries of the steps' dates. A log entry that names the subject and that no snapshot tells becomes a step without a picture, its headline left to write. When it answers `no screen history yet` or `no snapshot matches`, nothing was written: go to Without Snapshots. When it answers `pictures start on <date>`, the story begins before its pictures do: write it as below, and close the reply as Without Snapshots says.
3. **Write it.** Fill the story file by Writing The Story below.
4. **Build.**

   ```
   node <this skill's folder>/scripts/story-slides.mjs build <project root> <the story file>
   ```

   The page is written next to the story file with the same name and `.html`, every picture inside it, so that the one file can be sent or opened without the project. The paths `draft` and `build` print start at the project root. A `no-reason`, `no-picture`, `accent`, or `long` line says what the page shows in its place; fix the story file and build again only when the line names a mistake.
5. **Look at it.** When the host can render a page, open the title slide, the step with the longest text, and the last slide (the address ends in `#still-1`, `#still-<n>`, which shows a slide at rest) at 1920 by 1080 and look: nothing cut off, the pictures sharp, the words readable from the back of a room. Correct the story file and build again, once. When it cannot be rendered, say that the page was not looked at.
6. **Hand it over.** In the reply: the page's path and how to open it (in a browser; `open <path>` on macOS), how to present from it (← → to move, F for full screen, P to play), how many steps it has, and which steps have no reason or no picture. Then one offer, in one sentence: the video, unless it was asked for (The Video); or, when steps older than the first picture are told from the log, rebuilding those screens (Without Snapshots). The offer is a statement the person can take up (「要的話，我可以…」) and the reply's only offer: any other offer, the one pass through the open questions included, waits. A question that is due in this reply, such as the role question, is asked after it.

A story is rebuilt, not edited by hand: change the story file and run `build` again. A later story of the same subject is a new file with its own date; earlier ones stay.

### Writing The Story

Nothing in a story is invented. Every sentence is taken from the documents, shortened and put in plain words.

- **`why`.** From the log entry of the step's date and mode that names its screen, among the entries `draft` printed: one or two sentences a person outside the team understands. Keep the design terms the entry uses, each with its plain meaning, and its `原話：…`, when it has one, at the end ([design-terms.md](design-terms.md)); an older entry written in plain words is used as it is, never rewritten into terms. No token names, file names, check IDs, or convention IDs without their words (「照『按鈕用動詞開頭』的慣例」, not 「照 WORD-1」). When no entry gives a reason, leave it empty: the slide then says that the log gives none. Never write a likely reason.
- **`decidedBy`.** Who the entry names as confirming, as it says it (「PM（對話中）」, 「設計師 Amy」). When the entry says the agent chose and nobody has looked yet, say that (「AI 選的，還沒有人確認」).
- **`status`.** `confirmed` or `unconfirmed`, as the document that holds the decision says today, not as it was on the step's date. Empty when the documents do not say. When an entry confirms one part and leaves another open, give the status of what the headline says, and say the rest in `decidedBy`.
- **`headline`.** What a viewer sees on this picture that the one before did not show, in at most 24 characters of Chinese or 60 of English. `draft` fills it from the snapshot's Change sentence; shorten it, and never widen it to something the picture does not show.
- **Steps.** Keep the order. Leave out a step whose two pictures a viewer could not tell apart from a seat in the room, and when `build` answers `long`, the steps that matter least to the story, until about twelve remain; say in the reply how many were left out. A `baseline` step in the middle of the story, which `draft` marks, is left out and not counted: the next step of that screen and state shows its picture as the one before. A `rebuilt` step that `draft` marks is the picture of a step of its date without one, when it shows that step's change: give that step its `image`, `before`, and `commit`, and leave the rebuilt step out, uncounted. Apart from that, never merge two steps into one, and never add a step that has neither a snapshot nor a log entry.
- **A step without a picture.** `draft` made it from one log entry, which its line names; its slide says that no picture was kept. Write its `headline` from that entry: what the screen showed afterwards that it had not shown before. An entry changed the screen when it says that something a person sees on it was added, removed, moved, reworded, or resized. Leave the step out when its entry did not (a plan, a token, a document) or when a step with a picture already tells that entry, and count it with the steps left out. An entry that did and has no step, because it does not name the screen or because the pictures of its date show another change, is added by hand: a step with its `date`, `screen`, and `headline`, the `mode` its entry gives, and no `image`.
- **The first step.** A `baseline` or `rebuilt` step that opens the story is where it starts; its `why` says what the screen was for at that point, from the brief or the direction, or stays empty.
- **`title`, `product`, `subtitle`.** The feature or screen as the map names it; the product's name from `PRODUCT_BRIEF.md`, empty when the brief gives none; one sentence that says who uses this and for what, from the brief, and what the story shows.
- **`now`.** Up to four sentences on where it stands today, from `EXPERIENCE_MAP.md`: what is on the screen, and the counted steps of the core tasks it serves.
- **`open`.** The Open Questions rows that name this screen or feature, up to four, each in one plain sentence. This is what the audience can still change. With more than four, take the ones about a step of this story first, and say in the reply how many more the log holds.
- **`style`.** The product's colors and typefaces, which `draft` filled from the project: check them by The Project's Look. With a `style` that names a background, its lightness sets the page's theme.
- **`accent` and `theme`,** in a story file without `style`. `accent` is the product's primary color from the Token Plan: its dark-theme value when the direction has a dark theme, otherwise the primary itself, and empty when the direction has none. `build` puts a neutral mark in place of a color that does not show on the page, and says so. `theme` stays `dark` unless the person says the room is bright or asks for a light page.
- **Language.** The story is written in the document language. The script sets the page's own labels from the `language` line of the story file.
- **Sample data.** A story shows only what the snapshots hold, which is sample data ([screen-history.md](screen-history.md) › Keeping A Snapshot). When the person says the story is for people outside the company, check its words and pictures for names and numbers that should not leave it, and say in the reply that it was checked.

## Without Snapshots

Snapshots are kept from the day this skill first changed a screen in the project. What a subject went through before that is in the log, without pictures.

- **No picture of the subject at all.** `draft` answers `no screen history yet` or `no snapshot matches`, and says how many log entries name the subject. Say in one sentence that no picture of it is kept, and since when the project keeps pictures, or that it keeps none yet. Then offer the two ways, as the reply's one question: a story told from the log alone, every slide saying that no picture was kept (`draft ... --log`), or rebuilding the screens from the project's git history first, which takes longer and works only where the old versions can still be run. Write nothing before the answer. When no log entry names the subject either, there is nothing to tell: check the name against the map, and ask.
- **Pictures that start later than the log.** `draft` answers `pictures start on <date>` and has made the earlier entries steps without a picture. Tell the story with them. The reply says from which date pictures exist and how many steps have none, and its one offer is rebuilding those screens from git, in place of the video. Before offering, ask git what it holds (`git log -1 --format=%h --until="<date> 23:59"` for each day without a picture), and offer only the days that have a commit: one picture for each of those days, of the screen as the code stood at the end of that day.
- **Rebuilding,** after a yes. A commit holds the screen as it stood at the end of a day, so a day gives one picture for each state: it belongs to the day's last step in that state, and the day's earlier steps stay without one. For each such step: find the last commit of its date, export it to a temporary folder outside the project (`git archive <commit> | tar -x -C <folder>`), run that copy with what the project already has installed, render the screen at the pixel size of the kept snapshots, and look at it. When it shows the step's change, keep it with `screen-history.mjs add ... --mode rebuilt --date <the entry's date> --commit <commit>`, with the step's state, as `--feature` the feature its entry names, in the entry's words, so that a later draft finds the picture's entry by itself, and a Change sentence that says what the picture shows. When it does not, because the change was committed on a later day, the step stays without a picture. Then delete the temporary folder, write each kept picture into its step of the story file (`image`; as `before`, the picture of the earlier step of that screen and state, when there is one; and the next step of that screen and state takes the new picture as its `before`), and build again. The story is not drafted again.
- **A project that keeps no screen history.** With `Screen history: declined` in the log, `add` keeps nothing. Do not offer rebuilding: say in one sentence that pictures can be rebuilt once keeping is turned on again ([screen-history.md](screen-history.md) › Declining).
- **Limits.** Never check an old commit out in the working folder, never install anything to make an old version run, and never draw, simulate, or edit a picture. A commit that does not run, a state that can only be reached through an interaction the old version does not offer, and a date with no commit get no picture: the step stays, and says so. A state is reached by pressing the old version's own controls in the browser already on the machine, never by changing its code or its data. Rebuilt pictures show the screen as the code was on that date, which is not always what the team saw; the index marks them `rebuilt`, and the slide says so.

## The Project's Look

A story and its film are dressed as the product is: its background, its text color, its primary color, its typefaces, and its words, so that the audience sees the product's own world around its pictures and not this skill's. The `style` block of the story file and of the film file holds them, one value for each role:

| Role | On the page and in the film |
| --- | --- |
| `background`, `surface` | The page; cards, bubbles, and frames on it |
| `text`, `muted` | Words; quieter words, lines, and the AI's marks |
| `accent` | The product's primary color: uiux-director's marks, what stays, the count |
| `attention` | What a decision changes: the rings, the 「之前」 stamp |
| `waiting` | What waits for a person: the 「待確認」 chips |
| `font`, `display`, `mono` | Body text; titles and large numbers; times and counts |
| `fonts` | Font files of the project (`family`, `file`, `weight`, `style`), put inside the page |

- **Where it comes from.** `draft` fills `style` from the project and prints where each value was found; `node <this skill's folder>/scripts/story-slides.mjs style <project root>` prints the same without writing, with the other candidates for each role and the colors the code uses most. The script reads, in this order: `DESIGN_DIRECTION.md` (its key colors, the light column of its color roles, its font stacks and font files); the rules of the page itself (`html`, `body`, `:root`, the app's root element) and the custom properties whose names say their role; named constants in the code (`INK`, `PAPER`, `BRAND`, `FONT`); and the typefaces the styles use. Within one kind, the value used in more places wins.
- **Check it, every time.** Open one kept picture of the product (the newest snapshot of the story's subject) beside the values: the background and the text are the colors that picture shows most; the accent is the color the product uses for its own actions and brand, not the color of one object, place, or chart series in it; the faces are the ones its words are set in. Correct `style` by hand where it is wrong, take a value the person names over any the script found, and remove a role the project does not decide: the page keeps its own. The style changes no design document; a color the person corrects here is not a decision about the product.
- **What `build` keeps readable.** Words in the text color need a contrast of 4.5 to 1 on the background, marks (`accent`, `attention`) 3 to 1. A text color under it gives way to one that reaches it; a faint mark is moved toward the text in the same hue until it reaches it. `build` prints each value it did not use as given and what it used instead: say it in the reply, in the person's words (「品牌黃在淺色背景上太淡，片中改用同色相加深的 #a98848」). `muted`, the chips' fills, and a missing `surface` are derived from the others.
- **Typefaces.** Only faces the project already has: names its styles use, and font files inside the project. Never add a font service link, download a face, or put in one the project does not use. Chinese faces are put before the stack's generic family, so that a Latin face of the project sets the Latin letters and the Chinese text still gets a Chinese face. Font files go inside the page; over 4 MB, `build` says so: keep only the faces the page uses.
- **Words.** The story and the film are written in the document language. Names the product shows (its own name, its screens, its buttons) stay as the product writes them, in its language; the conventions' wording rows (`DESIGN_CONVENTIONS.md`) decide terms, verbs, and capital letters, as they do on a screen. A headline that names a screen or a control uses the map's name for it.
- **Without one.** A project with no colors or faces the script can find leaves `style` empty: the page keeps its own dark page, the film its own light one, with a neutral mark. Say so in one sentence.

## The Video

A video of a story is a film made by [story-film.md](story-film.md): the decisions told in the words of the people who made them, the product changing beside them, on a beat. Make that one. The slides played one after another are made only when the person asks for exactly that (a recording of the deck, the slides as pictures):

```
node <this skill's folder>/scripts/story-slides.mjs video <the story page>
```

writes an MP4 next to the page: each slide held for six seconds (`--seconds <n>` changes it, and `seconds` in the story file sets it for the page's own playback too) and blended into the next, 1920 by 1080. `frames <the story page>` writes one PNG of each slide instead, for a deck in Keynote, PowerPoint, or Google Slides. The page is the one this conversation built; when `stories/` holds several of the subject and none was built here, take the newest and name it in the reply.

- **What it needs.** A Chromium browser (Chrome, Edge, Brave) and `ffmpeg`, both already on the machine. The script looks for them and installs nothing.
- **`no-ffmpeg` or `no-chrome`.** No video was made. Say so, say that the page is ready to present from and that `frames` still works when only ffmpeg is missing, and ask whether to install what is missing, naming a command that works on this machine (`brew install ffmpeg` where Homebrew is there; where it is not, say that it is missing too). A path to an ffmpeg already on the machine does as well (`--ffmpeg <path>`). Install nothing before a yes.
- **`cuts`.** This ffmpeg cannot blend: the slides change at once. Say so in one sentence.
- **Not watched.** The agent cannot watch a video. Report what the script answered (slides, seconds, size) and say that the film itself was not watched; the slides were looked at in step 5.
- **Size.** A video is larger than every other file in `product-design/`. Say where it is and that a team that keeps the folder in git may want to leave `.mp4` files out or use Git LFS.
