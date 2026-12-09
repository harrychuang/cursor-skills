# Persona Walkthrough

An option of `review`: the AI plays the personas in `product-design/PERSONAS.md`, uses the running product to do their tasks, and adds the journeys to the review report. A checklist looks at the product through rules; a persona uses it from one person's situation, and finds places where that person gets stuck that the rules miss. It is a simulation by the AI, not testing with real users, and every output says so.

## When To Offer

1. At the start of `review`, before the confirmation questions, ask once in the document language, for example: 「要不要讓 AI 扮演使用者（persona），在產品上實際操作一遍？會多花一些時間。」 Offer yes (recommended when the product runs) and no (standard review).
2. Do not ask when the request already answers it, for example 「用 persona 體驗」, 「扮演使用者走一次」, or 「不用 persona」.
3. This question does not count toward the review's three confirmation questions.
4. Only `review` offers it. `fix` walks again only for a finding that came from a walkthrough (After A Fix).

## Before Walking

- **The product must run.** The walkthrough needs the product running (dev server, Storybook, simulator or emulator, or a deployed preview) and a host tool that can tap or click, type, scroll, and take screenshots. Check both before drafting personas. When either is missing, say which and why, continue with the standard review, and leave the Persona Walkthroughs section out of the report. Never write a journey worked out from reading source code.
- **Personas.** Read `PERSONAS.md` and reuse it as it is; ask nothing more. When it does not exist, draft one to three personas from `PRODUCT_BRIEF.md` › Target Users with [../assets/PERSONAS.template.md](../assets/PERSONAS.template.md): one per target user, plus a second persona for the primary user only when the brief records two clearly different contexts (for example first-time and daily use). Without a brief, confirm the audience with the review's three questions first, then draft. Show all drafted personas in one message with your suggestion and ask the PM to confirm or edit them. After the PM agrees, write `PERSONAS.md` with `confirmed` and append a `DECISION_LOG.md` entry. Never walk an `unconfirmed` persona.
- **Scope.** By default the primary persona walks every core task, and each secondary persona walks its own main task (its Tasks to walk row). At most three personas and three tasks each. The PM may narrow it.
- **Accounts and data.** Use sample data and a test account. When the product needs credentials, ask the PM once for a test account. With only a real account, walk read-only and stop before anything that changes data.

## Playing The Persona

1. **Start fresh.** Begin at the product's entry screen in the state the persona would meet: signed out or first run when Familiarity says first time, signed in otherwise. Use the persona's device viewport (for example 375 × 812 for a phone).
2. **Use only the screen.** Choose each next action only from what the screen shows: labels, icons, layout, and content after scrolling. Do not use route names, source code, documentation, `EXPERIENCE_MAP.md`, or what you know from earlier review steps. When the persona would not understand a word, given its Familiarity, note it.
3. **Apply the constraints.** Touch has no hover. With one hand, note controls out of thumb reach. With difficulty reading small text, note text the persona cannot read. Under time pressure, note steps that take long. A constraint that slows the persona makes the step `hesitated`.
4. **Record help.** When the walk needs something the persona would have but the screen does not give, such as test credentials, a verification code, or seeded data, provide it and record the step as `help: <what>`.
5. **Record every step**: step number, screen, what the persona looks for, what it did, its thought, the outcome, and a screenshot. The thought is one short sentence in the persona's voice, in the document language, based only on what the screen shows and the persona's context; it is labeled simulated wherever it appears. Outcome values: `progressed`, `hesitated`, `wrong turn`, `stuck`, `help: <what>`, `gave up`, `stopped before submit`, `completed`.
6. **Give up by rule.** The persona gives up when it has examined everything visible on the screen, scrolling included, and tried the two most likely controls without finding the next step, or when it reaches its Gives up when limit in `PERSONAS.md`. Record `gave up` and end that task. Do not use developer knowledge to carry the persona further; the finding may say where the entry actually is.
7. **Stop before what cannot be undone.** Before a control that places a real order, makes a payment, sends a message or email to a real person, deletes or overwrites data, or changes an account setting that cannot be reversed, stop. Record `stopped before submit` and count the task as having reached its primary action. Go further only when the PM says the environment is a sandbox where the action is harmless.
8. **Screenshots.** Save `persona-<persona>-<task>-<step>.png` in the report's folder (`<persona>` is a short lowercase ASCII id, `<task>` the core task number). The rules in [review-report-template.md](review-report-template.md) › The HTML Page › Screenshots apply: real screens only, sample data.

## Turning Journeys Into Findings

- Each `stuck`, `gave up`, `wrong turn`, or `hesitated` step that comes from the product becomes a finding, or adds evidence to an existing finding with the same cause.
- Severity: a core task given up is P0. Stuck then recovered, or a wrong turn, on a core task is P1. Hesitation, and problems on secondary features, are P1 or P2 by the severity rules in [experience-review.md](experience-review.md).
- Basis: `Persona walkthrough: <persona>, task <n> (<task>), step <k>: <what happened>`. Add the rule it also breaks when there is one, for example wayfinding check 5.
- The finding's before screenshot is that step's screenshot, copied as `before-<ID>.png`.
- A help step or a stop is not a finding by itself. It is one when a real user would need the same help with no way to get it on screen (for example, no visible way to receive the verification code).

## Recording

- Add the journeys to the Markdown report under Persona Walkthroughs ([review-report-template.md](review-report-template.md) › Persona Walkthroughs) and to the HTML page's persona section.
- Put the label at the top of both, in the document language, for example 「AI 模擬體驗，不等於真人測試」.
- When a P0 came from a walkthrough and involves money, health, safety, or a legal obligation, recommend in Next Step to confirm it with a real user before relying on it.

## After A Fix

When `fix` applies a finding whose Basis names a persona walkthrough:

1. After the re-check, have the same persona repeat that task from the entry screen with the same rules.
2. Record it as a new journey under Persona Walkthroughs headed `re-walk after fix <YYYY-MM-DD>`, with screenshots named `persona-<persona>-<task>-<step>-<YYYY-MM-DD>.png`. Earlier journeys stay as they are.
3. Add the result to the Fix Log row's How verified, for example `persona re-walk: completed in 2 steps`.
4. When the persona still stops at the same place, the fix did not work. Look for the cause within the logic lock; when it cannot be fixed in the UI, add a Fix Log row `deferred: needs engineering confirmation`: the re-walk goes in How verified, and what was changed and why it did not help go in Notes.
5. A new problem the re-walk meets is not added to this report. Name it in the summary and offer a new `review`.
