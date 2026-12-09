# Feature Change

The PM can add, remove, park, or move features at any time. This keeps every change from quietly burying a core task or leaving dead ends behind. Depth is counted as in [experience-review.md](experience-review.md).

## Adding A Feature

Before implementing, answer four questions in plain words:

1. **Tier.** Is it core, secondary, or occasional? Ask when it is not clear. A product has at most three core tasks: adding a fourth means asking which one moves to secondary.
2. **Entry location.** Where does its entry control go: which screen, which region? When the PM names none, propose one with its reason; this is a recommendation the PM can change, not a question to wait on.
3. **Depth.** What is its counted path from the entry screen, and is that within its tier's threshold?
4. **Impact.** Does the addition
   - push an existing core task beyond its threshold (an extra level, a tab moved into an overflow menu)?
   - take the top-level navigation beyond its item limit (five on mobile unless overridden)?
   - push the core task's entry out of the entry screen's first viewport or out of the lead position?

**A pattern the product does not have yet.** When no screen, convention, or recipe in `COMPONENT_GUIDE.md` covers the feature's pattern (the first coupon entry, filter, or onboarding), look at how shipped products solve it before answering questions 2 to 4. Lay the two or three common patterns out on a decision board, each option with its own answers to 2 to 4, its sketch, and what it means for users and for the code ([inspiration-research.md](inspiration-research.md)). Wait for the person's choice, then continue with the chosen option.

What the four answers leave open, such as which of two allowed places the entry takes or what the new screen leads with, is decided by the recorded design principles in their order, and the result names the one that decided ([design-principles.md](design-principles.md) › Deciding With Principles). A feature that works against a principle is still added: say which principle and what the alternative is, in one sentence.

State the scope you assumed when the request implies more than it says (viewing other people's posts implies someone writes them): one sentence, not a decision made for the PM.

When all answers are within limits, implement it under the `build` rules (a new screen or overlay arrives and leaves by the recorded motion plan, like the ones already there), add a Feature Registry row (`active`, the date added), and append a `DECISION_LOG.md` entry. A new top-level item that stays within the limit updates the Navigation Model's item list as part of the change the PM asked for: say that the list changes and whether the limit is now reached, without a separate question. In a project that manages features through change proposals, ask first whether this one goes through a proposal (With A Spec Folder below).

When any limit is crossed, stop before changing navigation. Present the trade-off as two or three options, each with its consequence for depth and navigation, and wait for the PM's choice.

### Example: a sixth bottom tab

The product has five bottom tabs and the PM adds 「社群」 as a sixth.

| Option | What changes | Consequence |
| --- | --- | --- |
| Replace a tab | 「社群」 takes the place of 「通知」, which moves into 「我的」 | Navigation stays at five; 通知 goes from 1 step to 2 |
| Section in an existing tab | 「社群」 becomes a section inside 「市場」 | Navigation unchanged; 社群 is 2 steps away |
| Entry on the home screen | A 「社群」 entry card on the home screen | Navigation unchanged; 社群 is 1 step, but the home screen gains one more element competing with the core task |

## Building A Planned Feature

A feature the Feature Registry lists as `planned` was agreed and not built yet: by the first registry in `discover`, by an earlier conversation, or by a change proposal. Its tier, entry location, and depth are already answered, and building it changes nothing about which features the product has. So the request is `build`, not `feature-change`, and the four questions are not asked again.

1. **Count again.** Read the row, then count the feature's path on the product as it is now ([experience-review.md](experience-review.md) › Step Counting). The navigation may have changed since the row was written.
2. **Same result:** build it under the `build` rules, set the row to `active` and its Last change to the date (in the status cell when the registry has no such column), fill Screens And States, and append a `DECISION_LOG.md` entry.
3. **A different result:** say what was recorded and what was counted. When a threshold or the top-level item limit is now crossed, present options and wait, exactly as in Adding A Feature; otherwise build it and record the counted number.
4. **The row names a change** (`change: <name>` in Notes): the feature belongs to that change and is built as part of it ([spec-changes.md](spec-changes.md) › Closing A Change). When the PM asks to build it outside the change, ask once whether to do it there or now; done now, the log entry says that the change still has to be closed or dropped.

A project without a spec folder uses `planned` the same way, with nothing in Notes. A part of an `active` feature that was never built (a state recorded as not built yet) is plain `build` as well; count again when it changes the path. A `parked` feature is restored as an addition (Parking A Feature), and a feature with no row at all is added (Adding A Feature).

## Removing A Feature

1. **Find every entry point**: navigation items, buttons, links, cards, onboarding and empty-state suggestions, settings toggles, notifications, and deep links.
2. **Remove the entry points and links** in the UI. Deleting routes, data, or API calls is engineering logic: list it as needing engineering confirmation instead of deleting it.
3. **Check for dead ends.** Search the code for remaining links to the feature's routes and re-walk the screens that pointed to it. No control may lead to a missing screen.
4. **Recount** the core tasks whose paths passed through the changed screens.
5. **Keep the record.** Set the Feature Registry row's status to `removed` and update Last change; do not delete the row. Append a `DECISION_LOG.md` entry.

## Parking A Feature

Parking hides a feature without deleting it: remove or hide its entry points, keep its code, set the status to `parked`, and log it. Restoring it is an addition: run the four questions again, because the product may have changed since.

## Moving A Feature

Treat a move as a removal from the old location and an addition at the new one: answer the four questions for the new location, check the old location for dead ends, recount, and record one log entry for the move.

## With A Spec Folder

Only for a project that manages features through change proposals, which means its spec folder has a `config.yaml` ([spec-changes.md](spec-changes.md) › Does The Project Use Spec Changes). Any other project skips this section.

1. **Impact first.** Answer the four questions, and let the PM choose when a limit is crossed, exactly as above. The proposal needs those answers.
2. **Ask how to carry it out**: through a change proposal (recommended), or now. Skip the question when the PM already answered in this session or the project's instruction file requires a proposal for features. A copy, spacing, or styling edit is never routed to a proposal.
3. **Through a proposal.** Write the hand-off brief and pass it to the project's proposal step; change no UI source file in this request; add the feature to the Feature Registry as `planned` with the note `change: <change name>`; append a `DECISION_LOG.md` entry naming the change (spec-changes.md › Hand-Off From Feature Change).
4. **When the change is finished**, do its three closing tasks: update `EXPERIENCE_MAP.md` (`planned` becomes `active` or `removed`), recount the steps and look at the rendered screens, and log the change by name (spec-changes.md › Closing A Change).
