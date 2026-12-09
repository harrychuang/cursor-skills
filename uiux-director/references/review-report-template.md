# Review Report Template

`review` writes one report per run to `product-design/reviews/<YYYY-MM-DD>-review.md` (add `-2`, `-3` for a second run on the same day). Write it in the document language from `DECISION_LOG.md`: headings and table headers keep this English form, with the translation appended in full-width parentheses when the language is not English; narrative and table cells are in the document language. Severity labels, finding IDs, file paths, and token names stay as they are.

Write for the PM: lead each finding with what the user experiences, not with the code.

Later, `fix` appends rows to the report's Fix Log (see Writing The Fix Log below) and, after a persona re-walk, a journey under Persona Walkthroughs; it changes no other part of the report.

Next to the Markdown report, each `review` also writes an HTML page for people, with a screenshot of every finding's screen (see The HTML Page below).

```markdown
# UX Review: <product or scope>

| Item | Answer |
| --- | --- |
| Date | <YYYY-MM-DD> |
| Scope | <screens, routes, or flows reviewed> |
| Seen as | <rendered at <viewport> / source only / screenshots supplied> |
| Brief | <confirmed / inferred and confirmed with <n> questions / inferred, unconfirmed> |
| Companion checks | <anti-ai-style review / design-system-governance / baseline rules only, because ...> |
| Persona walkthrough | <not run, by the PM's choice / run with <persona names> / not possible: <what was missing>> |

## Summary

<Two or three plain sentences: the biggest problem users hit, and the one change that would help most.>

| P0 | P1 | P2 |
| --- | --- | --- |
| <n> | <n> | <n> |

## Core Task Depth

| Task | Tier | Counted path from entry screen | Steps | Threshold | Result |
| --- | --- | --- | --- | --- | --- |
| <task> | core | <Home → tap X → tap Y (primary action visible)> | <n> | <n> | <pass / fail / fail: overflow-only / fail: settings-only / fail: hover-only entry> |

## Persona Walkthroughs

<Leave this section out when no walkthrough ran. First line, in the document language: "AI simulation, not testing with real users. Thoughts are simulated from the screen and the persona's context." Follow persona-walkthrough.md.>

| Persona | Task | Date | Result | Steps | Where it broke | Findings |
| --- | --- | --- | --- | --- | --- | --- |
| <name> | <task number: name> | <YYYY-MM-DD, or "re-walk after fix YYYY-MM-DD"> | <completed / completed with trouble / gave up at step k / stopped before submit> | <n> | <step k: what happened, or none> | <finding IDs> |

### <Name> · Task <n>: <task> · <YYYY-MM-DD | re-walk after fix YYYY-MM-DD>

| Step | Screen | Looking for | Did | Thought (simulated) | Outcome | Screenshot |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | <screen title> | <what the persona looks for> | <what it tapped, typed, or scrolled> | <one sentence in the persona's voice> | <progressed / hesitated / wrong turn / stuck / help: what / gave up / stopped before submit / completed> | <persona-<id>-<task>-1.png> |

## Findings

### P0: Users Get Lost, Get Stuck, Or Cannot Reach A Core Task

| ID | Problem | Impact on users | Basis | Recommendation | Change scope | Where |
| --- | --- | --- | --- | --- | --- | --- |
| P0-1 | <what is wrong, in user terms; for depth, include the counted path> | <what users experience: get lost, give up, make an error> | <the rule, threshold, or evidence it fails: see Basis below> | <the change, concretely: where the entry goes, what the state offers> | <UI-only / needs engineering confirmation: why / needs the designer's decision: the options> | <route, screen, file, screenshot> |

### P1: Unclear Hierarchy Or Extra Effort

| ID | Problem | Impact on users | Basis | Recommendation | Change scope | Where |
| --- | --- | --- | --- | --- | --- | --- |
| P1-1 | | | | | | |

### P2: Polish

| ID | Problem | Impact on users | Basis | Recommendation | Change scope | Where |
| --- | --- | --- | --- | --- | --- | --- |
| P2-1 | | | | | | |

## Visual And Token Findings

From `anti-ai-style` (tell IDs kept), `design-system-governance`, the token checks in md3-token-method.md › Review Checks, the craft checklist in visual-craft.md run on the rendered core-task screens (check IDs kept, for example `V1 One lead`), and the motion checklist in motion-design.md run on the core-task paths of the running product (for example `MO2 Feedback`). Each row also carries a severity; a craft finding is P1 when it hides the lead element or the core action of a core-task screen and P2 otherwise, never P0. A motion finding is P1 when a core action gives no feedback, when motion blocks input or forces a wait on a core task, when reduce-motion is ignored, or when something flashes more than three times a second, and P2 otherwise, never P0; its Problem cell says in words what the motion does, because the screenshot cannot show it.

| ID | Problem | Impact on users | Recommendation | Change scope | Where | Source |
| --- | --- | --- | --- | --- | --- | --- |
| P1-<n> | <e.g. 23 hex colors written directly in screens> | <colors drift between screens; dark mode cannot work> | <replace with --md-sys-* roles from the Token Plan> | UI-only | <files> | token check |
| P1-<n> | <e.g. on the cart every figure has the same size and weight> | <users cannot find how much more gets them free shipping, the answer they came for> | <make the free-shipping gap the lead figure, as the recorded signature says> | UI-only | <screen> | V1 One lead |

## Open Questions

- <Questions the PM must answer before some findings can be fixed, each naming the finding IDs it blocks.>

## Fix Log

<Until the first `fix`: one line in the document language saying that no finding has been fixed yet. `fix` removes the line when it adds the first row.>

| Finding | Date | Status | What changed | Files | How verified | Notes |
| --- | --- | --- | --- | --- | --- | --- |

## Next Step

Reply with the IDs to fix, for example 「修 P0-1、P0-2、P1-3」. `fix` applies only the selected IDs; findings marked "needs engineering confirmation" are listed for engineering and not applied.

Before the visual fixes: <is there a website, app, or screenshot you want them to follow? Paste it and say what you like about it.>

For the designer: <n findings need the designer's decision (list the IDs). `designer-check` turns them into a 30-minute page for the designer. Leave this line out when the team has no designer or no finding needs one.>

## Limits

<What was not checked: states that could not be reached, screens not rendered, platforms not run, flows behind sign-in. When the screens could not be rendered, say that the visual craft checks (V1–V14) were not run, and why. For motion, say how far it was checked: seen frame by frame, seen only at its end state, or, when the product could not be run, not seen playing, with the checks that were made from source. When `DESIGN_DIRECTION.md` records no design principles, say that the design principle check did not apply.>
```

The reference question in Next Step is asked at hand-back, after the report is written. It is not one of the review's three confirmation questions and does not delay the report.

## Change Scope

| Value | Use when |
| --- | --- |
| UI-only | The fix changes only structure, layout, styling, copy, tokens, or state presentation |
| needs engineering confirmation | The fix needs a change to data structures, state management, API calls, event-handler logic, or routing that loads data; name which |
| needs the designer's decision | The team has a designer (`DECISION_LOG.md` › Designer is not `none`), the finding has more than one defensible fix, and the choice shapes the product's look or structure: which of two patterns to keep, how to rank competing content, how the brand shows. State the options. Not for a finding with a single rule-based fix |

A finding marked this way can still be fixed when the PM selects it: `fix` applies the option the PM chooses, logs it as `fixed with the PM's option (designer to confirm)`, and records an Open Question owned by the designer.

## Basis

The Basis column says why the finding is a problem beyond one person's taste. Name one of these, with the specifics:

| Basis | Example |
| --- | --- |
| Depth threshold | Core task: 3 steps, the threshold is 2 (Home → Settings → Add address) |
| Wayfinding check | Wayfinding check 4, next step from end states ([experience-review.md](experience-review.md)) |
| Recorded direction | `DESIGN_DIRECTION.md` › Density Profile: compact, but this list uses 24px row padding |
| Token check | 23 literal colors in screens; the Token Plan defines `--md-sys-color-*` roles |
| `anti-ai-style` | Tell ID and its rule |
| Design principle | `Principle 2 寧可多一步，不要猜`: removing an item from the cart happens at once with no confirmation ([design-principles.md](design-principles.md) › Principles In Review). Say what on the screen goes against it; when the principle is `unconfirmed`, say so and rank the finding P2 |
| Craft check | `V5 Alignment`: the price column is left-aligned and decimals do not line up ([visual-craft.md](visual-craft.md) › The Craft Checklist). Name the element that fails |
| Motion check | `MO8 Reduced motion`: the add sheet still slides its full height with reduce-motion on ([motion-design.md](motion-design.md) › The Motion Checklist). Name the element or the change that fails |
| PM reference or research | The convention, with the reference or source link from `PRODUCT_BRIEF.md` |
| Persona walkthrough | Persona walkthrough: 小美, task 1 (use a coupon), step 3: gave up on the settings screen ([persona-walkthrough.md](persona-walkthrough.md)) |

Visual and token findings keep their Source column, which names the same thing. A finding without any of these is a suggestion: say so in the Basis cell and rank it P2.

## Writing The Fix Log

`fix` records every finding the PM selected, including the ones it leaves unapplied, in the Fix Log of the report the finding came from. It writes the rows before the `DECISION_LOG.md` entry and the conversation summary, so the record does not depend on the conversation.

| Column | What to write |
| --- | --- |
| Finding | The finding ID, for example `P0-1` |
| Date | The date of the `fix` run, `YYYY-MM-DD` |
| Status | One value from the table below |
| What changed | One sentence in user terms: what users now see or can do. For a deferred finding, what was left undone |
| Files | The files changed; `none` for a deferred finding |
| How verified | `rendered at <viewport> and seen` or `read from source only`. A depth finding adds the recounted path, for example `core task: 3 → 2 steps` |
| Notes | Why the outcome departs from the recommendation (the option the PM chose and their reason), or why it is deferred (what engineering must confirm, or the open question it waits on). Empty when the recommendation was applied as written |

| Status | Use when |
| --- | --- |
| `fixed` | Applied as recommended, or as the PM adjusted it (say how in Notes) |
| `fixed with the PM's option (designer to confirm)` | The finding needs the designer's decision; applied with the option the PM chose |
| `deferred: needs engineering confirmation` | The fix needs a change to data structures, state management, API calls, event-handler logic, or routing that loads data; nothing was applied |
| `deferred: waiting for a PM decision` | The fix depends on a question under Open Questions; nothing was applied |

Rows are appended. A later `fix` on the same finding adds a new row; earlier rows are never rewritten or deleted, and the newest row for a finding is its current status. A finding without a row has not been selected yet.

A designer check page records the same information in the Status and Fix record columns of its After The Check table, with the same status values.

## The HTML Page

Each `review` writes `product-design/reviews/<YYYY-MM-DD>-review.html` from [../assets/review-report.template.html](../assets/review-report.template.html), next to the Markdown report of the same name, and each `fix` regenerates it after writing the Fix Log. The page is for people; the Markdown report stays the record that later sessions and `fix` read. Generate the whole page from the Markdown report every time and never edit it by hand, so the two cannot drift.

| On the page | From the Markdown report |
| --- | --- |
| Header | The first table (Date, Scope, Seen as) and the date of the latest `fix` |
| Summary and counts | Summary, the P0/P1/P2 counts, and fix progress counted from the Fix Log: fixed, deferred, not selected |
| Core-task steps | Core Task Depth; a fixed depth finding shows the steps before and after, for example 3 → 2 |
| One block per finding | The finding's row, its status from the newest Fix Log row, and its screenshots |
| 為什麼要改 (why it should change) | Impact on users, then Basis (Source for visual and token findings) |
| Fix record | The newest Fix Log row for the finding |
| Persona 體驗 (persona walkthroughs) | Persona Walkthroughs: the simulation label, one block per persona with its context, each journey's result and steps with screenshots and simulated thoughts, the step where it broke marked, and a re-walk shown below the journey it repeats |
| Questions, next step, limits | Open Questions, Next Step, Limits |

### Screenshots

- **Where.** In the folder with the report's file name without `.md`: `product-design/reviews/<YYYY-MM-DD>-review/`, or `<YYYY-MM-DD>-review-2/` for the second report of a day, so finding IDs that restart at P0-1 never overwrite an earlier report's screenshots. Link them with relative paths: `before-<ID>.png` from the review walk ([experience-review.md](experience-review.md) › Walk The Product), and `after-<ID>.png` from `fix`. A later fix of the same finding replaces its `after-<ID>.png`; the Fix Log keeps the history.
- **Real screens only.** A screenshot is the rendered product or one the PM supplied. Never draw, mock, or simulate a screen. When none can be taken (the product does not run, the screen needs sign-in, only source was read), the block says so with the reason, and the Fix Log's How verified says `read from source only` for a fix.
- **Before, from the start.** Every finding seen on a screen shows its before screenshot in the review's page, so the PM can judge it before choosing what to fix. When the problem's position is known, mark it with one box over the image (left, top, width, and height in percent of the image); the screenshot file itself is never edited.
- **Same view.** Take the after screenshot of the same screen, in the same state, at the viewport of the before screenshot, and say the viewport in the image's alt text.
- **Sample data.** Take screenshots with sample or test data. When real customer data cannot be avoided, take none and say why.
- **Not on a screen.** A finding with no visible screen, such as literal colors in code, lists the files in place of a screenshot.
- **One pair per finding.** One before and one after per finding: the screen where the problem shows, or for a depth finding the screen where the entry is missing or added. Phone screenshots sit beside the text; for screenshots wider than tall, add `finding--wide` to the block so they span the width.

