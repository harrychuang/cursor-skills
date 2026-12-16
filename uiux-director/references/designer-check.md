# Designer Check

`designer-check` brings the team's designer into the decisions while they can still change. It has two halves, which can run in one conversation or days apart: **prepare** a page the designer can go through in about 30 minutes, and **record** what the designer decides. Neither half changes UI source files.

It exists because the other modes are a closed loop between the PM and the AI: the PM confirms, the AI builds, and a designer who arrives later finds a direction already recorded as the product's authority. This mode gives the designer a seat before that happens and a record afterward.

## Who Decides What

| Area | Documents | Decided by | The other side |
| --- | --- | --- | --- |
| Audience, purpose, features, and flows | `PRODUCT_BRIEF.md`, the Feature Registry | The PM | The designer asks and suggests |
| Look and feel: the design concept and signature elements, the design principles, the eight decisions, density, the token plan with its type and shape character and its motion plan (how the product moves) | `DESIGN_DIRECTION.md` | The designer, when the team has one. Until the check, the PM's choice stands and `build` uses it | The PM chooses among candidates and may ask for a change with a reason |
| Navigation and core-task paths | `EXPERIENCE_MAP.md` | The PM and the designer; either may confirm | Every change is logged with a reason |
| Technical constraints, where data comes from, the logic | The constraint in the entry it limits; Open Questions owned by `engineering` | Engineering | The PM and the designer design within a stated constraint |

With `Designer: none` the PM decides the first three and this mode is not offered. Who holds each of these on this product is in the Team section of `DECISION_LOG.md` ([roles.md](roles.md) › The Three Areas).

Nobody needs the other's approval to act. What the table fixes is whose answer settles a disagreement, and that a change to the other side's decision is asked about first and logged with a reason.

## The Designer Line

1. Read the `Designer:` line in `DECISION_LOG.md`; it sits after `Document Language:`, separated by a blank line. A name, a role, or `none` is an answer: use it and do not ask.
2. When the line is missing, ask once, at whichever comes first: after the direction is chosen in `discover`, at the `review` hand-back (not one of its three confirmation questions), or at the start of `designer-check`. Ask 「這個產品有沒有會確認或接手設計的設計師？」; when the request already shows there is one, ask only for the name or role. Record `Designer: <name or role>` or `Designer: none`.
3. With `none`, the PM's confirmations are final: suggest no designer check, and write `none` in `DESIGN_DIRECTION.md` › Direction Summary › Designer check.
4. With a designer, the PM's choice makes the direction `confirmed` and usable, and the designer's check settles it. Designer check reads `waiting` until a check happens, `partly <YYYY-MM-DD>` while questions from a check are open, then the date and the designer's name; add the row at the end of the Direction Summary table when it is missing. While it is not settled it is listed under Open Questions with Owner `designer (<name>)`, and it never blocks a mode. Entries the designer decided or reviewed are written `confirmed (designer)`.

## When To Run It

The skill suggests these moments and never blocks on them:

- **After `discover`**, when a direction is chosen. Changing it now costs one conversation.
- **During `build`**, once three or more screens exist and no check has happened yet. The direction is visible in real screens and still cheap to change.
- **After `review`**, when findings need the designer's decision, and before the product is handed to the designer.
- **When changes to designer-confirmed entries have piled up** in the Open Questions.

## Prepare

Ask at most one thing before writing the page: the `Designer:` line when it is missing (The Designer Line above). Everything else that is unknown is written as an assumption on the page and raised in the hand-back, so the PM gets the page in one round.

1. **Read.** The five core documents, the latest `reviews/` report when one exists, the earlier `designer-checks/` pages, and the product's screens: rendered when the host can, otherwise from source. Run the status check ([project-memory.md](project-memory.md) › The Status Check). With `Designer: none`, say that no designer is on record and ask whether that has changed.
2. **No documents yet.** When the product has UI but no `product-design/`, build the context the way `review` does (its steps 1 and 2) before preparing. When there is neither UI nor documents, there is nothing to check: say so and offer `discover`.
3. **No review yet.** Prepare anyway. Say in the hand-back that a `review` first would have taken the rule-based problems out of the designer's way, and offer it for next time.
4. **Collect the questions** from:
   - entries in `DESIGN_DIRECTION.md` and `EXPERIENCE_MAP.md` that are `unconfirmed`, or confirmed by the PM only and never seen by the designer (no `confirmed (designer)` mark and no earlier page that asked about them);
   - review findings marked `needs the designer's decision`;
   - the same thing built in two ways (two card styles, two button hierarchies, two names for one concept), from the review, `design-system-governance`, a `design-system/` extraction, or the screens themselves when none of those exists;
   - Open Questions owned by the designer, including each change made to an entry the designer had confirmed.
5. **Rank and cut to seven.** First what affects every screen (the design concept and signature elements, the design principles, density, key colors, type, navigation model), then the core-task screens, then the rest. Ask one question per decision, not one per table row. Questions beyond seven go under Later, most important first.
6. **Make each question a choice.** State the options (keep as is, unify into one of the existing variants, or change to something named) and what each means for the user. Add the option the AI suggests with its audience or task reason, and where to look: a screen, a column of the comparison page, a file. Take density levels and what each implies from [design-direction.md](design-direction.md) › Density Profile instead of inventing values. A question the designer cannot answer in a few words is two questions.
7. **Leave out what needs no designer.** A finding with a single rule-based fix (a literal color where a token exists, a missing empty state, a core task four steps deep) goes to `fix`. Summarize those under Not Needed From The Designer in one or two sentences; without a review, say that none has been run.
8. **Do not guess.** Where the documents and the log do not record who decided an entry or when, write `not recorded`. A material the documents mention but the project lacks (for example the comparison page) is listed under What To Open as missing. Something that belongs to the PM and looks wrong (a screen that contradicts a non-goal) becomes an Open Question owned by the PM and a line in the hand-back, not a question for the designer.
9. **Write the page** from [../assets/DESIGNER_CHECK.template.md](../assets/DESIGNER_CHECK.template.md) to `product-design/designer-checks/<YYYY-MM-DD>-designer-check.md`, in the document language. Add an Open Question owned by the designer for the check itself when none exists, and append one `DECISION_LOG.md` entry for the page.
10. **Hand back.** Give the page path, the three most important questions in plain words, anything listed as missing or assumed, and how to bring the answers back: the designer answers in a conversation, or the PM relays them. When neither the documents nor the conversation say where the designer works, the page assumes this repository: ask here whether that is right, and when it is not, list the files to send or sync (the page, the documents it links, the comparison page) and update What To Open.

## Record

1. **Who is answering.** When the person in the conversation says they are the designer, their answers are the designer's. When the PM relays them, record `designer (<name>), relayed by PM` under Confirmed by in the log. Never infer agreement from silence, and never record the AI's suggestion as the designer's answer.
2. **Write each answer where it belongs.** Update the entry in the document that owns it and set its Confirmation to `confirmed (designer)`. Mark only what the designer's words cover: rows beneath an entry that they did not mention keep their value. Fill the Answer and Recorded in columns of the page with their words, and append one `DECISION_LOG.md` entry per answer, with mode `designer-check`, its Reason in design terms ending with their words ([design-terms.md](design-terms.md)), so the record shows what the designer saw. When the question came from an Open Questions row, move that row to Resolved Questions. An answer that is a rule for more than the screen asked about (「卡片之間一律用 12 的間距」) is also written as a `confirmed (designer)` row of `DESIGN_CONVENTIONS.md`, in the designer's words, so later screens follow it ([project-memory.md](project-memory.md) › When One Is Written).
3. **Open questions stay on the page.** A question with no answer keeps an empty Answer. A "not yet" (「下週給」) is written as `pending: <their words>` and is still open. While any question is open, the page's Status is `partly answered` and the Open Question for the check itself stays.
4. **Stay within the designer's area.** An answer that would change the audience, the purpose, or the feature set is a suggestion for the PM: add it to Open Questions with the PM as Owner and change nothing.
5. **Update the direction's status.** In `DESIGN_DIRECTION.md` › Direction Summary, set Designer check to `partly <YYYY-MM-DD>` while questions on the page are open, and to the date and the designer's name once every question on the page is answered; then resolve the Open Question for the check.
6. **List the follow-up.** Decisions that need UI changes go under After The Check with the mode that applies: `fix` for a change to existing screens (it applies a decision from this page by its question number, with or without a review), `build` for a new screen, `feature-change` for a feature. Make no UI change in this mode; offer to continue in that mode. When `fix` later applies a decision, it fills that row's Status and Fix record, or adds a row when the decision was fixed before ([review-report-template.md](review-report-template.md) › Writing The Fix Log).

## When The Designer Works Directly

A designer may use the other modes themselves, for example `fix` or `build` on the screens that matter most. They are known from what they say or from their Team row ([roles.md](roles.md) › Who Is In The Conversation). What they decide there is recorded the same way: the entry it changes becomes `confirmed (designer)` and the log names them. Prefer changes at the token or shared-component layer (`fix` › Layers), so that screens built later inherit them instead of losing them.

## After A Designer-Confirmed Entry Changes

This applies in every mode, not only here:

1. Name every entry the change touches and say which of them the designer confirmed, and when (the log has the date). Include the entries that depend on it: a density level also decides the first-viewport count, the body text size, and often the Direction Summary sentence.
2. Ask whether to change it. Offer the alternative that keeps it when there is one, for example waiting for the designer's next check.
3. After a yes, change the documents. The PM is not blocked. Show the PM any sentence you rewrite, such as the Direction Summary, before writing it.
4. Append a `DECISION_LOG.md` entry with the reason in the PM's words.
5. Add an Open Question with Owner `designer (<name>)`: what changed, from what to what, and why. The next page lists it under Changed Since The Last Check. When a page is still open and shows the old answer, add the change to that page's Changed Since The Last Check as well, and leave the recorded Answer as the designer gave it.
6. The changed entry goes back to `confirmed`, without `(designer)`, until the designer sees it again.
7. Changing the screens is a separate step under the mode's own rules. When the PM defers it, add an Open Question owned by the PM that names the screens still following the old value, so the documents and the product are not silently out of step.
