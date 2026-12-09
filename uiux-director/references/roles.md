# Roles, Handoff, And Design Questions

A design director works for the whole product team, not for one person. The same project is opened by the product manager adding a feature, the designer adjusting the direction, and the engineer wiring a screen, each in their own session; often one person does all three. This file says how to know who is in the conversation, how to speak to them, what they can settle, how to hand the product to someone new, and how to answer a question that asks for no change.

Elsewhere in this skill's files, "the PM" means the person who decides the `product` area and "the designer" the person who decides the `design` area. The person in the conversation may be either, both, or neither.

## When To Read

| Moment | Read |
| --- | --- |
| The first time a mode runs in a session; the status check reports `ask-role` | Who Is In The Conversation |
| Before writing a reply to someone who is not the PM | Speaking By Area |
| Before recording anything as `confirmed` | Confirming By Area |
| Someone states a fact in their area (an API limit, where data comes from) | Confirming By Area; it is no mode |
| Someone joins, takes over, or asks to be briefed | Handoff |
| Someone asks why or how, and asks for no change | Answering Design Questions |

## The Three Areas

What a person can settle follows from the areas they decide, not from their job title.

| Area | Covers | Lives in |
| --- | --- | --- |
| `product` | The audience, the purpose, the features, the flows | `PRODUCT_BRIEF.md`, the Feature Registry |
| `design` | The look and feel: the design concept, the principles, the eight decisions, density, the token plan, the conventions | `DESIGN_DIRECTION.md`, `DESIGN_CONVENTIONS.md` |
| `engineering` | Technical constraints, where data comes from, the logic | The constraint noted in the entry it limits; Open Questions owned by `engineering` |

Navigation and core-task paths can be confirmed from either `product` or `design` ([designer-check.md](designer-check.md) › Who Decides What).

A role is whatever the person calls themselves. Unless they say otherwise, it gives these areas:

| Role the person gives | `Designer:` line | Decides |
| --- | --- | --- |
| PM, product owner, founder who sets the product | `none` | `product, design` |
| PM, product owner, founder who sets the product | a designer | `product` |
| Designer | any | `design` |
| Engineer, developer | any | `engineering` |
| Does everything (「都自己來」, a solo builder) | any | `product, design, engineering` |
| Anything else (marketing, QA, a stakeholder) | any | none, until they say what they decide |

## The Team Section

`DECISION_LOG.md` holds the team under the heading `## Team`, after its header lines and before Entries:

| Who | Role | Decides | Since | Until |
| --- | --- | --- | --- | --- |
| Ken | PM | product | 2026-12-08 | |
| Amy | designer | design | 2026-12-08 | |

- **Who** is the name the person gives, or the project's git user name when they give none. When they give a name that differs from the git user name and the git user name is theirs (a handle of the same name, `Ken (kenlin)`, or they say the machine is theirs), add it in parentheses so that the status check recognizes them next time. When the git user name is another person's name (Ray at a machine set up as `Ken Lin`), or another current row already holds it, leave it off: the machine is shared, and they are asked again in a later session. Never write an email address.
- **Someone who leaves** keeps their row; fill Until with the day their decisions pass to someone else, even when they stay on for a few days. A row with Until no longer decides anything and no longer matches the person in the conversation. A person leaving who has no row gets one, with Since `—`.
- **An area nobody decides.** Once the section exists, an area that no current row decides has nobody to confirm it: what is asked in it is carried out and recorded `unconfirmed`, waiting for whoever is recorded as deciding it.
- **The `Designer:` line stays** the record of whether the team has a designer; the rules that read it are unchanged ([designer-check.md](designer-check.md) › The Designer Line). When a person whose role is designer is added here, write their name on that line. When someone answers the role question as the designer, the designer question is answered too: do not ask it.
- **A project without the section** is one from before it existed: treat the person in the conversation as deciding `product`, exactly as before, and add the section the first time a role is recorded.
- Add a row only from what a person said about themselves, or what a decider said about someone joining. Never infer a teammate from commit history.

## Who Is In The Conversation

Resolve the person from the first of these that applies:

1. **What they say in this conversation.** 「我是工程師」 settles it for the session. It can also be for one message only: 「這次我幫設計師 Amy 轉達」 records those decisions as the designer's, relayed by the speaker.
2. **The Team row that matches the git user name.** The status check reports it as `person` ([project-memory.md](project-memory.md) › The Status Check); do not match names by eye. Without a git user name, a team of one is that person.
3. **Otherwise the person is unknown** (`ask-role` is due): ask once.

   > 先確認一下：你在這個產品主要負責什麼？產品（PM）、設計、工程，還是都自己來？

| Where | When the question is asked |
| --- | --- |
| `discover` | First, in the same message as the document language question, before any interview question |
| The first-touch question ([proactive-use.md](proactive-use.md) › First Touch) | Not in that reply, which asks its one question alone; in the next reply |
| Every other mode | After the result, as that reply's one question ([build-rules.md](build-rules.md) › The Reply). The request is never held back for it |

- **Record the answer** as a Team row: Who (the name they give, else the git user name, else `(unnamed <role>)`), Role in their words, Decides from the table above, Since today. No log entry is needed; the row is the record. Acknowledge in one sentence.
- **When the answer changes what this session recorded.** The request was carried out and recorded while the person counted as deciding `product`. If it lies outside the areas they turn out to decide, correct this session's records in place, without a correcting entry: Confirmed by becomes `unconfirmed` with who asked, and the Open Question for the decider is opened (Confirming By Area). Say so in one more sentence, in their register; do not repeat the result.
- **No answer, or a host that cannot ask:** treat the person as deciding `product`, speak plainly, and record nothing. Ask again in a later session, not in this one.
- **One person, several hats.** Someone who decides more than one area is spoken to in plain language unless they ask for the detail.
- **Before the one pass.** When the role question and the one pass ([project-memory.md](project-memory.md) › Open Questions In One Pass) are both due, ask the role first: who the person is decides what the pass lists. The pass waits for a later reply.

## Speaking By Area

The parts and limits of a reply do not change with the reader ([build-rules.md](build-rules.md) › The Reply). What changes is what the sentences hold.

| To a person who decides | Say it like this | The reply names |
| --- | --- | --- |
| `product` | Plain language. Lead with the conclusion and what it means for users. Explain any design term in the same sentence | Screens, what users will see or do, what they have to decide; a principle or a convention only the way [build-rules.md](build-rules.md) › The Reply names one, in parentheses beside the choice it decided |
| `design` | Design terms are fine. Give the reason and the alternative that was not taken | Entries by document and heading, check IDs (V2, MO5), token names, convention IDs |
| `engineering` | What was made, where, and what was left alone | Files and components, token names, states, the logic that was not touched, the data still missing |
| No area | Plain language, as for `product` | The same as for `product` |

The same result, said to three people:

> 降價通知的面板做好了，從首頁右上的「通知」打開；沒有通知時會看到一句說明和「新增通知」。

> 降價通知面板做好了：沿用底部面板（COMP-1），空狀態一句話（STATE-1），想要的價格用 title-large；V4 的間距在 390px 調過一次。

> 降價通知面板在 `index.html` 的 `#alerts-sheet`，樣式在 `styles/app.css`，只用 `--md-sys-*` token；通知清單讀 `sample-alerts.js` 的範例資料，沒有動 `app.js` 既有的函式，真實資料需要一支列出通知的 API。

## Confirming By Area

A person settles what lies in the areas they decide, and nothing else.

| The request or statement is | Do | Record |
| --- | --- | --- |
| Inside their area | Carry it out | `confirmed`; Confirmed by names the role and the person: 「engineer (Ray) in the conversation」. In `design`, a designer's decision is `confirmed (designer)` as before |
| A technical constraint, or an answer to a question owned by `engineering`, from a person who decides `engineering` | Design within it from now on | `confirmed (engineering)` in the entry it limits; move the Open Question to Resolved Questions |
| Outside their area, touching no confirmed entry | Carry it out; nobody is blocked from trying something | `unconfirmed`, with who asked; one Open Question owned by the area's decider, or the request's shared row |
| Outside their area, and it would change a `confirmed` entry | Name the entry and who decides it, and ask whether that person agreed. A relayed yes is recorded as relayed. Without it, change the screen only when the person says to go ahead anyway | The entry stays as it is; an Open Question for the decider names the screen that now differs from it |

- **A question that blocks the work** (the choice when a core task would pass its depth limit, approval of a new token role, a change to a confirmed entry) is put only to a person who decides its area. When the person in the conversation does not, take the option that stays inside the recorded limits (no new top-level entry, no new token role), and record the trade-off as an Open Question for the decider.
- **`confirmed (engineering)` is for facts, not taste.** 「這個清單 API 一次最多回 50 筆」 is a constraint. 「我覺得這裡用表格比較好」 from an engineer is a request outside their area.
- **A stated fact is no mode.** Record it, say in two sentences where it is written and what it changes, and resolve no mode. When it answers one part of an Open Question row, take that part out of the row and add it to Resolved Questions (add the section when the log has none). When it leaves a choice in another area open (whether users can page past the first 50), open that question for the area's decider.
- **Conventions follow the same rule.** A rule stated by someone who does not decide `design` is recorded as an `unconfirmed` convention with who stated it ([project-memory.md](project-memory.md) › When One Is Written).
- **The one pass** ([project-memory.md](project-memory.md) › Open Questions In One Pass) is offered to a person who decides `product`. A person who decides only `design` meets what waits for them in `designer-check`; a person who decides only `engineering` is given the rows owned by `engineering` in `handoff`, or when they ask what waits for them.

## Handoff

`handoff` prepares one page for a person who joins the product or takes over a role. It changes no UI source and writes only to `product-design/`.

- **When.** Someone asks to hand over, take over, onboard, or be briefed (交接, 接手, 新來的, 幫我了解這個產品), for any role but the designer's. Handing the product to the designer is `designer-check`: its page is already the designer's briefing plus the questions only they can answer.
- **No documents yet.** Without `product-design/PRODUCT_BRIEF.md` there is nothing to hand over: say so, and offer `review` when the project has UI or `discover` when it has none.
- **Ask at most one thing first:** who takes over, and in which role, when the request does not say. Anything else unknown is written on the page as an assumption.
- **Read** the five core documents, the latest report in `reviews/`, and the latest page in `designer-checks/`. Use this session's status check; run it when it has not run.
- **Write** `product-design/handoffs/<YYYY-MM-DD>-<role>.md` (`-2` for a second that day) from [assets/HANDOFF.template.md](../assets/HANDOFF.template.md), in the document language. `<role>` is `pm`, `engineer`, or the person's own word for their role in lowercase with hyphens.

| Section | Holds | Limit |
| --- | --- | --- |
| The Product | Who it is for, what they come to do, how far it is built | Three lines |
| The Direction | The concept, the signature elements, the principles, the character of density, color, type, and motion | Five lines |
| Who Decides What | The Team table, and what this person decides | The table |
| Waiting For You | The Open Questions owned by this person's areas, each with what the agent currently does | Ten rows; then a count and where the rest are |
| What Is Settled | What is `confirmed` in this person's areas and should not change without asking | Ten rows, the ones a newcomer is most likely to trip over |
| Recent Changes | The latest entries of `DECISION_LOG.md` | Ten rows |
| For Your Role | See below | — |
| Where To Look | Which document to read first, and which only when needed | — |
| Working With The Director | What this skill does unasked, and how to ask it for something | Five lines |

| Role | For Your Role holds |
| --- | --- |
| PM | The Feature Registry by status (`active`, `planned`, `parked`), the core tasks with their counted steps against the limits, the trade-offs not yet decided, and what was deliberately not done (Not Doing, non-goals) |
| Engineer | Where the tokens live in code and which tiers UI may use, the conventions for components and states, the screens and their states with what is not built yet, which files hold sample data, where the logic lock runs (what `build` and `fix` never touch), the questions that wait for engineering, and the skills that do the next step, such as production implementation and real data ([skill-routing.md](skill-routing.md) › Building The Product) |
| Another role | What they said they will be responsible for, drawn from the two rows above |

- **The page is a guide, not a copy.** It points into the documents; it does not restate them. A row that needs more than two lines belongs in its document.
- **When the person in the conversation is the one taking over,** give the briefing in the reply first, five to seven sentences in their area's register, then the path of the page, and ask, as the reply's one question, whether the page stands.
- **After the person confirms,** add them to the Team section, and fill Until for a person the request says is leaving (The Team Section). Open Questions are owned by area, so none needs rewriting. Append one log entry for the handoff.
- **A new designer** who replaces an earlier one inherits the entries marked `confirmed (designer)`; `designer-check` prepares their page, and the `Designer:` line and the Team section are updated the same way.

## Answering Design Questions

A director is asked far more often than told. When someone asks why something is designed as it is, how a state or element should be done, or which of two options fits this product, and asks for no change:

1. **Answer directly.** Resolve no mode, name no mode in the first sentence, and do not ask which mode they meant.
2. **Answer from the documents,** and name what the answer rests on: the document and heading, or the convention ID. When the reason is an old decision that `DECISION_LOG.md` no longer holds, read the yearly files in `product-design/log/` and give the entry's date.
3. **When the documents do not answer,** recommend, deciding in the same order as while building: a confirmed entry about that screen, a convention, the design principles in order, then the audience and the evidence ([project-memory.md](project-memory.md) › Deciding With Conventions). Say which of these decided, and that this is not a recorded decision yet.
4. **A question changes no document.** When they then ask for it to be built, that is `build`, recorded by its rules. When a person who decides that area says it stands (「就這樣定」), record it as their decision: the entry or convention, and a log entry.
5. **Keep it short:** the answer first, in the reader's register (Speaking By Area), in five sentences or fewer unless they ask for more.

> 停用的按鈕用 `on-surface` 38% 的文字、不加底色（COL-2）。這是設計師 12 月確認的，原因是停用的東西不該搶走主要操作的注意力。

> 文件裡沒有寫匯出失敗要怎麼提示。我會建議用畫面內的提示條而不是對話框：原則 1「不要打斷正在看的東西」，而且匯出失敗不需要使用者馬上做決定。這還不是定案，要我做出來或記下來的話跟我說。
