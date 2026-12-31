---
name: design-system-to-storybook
description: >-
  Build or update framework-native, token-backed Storybook foundations, shared
  UI components, and stories from an extracted design-system package. Use after
  design-system-extractor, or when Codex must adapt design-system Markdown,
  tokens, and traced Figma/image/code/route evidence to an existing or new
  React, Vue, Angular, Svelte, Web Components, meta-framework, monorepo, or
  other frontend target; select the correct app root, renderer, builder, file
  conventions, and optional tooling; infer component dependency order; sync
  component documentation; plan batches; or bootstrap Storybook without
  silently imposing React/Vite or migrating the product framework. Also use
  when updating, version-checking, or explaining this skill's bundled tools:
  the Figma export addon and the Storybook Code To Design Figma importer.
---

# Design System to Storybook

Turn an already extracted design-system package into a product repo's Storybook implementation. The design-system documentation and tokens are the normative source of truth. Original Figma nodes, UI or graphic images, rendered routes, and frontend folders recorded by `design-system-extractor` are supporting evidence for implementation details, Storybook parity, and visual verification.

This is a downstream implementation skill. Do not re-extract a design system here. If the required docs, token architecture, source evidence, or component specs are missing, ask to run or continue `design-system-extractor` first.

## Keep These Rules In Force

Long runs lose the later part of this file: some hosts keep only its beginning after the conversation is compacted, and some cut long tool output in the middle. Everything binding therefore comes first; the step details follow.

- Re-read this file from disk, at most 250 lines at a time, before the next edit when the conversation was compacted, when you resume in a new session, or when you cannot see its last heading, `Resource Map`.
- Read a `references/` file when its step begins, not in advance. Read it again when you return to that step after compaction.
- Trust the files over memory. The queue, implementation map, and script output decide what is finished.

## First Actions

When a component queue already exists, do step 1, then continue with the Long-Running Implementation Protocol and come back to another step only when its input changed.

1. Check Node before running any other script: `sh <skill-root>/scripts/check_node.sh <product-repo-root>`. Unless it reports `ok`, read `references/node-setup.md` and get a suitable Node working first.
2. Locate the design-system package root and the product repo root. They may be the same folder.
3. Read `design-system/SESSION_STATE.md`, `DESIGN_EVIDENCE_MAP.md`, `TOKEN_ARCHITECTURE.md`, `COMPONENT_INVENTORY.md`, and `DESIGN_ELEMENTS.md`. Read `design-system/components/*.md` only for the selected scope.
4. Resolve extractor sources: `node <skill-root>/scripts/trace_sources.mjs <design-system-package-root> --write`.
5. Plan order and queue: `node <skill-root>/scripts/plan_component_batches.mjs <design-system-package-root> --write --queue`. When implementing more than one component, the queue must exist before reading every spec or editing code.
6. Inspect the design sources of the selected scope: Figma nodes through Figma MCP, local UI or graphic images and crops, and referenced frontend folders or routes.
7. Read `references/framework-adaptation.md`, inspect every plausible app/workspace root, and record the selected root, framework/meta-framework, renderer, builder, file conventions, and evidence. Then apply the Framework Decision Gate before scaffolding or dependency installation.
8. If Storybook is absent or a new workspace is requested, read `references/storybook-template.md` and ask whether to initialize product-native Storybook unless that choice is already explicit. For product-native setup run `node <skill-root>/scripts/init_storybook.mjs <app-root>`: it installs the newest Storybook the bundled tools support. Never pin an older release from memory, and never upgrade a Storybook that is already there unless the user asks.
9. If the product already contains components, audit their docs: `node <skill-root>/scripts/check_component_docs.mjs <product-repo-root> --design-system-root <design-system-package-root>`. Add `--write` only when the user asked to backfill missing docs or when this pass creates new components.
10. Record an implementation map before code changes, following `references/implementation-map.md`: `design-system/STORYBOOK_IMPLEMENTATION_MAP.md` when the package lives in the product repo, otherwise `docs/design-system/storybook-implementation.md`.
11. If Storybook 10 or 11 is present, read `references/figma-tooling.md`, run the bundled Figma export installer, and confirm the import plugin only when a compatible exporter payload is available.
12. Read `references/figma-export-readiness.md` before implementing components when the Figma export addon is installed or planned.
13. If the product has explicit design-system governance instructions, follow them. When `uiux-director` gave this work or the project has a `product-design/` folder, also read the `design-system-governance` skill before the first component; when it is not installed, say so in the closing report. Otherwise apply the gates in this skill.
14. When the project has a `product-design/` folder, read `references/product-design-folder.md` now and again at closeout.

## Long-Running Implementation Protocol

Use this for every multi-component implementation pass and every resume after a long run.

1. Run `git status --short` and `node <skill-root>/scripts/next_component.mjs <design-system-package-root>`. It prints the one component to work on, with its dependencies, state list, parity record, sources, and spec path. Open the full plan, queue, or implementation map only when that output contradicts the files or a decision needs more context.
2. Work on exactly one component: the one in progress, otherwise the earliest unfinished queue row whose dependencies are `done`, `reused`, or accepted blocked decisions.
3. Mark that component `in-progress` in the queue before code edits.
4. Complete it through the full sequence: source inspection, existing-component review, state coverage confirmation, token decision, co-located component/page implementation, story coverage, story source URL parameters, design-system documentation sync, and verification, including the parity report when it has Figma or image evidence.
5. Update the queue, dependency plan status, implementation map, and verification log immediately after that component.
6. Run `node <skill-root>/scripts/audit_storybook_gates.mjs <design-system-package-root> --component <name> --strict` and mark the component `done` only when it passes. Fix the work it reports; never write a confirmation, report path, or blocked reason only to satisfy the script.
7. Only then select the next component. Do not keep building from memory after a component is complete.

If a check fails, a source is ambiguous, a token is missing, or an API decision is needed, stop on that component and mark it with the narrowest blocked status. Do not continue to downstream composed components until the blocked dependency is resolved, reused, or explicitly accepted as blocked.

Every 3 completed components, or when context has become large, re-run the planner with `--write --queue` and then `next_component.mjs`. This keeps dependency order, source URLs, and completion records synchronized.

When the audit reports components that were marked `done` earlier, show the user the list and ask whether to complete or accept them. Do not fill in their missing records yourself.

## Gates

### Framework Decision Gate

Honor an explicit current-user or approved target-specific handoff architecture choice before repo inference. Otherwise use evidence from the selected app/workspace root. When one existing stack is coherent, inherit it and record the evidence without asking the user to repeat the framework.

Before any scaffold, install, or architecture-changing edit, ask when the target is greenfield, multiple app roots are plausible, evidence conflicts, framework/renderer/builder remains ambiguous, or migration is proposed. Do not migrate a framework, replace an existing Storybook renderer/builder, or create a separate React verification workspace without explicit approval. Read `references/framework-adaptation.md` for the decision record and capability matrix.

### Extraction Package Gate

Do not treat guesses, unrecorded screenshots, or ad hoc visual impressions as source of truth in this skill. If a component or token is not documented in the extracted package, either defer it or ask to expand the extraction first.

### Source Trace Gate

Before implementing a component, resolve its extractor evidence IDs to original sources when those IDs exist. If the source trace shows Figma, image, frontend-folder, or rendered-route evidence, inspect at least the sources needed for the current component batch or record why they are unavailable. Do not implement a new component solely from an unlisted Figma node, image, or code folder; mark it `needs-extraction` instead.

### Token Gate

Do not hardcode colors, spacing, radii, typography, typographic composition values, shadows, or motion values in shared components when equivalent tokens exist. If a required token is missing, ask whether to add it at the correct layer before continuing.

### Component Gate

Do not create a new shared component before checking the product's existing components and stories. If a candidate is close to an existing component, extend the existing one or ask whether to make it a variant.

Do not flatten extracted typographic lockups into generic heading/subheading markup. If the spec documents reusable slot hierarchy, spacing, alignment, line-break behavior, or visual modes, preserve those as a dedicated component or an explicit variant of an existing typographic component.

Do not place new component stories in a detached root `stories/` or `src/stories/` folder. New shared components use `components/<ComponentName>/<ComponentName>.stories.*`; foundation docs are the only default exception.

### Dependency Order Gate

Do not start a composed component while `STORYBOOK_COMPONENT_PLAN.md` lists unfinished dependencies for it. Build, reuse, or explicitly block the dependency first, then update the queue and implementation map before moving to the composed component. Do not mark a component `done` until every listed dependency is `done`, `reused`, or recorded as an accepted blocked decision.

### Checkpoint Gate

Do not move from one component to the next until the current component has a queue status, dependency-plan status, implementation-map entry, story source URL decision, component doc status, and verification-log entry, and until `audit_storybook_gates.mjs --component <name> --strict` passes for it. The script proves only what files can show; the other gates still apply. For long runs, finish or block the current component cleanly before reading the next spec.

### Batch Gate

Do not attempt to implement a large inventory in one pass. When implementing more than one component, create or update the component queue from `STORYBOOK_COMPONENT_PLAN.md`, choose a bounded dependency-adjacent batch, and leave the remaining work queued.

### State Coverage Gate

Do not start implementing a component or page before its state coverage list exists and the user confirmed it — every plausible state marked `evidenced`, `inferred`, or `out-of-scope`. Do not mark it `done` until its stories match that list and every `out-of-scope` state has a visible note in the story description, Autodocs page, or component doc explaining the scope decision. "Not evidenced, so not built" is correct only when it was agreed up front and stays visible afterwards.

### Design Parity Gate

Do not mark a component or page `done` when its source trace resolves Figma or image evidence but no `ui-pixel-alignment` parity report exists for it, and do not mark it `done` while that report contains findings with `parityClass: "strict"` and `status: "open"`. Every strict drift finding ends the pass in exactly one of two states: fixed and re-measured, or adjudicated — `accepted` with a recorded reason in the report and the implementation map.

The gate makes differences visible and adjudicated; it does not mandate blind Figma copying. Recorded accessibility remaps classify as `required-adaptation` and never block. A `mismatched` font environment invalidates type-metric findings rather than the component — record the mismatch, align the fonts, and re-run before treating those findings as real. If the report cannot be produced (source unavailable, capture blocked), record the blocker in the implementation map instead of skipping silently.

### Figma Export Addon Gate

Do not silently skip addon setup when React or Vue 3 with Vite is detected coherently on Storybook 10 or 11. Install and configure the same package before component implementation unless the user opts out. For other combinations on those versions, install core export only when the detector marks `coreExport=supported`; never wire unsupported review, comments, or persistence capabilities.

Treat unknown or conflicting renderer signals as a pre-mutation blocker. Do not migrate a framework for the addon, patch the bundled addon with product values, or hand-edit an installed copy. Read `references/figma-tooling.md` before touching addon setup.

### Figma Import Plugin Gate

Do not present the Storybook-to-Figma workflow as ready without both a compatible exporter payload and an importer that is confirmed via the skill-folder manifest, a committed repo copy, the template workspace, or explicitly blocked with a reason. The importer alone does not provide renderer compatibility. Channel and copy rules are in `references/figma-tooling.md`.

### Figma Export Readiness Gate

Do not treat Storybook visual parity as complete when the component would export to unmaintainable Figma JSON. For components covered by the Figma export addon, keep component DOM, CSS, tokens, and story roots aligned with `references/figma-export-readiness.md`.

Do not mark a component complete when exportable visual properties use raw values instead of available CSS variable tokens, when exported node names are generic tags because no `data-component`/prefixed class is available, or when an auto-layout-friendly component accidentally exports as absolute layout without an accepted fidelity reason.

Do not patch generated `.sbfx.json` payloads to hide implementation problems. Fix the Storybook component, token usage, story metadata, or addon config, then regenerate the payload.

### Storybook Template Gate

Do not copy the bundled React/Vite `storybook-template` into a product repo without the user selecting that stack or approving a separate workspace, and do not use it as an implicit replacement for product-native Storybook. It cannot validate Vue or other non-React product components and must not be reported as product-component parity evidence. Do not install it over existing files unless the user explicitly accepts the overwrite risk. Read `references/storybook-template.md` first.

### Story Gate

Do not mark a shared component implementation complete without a story, example, or documented catalog entry covering its main states or display modes.

Do not mark a component or page complete until its story is co-located in that component/page folder, unless the implementation map records an explicit product-convention exception.

Do not mark a shared component complete until its Storybook story opts into Autodocs, normally with `tags: ["autodocs"]` on the component story meta. If the project uses a global or MDX-based Autodocs convention instead, record the equivalent mechanism in the implementation map and verify the component has a generated docs entry.

### Documentation Gate

Do not mark a shared component complete until its design-system component doc exists, its inventory entry is present or explicitly marked out-of-scope, and the implementation map records doc provenance. If the doc is generated from code/stories rather than extracted design evidence, mark it `implementation-derived` and `needs-review`.

Do not overwrite extracted component specs with implementation-derived details without preserving the original evidence and recording the conflict.

### Story Source URL Gate

Do not mark a component story complete until the best resolved source URL from `STORYBOOK_SOURCE_TRACE.md` is written to story parameters, or until the implementation map records that no URL source exists. Prefer `parameters.figmaSourceUrl` for Figma; use `parameters.design.url` for other web sources. Local screenshots and frontend folders are implementation evidence, but they are not Open source URLs unless the product serves them through a stable URL.

### Adoption Gate

Do not rewrite product screens to use the new library until the relevant shared components are implemented and documented, unless the user explicitly requests route adoption as the current pass.

<!-- standing-rules-end -->

## Inputs

Collect or infer: the design-system package, the product repo, the implementation scope, runtime constraints (app root, framework, rendering mode, language, package manager, Storybook renderer/builder/version, styling, test commands), the framework decision when evidence is ambiguous, the Storybook bootstrap preference when none exists, and an optional batch budget. Extractor evidence comes from `DESIGN_EVIDENCE_MAP.md`, `SESSION_STATE.md`, component spec `Evidence` tables, and the sources they list.

## Scope Modes

Choose the smallest mode that satisfies the user request:

- **Product-native Storybook:** create or update Storybook inside the selected app/package using that target's framework, builder, package manager, and source/story conventions.
- **Template bootstrap:** after approval, create a separate React/Vite workspace on the newest supported Storybook; see `references/storybook-template.md`.
- **Foundations:** import or mirror tokens and add Storybook docs for color, typography, typographic composition, spacing, radius, elevation, and motion.
- **Typographic component pass:** implement selected text-lockup specs as token-backed display components with stories.
- **Component pass:** implement selected `extracted` or `planned` component specs as shared components with stories.
- **Documentation sync pass:** audit and backfill component docs, inventory, implementation map, queue status, and review-status coverage for components that already exist in code or were just created.
- **Library pass:** build or update a reusable component package from the full component inventory.
- **Batch pass:** implement one dependency-aligned group from a large component queue.
- **Adoption pass:** replace ad hoc product UI with documented shared components after the Storybook catalog exists.
- **Prototype handoff:** stop at the Storybook foundation boundary and continue with `storybook-product-prototype`; record whether the template-only Prototype Inspector and Static Flow helpers are available, and use project-native equivalents when they are not.

Do not compose product screens before the required shared components and stories exist unless the user explicitly asks for a product route first.

To install or share this skill with Claude Code, Codex, or Cursor, read `references/agent-installation.md`. To update it or its bundled tools, check versions, or explain how updates reach projects and Figma, follow `references/tooling-updates.md`; afterwards tell the user in their language which versions changed, what must be committed in the product repo, and whether a once-per-machine Figma step applies.

## Workflow

### 1. Package Readiness

The package needs `design-system/SESSION_STATE.md` (status and gaps), `DESIGN_EVIDENCE_MAP.md` (sources and evidence IDs), `TOKEN_ARCHITECTURE.md` (layers and naming), `COMPONENT_INVENTORY.md` (priority and status), `components/*.md` (anatomy, variants, states or display modes, accessibility, token contracts), and `tokens/tokens-ref.css`, `tokens-sys.css`, and `tokens-comp.css`.

If a required file is absent, continue only for the modes that still have enough evidence. Foundations can proceed without component specs; component implementation cannot, unless the user provides an explicit component brief for the current pass. Mark a component doc created from code, stories, or a brief as `implementation-derived` or `brief-derived` and `needs-review`; it is not an extracted source of truth until reviewed.

### 2. Source Trace And Design Sources

`trace_sources.mjs --write` writes `design-system/STORYBOOK_SOURCE_TRACE.md`. Use it to connect component specs to original sources:

- **Figma URL or normalized node:** inspect it with Figma MCP. Prefer `get_design_context` for component-level nodes, `get_metadata` for pages/structure, `get_variable_defs` for token variables, and `get_screenshot` for visual parity references. If only a page is known, use metadata to find the most relevant frame/component first.
- **UI or graphic image / screenshot crop:** resolve the local path and inspect the actual bitmap. Do not rely on alt text or filename alone.
- **Frontend folder or prototype source:** inspect code, Storybook entries, token files, rendered routes, and component API to understand behavior and states. Treat prototype code as migration evidence only when the user asks to migrate it.
- **Rendered route:** run or inspect it only if the product setup makes that cheap and safe. Record viewport, state, and command in the implementation map.

If source IDs in a component spec cannot be resolved, mark the component `blocked` or `needs-extraction` in the queue before writing component code. Do not skip Figma or image evidence unless the source is unavailable; record the reason. Use original sources to clarify implementation details, not to silently override extracted design decisions: when a source contradicts the extracted tokens or component spec, stop, record the conflict in the implementation map, and ask whether to revise the extraction or implement the documented spec.

### 3. Dependency Plan And Queue

Read `references/component-queue.md` before the first batch. The planner writes `STORYBOOK_COMPONENT_PLAN.md` and `STORYBOOK_COMPONENT_QUEUE.md`; re-running it refreshes order, batches, dependencies, and source URLs and keeps statuses, decisions, state coverage, and other hand-written records.

Before a batch starts, build the **state coverage list** for every component and page in it: enumerate the plausible states (`default`, `loading`, `empty`, `error`, `disabled`, `selected`, plus spec-specific ones, or display modes for display-only components), mark each `evidenced`, `inferred`, or `out-of-scope`, record it in the queue's `State Coverage` table, and confirm it with the user. Which states will not exist is the user's decision, made up front.

Default to 3-5 simple components, 1-2 complex composites, or one cross-cutting foundation pass per batch. Read only the selected batch specs and their direct dependencies.

### 4. Product Discovery

Follow `references/framework-adaptation.md` and find the local implementation pattern before adding files: workspace/app roots, runtime, Storybook config, components, pages, tokens and themes, accessibility and tests, and i18n message catalogs when visible text is needed.

Do not install Storybook or unrelated dependencies unless the user asked for Storybook setup or approves it after discovery. Core Storybook implementation is renderer-neutral; bundled export/import tooling is a conditional capability, not a prerequisite.

### 5. File Layout

Co-locate source, style, and story in one folder per component (`src/components/<ComponentName>/`) or page (`src/pages/<PageName>/`), using the product's established root, framework-native extensions, and naming. Never treat `.tsx` or a separate `.css` file as a universal default. Root `stories/` or `src/stories/` is reserved for foundation docs. Do not move unrelated existing stories.

### 6. Token Integration

Integrate tokens before components:

1. Reuse the product repo's existing token pipeline when present.
2. Preserve the extracted layer model unless the repo already has a stronger convention.
3. Keep inheritance intact: component tokens reference semantic tokens; semantic tokens reference primitive/reference tokens.
4. Avoid hardcoded visual values in components and stories when tokens exist.
5. Add Storybook foundation docs or MDX only after token imports render correctly.

If the product repo has no token system, ask whether to establish one before implementing components. For foundation docs, accessibility remaps and their `fidelity` toolbar, and typographic components, read `references/foundations-and-lockups.md`.

### 7. Component Implementation

For each selected component spec:

1. Read the spec and its referenced tokens, and resolve its evidence IDs through the source trace.
2. Inspect the original source when available: Figma node with a screenshot when visual parity matters, image or crop, frontend code for behavior and API shape, rendered route for measured layout and states.
3. Search for an existing shared component with matching purpose or composition role, anatomy, behavior, and states or display modes. Prefer reuse or extension over creating a new component.
4. Implement the framework's native public API from the spec: props/inputs, slots/children/content projection, events/outputs, variants, states or display modes, accessibility behavior, and responsive behavior.
5. Apply the Figma export readiness contract when it is in scope: stable root naming, token-bindable CSS declarations, auto-layout-friendly structure, export-safe SVG/image handling, and explicit absolute-fidelity decisions.
6. Keep component styles token-backed. Do not reach directly into reference tokens from component CSS unless the extracted architecture explicitly allows it.
7. Export the component through the repo's existing public API.

If the spec lacks a necessary state or display mode, mark it blocked or implement only the documented ones. Do not invent undocumented visual variants as normative design-system behavior. Keep implementation scoped to the selected batch; if a new primitive or API decision would change later batches, update the queue and implementation map before continuing.

### 8. Stories And Pages

Read `references/component-stories.md` before the first story or page of a session. Stories mirror the confirmed state coverage list: every `evidenced` state gets a story, every `inferred` state gets one after the user confirmed it, and every `out-of-scope` state leaves a visible note saying it was deliberately not built and why. Shared component stories opt into Autodocs and carry the best source URL the trace can resolve: `parameters.figmaSourceUrl` for Figma, `parameters.design.url` for other web sources. Never invent a URL.

### 9. Documentation Sync

Read `references/documentation-sync.md` when the user asks to audit or backfill docs, when the pass creates or changes a component, or when the checker reports missing or stale docs. Run `check_component_docs.mjs` after product discovery and again before closeout, with `--write` to draft the docs of components created in this pass. Do not silently promote implementation-derived docs to source-of-truth docs. If implementation contradicts an extracted spec, stop and ask whether to update the spec or adjust the implementation.

### 10. Verification And Closeout

Read `references/verification-and-closeout.md` before verifying the first component of a session and before the closing report. Run the cheapest reliable checks per component or batch: compile or typecheck, Storybook build or preview, documentation check, changed tests, parity report, and export payload validation when the addon is installed. Confirm the rendering environment loads the source platform's fonts before any screenshot comparison.

Before the closing report, run `audit_storybook_gates.mjs <design-system-package-root> --strict` for every finished component and report anything it still lists.

## Resource Map

Scripts:

- `scripts/check_node.sh`: reports whether Node is ready and prints the command to fix it; installs nothing.
- `scripts/init_storybook.mjs`: adds the newest supported Storybook to an existing app.
- `scripts/next_component.mjs`: prints the next component with the records needed to resume.
- `scripts/audit_storybook_gates.mjs`: checks finished components against the gates that files can prove; `--component`, `--strict`, `--json`.
- `scripts/trace_sources.mjs`: writes `STORYBOOK_SOURCE_TRACE.md`; prints a summary, or everything with `--full`.
- `scripts/plan_component_batches.mjs`: infers dependency order and writes `STORYBOOK_COMPONENT_PLAN.md`; `--queue` syncs the queue, `--full` prints the whole plan.
- `scripts/test_trace_and_plan_contract.mjs`: fills the extractor template by header name and checks trace, planner, and export-config parsing; run it after changing one of those scripts or the extractor template.
- `scripts/check_component_docs.mjs`: audits component folders against docs, inventory, stories, and review status; `--write` drafts missing docs.
- `scripts/install_agent_skill.mjs`: installs this skill for Claude Code, Codex, or Cursor.
- `scripts/install_storybook_template.mjs`: copies the bundled Storybook template into a new target, initializes it, and moves it to the newest supported Storybook.
- `scripts/install_figma_export_addon.mjs`, `scripts/generate_figma_export_config.mjs`, `scripts/validate_figma_export_payload.mjs`: install and wire the export addon, generate its project config, and validate copied export JSON.
- `scripts/install_figma_import_plugin.mjs`: confirms the bundled importer or creates the committed repo copy with `--copy-to`.

References, each read when its step begins:

- `references/node-setup.md`: installing or switching Node.
- `references/framework-adaptation.md`: app root, renderer, and builder decisions; capability matrix.
- `references/storybook-template.md`: bootstrap question, template install, and template rules.
- `references/component-queue.md`: dependency planning, batches, and the state coverage table.
- `references/implementation-map.md`: what the map records and the Design Parity table.
- `references/foundations-and-lockups.md`: foundation docs, fidelity mode, and typographic components.
- `references/component-stories.md`: story coverage, source URL parameters, file layout, and pages.
- `references/documentation-sync.md`: auditing, backfilling, and labeling component docs.
- `references/verification-and-closeout.md`: verification checks and the closing report.
- `references/product-design-folder.md`: what to read from and write back to a project's `product-design/`.
- `references/figma-tooling.md`: export addon, importer, and syncing back from Figma.
- `references/figma-export-readiness.md`: DOM, CSS, token, and story rules for editable Figma output.
- `references/figma-export-review-setup.md`: review overlay wiring and troubleshooting.
- `references/tooling-updates.md`: version checks and updates across machine, project, and Figma.
- `references/agent-installation.md`: install paths and checklist per agent.

Assets and related skills:

- `assets/storybook-component-queue-template.md`: queue layout, also used by the planner.
- `assets/figma-export-addon/` and `assets/figma-plugin-code-to-design/`: bundled export addon and Figma importer.
- `storybook-template/`: optional React + Vite + Storybook workspace.
- `ui-pixel-alignment` documents and classifies drift and produces the parity report; `ui-visual-parity` applies visual fixes when the user wants drift repaired.
- `design-system-extractor` comes before this skill, `storybook-product-prototype` after it, and `figma-storybook-sync` handles edits made in Figma.
