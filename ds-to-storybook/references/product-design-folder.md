# A Project With A `product-design/` Folder

`product-design/` holds the product's recorded design decisions, written by the `uiux-director` skill. Components built without it can contradict what the team already confirmed. This applies however the work was started. When `uiux-director` handed it over, it does the steps under At Closeout itself.

## Before The First Component

- Read `DESIGN_DIRECTION.md` (the Token Plan and the motion plan) and `DESIGN_CONVENTIONS.md`.
- The `design-system/` package decides anatomy, states, and token names. An entry marked `confirmed` in `product-design/` decides what the product should look like and how it moves. When the two disagree, ask which one holds before building that component; settle nothing silently.
- A token the Token Plan lists and `tokens/` lacks is a gap to name, not a value to invent.

## At Closeout

1. **`DECISION_LOG.md`:** append one row to Entries, in the language on its `Document Language:` line: one sentence for what changed (which components are now in Storybook, and where), one for why. The columns are `| Date | Mode | Change | Reason | Confirmed by |`; when the file has no Entries table yet, add one with them. Write this skill's name under Mode, and under Confirmed by who asked for the work. A pass that stops partway adds its row when it finishes; the queue holds the progress until then. Never edit an earlier row.
2. **Gaps:** name in the closing report the components the direction or `EXPERIENCE_MAP.md` relies on and the queue does not hold.
