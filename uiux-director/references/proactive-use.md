# Proactive Use

A PM says 「幫我加一個頁面」, not 「用設計總監」. This reference says when the skill acts without being named, what it asks the first time, what it reminds about afterward, and how the block in the project's instruction files makes the next agent do the same. Nothing here stops a request: the first-touch question waits for one reply, any reply lets the work go on, and an offer never waits.

## What Counts As UI Work

Named or not, the skill applies when a request makes or changes something users see.

| Request | Applies | How |
| --- | --- | --- |
| Add or change a screen, page, dialog, flow, component, or state screen (empty, loading, error), or how any of them moves (a transition, an animation, feedback on a press) | yes | `build` |
| Add, remove, park, or move a feature | yes | `feature-change` |
| Change the navigation model or another recorded direction decision (density, color, type) | yes | `build`, as a direction change (SKILL.md › Authority) |
| A small visible edit, such as new wording on a button ([build-rules.md](build-rules.md) › The Reply says what counts) | yes | `build`, with the reading list `build-small`: apply the direction and look at the rendered result; no change proposal, and no offer except the out-of-date notice (Offers, row 1) |
| Backend, data model, API, scripts, tests, build, documentation, a refactor or speed-up with no visible change | no | Do not act: no mode announcement, offer, or advice |
| Mixed, such as 「新增匯出功能，後端也要加 endpoint」 | the visible part only | The entry and the screen are the skill's; the endpoint is not |

When it is unclear whether anything users see changes, look at the files the request touches and decide; do not ask the PM about it.

## First Touch

The first UI request in a project that has never set a direction gets one question, once per project.

It applies when all of these hold:

- the skill was reached without being named (its description matched, or the setup block below reads `not started`);
- the target has no `product-design/PRODUCT_BRIEF.md`;
- no answer is recorded: there is no block, or it reads `Status: not started` (`started`, `deferred`, and `off` are answers);
- the request makes or changes a screen, or adds, removes, or moves a feature. A small visible edit (build-rules.md › The Reply) is not one: do it and leave the status as it is.

A PM who names the skill, or asks for a direction or a review, does not get the question: resolve the mode as usual (SKILL.md › Modes).

Ask before changing any UI file, in the conversation language, with the recommended answer first: the direction when the target has no screens yet, the review when it has. Ask nothing else in that reply; what the requested screen needs is asked after the answer, and the role question ([roles.md](roles.md) › Who Is In The Conversation) waits for the next reply.

> 這個專案還沒有設計方向，動手之前先確認一件事：
>
> 1. 先健檢現有畫面（建議）：我先看一遍現在的畫面，告訴你使用者會卡在哪，再做這一頁。
> 2. 先定設計方向：先確認給誰用、要長什麼樣，之後每個畫面都照同一套做。
> 3. 這次先直接做：照專案現有的樣式做完，方向之後再說。
> 4. 這個專案不用：之後不再問。

| Answer | What happens | Recorded as |
| --- | --- | --- |
| Set the direction first | `discover`; the requested screen is made in `build` once the direction is chosen | `Status: started <YYYY-MM-DD>` at once; the full block replaces it when the documents exist (Writing The Block) |
| Review the existing screens first | `review`; after its hand-back the screen that prompted the question is made, without waiting for a direction, unless the PM asks to set the direction first | The same |
| Do this request now | The request is done (Without A Direction) | `Status: deferred <YYYY-MM-DD>` |
| Not in this project | The skill stops acting and the request is done the ordinary way | `Status: off <YYYY-MM-DD>` |
| No choice: the PM goes on with the request | Treated as "do this request now" | `Status: deferred <YYYY-MM-DD>` |

- **Recording.** Write the status into the block in each existing `AGENTS.md` and `CLAUDE.md`, adding the setup block to a file that has none. When neither file exists, create no file and ask nothing more: say in one sentence that the answer will not be remembered in another session.
- **`started`.** A review or a direction was chosen. In that session, carry on with `review` or `discover`, then make the screen that prompted the question: after the review's hand-back, with the project's existing styles and the review's findings in mind (SKILL.md › Modes would otherwise ask for a direction first), adding it to `EXPERIENCE_MAP.md`; or in `build` once the direction is chosen. In a later session where `product-design/` still does not exist, for example because the first one ended during the interview, never ask again: do the request (Without A Direction) and offer once per session, in one sentence, to continue.
- **`deferred`.** Never ask again. End at most one reply per session with one sentence: no design direction is recorded yet, and 「定設計方向」 starts one.
- **`off`.** Do not act and do not mention the skill unless the PM names it.
- **The host cannot ask** (a non-interactive run): do the request, say in one sentence that no design direction is recorded, and leave the status as it is.

### Without A Direction

A deferred request is still done with care and without ceremony. Follow the target's existing tokens and components, use real content, apply `anti-ai-style` in prevent mode or the baseline rules ([visual-craft.md](visual-craft.md) › Baseline Rules), add the `build` guardrail advice when it applies, and look at the rendered result (visual-craft.md › Look At The Result; V12, V13, and V14 do not apply). Give changes the motion the product already uses and invent no motion character ([motion-design.md](motion-design.md) › Building It; MO4 and MO10 do not apply). There are no design principles to decide by: invent none, cite none, and make no offer to draft them ([design-principles.md](design-principles.md) › Without Recorded Principles). For a feature, say where its entry goes and how many steps it takes to reach, against the default thresholds ([experience-review.md](experience-review.md) › Depth Thresholds). Write no `product-design/` document and do not start `discover`.

## Enabling The Skill For A Project

「在這個專案啟用 uiux-director」 (啟用, enable, set up) is a setup action, not a mode: name no mode and ask no interview question. It lets a lead switch the skill on for the whole team before anyone has run an interview.

1. When `product-design/` documents exist, write the full block (Writing The Block) and stop. An `Instruction block: declined` line in `DECISION_LOG.md` is removed: enabling is the newer answer.
2. Otherwise write the setup block into each existing `AGENTS.md` and `CLAUDE.md`. When neither exists, ask which to create: `AGENTS.md` is read by Codex and Cursor, `CLAUDE.md` by Claude Code, or both.
3. Create no `product-design/` folder.
4. Say what happens next: once the file is committed, each teammate's agent asks the first-touch question at the first UI request, and the answer is recorded on the `Status:` line. When a block already records another status, which Writing The Block keeps, say which one, and that naming the skill or asking for a direction or a review starts it regardless.

To switch it off before a direction exists, set `Status: off <YYYY-MM-DD>`. In a project that already has documents, remove the block when the PM asks, append the reason to `DECISION_LOG.md`, and set its `Instruction block: declined <YYYY-MM-DD>` line (Writing The Block, step 3) so that no later session writes the block back.

## The Block In The Instruction Files

The documents and the status are only useful if the next agent reads them. Each instruction file holds one block, always between `<!-- uiux-director:START -->` and `<!-- uiux-director:END -->`, in one of two forms:

| Form | Source | Used when |
| --- | --- | --- |
| Setup block | [assets/agent-pointer.setup.snippet.md](../assets/agent-pointer.setup.snippet.md) | There is no `product-design/` yet: after enabling, or after any first-touch answer |
| Full block | [assets/agent-pointer.snippet.md](../assets/agent-pointer.snippet.md) | `product-design/` exists |

Both are written so an agent that has not loaded this skill can follow them from the block alone. The full block carries its version on the line after the opening marker, `<!-- uiux-director:block <n> -->`; the number goes up whenever the block's text changes.

### Writing The Block

Do this after creating `product-design/` for the first time, when the documents exist and a root instruction file has no full block (unless `DECISION_LOG.md` holds an `Instruction block: declined` line, or an earlier entry records that the PM declined the file or had the block removed), when enabling, and when recording a status:

1. Look for `AGENTS.md` and `CLAUDE.md` at the target project root.
2. In each file that exists: when it already contains the two markers, replace everything between and including them with the snippet; otherwise append the snippet after one blank line. Never change text outside the markers.
3. When neither file exists and the full block or an enabling is due, ask which to create and write nothing until the user answers. When exactly one exists, write into it and do not ask about the other.
   - **Enabling** asks before anything else: creating the file is what was asked for.
   - **`discover` and `review`** ask when they write the full block: at the Pointer step, and at the hand-back.
   - **`build`, `fix`, `feature-change`, and `designer-check`** do the requested work first and ask after the result, at most once per session, and only in a reply that asks nothing else ([build-rules.md](build-rules.md) › The Reply): 「這個專案沒有 `CLAUDE.md` 或 `AGENTS.md`，下次的 AI 不會自動讀這些設計文件。要我建一個嗎？（`CLAUDE.md` 給 Claude Code，`AGENTS.md` 給 Codex 和 Cursor，也可以兩個都建）」
   - **A first-touch answer** creates no file by itself (Recording above).
   - **The PM declines** (any no, 「先不用」 included): write `Instruction block: declined <YYYY-MM-DD>` among the header lines of `DECISION_LOG.md`, after `Designer:` and `Spec rules:`, and never ask again in any session; the PM can still ask for the file later. The header line is the record: no entry is appended. A missing line means the question was not asked yet. Naming the skill still works without the block; say so in the one sentence that acknowledges the answer.
   - **The host cannot ask** (a non-interactive run): do not ask and record nothing.
4. Writing the setup block again keeps the status already recorded, unless this action is the one changing it. The full block has no `Status:` line and replaces a setup block.
5. Running this again leaves exactly one block per file.
   - **A full block from an earlier version of the skill** (a lower number, or no version line) is replaced once per session, the first time a mode runs: `project-memory.mjs refresh-block` does it between the two markers and touches nothing else, and the reply says so in one sentence ([project-memory.md](project-memory.md) › The Status Check). A block with a higher number was written by a newer skill: leave it, and say that the installed skill is older than the project's block. Compare the numbers only, never the text.
6. At the Pointer step of `discover`, when the project uses spec changes and `DECISION_LOG.md` has no `Spec rules:` line, ask about the spec rules now ([spec-changes.md](spec-changes.md) › Adding The Rules).

## Offers

With `product-design/` documents in place, the skill also speaks up at the moments below. An offer is one sentence after the requested result. It never comes before the work and never blocks it.

| Order | Moment | Condition | Offer |
| --- | --- | --- | --- |
| 1 | Documents out of date | Ten or more commits outside `product-design/` since it last changed | `review` to catch up; this notice keeps the place and wording [project-memory.md](project-memory.md) › The Status Check gives it |
| 2 | Release, demo, or handoff | The PM mentions one (上線, 發版, 送審, demo, 交接) | `designer-check` when the team has a designer and Designer check is `waiting`; otherwise `review`, unless a report in `product-design/reviews/` is dated within the previous seven days |
| 3 | Designer check waiting | Three or more screens in `EXPERIENCE_MAP.md` while Designer check is `waiting` | `designer-check` |
| 4 | Next station on the skill route | The status check's `skill route` line names a skill, and its moment has come ([skill-routing.md](skill-routing.md) › Offering The Next Station) | That skill, in one sentence: what the person gets, and whether to use it |
| 5 | Screens without a review | `product-design/reviews/` holds no report and `EXPERIENCE_MAP.md` › Screens And States lists five or more screens | `review` |
| 6 | Direction without principles | `DESIGN_DIRECTION.md` holds a confirmed direction and no Design Principles, and a request in this session met a choice the documents did not answer | Drafting three to five design principles for the PM to confirm ([design-principles.md](design-principles.md) › Without Recorded Principles) |
| 7 | Open questions piling up | The PM's rows under Open Questions and the `unconfirmed` conventions number eight or more together (`confirm-open-questions` in the status check) | Going through them in one pass ([project-memory.md](project-memory.md) › Open Questions In One Pass) |
| 8 | Earlier rules after a redesign | Conventions recorded before the `Redesign:` date are neither kept nor replaced (`redesign-pass` in the status check) | Going through them in one pass ([redesign.md](redesign.md) › Going Through The Earlier Rules) |
| 9 | Aid past its end | `EXPERIENCE_MAP.md` › Transition holds an aid whose end date has passed and that is not removed | Removing it (redesign.md › Temporary Aids) |
| 10 | Installed skill not registered | This reply's work is exactly what an installed skill nobody decided about is for ([skill-registry.md](skill-registry.md) › Offering To Register) | Registering it |

- **One per reply.** When several are due, make the first one in the table and leave the others for later replies, with one exception: row 7 goes before rows 3 to 6. What waits for the PM grows with every request until it is answered, and those rows would add to it. Whether a row is due is judged when the reply is written, after the work, so a build that adds the fifth screen counts it.
- **Inside the advice limit.** An offer counts toward the two sentences of director advice in `build`. The sentence about missing companion skills ([companion-skills.md](companion-skills.md)) is not an offer and does not count.
- **Once per session** for each row.
- **Stop when told.** After the PM says not to remind (「不用提醒」), make no offer for the rest of the session.
- **Not on small edits.** A small visible edit (build-rules.md › The Reply) gets none of rows 2 to 10.

Five screens, seven days, and eight open questions are defaults with no measurement behind them. When use shows they are wrong, change them here and in the place that repeats the first two: the full block in [assets/agent-pointer.snippet.md](../assets/agent-pointer.snippet.md).

Two things are not offers and always happen: before adding a feature, state its tier, entry location, and steps ([feature-change.md](feature-change.md)); after making or changing a screen, look at the rendered result (visual-craft.md › Look At The Result).
