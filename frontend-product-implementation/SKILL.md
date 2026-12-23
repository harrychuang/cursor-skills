---
name: frontend-product-implementation
description: "Implement web frontend products and features from PRD, Flow, UI, Data, Acceptance, Implementation Guide, and PRODUCTION_HANDOFF docs. Use for a new web product, an existing route/screen/feature, or production UI assembly after storybook-product-prototype. Resolve the target root and runtime architecture before scaffolding; inherit a clear existing stack and follow its framework conventions. Apply design-system-governance for tokens, motion, i18n, and component reuse. Keep Fake fixtures and UI models separate from confirmed transport DTOs. Deliver typed mock DataSource seams and hand real API/auth/persistence wiring to the named integration owner; native targets belong to native-app-implementation."
---

# Frontend Product Implementation

Use this skill to turn frontend handoff documents into working product code in a real repo, independent of framework. It supports two delivery modes:

- Greenfield: create a new frontend product from 0 to 1.
- Existing product: add a new interface, route, screen, or feature to an existing app.

This skill owns frontend implementation only: UI assembly and flow interaction. Real API clients, auth, persistence, storage, cache policy, and environment wiring are never in scope for this skill. Create typed UI models, deterministic fixtures, and mock adapters, and hand real integration work to the named data-integration owner: a team, a system, or `api-data-integration`. An unknown receiving owner blocks that integration handover; independent UI assembly can continue.

## Handoff Authority And Delivery

- Read `DATA_SPEC.md`'s Data Authority registry before deriving types. Fake values remain fake; `schemaScope: ui-model` supports UI models and mocks only, even when `confirmed`. Generate transport DTOs only from a `confirmed` transport contract with complete source evidence (`reference`, `revision`, `confirmedBy`, `confirmedOn`), including an independent `contracts[].source` while the linked UI fixture stays proposed. Missing, invalid, `proposed`, `open`, or `superseded` authority never authorizes an API, analytics parameter, or Remote Config key. Product demo confirmation does not confirm a data contract.
- A Fake-only handoff with named owners can complete UI assembly. Record unknown real contracts and Remote Config technical details against the affected seam and owner; continue independent confirmed work. A Builder suggestion such as an undocumented analytics `reason` stays proposed.
- Read each visible-route transition's navigation and motion intent: `motion: none | platform-default | custom`; `custom` needs an explicit `FLOW_SPEC.md#anchor`. Non-return edges require presentation; return edges require backBehavior and do not require presentation. Missing required navigation or motion stays unresolved, never an implicit push, pop, or platform animation. Reuse already explicit authorization and record its source.
- Record and check the consumed `docsDigest`, `artifactsDigest` when present, and changelog version at ingestion and before completion. Legacy or unavailable integrity evidence is a limitation, not transport authority; matching hashes do not prove semantic correctness.
- Read [the shared handoff authority reference](../storybook-product-prototype/references/handoff-authority.md) for registry, review, and synchronization details. If the sibling is unavailable, follow the rules above, record the missing reference, and do not upgrade data authority.
- Deliver the skills actually used into the target repo by copying them, by explicit name, from harrychuang/cursor-skills into the project-level skills folder. Record `frontend-product-implementation` as used when applied; copy required `design-system-governance` as a dependency unless also explicitly used. Preserve existing `CLAUDE.md` and `AGENTS.md` outside managed blocks, and verify repo-relative links and any `docs/SKILL_USAGE.json` content hashes. Do not copy every skill, install globally, or copy a named next-stage receiver merely because the handoff mentions it.

## Required Companion Skill

Before implementing UI, load and follow `$design-system-governance`.

Use the explicitly selected cursor-skills checkout (harrychuang/cursor-skills) when provided; otherwise resolve the companion through the skill catalog or [the sibling source](../design-system-governance/SKILL.md). If unavailable, report that `design-system-governance` must be copied from harrychuang/cursor-skills or its `design-system-governance/SKILL.md` supplied, and pause affected UI mutations; independent discovery can continue. Do not silently substitute an older global governance skill.

All governance gates below inherit its scoped authorization rule: reuse existing approval for the same token/component work and ask only for unresolved choices. The Traditional Chinese prompts are examples that can be translated; they are not machine triggers.

Apply its Phase 0 discovery and gates as mandatory:

- Discover token naming, token layers, grid/layout, motion tokens, shared components, Storybook, and i18n before writing UI.
- If the project has no token system, stop and ask whether to establish one first; if the user approves establishing one, follow `references/token-bootstrap.md`.
- If a required token is missing, ask: `找不到對應的 design token（sys/comp 層）。是否要先建立這組 token，再繼續元件開發？`
- If a required shared component is missing, ask: `目前既有元件無法完整組裝此組件。是否要先建立新的共用子元件，再繼續？`
- Do not add hardcoded visual values, duplicates of shared primitives disguised as inline child components, or display text outside the project i18n source.

## Reference Loading

Read only the reference needed for the current step:

- Runtime architecture resolution and migration gates: `references/runtime-architecture.md` (always read first)
- Handoff docs and input contract: `references/handoff-ingestion.md`
- Greenfield and existing-product implementation flow: `references/implementation-workflow.md`
- Token bootstrap for a target with no token system: `references/token-bootstrap.md` (read only when governance discovery finds no token system and the user approves establishing one)
- Verification and final reporting: `references/verification-reporting.md`
- Where this skill sits in the prototype-to-production chain and which gates precede and follow it: `storybook-product-prototype/references/pipeline-stations.md` (this skill owns station 4, web branch; `native-app-implementation` owns the native branch, `api-data-integration` owns station 5)

## First Actions

1. Identify the exact target app/package root and whether the request is greenfield or existing-product work.
2. Read `references/runtime-architecture.md`.
3. Locate handoff docs, usually:
   - `PRD.md`
   - `FLOW_SPEC.md`
   - `UI_SPEC.md`
   - `DATA_SPEC.md`
   - `PRODUCTION_HANDOFF.md`
   - `ACCEPTANCE.md`
   - `IMPLEMENTATION_GUIDE.md`
4. Read `PRODUCTION_HANDOFF.md` first when present. Check the named, dated, scoped `Review Status` and separate `Semantic Review` before treating the docs as a brief; resolve missing confirmation for affected work using existing session authorization or the named owner. Then cross-check PRD, flow, UI, Data Authority, and acceptance docs, verify reachable handoff integrity, and record both consumed manifest digests and the changelog version (or `unversioned`) in the implementation map.
5. Inspect target-root and handoff evidence, then create the required runtime architecture decision record.
6. Resolve the architecture gate before implementation:
   - Greenfield: treat explicit scaffold-affecting choices in the current request as confirmation; otherwise ask only for unresolved choices before running a scaffolder, installing dependencies, or generating app code.
   - Existing product with one clear, internally consistent stack: inherit and record it without asking the user to repeat the choice.
   - Multiple roots, conflicting evidence, or a requested re-platform: stop and ask for the unresolved decision or migration approval.
7. Load and apply `$design-system-governance` before any UI implementation.
8. Inspect the selected root's design-system and product patterns before writing code: routes/screens, component library, tokens, i18n, data/API patterns, tests, and Storybook.
9. Draft the Component Reuse Map before writing any UI code: resolve every in-scope handoff component against the production repo to `reused`, `composed`, `extended`, `created`, or `deferred` per the Component Reuse Map contract in `references/implementation-workflow.md`. A row that cannot be resolved raises the Composition Gate ask (or the Token Gate ask when the blocker is a missing token) before any UI code for the affected surfaces is written, and no non-terminal row may remain at completion.
10. Build an implementation map that contains the runtime architecture decision record and maps handoff routes/states/data contracts to the selected repo files and components.
11. Stop for user approval at design-system governance gates before creating missing tokens or shared components.

## Implementation Rules

- Use existing design-system components and tokens first.
- Treat React, Vue, Angular, Svelte, web components, meta-frameworks, and other supported stacks as peers; never select React merely because an example or prototype used it.
- Follow the selected framework's native component, reactivity/state, routing, rendering, styling, test, and file conventions.
- Add product surfaces by following the selected root's existing routing, screen, state, i18n, and test conventions.
- Treat a feature request as authorization for the feature, not for a framework, renderer, build-tool, language, package-manager, routing, state, styling, or repository migration.
- Do not scaffold, install dependencies, or change runtime architecture until the architecture decision record is resolved at the level required for the current mode.
- Use deterministic fixtures and mock adapters built against UI models; fixture values and UI schemas are never evidence for a real transport contract.
- Preserve handoff route ids and transition triggers in implementation names, tests, comments, or metadata where useful for traceability.
- Implement loading, empty, error, disabled, permission, optimistic, retry, and async branch states when documented.
- Keep Storybook or regression stories when the repo has Storybook; add or update stories for changed shared components.
- Do not create new shared components, tokens, or visual semantics without approval.
- Do not wire real API clients, auth, storage, persistence, or environment-specific behavior under any condition. When the user asks for real integration, deliver the typed adapter interface plus its mock implementation, then transfer the replacement work and its contract to the named data-integration owner from the handoff's Data Integration Ownership field; when no owner is named, ask the user to name one instead of implementing the integration.
- Update implementation notes or docs when the production code intentionally diverges from handoff docs.

## Greenfield Mode

For a new product from 0 to 1:

1. Draft the complete runtime architecture decision record from explicit user requirements and handoff evidence; do not default to the skill author's preferred stack.
2. Treat explicit choices in the current request as confirmation; present only unresolved choices and obtain confirmation of the target root, platform, framework and version policy, rendering model, build tool, language, package manager, and other scaffold-affecting decisions.
3. Do not run a scaffolder, install dependencies, or generate app code until that confirmation is recorded.
4. Determine whether a design system or component package is provided.
5. If no design system exists, stop and ask whether to establish one or use an existing package/template.
6. Create the smallest production-like, framework-native app structure that can host the documented routes/screens.
7. Add token/i18n/component infrastructure before page implementation.
8. Implement routes/screens from the handoff docs using typed contracts and deterministic data adapters.
9. Add verification scripts and tests appropriate to the confirmed stack.

## Existing Product Mode

For a feature in an existing product:

1. Inspect the selected root's manifests, lockfile, configs, source structure, and scripts, then record the inherited runtime architecture and evidence.
2. When one target and stack are clear and consistent, proceed without asking the user to choose the framework again.
3. When app ownership, framework, rendering model, or target root is ambiguous, ask only for the decision that repo evidence cannot safely resolve.
4. Match handoff routes to existing app routes, screens, navigation stacks, sheets, modals, or component surfaces. Before matching, read the delivery scope of every row in `PRODUCTION_HANDOFF.md`'s Prototype To Frontend Map and carry it into the implementation map verbatim — do not re-derive it. A prototype routinely re-creates screens that already ship, so that the new behavior can be judged at real information density; rebuilding one of those is silent waste that compiles, lints, and passes every criterion below. Rows scoped `A` are excluded from the build; verify each against the target repo and record the evidence path. Rows scoped `U`, or any row whose scope is absent because the handoff predates this column, are blocking questions — ask, do not assume `B`.
5. Reuse existing shared components and framework-native local feature patterns.
6. Add only the smallest new route/screen/state/data-adapter code needed for the feature.
7. Keep changes inside the selected root's ownership boundaries; require explicit approval before any re-platform or architecture migration.
8. Add tests, stories, fixtures, and docs using the repo's established conventions.

## Completion Criteria

Do not consider work complete until:

- Design-system governance discovery findings are recorded in the final response.
- The selected runtime architecture, evidence source, confidence, and unresolved or not-applicable fields are reported.
- No framework or architecture migration occurred without explicit approval; approved deviations from the inherited or confirmed record are reported.
- Existing tokens/components reused are identified.
- Any new token/component approval decisions are reported.
- Every handoff route and state reached one of three terminal outcomes: implemented; verified as already shipping in the target repo and excluded from this change, with the evidence path recorded; or explicitly marked deferred/open. An existing surface is none of the first or last — recording it as deferred wrongly promises future work, and implementing it rebuilds something that already ships.
- UI models and mock seams are implemented or explicitly marked as deferred/open, with schema authority/source and integration status/owner recorded. Fake-only assembly can finish while its real seam awaits the named owner. Fixtures belonging to surfaces excluded as already-shipping do not become API integration work.
- Framework-native typecheck, tests, build, Storybook build, or app preview commands have been run when available.
- `IMPLEMENTATION_MAP.md` is written per `references/verification-reporting.md` and `scripts/validate_implementation.py` passes against it when the handoff provides docs to audit against.
- Every real API/data/auth/persistence integration item is handed over to a named receiving owner recorded in the final report, or listed as a blocking open decision that asks the user to name that owner; none is silently deferred.
