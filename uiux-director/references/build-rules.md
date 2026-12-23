# Build Rules

`build` is the mode a PM uses most, and the one where rules pile up: every check asks for a sentence in the reply, and every choice asks for a record. This file settles what the steps in SKILL.md › Build leave open: what the reply looks like, what a build records as confirmed, and what to do when a control needs data the product does not have. Its last table says where the other open cases are answered.

## When To Read

| Moment | Read |
| --- | --- |
| Before writing a `build` reply, or the reply after `feature-change` implemented an addition | The Reply, Director Advice |
| Before updating `product-design/` after making or changing a screen | What A Build Records |
| The PM states a rule or corrects something that will come up again; the agent repeats a choice it made on an earlier screen | [project-memory.md](project-memory.md) › Design Conventions |
| A requested control needs data the product does not have | A Control That Needs Missing Data |
| A planned feature, a token that has to change, a project with no instruction file, a state with nothing for the signature to show | Other Cases |

`fix` keeps its summary in three groups (SKILL.md › Fix, step 4). Once A Session and One Question below apply to it as well.

## The Reply

The PM reads the reply, not the diff. They need to know what they got and what they have to decide. Everything else is in the documents.

A reply has at most four parts, in this order, written as plain sentences in the conversation language, without headings or labels. A part with nothing to say is left out.

| # | Part | Holds | Limit |
| --- | --- | --- | --- |
| 1 | Result | The mode, what was made or changed, and where to see it | Three sentences; one for a small visible edit |
| 2 | Check | The viewport the screen was looked at, what was adjusted, and how far the motion was checked; or that the screen could not be rendered, and why | One sentence, for the screen and the motion together |
| 3 | Advice | The director advice of SKILL.md › Build, step 5 (Director Advice below) | Two sentences, as before |
| 4 | Needs an answer | What waits for the PM or for engineering | One sentence listing what engineering has to supply, and one question; either may be absent |

That is seven sentences and one question at most; a question may carry one sentence of reason before it. A sentence carries one or two facts: five facts joined with semicolons are five sentences. The Check sentence is the one exception: it carries the viewport, what was adjusted, and how far the motion was checked. The limits are the existing ones added up, a default with no measurement behind it; when use shows they are wrong, change them here.

- **Unexpected choices go inside the result.** A choice the PM would not expect is said inside the sentence about the thing it concerns, never in a sentence of its own: the design principle that decided ([design-principles.md](design-principles.md) › Deciding With Principles), a signature element that does not apply to this screen and why, an assumption the result depends on, sample data standing in for data the product lacks. Name a principle only for a choice the result already describes; one that decided a detail the reply does not mention is named in the screen's entry, not in the reply and not in the log entry. A screen the direction lists under a signature's Never appears needs no sentence about it.
- **A convention that decided** is named the same way, by its ID, inside the sentence about the choice it decided: 「按鈕寫成『加入自選』（照 WORD-1）」. At most two IDs in a reply, counted together with the principles it names, and none for details the reply does not mention ([project-memory.md](project-memory.md) › Deciding With Conventions).
- **A convention that was recorded** gets one sentence after the Result, at most one per reply, outside the Result's limit: which convention, and that later screens follow it; for a correction recorded as `unconfirmed`, that it applies to later screens unless the PM says it is only for this one (project-memory.md › When One Is Written).
- **A small visible edit** changes, on one screen, only wording, one size, one spacing, or one color to another existing token; it needs no new token, no other value for a token, no new component, and no new or changed motion. It reads the shorter list `build-small` ([reading-list.md](reading-list.md)); when it is unclear whether a request is one, it is not. Its result is one sentence; advice still follows when a guardrail or a failed check applies.
- **Fit the reader.** The parts and their limits are the same for everyone; what the sentences hold follows who reads them ([roles.md](roles.md) › Speaking By Area). The Left Out list below is written for a PM: to a designer the reply names the entries, check IDs, tokens, and convention IDs concerned, and to an engineer the files, components, tokens, and states, and the logic that was not touched.
- **Left out.** Do not list every choice made: the documents hold them as `unconfirmed` entries. Leave out the files changed when the host already shows the diff, token names, the IDs of checks that passed without adjustment, how the work was carried out (tools, harnesses, retries), a restatement of the request, and a closing recap. The decisions a companion skill asks to state before building (`anti-ai-style` prevent mode, the `design-system-governance` output) go into the documents (the screen's entry; a new role or step in the Token Plan), not the reply and not the log entry.
- **Once a session.** Some notices are said the first time they apply in a session and never repeated: the documents are out of date, or the instruction block was updated ([project-memory.md](project-memory.md) › The Status Check), a companion skill was missing ([companion-skills.md](companion-skills.md)), the baseline rules were used in place of `anti-ai-style`, no design direction is recorded yet ([proactive-use.md](proactive-use.md) › First Touch). Each is one sentence after the Check sentence, and they do not count toward the limits. The sentence that carries an install command is the exception: it closes the reply (companion-skills.md › When It Cannot Be Added).
- **One question.** A question that blocks the work comes before the work and is the whole reply: approval of a token addition, the choice when a depth limit is crossed, a change to a confirmed entry. That reply names the mode and gives what the PM needs to answer (the existing alternative and its trade-off, the side effects the change will have), in three sentences and the question at most. A question that does not block, such as whether to create an instruction file, comes after the result, and only in a reply that asks nothing else; otherwise it waits for a later reply. The role question (roles.md › Who Is In The Conversation) is of this kind and goes first among them. A question that blocks is put only to a person who decides its area (roles.md › Confirming By Area). The engineering sentence is a statement, not a question: what engineering supplies is engineering's to answer, through an Open Question with Owner `engineering`, and the PM is not asked.
- **A reply that only acknowledges an answer,** such as the PM declining the instruction file, is one sentence and names no mode.
- **When more advice is due than two sentences hold,** keep, in this order: a core task pushed past its depth threshold, a request that goes against a design principle, a request that differs from a `confirmed` convention, the other guardrails of Build step 5, a failed check outside the request, an offer. What does not fit is written as an Open Question, not said.

An empty state of the core-task screen, with one adjustment after rendering and one guardrail:

> `build`：購物車在沒有商品的時候，現在會顯示「購物車是空的」和「去逛逛」按鈕，文案直接說加入商品後會看到總共要付多少（依原則 1「先回答要付多少」）。沒有商品就沒有金額可以放大，所以上方的大數字在這個狀態先收起來。
>
> 已用 390px 看過畫面並調整了標題和按鈕的間距；這個狀態沒有新的動效。
>
> 「去逛逛」和右上角的「繼續購物」是同一個動作，建議有商品之後只留右上角那一個。

A small visible edit:

> `build`：商品頁的按鈕文字改成「加入購物車」了。已用 390px 看過，沒有需要調整的地方。

## Director Advice

Guardrails advise and never block. After the result, at most two sentences, when the change produced one of these or an offer is due ([proactive-use.md](proactive-use.md) › Offers):

| The change produced | Suggest |
| --- | --- |
| More than one primary action in a single region | Demoting the others to secondary or text buttons, or an overflow menu |
| A dialog with more than six input fields | A side sheet or a separate page |
| A table with more than six columns in a narrow space (a compact window or a side panel) | Hiding secondary columns, or an expandable row |
| A core task pushed beyond its depth threshold | Name the counted path and suggest an entry point |
| Whatever the change, except a small visible edit: three or more screens recorded in `EXPERIENCE_MAP.md` while Designer check is still `waiting` | `designer-check` now, while the direction can still change |

## What A Build Records

A build changes the documents as well as the screen (SKILL.md › Build, step 7). What it writes depends on who made the choice.

| Content | Recorded as | Why |
| --- | --- | --- |
| What the PM said in words: that a screen or control exists, where it goes, wording the PM supplied | `confirmed`, Confirmed by the role and the person: "PM (Ken) in the conversation" | The request is the decision |
| The same, said by a person who does not decide that area (an engineer asking for a layout) | `unconfirmed`, with who asked; an Open Question for the area's decider | They may try it; they do not settle it (roles.md › Confirming By Area) |
| What the agent chose in order to carry it out: the layout inside the screen, wording the PM did not supply, state screens, motion the plan did not list, which of two allowed places an entry took | `unconfirmed` | The PM has not looked at it yet |

- **What a convention answers is not recorded.** A choice that follows a row of `DESIGN_CONVENTIONS.md` adds nothing to the screen's entry and opens no question. A choice the agent makes for the second time, on another screen or for another element of the same kind, is recorded once as an `unconfirmed` convention whose Source names both screens; the earlier screen's entry for it is removed, with its mention in that screen's Open Question row, and the convention gets no row of its own ([project-memory.md](project-memory.md) › When One Is Written). What is left for the screen's entry is what is particular to that screen.
- **Recipes are recorded like conventions.** A composition of library components that the agent repeats, or that the PM states or accepts, goes into `COMPONENT_GUIDE.md` › Recipes as `unconfirmed` or `confirmed` by the same rules, and a part a recipe answers is not recorded again ([component-library.md](component-library.md) › Recipes).
- **Acceptance.** When the PM says an explicit yes to the result (「好」, 「可以」, 「就這樣」), the entries that request added, and that the rendered screen shows, become `confirmed`. What the screen cannot show stays `unconfirmed`: motion that was not played, the reduce-motion behaviour, a state that was not rendered. A next request that says nothing about the result is not a yes, and a change the PM asks for on the same screen confirms only the part they named.
- **One Open Question row for one request.** The unconfirmed entries a request adds share one row under Open Questions in `DECISION_LOG.md`. The row is one line: the screen, how many entries wait, and the document and heading that hold them. It does not repeat what they say; each is marked `unconfirmed` where it is written. After an acceptance, rewrite the row to name only what remains, or move it to Resolved Questions when nothing does.
- **A subject already open.** When an Open Question on the same subject is already open, rewrite that row (its question, entries, and owner) instead of adding another. The same holds when the subject is one clause of a request's shared row: change the clause there, and leave the subject out of the new request's row.
- **Documents in an older shape** (other columns, decisions written as bullets): keep their shape, and write `confirmed` or `unconfirmed` in the cell that holds the entry. A build does not migrate a document to its template.
- **A row of its own** only when later work depends on the answer, when the choice conflicts with a confirmed entry or a design principle, or when two options a user would notice were both defensible and no principle decided.
- **No row for an absence.** An entry that records that something is not there, such as a motion table row whose What moves reads `nothing`, is covered by the shared row and never gets its own.

| Opened | Question | Document and entry | Owner |
| --- | --- | --- | --- |
| 2026-12-04 | 購物車的空狀態：這次新增的三項內容還沒有確認 | `EXPERIENCE_MAP.md` › Screens And States › 購物車（空狀態文案）；`DESIGN_DIRECTION.md` › Motion › 面板開啟、清單新增一列 | PM |

Each request that changes the documents still appends one `DECISION_LOG.md` entry: one sentence for what changed, naming the document and heading that hold it, and one for why, in about 300 characters ([project-memory.md](project-memory.md) › Keeping The Log Small). The copy, the sizes, the motion values, and the tokens are in their own files, not in the entry.

## A Control That Needs Missing Data

`build` never changes data structures, state management, API calls, or event-handler logic. A requested control can still need data the product does not have: a search over the whole catalog when the product only holds the user's own favorites. The request is done all the same, in this order:

1. **Use what the product already loads.** When the loaded data can serve the control (filtering the list on screen), use it. New presentational code may read existing state, call existing functions, and add its own event listeners; it does not edit existing functions or handlers.
2. **Otherwise, sample data kept apart.** Put the sample list and the stand-in lookup over it in one new file whose name says it is sample data (`sample-product-catalog.js`), or in the project's fixture folder when it has one (`fixtures/`, `mocks/`), never mixed into application code, and mark it as sample data. Add no endpoint, store, persistence, or new application state. Build the control's states: before any input, results, no match, and loading when the real source would load. Sample data never loads, so build loading as a state the code can switch on (an attribute or a class), force it once to look at it, and record it as `unconfirmed`. In the reply, the result says the control runs on sample data, and Needs An Answer says in one sentence what engineering has to supply. Add an Open Question with Owner `engineering`, or rewrite the open row on the same subject. Replacing the sample data with the real source is the work of `api-data-integration` ([skill-routing.md](skill-routing.md) › Building The Product): name it when the reader decides `engineering`.
3. **An action that cannot run at all** (an export with nowhere to export to, a save with nowhere to keep what was entered) is built in its disabled state with its label, and the reply says what it waits for. The form or screen that leads to it is still built, so that it can be looked at.

Never show a success that did not happen, and never leave a control that looks usable and does nothing.

## Other Cases

Open each file only when its case comes up.

| Case | The rule, in short | Where |
| --- | --- | --- |
| The Feature Registry already lists the feature as `planned`, or an `active` feature has a part that was never built | It is `build`, after counting its path again | [feature-change.md](feature-change.md) › Building A Planned Feature |
| The work needs a token that does not exist, or another value for one that does | A component token over an existing role is added; a new role or step is asked for, with every value it needs; a shared value is a direction change | [md3-token-method.md](md3-token-method.md) › Changing Tokens While Building |
| The request itself makes a check fail (a fifth text size after an enlargement) | Not corrected against the request: said as advice, or in the blocking question when one comes first | [visual-craft.md](visual-craft.md) › Look At The Result |
| A line width, a fixed size, a maximum width, a breakpoint | Sizes are tokens; a 1px hairline and a breakpoint are literal values | [md3-token-method.md](md3-token-method.md) › Using Tokens In UI |
| The project has neither `AGENTS.md` nor `CLAUDE.md` | Ask after the result, once a session; a refusal is recorded and not asked again | [proactive-use.md](proactive-use.md) › Writing The Block |
| A state in which a signature element has nothing to show | The first half of V12 is not applicable; say why inside the result | [visual-craft.md](visual-craft.md) › The Craft Checklist |
| The documents do not answer a choice | The screen's own confirmed entry, then a convention, then the design principles in order; none is stretched | [project-memory.md](project-memory.md) › Deciding With Conventions; [design-principles.md](design-principles.md) › Deciding With Principles |
| The request differs from a `confirmed` convention | Done as asked; one sentence of advice names the convention, and the reply's question asks whether it is an exception or the new rule | [project-memory.md](project-memory.md) › Deciding With Conventions |
| Something moves that the motion plan does not list | It follows the motion character and is added as `unconfirmed` | [motion-design.md](motion-design.md) › Building It |
| Text needs a face or a weight, or a font file would have to be added | Use the plan's two stacks and listed weights; ask before adding any font file, package, or link, with its size and license | [typeface-plan.md](typeface-plan.md) › Using The Plan |
