# Implementation Workflow

Use this reference after handoff docs are read and the target repo is identified.

Read `runtime-architecture.md` first. Architecture resolution precedes scaffolding, dependency installation, generation, and production edits.

## Contents

1. Repo Discovery
2. Architecture Resolution
3. Multiple Roots Or Ambiguous Ownership
4. Migration Or Re-platform Flow
5. Design-System Governance Gate
6. Existing Product Mode
7. Greenfield Mode
8. API/Data Adapter Pattern
9. Documentation Updates

## Repo Discovery

Inspect before editing:

- package manager and scripts: `package.json`, lockfiles, workspace files
- app framework and renderer: framework/meta-framework manifests and configs, not assumptions from folder names
- route or screen structure: `app/`, `pages/`, `src/routes`, `src/screens`
- shared components: `src/components`, `packages/ui`, Storybook stories
- design tokens and styles: `tokens/`, `src/styles`, CSS variables, theme files
- i18n source: `locales/`, message catalogs, `i18n.*`
- data/API patterns: clients, hooks, services, mocks, fixtures
- tests and verification: unit, component, e2e, Storybook, build scripts

Record discoveries in working notes and final response.

## Architecture Resolution

1. Create the required runtime architecture decision record from `runtime-architecture.md`.
2. Resolve workspace root, owning app/package root, and greenfield versus existing-product mode.
3. Trace every material selection to user input, repo evidence, or handoff evidence and record confidence.
4. For a clear existing app, inherit its stack and continue without a redundant framework question.
5. For greenfield work, record explicit scaffold-affecting choices from the current request as confirmation and ask only for unresolved choices before scaffolding, installing, or generating.
6. Stop for unresolved multi-root conflicts or any proposed re-platform.

Do not start with a React/Vite scaffold, or any other template, merely because it is familiar or available. The selected framework and renderer determine the implementation conventions and verification surface.

## Multiple Roots Or Ambiguous Ownership

1. Inventory candidate app/package roots and their manifests, lockfiles, configs, routes, and ownership evidence.
2. Select the unique owner when the requested feature and repo evidence identify one target.
3. If multiple candidates remain, summarize the meaningful differences and ask the user to choose before editing.
4. Re-run design-system and runtime discovery inside the selected root; do not combine sibling conventions.

## Migration Or Re-platform Flow

1. Treat feature scope and migration scope as separate decisions.
2. Attempt the smallest framework-native implementation within the inherited architecture.
3. If that cannot satisfy the request, stop and show the current-stack option, migration rationale, affected roots/packages, and verification/rollout impact.
4. Obtain explicit approval naming the framework or architecture change before changing dependencies, configs, generated structure, or production code.
5. Record the approval and architecture deviation, then plan migration-specific checks.

## Design-System Governance Gate

Reuse authorization already recorded for the same token or shared-component scope under `$design-system-governance`; the ask steps below apply only to unresolved decisions.

Before any UI implementation:

1. Apply `$design-system-governance` Phase 0 discovery.
2. List existing tokens and shared components relevant to the handoff.
3. Draft the Component Reuse Map (below) and resolve every row, attempting composition from existing shared components first.
4. Stop and ask if a required token or shared component is missing: an unresolved row raises the Composition Gate ask — or the Token Gate ask when the blocker is a missing token — before any UI code for the affected surfaces is written.

### Component Reuse Map

The map is the gate's product: one row per in-scope handoff component, resolved against the production repo before UI code. The completed map is carried into `IMPLEMENTATION_MAP.md` as the `## Component Map` section (`verification-reporting.md`).

Row source — the first available source wins:

1. The `PRODUCTION_HANDOFF.md` Per-screen composition echo: the deduplicated set of components named for in-scope routes (Scope `B` rows, plus `U` rows resolved into work).
2. When the handoff has no composition echo: the `UI_SPEC.md` per-route component composition.
3. When neither source exists: record the literal lead-in bullet `- source: none`; row-level obligations are waived.

Components belonging only to Scope `A` routes never produce rows. A component discovered during implementation that no source listed is appended as a row marked source `discovered`; the audit does not distinguish row sources.

Resolution — each row resolves to exactly one of five terminal values:

- `reused` — an existing production component is used directly.
- `composed` — the surface is assembled from existing production components, including the case where a prototype-local component becomes feature-local code composed from existing shared components.
- `extended` — an existing shared component gains an approved variant or state.
- `created` — a new shared component is created with approval, following Approved Component Porting (below) when a prototype counterpart exists.
- `deferred` — the component is not built in this pass, with a reason.

`extended` and `created` rows exist only after the user approved them through the governance gates. At completion, no row may remain unresolved.

Targets seed — when a component's `meta.components` entry carries a `targets` value naming a production component for the implementing platform, treat that name as a candidate: verify the named component exists under the production root and record its repo-relative path as the row's evidence. A stale or wrong name is resolved by repo search, never copied as evidence. An explicit `null` targets value for the platform pre-signals that the row requires the `created` path, which still requires the Composition Gate approval.

When discovery finds no token system in the target root and the user approves establishing one, read `token-bootstrap.md` and follow its procedure before continuing UI implementation. When a token system exists, this gate proceeds unchanged.

Do not add fallback hardcoded color, spacing, radius, typography, motion, or display text values.

### Approved Component Porting

When the user approves creating a missing shared component that has a prototype counterpart, port it instead of reinventing it:

1. Derive variants, props, and states from the reusable prototype source files listed in `PRODUCTION_HANDOFF.md` and from the prototype's stories args, not from free-text prop notes alone. Do not invent a variant that appears in no prototype source.
2. Implement only the variants and states the in-scope handoff routes actually use; record the rest as deferred so a later feature can extend the component instead of re-deriving it.
3. Rebuild the component with the target framework's native conventions and bind it to production tokens; do not translate prototype framework idioms verbatim.
4. Strip the Storybook-only boundaries the handoff lists (prototype parameters, inspector hooks, static-flow scaffolding); they must not ship.
5. Record the prototype-to-production component name mapping in the implementation map for verification and later audits.

## Existing Product Mode

Use this when a repo already has app code.

1. Confirm the selected root has one consistent inherited architecture; ask only if evidence remains ambiguous or conflicting.
2. Map handoff surfaces to existing route/screen ownership.
3. Reuse the closest framework-native feature folder and component structure.
4. Reuse existing components before adding feature-local components.
5. Add typed fixtures or mock adapters near the repo's existing mock/data pattern.
6. Add feature state using the repo's existing reactivity/state style.
7. Add or update tests, stories, and i18n entries using compatible tools and renderer.
8. Run the narrowest meaningful verification first, then broader build checks.

Avoid broad refactors unless needed to satisfy the handoff.

## Greenfield Mode

Use this when the target has no product app yet.

1. Propose the complete runtime architecture decision record; use explicit current-request choices as confirmation and ask only for unresolved fields, even when a default template is available.
2. Do not scaffold, install dependencies, or generate app code before confirmation.
3. Confirm the design system source. If none exists, stop and ask whether to establish one first; when the user approves establishing tokens, follow `token-bootstrap.md` to port a minimal token subset from the prototype design-system source.
4. Set up framework-native token, i18n, routing, component, fixture, and test structure before pages.
5. Build the first route/screen with typed contracts and deterministic fixtures.
6. Add documented branch states and route transitions.
7. Add Storybook or visual regression surfaces only when confirmed and compatible with the selected framework/renderer.
8. Run the generated app locally or build it with the selected stack before reporting completion.

Greenfield work should be minimal but production-like: clear folders, typed contracts, replaceable data adapters, and verification scripts.

## API/Data Adapter Pattern

Real integration is never in scope for this skill. For every feature, create the named adapter seam:

- typed UI models and UI-facing input/error types from the classified UI schema; reuse the DATA_SPEC state vocabulary (`default`, `loading`, `empty`, `error`) plus documented disabled/permission branches. Transport DTOs require separately confirmed transport source evidence and never derive authority from the fixture's field names
- a `<Feature>DataSource` interface with one method per handoff fixture group (web: TypeScript interface; the same name carries to a protocol or interface on other platforms)
- a `Mock<Feature>DataSource` implementation returning the deterministic fixtures — loading the handoff's `fixtures/<group>.json` exports when they exist, otherwise porting the fixture values
- fixtures for documented success, loading, empty, error, disabled, and permission states
- a clear replacement point: record its file path and injection symbol, alongside the UI model, interface, mock implementation, schema authority/source, and integration status/owner in the implementation map; fill the handoff's `Adapter interface` column when updating handoff docs

Do not invent real endpoints. Do not add secrets, environment variables, auth flows, or persistence; those belong to the named data-integration owner.

Use confirmed UI requirements to shape the interface. If pagination, freshness, mutation, or error semantics are open, keep any mock-only signature explicitly provisional and record which signature or behavior needs an owner decision before real wiring. Do not guess transport parameters from fixtures. Fake-only assembly may finish with a working UI seam and an integration status of `open`; the next stage can add a mapper from its confirmed transport DTO to this UI model. Missing business semantics, rather than different wire field names, require a product/data decision.

Remote Config may arrive as product prose naming the controlled region, on/off or other demonstrated states, unknown technical decisions, and RD owner. Implement those declared UI states through the mock seam. Leave provider, key, production default, refresh/cache policy, permission and rollout choices open until supported by a confirmed source.

For navigation, consume `presentation`, return `backBehavior`, `motion`, and custom `motionRef` per `handoff-ingestion.md`. Resolve missing intent only from existing explicit authorization or the named decision; do not supply push, single-step back, or platform animation defaults. An unresolved edge blocks that behavior and complete flow acceptance, while unrelated confirmed work continues.

## Documentation Updates

When implementation changes or narrows the handoff:

- update local implementation notes if the repo has them
- update Storybook docs/stories if used as regression surface
- update the runtime architecture record when an approved implementation decision changes it
- record deferred handoff requirements
- record new open decisions for product, design, data, API, auth, runtime architecture, platform, or release ownership

For every changed decision, list affected `DATA_SPEC`, `PRODUCTION_HANDOFF`, `FLOW_SPEC`, `ACCEPTANCE`, fixture files, metadata/flow carriers, and regression tests; update the affected entries and mark replaced clauses `superseded`. Do not turn proposed suggestions into normative text while synchronizing. Re-review the changed scope before a new handoff snapshot is published, then record and verify its new digests; generating hashes alone does not perform the review.

Copy only the skills actually used, by explicit name, from harrychuang/cursor-skills into the project-level skills folder. Required dependencies have their own role and are not automatically claimed as used. Preserve existing repo instructions outside the managed `CLAUDE.md`/`AGENTS.md` blocks and verify any `docs/SKILL_USAGE.json` record plus the repo-relative installed paths. A mention of a future integration owner is not evidence that its skill ran.
