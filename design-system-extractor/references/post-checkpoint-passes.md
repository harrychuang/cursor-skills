# Post-Checkpoint Passes

Read the section of the pass you are about to run. The gates in `SKILL.md` apply to every pass.

## Contents

- Review Decision Apply Pass
- Component Expansion Pass
- Late-Arriving Authoritative Source Pass
- Collaboration Review And Integration Pass

## Review Decision Apply Pass

Use this pass when the user pastes the prompt exported by `docs/design-system/review.html`, or answers review decisions explicitly in the conversation. Either one is the designer's confirmation. Reuse the `Report Language` recorded in `SESSION_STATE.md`; do not ask again.

1. Check every reference token the decisions name against `tokens/tokens-ref.css`. A decision about a token that no longer exists cannot be applied: set it aside with the reason and continue with the rest.
2. Apply each token decision:
   - `merge`: repoint every system-token reference from the merged token to the surviving token, then remove the merged reference token.
   - restore: re-create the value as its own reference token from the source evidence, and correct the system and component mappings that use it.
   - `keep distinct`: change no token.
   - scale order: correct the step or the value of the reference colors so that within the family a higher step is lighter, and update the system tokens that reference them.
3. Record each decision where its review table lives:
   - near tokens: fill `Decision` (`keep distinct`, or `merge into` followed by the surviving token) and `Confirmed by` (who, how, and the date — for example `designer via review.html 2026-11-13` or `user in the conversation 2026-11-13`) in `TOKEN_ARCHITECTURE.md` under `Near Token Decisions`. A merge row keeps the merged token's value in parentheses. If the table is in an earlier layout — it lacks the `Suggested action` or the `Confirmed by` column — write into the columns it already has and do not add the missing one, because a table with both columns needs a confirmer on every decided row; with no `Confirmed by` column, name the confirmer at the end of the rationale.
   - similar components: fill `Developer decision` in `COMPONENT_INVENTORY.md` under `Component Similarity Review`, then create or update the component specs the decision calls for.
   - duplicate sources: fill `Developer decision` in `DESIGN_EVIDENCE_MAP.md` under `Source Duplicate Review`.
4. Never fill `Decision`, `Confirmed by`, or `Developer decision` for an item the designer did not decide.
5. Re-run the three strict audits, regenerate `docs/design-system/index.html` and `docs/design-system/review.html`, and update `SESSION_STATE.md`.
6. Report what was applied and every decision that was not applied, with the reason, then stop and ask for the next step.

## Component Expansion Pass

Use this pass when the user chooses to expand component tokens after the initial extraction. Reuse the `Report Language` recorded in `SESSION_STATE.md`; do not ask again.

1. Pick one or more `planned` components from `design-system/COMPONENT_INVENTORY.md`.
2. Confirm the component has evidence in `design-system/DESIGN_EVIDENCE_MAP.md`.
3. Create or update `design-system/components/<component-name>.md` from `design-system/COMPONENT_SPEC_TEMPLATE.md`.
4. Add missing system tokens only when they are reusable product-wide semantics.
5. Add component tokens in `tokens/tokens-comp.css`; component tokens must reference system tokens only.
6. Update `COMPONENT_INVENTORY.md` status and missing states.
7. Update related interaction and page composition rules.
8. Regenerate `docs/design-system/index.html` and `docs/design-system/review.html`.
9. Run `node <skill-root>/scripts/audit_sources.mjs <target-root> --strict`, `node <skill-root>/scripts/audit_tokens.mjs <target-root> --strict`, and `node <skill-root>/scripts/audit_components.mjs <target-root> --strict`.
10. Update `SESSION_STATE.md`, then stop and ask for the next step.

## Late-Arriving Authoritative Source Pass

Use this pass whenever a higher-tier evidence source appears after lower-tier evidence already produced token or component decisions — most commonly, a production Figma file (with Variables) arriving after a token system was extracted from screenshots. The failure mode this pass prevents: the authoritative source gets demoted to "one more candidate", its authored values are absorbed into an already-closed measured token system, and design intent is silently discarded. Reuse the `Report Language` recorded in `SESSION_STATE.md`; do not ask again.

1. Do not merge the new source into the existing evidence flow yet. Register it in `DESIGN_EVIDENCE_MAP.md` with its evidence tier, then compare tiers: this pass applies when the new source outranks the tiers backing existing decisions.
2. Extract the new source's authored values (Figma Variables, styles, exact node properties) with `authored` provenance. Do not round or cluster them against existing tokens during extraction.
3. Build a **token recalibration table**: every existing token whose value the new source contradicts, matches approximately, or supersedes. For each row record the current value with its provenance, the authored value with its source, the delta, and a recommendation:
   - `merge`: the measured token was an imprecise observation of the authored value — collapse it into the authored value
   - `keep distinct`: both values are real and intentionally different
   - `re-authorize`: replace the token's value with the authored value and update dependent `sys`/`comp` mappings
4. Record the table in `design-system/TOKEN_ARCHITECTURE.md` under `Token Recalibration`, then stop and hand the full list to the developer for adjudication. Do not apply the recommendations unilaterally.
5. After adjudication, apply the decisions, re-run the strict audits, regenerate docs, and record the pass result in `SESSION_STATE.md`.
6. Repeat the same tier comparison for component evidence: components previously extracted from screenshots may need their specs re-verified against the authoritative source, using the existing component similarity review.

## Collaboration Review And Integration Pass

Use this pass when multiple contributors extracted separate Figma sources, components, or token candidates on separate branches or PRs. Read `references/collaboration-review.md` before acting. Reuse the integration target's `Report Language` recorded in `SESSION_STATE.md`; do not ask again.

1. Confirm the integration target branch and the contributor branches or PRs to review.
2. Inspect each branch or PR diff before merging. Identify touched sources, components, token layers, generated docs, and audit output.
3. Read `design-system/SESSION_STATE.md`, `design-system/INTEGRATION_REVIEW.md`, `DESIGN_EVIDENCE_MAP.md`, `TOKEN_ARCHITECTURE.md`, `COMPONENT_INVENTORY.md`, relevant `design-system/components/*.md`, and `tokens/*.css`.
4. Record every branch or PR in `design-system/INTEGRATION_REVIEW.md` with owner, scope, files touched, audit status, and reviewer decision.
5. Merge or rebase one contributor branch at a time into an integration branch. Resolve conflicts from source evidence, token inheritance, and component similarity decisions; do not keep both versions only to avoid choosing.
6. Treat `docs/design-system/index.html` and `docs/design-system/review.html` as generated outputs. Regenerate them after source Markdown and token conflicts are resolved.
7. If two branches create near token candidates or similar components, use the existing duplicate, near-token, and component-similarity review tables before finalizing the merge.
8. If a conflict requires a design decision that is not supported by evidence, mark the integration row `blocked`, record the question, and ask the developer.
9. Run strict source, token, and component audits after the final integrated source state.
10. Update `SESSION_STATE.md` and `INTEGRATION_REVIEW.md`, then stop with the integration decision summary.
