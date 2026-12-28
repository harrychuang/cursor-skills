# Flow Spec

## Source Of Truth

Flow review is driven by `__FEATURE_CAMEL__Flow.ts`. This markdown file explains the same contract for humans and AI agents.

## Route Map

- `__ENTRY_ROUTE_ID__`: [Entry route description.]

## Flow Node Map

- [Add decision, success, error, loading, or async nodes that are not product screens.]

## Route Metadata Contract

Each route must define:

- `id`
- `title`
- `navigationId`
- `component`
- `description`
- `flowGroup`
- `flowPosition`
- `params` when the route takes parameters in production navigation
- `deepLink` when the route is a direct-entry target

## Flow Node Metadata Contract

Each flow-only node must define:

- `id`
- `title`
- `description`
- `shape`
- `tone`
- `flowPosition`

## Transitions

- `__ENTRY_ROUTE_ID__` -> `[target-route]`: [Source region + exact quoted CTA → resulting state, or automatic condition.]

## Transition Metadata Contract

Each transition must define:

- `from`
- `to`
- `trigger`
- `label` quotes the source CTA, e.g. `底部「下一步」`. Include position for icons and ambiguous copy. The viewer supplies 點擊. Describe automatic conditions and outcomes separately.
- `kind`
- `presentation` for every non-return transition entering a visible route; app targets require it on every non-return transition (`push`, `modal`, `sheet`, `fullscreen`, or `replace`)
- `backBehavior` for every return transition entering a visible route (`pop`, `popToRoot`, `dismiss`, or `none`); never infer a default pop
- `motion` for every transition entering a visible route (`none`, `platform-default`, or `custom`)
- `motionRef` for custom motion, using `FLOW_SPEC.md#explicit-anchor`
- `flowLine`
- `ctaAnchor` for visible CTAs, measured at the clickable border box’s right edge and top edge as preview-relative ratios excluding the header. Centre the circle there without an inset. Verify matching tag numbers on the CTA and edge.
- `sourceAnchor` only when Static Flow export needs a stable edge origin for Figma layout.

## Journeys

- One journey per PRD Core Journey (`### Journey N: <Name>`), declared in `__FEATURE_CAMEL__Journeys`: lowercase kebab-case `id`, the journey name as `title`, and `steps` listing route or flow-node ids in order (at least two; a step may repeat).
- `[journey-id]`: [step-id] -> [step-id] -> [step-id]

## Motion Definitions

Navigation presentation and animation intent are independent. `none` means no transition animation; `platform-default` authorizes the target platform's standard animation without inventing a duration. `custom` requires a definition here with an explicit HTML anchor such as `<a id="open-detail-motion"></a>`, referenced by `motionRef: "FLOW_SPEC.md#open-detail-motion"`.

Each custom definition records entering and returning behavior, direction, duration/easing, and reduced-motion behavior. No custom motion is defined by this scaffold; add the actual reviewed definition when needed. Missing motion or navigation intent blocks that flow's complete handoff, not unrelated work. A non-screen branch evaluation does not require motion solely because it is an edge.

## Navigation Mapping

Use route ids in mapping objects. Do not derive navigation behavior from rendered labels.

## Production Navigation Map

One row per route id; write `Not in scope` in the cells of platforms the product does not target.

| Route id | Web path | iOS destination | Android route |
| --- | --- | --- | --- |
| `__ENTRY_ROUTE_ID__` | [URL path, nested layout, modal, or `Not in scope`.] | [NavigationStack destination, tab, sheet, or `Not in scope`.] | [NavHost route, tab, dialog, or `Not in scope`.] |

- Shared state: [Map non-screen flow nodes to service, permission, validation, or async state decisions.]

## Local State Rules

- `routeId` owns the active route.
- `prototypeRoute=<route-id>` renders a route-specific preview and should not let preview clicks mutate the selected route, unless `prototypeFlowInteractive=true` is also present.
- `prototypeFlowInteractive=true` (with `prototypeRoute`) is the UI Flow interact mode: the preview starts on `prototypeRoute`, in-preview navigation may change the route, `[data-prototype-root]` keeps `data-route` equal to the rendered route and carries `data-prototype-interactive="true"`.
- `prototypeFlowPreview=true` renders the compact route shell used by UI Flow and Static Flow route cards.

## Static Flow Export

- `__FEATURE_PASCAL__FlowExport.tsx` renders route cards, flow-only nodes, and key transitions from `__FEATURE_CAMEL__Flow.ts`.
- `__FEATURE_PASCAL__FlowExport.stories.tsx` exports `StaticFlow` with the same `parameters.prototype` contract as the interactive story.
- Saved inspector layout is read from `../prototypeFlowLayout` so the runtime UI Flow and export artifact use the same positions.

## AI Update Rules

- If a new screen is reachable, add a route.
- If a branch is needed between routes, add a flow-only node.
- If a click changes route, add a transition.
- Give every transition entering a visible route explicit navigation/return and motion intent; do not fill missing choices with push, pop, or an assumed animation.
- If custom motion changes, update its explicit definition and reference, the prototype behavior, export, and affected acceptance checks together.
- If a transition exists in metadata, the prototype must expose a matching user action or document why it is out of scope.
- If a route is added, `prototypeRoute=<route-id>` must render that route in UI Flow iframe preview mode.
- If a PRD Core Journey is added, renamed, or changes its screens, update its journey in `__FEATURE_CAMEL__Journeys` and the Journeys section together; if a route or flow node is removed or renamed, update every journey step that names it. Consecutive steps should have a transition between them (the validator warns otherwise).
- If Static Flow export line placement is unclear, adjust `flowPosition` first and use `sourceAnchor` only for stable Figma export edge origins.
- If production navigation differs from the prototype route model, document the adapter in `PRODUCTION_HANDOFF.md`.
