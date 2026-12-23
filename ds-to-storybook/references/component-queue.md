# Component Planning And Queue

Read this before the first component batch, when dependencies or batch scope change, and when the planner reports a cycle or skipped components.

## Dependency Planning

Build a dependency plan before selecting components or batches:

```sh
node <skill-root>/scripts/plan_component_batches.mjs <design-system-package-root> --write --queue
```

Default outputs are `design-system/STORYBOOK_COMPONENT_PLAN.md` and `design-system/STORYBOOK_COMPONENT_QUEUE.md`. Use them to decide which component should be built next. The planner reads `COMPONENT_INVENTORY.md`, component specs, and `STORYBOOK_SOURCE_TRACE.md`, then infers:

- component category/tier: foundation, primitive, typographic, form-control, layout, navigation, data-display, feedback, overlay, composite, product-pattern, or unknown
- dependencies from explicit dependency/composition/anatomy/slot sections
- dependencies from component-name composition such as `IconButton` depending on `Button`
- dependency phrases from component spec mentions, such as `uses`, `contains`, `renders`, `wraps`, or `depends on`
- dependents, so heavily reused primitives are prioritized before the components that consume them
- story source URLs from the source trace, so queue rows inherit the right source URL

Use the recommended order unless product discovery proves that a dependency already exists and can be reused. Do not build a composite component before its listed dependencies are implemented, reused, or explicitly marked blocked with a reason. If the planner reports a cycle, pick the lowest-level reusable primitive in that cycle first, record the cycle in the implementation map, and update the queue after the first component breaks the cycle.

For any multi-component pass, create or update the queue from `STORYBOOK_COMPONENT_PLAN.md`. The next component should come from the earliest unfinished row in the recommended build order whose dependencies are done, reused, or blocked with an accepted decision.

Re-run the planner with `--write --queue` after dependency decisions change. It rebuilds order, batches, dependencies, and source URLs from the current plan. It keeps statuses, targets, decisions, notes, filled Context values, State Coverage, sections it does not know, and rows of components that left the plan. Batch numbers can change, so refer to components by name.

The planner skips a component when its inventory row contains `blocked`, `deferred`, `out-of-scope`, or `needs-extraction` anywhere, notes included. Reword the note when the printed summary shows a component skipped by mistake.

## Queue And Batches

Use a queue when implementing more than one component, when `COMPONENT_INVENTORY.md` contains more than 8 components, or when the user asks to build a full library.

The queue is `design-system/STORYBOOK_COMPONENT_QUEUE.md` in the design-system package, where the planner writes it and the resume and audit scripts read it. When you write a queue by hand, use `assets/storybook-component-queue-template.md`. When stories live in another repo or subfolder, put its absolute path in the Context entry `Product repo`; the scripts use it to find stories and parity reports.

Plan before implementation:

1. Start from `STORYBOOK_COMPONENT_PLAN.md`; do not manually invent the first batch while the planner output is available.
2. Categorize components as foundations, primitives, typographic lockups, form controls, navigation, data display, feedback, overlays, layout, composites, or product-specific patterns.
3. Build a dependency order: tokens first, primitives and typographic lockups before composites, lower-level slots before containers, common variants before rare variants.
4. Rank by dependency depth, reuse/dependent count, source confidence, implementation risk, token readiness, and whether an existing product component can be extended.
5. Mark blocked items explicitly: `needs-extraction`, `needs-source`, `needs-token`, `needs-api-decision`, `needs-existing-component-review`, or `out-of-scope`.
6. Build a **state coverage list** for every component and page in the candidate batch before implementation: enumerate the plausible states (`default`, `loading`, `empty`, `error`, `disabled`, `selected`, plus spec-specific ones — or display modes for display-only components) and mark each one `evidenced` (a source proves it), `inferred` (proposed extrapolation), or `out-of-scope` (will not be built). Record it in the queue's `State Coverage` table.
7. Confirm the state coverage list with the user **before the batch starts**. The scope decision — especially which states will *not* exist — belongs to the user up front, not to the implementation pass after the fact. "No evidence, so not built" is correct behavior, but it must be an agreed decision, not a surprise discovered in the shipped UI.
8. Pick the next batch from adjacent dependencies. Default to 3-5 simple components, 1-2 complex composites, or one cross-cutting foundation pass.
9. Read only the selected batch specs and their direct dependencies. Do not load every component spec into context unless generating or repairing the queue.
10. Finish token integration, co-located component/page code, co-located stories, source URL parameters, queue updates, and verification for each component before starting the next component.

Each batch should produce a clean resumable state:

| Batch | Components | Dependencies | Design sources | Target files | Validation | Status |
|---|---|---|---|---|---|---|
| `B01` | component names | tokens/components needed first | source IDs, Figma nodes, images, or routes | planned product files | checks to run | queued/done/blocked |

## State Coverage Table

Keep the columns `Component | State | Coverage | Evidence / reason | Confirmed by`, one row per component and state. `Coverage` is `evidenced`, `inferred`, or `out-of-scope`. `Confirmed by` names who agreed and is required for every state that is not `evidenced`; the gate audit reads both columns.
