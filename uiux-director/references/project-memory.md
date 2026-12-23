# Project Memory

The `product-design/` folder is how this skill comes to know one product better than any single session can. Two things make that work over months instead of days: what was decided once becomes a rule the next screen follows without being told, and what has to be read before each request stays small however long the project runs. This file holds both, with the document language steps and the status check that keeps them in order.

## When To Read

| Moment | Read |
| --- | --- |
| The first time a mode runs in a session | The Status Check, What To Read |
| The same, on a host that cannot run Node | The Status Check Without Node |
| Before writing the first `product-design/` document, or when asked to switch language | Document Language |
| The PM states a rule, corrects a result, or accepts a screen; the agent makes a choice it has made before | Design Conventions |
| A choice the documents do not answer; a request that differs from a convention | Deciding With Conventions |
| Before appending to `DECISION_LOG.md`; `rotate` or `confirm-open-questions` is due | Keeping The Log Small |

## What To Read

Read the five core documents before UI work in every mode. Each has a bound, so the set stays readable in a project of any age.

| Core document | What keeps it bounded |
| --- | --- |
| `PRODUCT_BRIEF.md` | Changes rarely; feature behaviour stays in the project's own specifications (SKILL.md › Product Design Documents, One home for each fact) |
| `DESIGN_DIRECTION.md` | Changes only with the direction |
| `DESIGN_CONVENTIONS.md` | Twelve rows a section, one sentence a row |
| `EXPERIENCE_MAP.md` | Grows with the product's features and screens, not with its history |
| `DECISION_LOG.md` | Thirty entries and twenty answered questions; older ones move to `log/` |

Everything else in `product-design/` is read only when the work needs it:

| File | Read it when |
| --- | --- |
| `archive/<YYYY-MM-DD>/` | Someone asks how the product was before a redesign, or how it changed across one ([redesign.md](redesign.md) › After A Redesign); a redesign lists what returning users will notice (redesign.md › People Who Already Use It) |
| `log/<YYYY>.md` | Someone asks why or when something was decided, or a current entry appears to contradict an earlier decision |
| `reviews/`, the latest report | `review`, `fix`, `designer-check`, `handoff` |
| `designer-checks/`, the latest page | `designer-check`, `handoff` |
| `handoffs/` pages | Someone asks what a person was told when they joined or took over. A page is a guide written for one reader, never the source of a decision |
| `history/INDEX.md` and its screenshots | Someone asks how a screen or a feature came to look the way it does: through `scripts/screen-history.mjs list` ([screen-history.md](screen-history.md) › Reading The History) |
| `SKILLS.md` | `project skills` in the status check names an entry |
| `PERSONAS.md` | A persona walkthrough |
| `direction-comparison.html`, `color-system.html` | The direction or the colors change |
| `references/` screenshots | A reference study ([reference-study.md](reference-study.md)) |
| `COMPONENT_GUIDE.md` | UI is composed in `build`, `fix`, or `feature-change`, and the library checks in `review` ([component-library.md](component-library.md) › Composing With The Library) |
| `decisions/`, the board for the feature at hand | The feature or core task it answers is built or changed again; someone asks why an option was chosen ([inspiration-research.md](inspiration-research.md) › Choosing And Recording) |

The skill's own reference files are read by need as well: [reading-list.md](reading-list.md) names the sections each mode needs, and `scripts/reading-list.mjs` prints them.

Do not read the yearly files, older reports, or older check pages to "get context". What still holds from them is in the core documents; when it is not, that is a gap to fix there.

## Document Language

1. Read the `Document Language:` line in `product-design/DECISION_LOG.md`.
2. When it holds a recognizable language, write in it and do not ask.
3. When the file or line is missing or unrecognizable, treat it as first use. Before writing any document, ask once, offering in this order: **繁體中文 (zh-Hant), recommended default**; English (en); another language the user names. The default does not follow the conversation language.
4. Record the answer as the first line after the title of `DECISION_LOG.md`, for example `Document Language: zh-Hant (繁體中文)`.
5. Headings and table headers keep their English form. For a non-English language, append the translation in full-width parentheses: `## Target Users（目標使用者）`. Enumerated values (`confirmed`, `core`, `active`, mode names), token names, and file names stay in English. Narrative content is written in the document language; conversation replies stay in the conversation language.
6. When the user explicitly asks to switch, update the line, append a dated entry, and write later updates in the new language. Do not rewrite untouched sections unless the user asks for a full rewrite.

## The Status Check

Once per session, the first time a mode runs in a project that holds `product-design/DECISION_LOG.md`, run the status script, together with the companion check ([companion-skills.md](companion-skills.md)):

```
node <this skill's folder>/scripts/project-memory.mjs status <project root>
```

It prints the size of each core document, the rows in the log by kind and owner, the conventions per section, the team and whether the git user name matches a person on it, how many commits the documents are behind the code, the component library and whether `COMPONENT_GUIDE.md` matches it, where the project stands on the skill route, the state of the instruction block in `AGENTS.md` and `CLAUDE.md`, and a `due` list. Each `due` line says what to do, when, and any words that are fixed. Do what the list names and nothing else; an empty list means nothing to do. Never count rows or estimate sizes by eye when the script can run.

The `skill route` line is no `due` item: it names a candidate for Offers row 4 ([skill-routing.md](skill-routing.md) › The Route), said at its moment, never when declined. Nor is `project skills`: its entries are used at their steps ([skill-registry.md](skill-registry.md)), and a problem or a skill not found is said once, after the result.

Neither is a missing block: `setup`, `no-block`, and `no-file` (the project has no such file) follow [proactive-use.md](proactive-use.md) › Writing The Block, which asks at most once and not at all after `Instruction block: declined`. For `newer`, say that the installed skill is older than the project's block and leave the block alone; for `broken` (the two markers are not one pair), say so and leave the file to the person. When freshness reads `skipped`, say that the check was skipped and why. Never call the documents current without this check.

## The Status Check Without Node

A host that can run the script does not read this section: the script prints these instructions for each item that is due. Without Node, find what is due by reading, then do what the table says for it:

- Count the rows of Entries, Open Questions by owner, and Resolved Questions in `DECISION_LOG.md`, and the rows of each section of `DESIGN_CONVENTIONS.md`.
- Read the Team section and compare its names with `git config user.name`; rows with Until filled in do not count.
- In a git repository, find the last commit that changed the documents (`git log -1 --format='%H %cs' -- product-design`) and count the later commits outside them (`git rev-list --count --no-merges <hash>..HEAD -- . ':(exclude)product-design'`). Ten or more is `documents-behind`. Without git, say the check was skipped.
- Compare the `<!-- uiux-director:block <n> -->` line in each root instruction file with the one in [assets/agent-pointer.snippet.md](../assets/agent-pointer.snippet.md). A full block with a lower number, or none, is replaced between its two markers; nothing outside them changes. A missing file or block follows proactive-use.md › Writing The Block, which asks first.
- For the skill route, look for the files skill-routing.md › The Route lists, and read the `Skill offers declined:` line.
- For the project's own skills, read `product-design/SKILLS.md` when it exists: check each entry against skill-registry.md › The Registry File, and look for the skill as Using Registered Skills there says.
- To move rows by hand: cut the oldest rows, paste them unchanged under the same heading in `product-design/log/<YYYY>.md`, update the `Earlier entries:` line, and count again: rows kept plus rows moved equal the rows before.

Where a row below names a command, do the same by hand as the steps above say.

| `due` | Do |
| --- | --- |
| `rotate` | Run `rotate <project root>` before the work. It moves the oldest rows, text unchanged, to `log/<YYYY>.md`. Say nothing unless it fails; the move shows in the diff |
| `redesign-pass` | After the result, offer to go through the earlier conventions a redesign has not settled ([redesign.md](redesign.md) › Going Through The Earlier Rules). The line `redesign:` gives the count to say. Before `confirm-open-questions` when both are due |
| `refresh-block` | Run `refresh-block <project root>`, then say once, in one sentence after the Check sentence: 「已把 `CLAUDE.md` 裡的設計文件區塊更新成新版。」 with the name of the file the command changed |
| `documents-behind` | Say in one sentence, with the count and the date, that the documents are behind the code; check any `EXPERIENCE_MAP.md` entry against the code before relying on it; offer `review` to catch up; never block on it |
| `confirm-open-questions` | After the result, offer the one pass (Keeping The Log Small, Open Questions In One Pass). The line `waiting for the PM` gives the count to say |
| `conventions-full:<Section>` | Tidy that section before adding a row to it (Design Conventions, A Full Section) |
| `ask-role` | The person in the conversation is not on the Team: unless they already said who they are, ask once after the result ([roles.md](roles.md) › Who Is In The Conversation). Before the one pass when both are due |
| `component-guide` | The project has a component library and no `COMPONENT_GUIDE.md`. After the result, learn the library's first pass and say so in one sentence ([component-library.md](component-library.md) › Keeping It Current). Before the document language is recorded, use the scan in the session and write nothing |
| `component-guide-behind` | The library changed since the guide was written: update the guide by [component-library.md](component-library.md) › Keeping It Current before composing UI from it |
| `core-size` | Look at the largest core document and suggest, in one sentence of advice, what would shrink it: feature behaviour copied into the brief, removed features still described in full, research that repeats its sources. Rewrite nothing unasked |

## Design Conventions

`product-design/DESIGN_CONVENTIONS.md` holds how this product does one kind of thing every time. It is what turns a correction made once into something the PM never has to say again. Create it from [assets/DESIGN_CONVENTIONS.template.md](../assets/DESIGN_CONVENTIONS.template.md) the first time a convention is recorded.

| Section | ID | Holds | Example |
| --- | --- | --- | --- |
| Layout | `LAY-` | Where the primary action sits, how lists and tables are arranged, fixed habits of spacing and alignment | 「主要操作固定在畫面底部，一個區域只有一個」 |
| Wording | `WORD-` | How buttons and titles are worded, how the user is addressed, numbers and units, the tone of errors and empty states | 「按鈕用動詞開頭，四個字以內」 |
| Color Use | `COL-` | Which color role marks what, and what color is never used for | 「特價只用文字顏色，不鋪底色」 |
| Type Use | `TYPE-` | Which type role goes where, weights, how figures are set | 「金額一律用數字字體、靠右對齊」 |
| Components And Patterns | `COMP-` | Which component or pattern answers a recurring need | 「需要輸入的操作用底部面板，不用對話框」 |
| States And Feedback | `STATE-` | How empty, loading, error, and success are shown | 「空狀態只寫一句話，加一個能開始的按鈕」 |

**What is not a convention.** A choice that changes how the whole product looks (density, the palette, the typefaces, the navigation model) is a direction decision: it goes to `DESIGN_DIRECTION.md` by the direction-change path (SKILL.md › Authority). A value is a token. A rule that holds for any product is already in the craft checklist or the baseline rules. A motion has its row in the Motion table, which names every element that uses it; a component that is used again is its own record. A convention is specific to this product and sits between the two: one level below the direction, one level above a single screen.

### When One Is Written

Record a convention without being asked, at these moments:

| What happened | Recorded as | Said in the reply |
| --- | --- | --- |
| The PM states a rule that applies beyond the screen at hand: words like 以後, 都, 一律, 每個, 我們的, or a sentence about a kind of thing (「按鈕用動詞開頭」) | `confirmed`, in the PM's words | One sentence: which convention, and that later screens follow it |
| The PM corrects a result, and the same situation will occur on other screens (the correction names a kind of thing, and the product has or will have more of them) | `unconfirmed` | One sentence: later screens will do the same, unless it is only for this screen |
| The agent makes, on a second screen or for a second element of the same kind, the same choice it made earlier, and no convention covers it | `unconfirmed`; Source names both screens | Nothing. The earlier screen's entry for it, and its mention in that screen's Open Question row, are removed ([build-rules.md](build-rules.md) › What A Build Records) |
| The PM explicitly accepts a screen (build-rules.md › What A Build Records, Acceptance) | The conventions first recorded from that screen, and that the rendered screen shows, become `confirmed` | Nothing more than the acceptance already gets |
| The designer's answer in a check is a rule ([designer-check.md](designer-check.md) › Record) | `confirmed (designer)` | With the check's record |
| `fix` resolves a selected finding at a layer several screens share (SKILL.md › Fix, step 2) | `confirmed`; Source names the report and the finding ID | In the fix summary, with the finding |

- **A correction for one screen only** (「這一頁的標題改成『我的清單』」) is recorded in that screen's entry and is not a convention. When it is unclear which it is, record it as `unconfirmed` and say the sentence: being wrong costs one reply from the PM.
- **The sentence** follows the Result part of the reply, is at most one per reply, and does not count toward the Result's limit. When a request records several, name them together.

  > 已記成設計慣例 WORD-3：「按鈕用動詞開頭」。之後的畫面都會照這樣做。

  > 之後其他畫面的空狀態我也會只寫一句（STATE-2，還沒確認）；只限這一頁的話跟我說。

- **Writing the row.** One sentence that someone building a screen they have not seen can follow: what is done, and when it applies. Use the PM's words when they stated it. Example names one screen where it shows; Source says who or which screens, with the date.
- **An `unconfirmed` row waits in its own cell.** It gets no row under Open Questions: the Confirmation cell is the record, the status check counts it, and the one pass lists it (Keeping The Log Small, Open Questions In One Pass).
- **A rule that changes gets a new row.** The Convention sentence is never rewritten to say something else. Retire the row, with the new row's ID in its Reason, and write the new rule under the next number, so that an ID always means what it meant when it was written. The other cells (Example, Exceptions, Source, Confirmation) are kept current in place.
- **Screens that already do it another way** are not changed by recording or replacing a convention: a build changes what was asked. Name them in one Open Question row owned by the PM (the ID, the screens, whether to change them too), and end the reply's sentence with their count: 「…之後的畫面都會照這樣做；現有 1 個按鈕不符合（首頁的『提醒』），已列入待確認。」
- **`review` of a product without the file** records what the product already does the same way on two or more core-task screens, at most eight rows, each `unconfirmed` with Source `observed in review <YYYY-MM-DD>` and the screens. Record what is consistent, not what is good: a consistent habit that a finding asks to change is left out. Say in the hand-back how many were recorded and where.

### A Full Section

A section holds at most twelve rows. Before adding a thirteenth, do one of these, in this order of preference:

1. **Merge** two rows that say the same thing about different elements into one new row that names both, and retire the two.
2. **Move** a row to what can hold it better: a token or a shared component (through the `design-system-governance` gates, said as one sentence of advice first), or a direction decision when the row turned out to shape the whole product. Retire the row with where it went as the reason.
3. **Retire** a row no screen follows any more.

A retired row moves to the Retired section with the date and the reason, and its number is not used again. Never delete a row.

## Deciding With Conventions

When the documents leave a choice about what users see open, decide from the first of these that speaks to it:

1. A `confirmed` entry about that screen or element.
2. A recorded convention.
3. The recorded design principles, in their order ([design-principles.md](design-principles.md) › Deciding With Principles).
4. The audience and the design evidence.

- **A `confirmed` convention is a confirmed entry** (SKILL.md › Authority, first source). An `unconfirmed` one is followed so that screens agree with each other; when a confirmed entry or a design principle disagrees with it, follow that and retire the row, naming what it gave way to.
- **Following a convention is not recorded again.** The screen's entry does not repeat it, and no Open Question is opened for it. This is what stops the documents from growing with every screen.
- **Name it only where the reply already describes the choice,** inside that sentence, as with a principle: 「按鈕寫成『加入自選』（照 WORD-1）」. At most two IDs in one reply, counted together with the principles it names. Conventions that decided details the reply does not mention are not listed.
- **Wording or placement written down before the convention existed** (a planned feature's entry label, a title in an older entry) follows a `confirmed` convention when the thing is built, unless the record says the PM chose it. Say what changed inside the Result. What is already built stays as it is (When One Is Written, Screens that already do it another way).
- **A request that differs from a `confirmed` convention** is done as asked. Say in one sentence of the director advice which convention it differs from, and ask, as the reply's one question, whether this is an exception for this screen or the new rule:

  > 這和 LAY-1「主要操作固定在底部」不一樣。只有設定頁例外，還是以後都放上面？

  Without an answer it is an exception: record the screen's entry as `confirmed` (the PM asked for it) and add the screen to the row's Exceptions. When the PM says it is the new rule, retire the row, write the new rule as a `confirmed` row, append a log entry, and name the screens that still follow the old one in one Open Question.
- **Three exceptions** on one row: ask once whether it is still the rule. A rule the PM keeps deciding against is probably wrong for this product.
- **A request that differs from a `confirmed (designer)` convention** follows SKILL.md › Authority: say that the designer confirmed it, ask first, log the reason, and open a question owned by the designer.
- **Conventions do not override** the depth thresholds, the logic lock, the token rules, or accessibility rules. They choose among what those allow.

## Keeping The Log Small

`DECISION_LOG.md` says what changed, when, why, and who confirmed it. It is not where content lives.

- **Two sentences an entry, about 300 characters.** Change says what changed and names the document and heading that now hold it. Reason says why. A request that changes several entries is still one row that lists them by document and heading. An entry that runs longer is repeating a document: cut it back to the pointers. A pointer is the document and the heading, without a clause on what was done there. The status check reports the average length of the newest ten entries and how many run past 400 characters: when any do, this session's entries are written as pointers; the earlier ones stay as they are.
- **Reasons in design terms, with the person's words.** A Reason written from what someone said in plain words names the design idea behind it, in terms the whole team follows, a less common one with its meaning, at most two a sentence, saying no more than they did and changing nobody's decision; it ends with their words, at most 30 characters: 「原話：取消太搶眼了」. The agent's own reasons need none. [design-terms.md](design-terms.md) has the usual terms.
- **Left out of an entry:** what the documents now say (copy, sizes, states, motion values, step counts), what was moved or renumbered inside them, token names and how many were added (the token file is their record; a new role or step is in the Token Plan), what was not touched, how the result was checked, and which principle or convention decided a detail (that is in the screen's entry).

  | Date | Mode | Change | Reason | Confirmed by |
  | --- | --- | --- | --- | --- |
  | 2026-12-08 | build | 購物車新增空狀態：`EXPERIENCE_MAP.md` › Screens And States › 購物車；`DESIGN_DIRECTION.md` › Motion 兩列 | 補上空狀態（empty state），清空購物車的人也知道下一步去哪。原話：購物車空的時候不能一片白 | PM in the conversation（畫面）；unconfirmed（文案、動效） |

- **Rotation.** When Entries holds more than 30 rows, the oldest move to `product-design/log/<YYYY>.md`, by the year of each row's date, and the newest 20 stay. When Resolved Questions holds more than 20 rows, the newest 10 stay. Run `rotate`; do not move rows by hand when the script can run. A moved row keeps its text exactly: nothing is rewritten, summarized, or deleted, which is what "append only" means for this file. The line `Earlier entries: log/2025.md (12), log/2026.md (40)` under the heading says where the rest is (`Earlier answers:` under Resolved Questions).
- **Before a row leaves the log,** what it decided is already in the document that owns it; that is what SKILL.md › Product Design Documents, Write when deciding, guarantees. When a rotated row turns out to be the only place a decision was written, copy the decision into its document and append an entry saying so.
- **Documents in an older shape** (decisions written as bullets, a heading named Decisions) keep their shape. The script counts and moves bullets with their indented lines.

### Open Questions In One Pass

Open Questions is a list of what the PM has not looked at, and it only helps while it is short enough to read.

- **What waits for the PM** is the rows they own plus the `unconfirmed` conventions, which have no row of their own. A row about a convention is opened only for a real question: screens that still do it another way, or a conflict with a principle.
- **At eight or more waiting** (`confirm-open-questions`), offer once in the session, to a person who decides `product` ([roles.md](roles.md) › Confirming By Area), in one sentence after the result ([proactive-use.md](proactive-use.md) › Offers, which puts it ahead of the offers that would add to the pile). The offer is the reply's one question: when the reply already asks one, it waits for the next reply.

  > 有 9 個設計選擇還沒跟你確認過，要不要花兩分鐘一次看完？

- **After a yes,** first move every row whose entry no longer exists (the screen was removed, the entry was rewritten) to Resolved Questions with the Answer `no longer applies` and the reason, and do not list it. Then list everything in one message, numbered, in plain words and one line each: the `unconfirmed` conventions first, each by its sentence, because one answer settles every screen that follows it; then the rows, each with what the agent currently does. A row that covers several entries of one screen is one line that names the screen. The PM answers by number: 「都可以」, 「3 不要，改成…」. Mark the conventions and entries they answer `confirmed`, apply what they changed (a convention they change is retired and replaced), move the answered rows to Resolved Questions, and append one log entry for the pass. What they skip stays open.
- **Rows owned by the designer or by engineering** are not part of the pass; they go to `designer-check` and to whoever supplies the data.
