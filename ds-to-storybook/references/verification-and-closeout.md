# Verification And Closeout

Read this before verifying the first component of a session and before the closing report.

## Verification

Run the cheapest reliable checks available:

- selected framework/meta-framework build, typecheck, or compile check and confirmation that Storybook's configured renderer/builder match the recorded decision
- Storybook build or relevant story preview
- Figma export addon config check when installed, plus `install_figma_export_addon.mjs --check` to confirm the installed addon version matches the bundled one
- Figma import plugin check when export tooling is installed: run the importer script's default mode to confirm the bundled manifest and `main` runtime exist and the stamped version matches the plugin `package.json`; for repo copies also confirm the script reports them current and that `.git` and `node_modules` were not copied
- component documentation check with `scripts/check_component_docs.mjs`; use `--strict` for CI-style failure when missing docs or inventory entries should block completion
- lint and typecheck
- `audit_storybook_gates.mjs --component <name> --strict` before marking the component `done`
- unit or interaction tests for changed components
- **design parity report** for every component or page whose source trace resolves Figma or image evidence: invoke `ui-pixel-alignment` against the best resolved source, write the report to `reports/design-pixel-align/<component>/`, and record the report path in the implementation map. Feed it the package's evidence map, source trace, and `a11y-remap` records (as `accessibilityRemaps`) so sanctioned accessibility replacements classify as `required-adaptation`, and note which fidelity mode was captured when the toolbar exists. Use `ui-visual-parity` afterwards only when the user wants the drift fixed, not just documented.
- **font environment preflight before any screenshot comparison**: confirm the rendering environment loads the same fonts as the source platform and record what actually loaded. A fallback font can shift ink height ~30% and fabricate size drift; if fonts cannot be aligned, mark the comparison `fontEnvironment: mismatched`, treat type-related size deltas as untrusted, and never "fix" tokens from them.
- text layout checks for typographic components, including overflow, wrapping, line breaks, slot gaps, and responsive width behavior
- token audit or CSS variable scan when available
- Figma export payload validation for changed component stories when JSON can be copied from the addon:
  `node <skill-root>/scripts/validate_figma_export_payload.mjs <payload.sbfx.json>`

If Storybook is runnable, open the relevant stories and inspect rendered states or display modes before calling the pass done. When the selected component has Figma evidence, do not stop at an eyeball comparison: produce the `ui-pixel-alignment` parity report and review its `strict` drift findings — each one ends the pass as fixed or as an adjudicated, recorded decision (see the Design Parity Gate). When the Figma export addon is installed, confirm the Storybook toolbar loads without console errors, the `figmaExport` toolbar can be toggled on, the review overlay appears, and Open source is available for at least one component story with a resolved source URL.

When the Figma export JSON can be captured, validate it before marking the component done. Fix missing token bindings, generic node names, unstable bounds, and accidental absolute-layout output in component code/CSS first; record any accepted warnings in the implementation map.

For large inventories, verify per batch and keep the full-library check for milestone boundaries. Do not wait until dozens of components are complete before running Storybook build or typecheck if those checks are available.

## Closeout

Update the implementation map and component queue with completed files, blocked items, token decisions, and verification results.

Report:

- design-system package path used
- selected app/workspace root, framework/meta-framework, Storybook renderer/builder, decision evidence or user approval, and migration status
- source trace path and original sources inspected
- dependency plan path and current completed/blocked component order
- product files changed
- co-located component/page folders created or updated
- design-system docs created or updated, including provenance (`extracted`, `brief-derived`, or `implementation-derived`)
- tokens reused or added
- bundled Figma export addon installed/configured or blocked reason
- Figma import plugin confirmed (version, distribution channel, and manifest path) or blocked reason, including the once-per-machine Figma Desktop setup steps
- Figma export readiness checks run, payload validator warnings, and accepted less-editable export decisions
- components reused, extended, or created
- stories added or updated
- state coverage outcome per component: which states shipped, which were confirmed out-of-scope, and where the visible out-of-scope note lives
- design parity reports produced, their paths, and any `strict` drift findings that remain open or were adjudicated
- batch completed and next queued batch, when applicable
- capability matrix outcome: core Storybook status, bundled exporter compatibility, compatible importer payload/manifest status, and whether the template-only Prototype Inspector, `prototypeFlowLayout.ts`, and Static Flow contract are available for `storybook-product-prototype`
- checks run and any failures
- next recommended component pass, if the inventory is not complete
