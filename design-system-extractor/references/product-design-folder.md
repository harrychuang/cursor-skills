# A Project With A `product-design/` Folder

`product-design/` holds the product's recorded design decisions, written by the `uiux-director` skill. An extraction that ignores it can contradict what the team already confirmed, and one that does not report back leaves those documents out of date. This applies however the extraction was started. When `uiux-director` handed over the work, it does the steps under At The Checkpoint itself.

## Before Input Discovery

- Read `PRODUCT_BRIEF.md` and `DESIGN_DIRECTION.md`. They say what the product intends, not what its UI does: record them in `DESIGN_EVIDENCE_MAP.md` as stated intent, never as evidence of an observed pattern.
- When the report language has to be asked, recommend the one on the `Document Language:` line of `DECISION_LOG.md`.
- Tokens the project already has keep their names. Do not start a second set beside them.
- An entry marked `confirmed` holds. Where the UI differs from it, record both: the value the UI uses with its evidence, and the difference as a question for the checkpoint. Change neither side to match the other.

## At The Checkpoint

1. **Existing Token Mapping** in `DESIGN_DIRECTION.md`: when the project's tokens do not use the Material Design 3 role names, add the missing rows (MD3 role, existing token, note) as `unconfirmed`. Leave confirmed rows alone.
2. **Differences from a confirmed entry:** list them in the conversation, each with the entry, the observed value, and where it was seen, and ask which one holds. Settle none silently.
3. **`DECISION_LOG.md`:** append one row to Entries, in the document language: one sentence for what changed (the design system is written down in `design-system/`, and which heading of `DESIGN_DIRECTION.md` changed), one for why. The columns are `| Date | Mode | Change | Reason | Confirmed by |`; when the file has no Entries table yet, add one with them. Write this skill's name under Mode, and under Confirmed by who asked for the work. Never edit an earlier row.

Write these with the package files, before the closing reply, and name the documents that changed in it.
