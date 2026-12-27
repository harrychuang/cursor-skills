# Prototype Standard

Use this reference when creating the folder contract, docs, and implementation order for a new Storybook product prototype.

## Folder Contract

Each prototype should live in its own folder:

```text
src/pages/prototypes/<feature-prototype>/
  <FeaturePrototype>.tsx
  <FeaturePrototype>.stories.tsx
  <FeaturePrototypeFlowExport>.tsx
  <FeaturePrototypeFlowExport>.stories.tsx
  <featurePrototypeData>.ts
  <featurePrototypeFlow>.ts
  <featurePrototypeMeta>.ts

The literal word `Prototype` stays in every file name — substitute only the feature part
(`priceAlertPrototypeFlow.ts`, not `priceAlertFlow.ts`). `validate_prototype.py` locates
these files by that convention.
  <feature-prototype>.css
  index.ts
  docs/
    PRD.md
    UI_SPEC.md
    FLOW_SPEC.md
    DATA_SPEC.md
    PRODUCTION_HANDOFF.md
    ACCEPTANCE.md
    IMPLEMENTATION_GUIDE.md
src/pages/prototypes/prototypeFlowLayout.ts
```

Adapt the root path if the project uses `src/screens`, `app`, `packages/ui`, or a different Storybook story convention.

## Prototypes That Already Exist

UI Flow reads `parameters.prototype`, so a prototype works from any folder and any Storybook menu. When the person points at something that is already in Storybook:

- **Find it from what they give.** A Storybook address carries the story id (`?path=/story/pages-checkout--default`), and a menu name is the story title (`Pages / Checkout`). Match either against the `title` in the `*.stories.*` files; Storybook does not have to be running. Do not ask for a file path.
- **A clickable prototype outside the prototypes root** (`src/pages/checkout`, title `Pages/Checkout`): leave the folder, the file names, and the story title as they are, because the product or other stories may import them. Add the missing files beside it, and import the shared helper by its relative path (`../prototypes/prototypeFlowLayout`). `validate_prototype.py` follows that import, and accepts a story file with its own name once it carries `parameters.prototype`. A wrapper added around the page must paint nothing (no background, padding, or width), so the story looks exactly as it did, the area beside the page included.
- **Separate pages that are not connected yet** (one story each under `Pages`): leave every page file and story unchanged. Create one new prototype folder that renders those page components as its routes, in the order the person gave, and connects their existing controls. A control the pages do not have is an open decision, not something to add to them.

## Document Responsibilities

- `PRD.md`: product problem, users, goals, non-goals, journeys, requirements, AI implementation scope, dependencies.
- `FLOW_SPEC.md`: route ids, flow-only nodes, transitions, triggers, state rules, navigation mappings, and the declared primary viewport (`flow.viewport`).
- `UI_SPEC.md`: shell layout, composition, visual states, interaction rules, responsive behavior, accessibility, design-system constraints, component map with import paths, component gap list, token binding.
- `DATA_SPEC.md`: Fake values, separate Real Data Contract, the single Data Authority registry, scoped UI/transport schemas, field meanings, data invariants, and confirmed/open replacement points.
- `PRODUCTION_HANDOFF.md`: web/app target surfaces, prototype-to-frontend mapping, reusable boundaries, API/data contracts, integration ownership, handoff acceptance, open decisions.
- `ACCEPTANCE.md`: testable completion criteria for Storybook, metadata, interaction behavior, visual consistency, accessibility, and implementation readiness.
- `IMPLEMENTATION_GUIDE.md`: implementation order, files to create, constraints, verification commands.

## Implementation Order

1. Run component and token discovery (`references/component-discovery.md`) after framing the product; record Component Map, Component Gaps, and Token Binding in `UI_SPEC.md` before writing any prototype CSS.
2. Draft `PRD.md` from the framing conversation and the discovery evidence.
3. Draft `FLOW_SPEC.md`.
4. Create typed `*Flow.ts`.
5. Create deterministic `*Data.ts`.
6. Draft `PRODUCTION_HANDOFF.md` from the route, data, UI, and integration ownership contracts.
7. Compose `<FeaturePrototype>.tsx` from the Component Map.
8. Add scoped prototype CSS following `references/visual-quality.md` (alias block, app-shell minimum bar).
9. Create `*Meta.ts` importing docs and exposing `parameters.prototype` data.
10. Create `<FeaturePrototype>.stories.tsx`.
11. Create `<FeaturePrototypeFlowExport>.tsx` and `<FeaturePrototypeFlowExport>.stories.tsx` with `StaticFlow`.
12. Add `figmaExport.flowStoryId` to `<featurePrototypeMeta>.ts`.
13. Install the bundled Prototype Inspector when Storybook runtime review is requested.
14. Verify docs, frontend handoff, UI Flow metadata, interaction behavior, Static Flow rendering, and typecheck.

## Handoff Checklist

- Every reachable screen has a route id.
- Every non-screen branch has a flow-only node.
- Every route-changing click has a transition with a stable trigger.
- Every visible-route transition has explicit navigation/return and motion intent; custom motion resolves to an explicit Flow Spec anchor.
- Every route has deterministic fixture data.
- Every fixture has Fake values and a schema authority record. Empty real-contract inventory is valid; no unknown endpoint or configuration key is invented to fill a handoff.
- Every screen region maps to a concrete existing component (name + import path) in the Component Map, or has an explicit Component Gaps entry.
- `meta.components` records every route's composition, origin-marked (`shared` / `local` / `promoted`) against the Component Map and Component Gaps, with story ids resolved per `references/component-discovery.md`, never guessed.
- Prototype and Static Flow CSS consume `--proto-*` aliases bound to recorded project tokens; interactive controls ship hover/focus-visible/active/disabled states and in-scope routes render loading/empty/error.
- Prototype-only CSS scope is named.
- Production web/app surfaces, routes or screens, API/data contract expectations, integration ownership, and Storybook-only boundaries are documented.
- Acceptance criteria cover Storybook, docs, UI Flow, interaction, accessibility, and TypeScript.
- Route ids in `FLOW_SPEC.md` and the `PRODUCTION_HANDOFF.md` map match `*Flow.ts`, and fixture group references match `*Data.ts` exports (`--handoff-ready` verifies this).
- `PRODUCTION_HANDOFF.md` `Review Status` is `confirmed` by the team demo review before the docs are used as an implementation brief.
- `Open Product Decisions` carries the `🚧 擋開工` list next to the decision register; the list reads `無` once the handoff is confirmed, and `docs/flow.json`, when exported, matches the flow source (`--handoff-ready` verifies both).
- Named, dated, scoped Semantic Review checks suggestions, superseded decisions, and all affected docs, flow/data/meta, fixtures, exports, and tests separately from demo confirmation. See [handoff-authority.md](handoff-authority.md).
- Team-confirmed, recurring gap components are promoted into the hub's shared component library, or recorded as `local` promotion candidates with file paths.
- Storybook route previews support `prototypeRoute`, expose `data-prototype-route-preview`, and keep `data-prototype-root`.
- `flow.viewport` declares the primary review viewport and `meta.surface.target` the platform decision; every renderer derives preview sizes from the flow contract at runtime.
- Static Flow story uses the same `parameters.prototype` and saved `prototypeFlowLayout.ts` layout as the Storybook UI Flow runtime.
