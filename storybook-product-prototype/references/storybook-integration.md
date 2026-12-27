# Storybook Integration

Use this reference when creating `<FeaturePrototype>.stories.tsx` (React) or `<FeaturePrototype>.stories.ts` (Vue) and `<featurePrototypeMeta>.ts`.

## Story Requirements

The default story should:

- Use `layout: "fullscreen"` when rendering a full product surface.
- Render a clickable prototype, not a static screenshot.
- Attach the meta object to `parameters.prototype`.
- Support `prototypeFlowPreview=true` for compact iframe preview styling; in this mode the prototype must hide its own chrome (prototype header and route navigation) so previews show only real page content.
- Support `prototypeRoute=<route-id>` so UI Flow route cards can render the correct route.
- Add `data-prototype-route-preview="true"` to the route preview shell for template-compatible iframe measurement. Width is declared (the shell sets the preview-size CSS variables inline from `flow.viewport`, per-route override first) while height is still measured from the rendered content — declaration and measurement split the two axes.
- Keep `data-prototype-root="true"` on the prototype root for backward-compatible viewers.

The Static Flow story should:

- Export `StaticFlow` from `<FeaturePrototypeFlowExport>.stories.tsx`.
- Use the same Storybook title and `parameters.prototype` object as the interactive story.
- Use `layout: "fullscreen"`.
- Render route cards and flow-only nodes from `flow.routes`, `flow.nodes`, and key `flow.transitions`.
- Read saved layout through `../prototypeFlowLayout` so positions edited in the Prototype Inspector match the export artifact.

## Vue Story Conventions

The Vue overlay templates follow the same story requirements with these framework-native conventions:

- Story files are `.stories.ts` (`<FeaturePrototype>.stories.ts`, `<FeaturePrototypeFlowExport>.stories.ts`), typed with `Meta` and `StoryObj` from `@storybook/vue3-vite`.
- The prototype component is a `<script setup lang="ts">` SFC imported as a default export (`import FeaturePrototype from "./FeaturePrototype.vue"`); component references inside SFC templates use PascalCase.
- The story `render` function returns a `{ components, setup, template }` object that binds args onto the component.
- `parameters.prototype`, `layout: "fullscreen"`, the `StaticFlow` export name, and the `prototypeRoute` / `prototypeFlowPreview` query modes are identical to the React contract — the meta, flow, and data modules stay plain TypeScript and are shared unchanged across frameworks.

## Metadata Shape

Expose a meta object with:

- `id`
- `title`
- `description`
- `owner`
- `status`
- `docs`
- `flow`
- `data`
- `figmaExport`
- `components` (optional; see Component Composition Metadata below)

The `docs` object should import raw markdown from:

- `docs/PRD.md`
- `docs/UI_SPEC.md`
- `docs/FLOW_SPEC.md`
- `docs/DATA_SPEC.md`
- `docs/PRODUCTION_HANDOFF.md`
- `docs/IMPLEMENTATION_GUIDE.md`
- `docs/ACCEPTANCE.md`

Use `productionHandoff` as the `docs` key for `docs/PRODUCTION_HANDOFF.md`.

The `flow` object should expose:

- `routes`
- `nodes`
- `transitions`

The `data` object should summarize:

- fixture inventory
- route data requirements
- API replacement points
- source ownership when known

Data Authority remains solely in the raw `docs.dataSpec` markdown under `## Data Authority`; do not copy the registry into `data`. The Inspector reads its single fenced JSON block, displays FAKE values separately from UI-model/transport confirmation, and shows source and owner. Missing, malformed, or unsupported authority is unverified; free-text `data.overview.status` and demo confirmation cannot override it. See [handoff-authority.md](handoff-authority.md).

The `figmaExport` object should expose:

- `flowStoryId`: the Storybook id for the `StaticFlow` export, for example `pages-prototypes-example-prototype--static-flow`.

`PRODUCTION_HANDOFF.md` should be exposed with the other docs so reviewers can inspect frontend implementation guidance without leaving Storybook.

## Component Composition Metadata

`components` is an OPTIONAL top-level meta key — a sibling of `flow`, `data`, `docs`, and `figmaExport` — that records which components compose each route. This section is the single source for the contract; other references link here instead of restating it.

```ts
components: {
  classPrefix: 'app-',               // optional; project-wide component root-class prefix used to derive highlight selectors
  routes: [
    {
      route: 'route-id',              // MUST be an existing flow route id
      components: [
        {
          name: 'BottomSheetCell',    // local import binding / display name (PascalCase)
          origin: 'shared',           // 'shared' | 'local' | 'promoted'
          importPath: 'src/components/bottom-sheet-cell', // shared/promoted: package or repo path; local: prototype-relative file
          storyId: 'components-lists-bottom-sheet-cell--default', // optional; enables click-through
          storyTitle: 'Components/Lists/Bottom Sheet Cell',       // optional; display + derivation evidence
          note: 'variant / prop usage notes',                     // optional
          domSelector: '.app-bottom-sheet-cell', // optional; explicit CSS selector for this component's rendered root(s) in the route preview; overrides derivation
          targets: {                  // optional; per-platform production counterparts
            web: 'src/components/bottom-sheet-cell', // production component/import path, when it exists
            ios: null,                // string = SwiftUI view name; null = must be newly built; key absent = platform out of scope
            android: 'BottomSheetCell', // string = composable name; same null/absent semantics
          },
        },
      ],
    },
  ],
}
```

Rules:

- The key is optional. Every consumer must tolerate its absence (older prototypes) and ignore unknown extra fields.
- `targets` is the OPTIONAL per-platform mapping for multi-platform deliveries: each of `web`, `ios`, and `android` holds the production counterpart's name or path (a string), an explicit `null` meaning the counterpart must be newly built, or is absent meaning that platform is out of scope for the entry. Entries without `targets` keep the single-target contract unchanged. Fill it when `PRODUCTION_HANDOFF.md` Target Surfaces declares more than one platform, so a native receiver can tell which SwiftUI view or composable corresponds to each prototype component instead of re-deriving the mapping.
- `origin` semantics: `shared` = the component existed before this prototype (a UI_SPEC Component Map entry); `local` = created for this prototype (a UI_SPEC Component Gaps entry or prototype-local file, usually with no story); `promoted` = was a gap, then promoted into the hub's shared component library in the promote workflow step (has a hub path and story id).
- The authoring source of truth stays `docs/UI_SPEC.md` Component Map / Component Gaps. `meta.components` is the machine-readable echo: author it in the compose step, and update the affected entry in the promote step in the same motion as the doc move (`origin` `local` → `promoted`, plus the new `storyId`).
- Resolve each `storyId` through the resolution chain in `references/component-discovery.md`; never guess an id silently. When no id resolves (typical for `local`), omit `storyId` — the inspector shows the source path without a link.
- Docs links are derived at runtime, never stored: strip the trailing `--<storyName>` segment from `storyId` and append `--docs` (`?path=/docs/<base>--docs`). The docs link is only a secondary link.
- `classPrefix` and `domSelector` are the OPTIONAL highlight fields. The inspector resolves each entry's highlight selector as: the entry's `domSelector` when present; otherwise, when `classPrefix` is set, `"." + classPrefix + kebab(name)` (PascalCase → kebab-case, e.g. `BottomSheetCell` → `.app-bottom-sheet-cell`; digits stay attached to the preceding word — `Grid12` → `.app-grid12` — so use `domSelector` when the project's class convention separates digits); otherwise the entry has no highlight affordance — its card still shows the origin badge, import path, and story links. `classPrefix` records the project's component root-class convention (see `references/component-discovery.md`); `domSelector` is the per-entry escape hatch for roots that do not follow it (page-level shells, prototype-local markup). Both fields are optional and every consumer must tolerate their absence.

Both the interactive story and the `StaticFlow` story share one meta object, so composition data surfaces in both automatically; both must tolerate the key being absent.

## UI Flow Viewer Boundary

This skill creates the metadata contract and includes a bundled Prototype Inspector runtime.

If the target project has no prototype inspector:

1. Still generate `parameters.prototype`.
2. Install the bundled runtime only when the user asks for Storybook UI Flow review:
   `node <skill-root>/scripts/install_prototype_inspector.mjs --project-root <repo-root> --upgrade`.
   The runtime depends on two files outside its folder, and the installer writes both: `preview.js` imports the flow layout helper from `../../src/pages/prototypes/prototypeFlowLayout` and the fingerprint module from `../../scripts/prototype-review/fingerprint.mjs`. Do not copy `.storybook/prototype-inspector/` into a project without them; a missing import breaks every story's preview.
3. Do not replace an existing `.storybook/prototype-inspector` folder, `src/pages/prototypes/prototypeFlowLayout.ts`, or `scripts/prototype-review/fingerprint.mjs` unless the user approves `--force`. An existing install picks up bundled updates with `--upgrade`, which replaces unedited files by itself and stops for approval when the project changed them (SKILL.md, step 9). Re-running with `--force` replaces everything; repeat `--token-prefix <prefix>` on that rerun when the project uses one, because `--force` re-copies the stylesheet. When an existing helper lacks an export the Inspector imports, the installer names the missing exports and exits without writing anything; replacing that helper also needs the user's approval for `--force`. A project that customized the Inspector outside the UI Flow takes UI Flow updates with `--ui-flow-only` instead of `--force`; see Update Only the UI Flow in a Customized Project below.
4. The inspector CSS defines a `--pi-*` token layer: each token reads the `--sbt-*` design token when the project defines it and otherwise falls back to built-in neutral values (with a `prefers-color-scheme: dark` fallback set), so the panels render correctly in any React Storybook project. When the project uses another token prefix, pass `--token-prefix <prefix>` (for example `--token-prefix md`) to bind the layer to the project's tokens (the colors only when the project defines every base color, so light and dark never mix), or redefine `--pi-*` tokens on `.prototype-inspector` in a stylesheet loaded after the addon CSS.

If the target project already has a prototype inspector, match its parameter name, preview-mode query conventions, route preview selector, and saved layout helper. For repos created from `design-system-to-storybook/storybook-template`, keep the existing `prototypeFlowLayout.ts` schema and Static Flow pattern.

## Update Only the UI Flow in a Customized Project

A project that changed the Inspector outside the UI Flow, for example with its own Story, Docs, Components or Data code in `preview.js` and `prototype-inspector.css`, must not take bundled updates with `--force`: it copies every bundled file over `.storybook/prototype-inspector/` and the project's code is lost. Such a project updates only the UI Flow module set, the six files the skill owns:

- `flow-canvas.js`, `flow-canvas-geometry.js`, `flow-canvas-hmr.js`, `flow-snapshot.js` and `flow-snapshot-cache.js`: the canvas code.
- `flow-canvas.css`: every UI Flow rule (a rule whose selectors all name the `.prototype-inspector--flow` class or a `.prototype-inspector__flow-*` class outside parentheses, brackets and strings). It reads design tokens only through `--pi-*` properties.

Every other file in the folder belongs to the project: `preview.js`, `prototype-inspector.css` (the `--pi-*` token layer and the rules of the other modes), `manager.js` and `preset.js`. `flow-canvas.js` imports `./prototype-inspector.css` and then `./flow-canvas.css`, so the UI Flow rules always come after the shared ones. It also exports `flowCanvasVersion` (`flow-canvas-YYYY-MM-DD`, shown on the UI Flow root as `data-flow-canvas-version`) and, for modes that measure a route preview, `getMeasuredFramePreviewSize` and `routePreviewMeasurementSelector`.

### 1. Check whether the one-time extraction is needed

A dry run runs every check and writes nothing:

```sh
node <skill-root>/scripts/install_prototype_inspector.mjs --project-root <repo-root> --ui-flow-only --dry-run
```

| Output | Meaning and next step |
| --- | --- |
| `Would update UI Flow module set (<before> -> <after>)` and a report | Ready: go to step 3. |
| `ui-flow-only: … does not import PrototypeFlow from ./flow-canvas.js, so it still embeds an older UI Flow. …` | `preview.js` was forked before the UI Flow moved into `flow-canvas.js`. Do the one-time extraction in step 2. |
| `ui-flow-only: the bundled UI Flow modules no longer export these imported names: <name> (<module>), …` | A project module imports or re-exports a name the current modules dropped or renamed (` in <file>` names the importer when it is not `preview.js`). Move that code to the current exports (step 2, item 3), then rerun. |
| `ui-flow-only: the flow layout helper … is older than the runtime (…) and has been edited, …` | The project's `prototypeFlowLayout.ts` is older than the runtime and differs from every helper the skill shipped, so replacing it would lose the project's code. Merge by hand: start from the skill's `assets/prototype-flow-layout/prototypeFlowLayout.ts` and re-add the project's own code (copying only the missing exports into the old helper is not enough: it would keep saving version-1 layouts). Then rerun. |
| `ui-flow-only: cannot read the import statement at <file>:<line>, …` | The scanner could not read that import. Rewrite it as a plain `import { … } from "…";` statement, then rerun. |
| `ui-flow-only: … does not exist. …` | No Inspector is installed: run the installer without `--ui-flow-only`. |
| `ui-flow-only: cannot read the rules of … prototype-inspector.css: Unbalanced …` | Fix the brace at the reported line first. |

### 2. One-time extraction

Only a `preview.js` that still embeds the UI Flow needs this; afterwards every update is step 3 alone. Work in its own commit or branch so the change stays reviewable, and compare with the bundled `assets/prototype-inspector/preview.js`, which is the reference shape.

1. Remove the embedded UI Flow from `preview.js`: the `PrototypeFlow` component and the code only it uses (camera, frames, edges, journey list, snapshots, layout import and export, flow geometry). Keep the code the project's own modes use.
2. Import the UI Flow the way the bundled `preview.js` does, keeping only the names the project uses (any name these modules export may be imported):

   ```js
   import {
     createStorybookGlobals,
     getPrototypeViewport,
     getRoutePreviewSource,
     openPrototypeExternalUrl,
     PrototypeFlow,
     setRoutePreviewGlobals,
   } from "./flow-canvas.js";
   import {
     defaultPrototypeModeGlobalName,
     isRecord,
     normalizeComponentRoutes,
     normalizeRouteComponents,
     normalizeRoutes,
   } from "./flow-canvas-geometry.js";
   ```

3. Replace the project's copies of shared helpers with the module exports: `getMeasuredFramePreviewSize` and `routePreviewMeasurementSelector` from `./flow-canvas.js` for a mode that measures a route preview, and the route, viewport and globals helpers above. A copy that deliberately behaves differently can stay under a name the modules do not export. Call `setRoutePreviewGlobals(context.globals)` in the mode decorator before it returns a mode, so route previews and snapshots follow the toolbar's `backgrounds` and `theme` values; without the call they keep the Storybook defaults.
4. Keep `import "./prototype-inspector.css";` in `preview.js`. Leave the old UI Flow rules in `prototype-inspector.css` for step 3 to remove with `--strip-flow-css`; do not keep them, because `flow-canvas.js` loads `prototype-inspector.css` before `flow-canvas.css`, so they still apply wherever they are more specific than the new rules or the new rules leave a property unset. A mixed rule (one selector list holding UI Flow and other selectors, or a UI Flow class only inside `:not()`, `:is()` or an attribute value) is listed but never removed: the UI Flow is styled only by `flow-canvas.css`, so drop a UI Flow selector from such a list by hand, and keep a UI Flow class that is only there to exclude the canvas.

Rerun the dry run until it prints `Would update UI Flow module set`.

### 3. Update

```sh
node <skill-root>/scripts/install_prototype_inspector.mjs --project-root <repo-root> --ui-flow-only --strip-flow-css
```

Run it with `--strip-flow-css` unless you want to look at the leftover UI Flow rules first (the dry run lists them): rules left in `prototype-inspector.css` load before `flow-canvas.css` and override the new canvas wherever they are more specific or it leaves a property unset.

It copies the six files over the project's copies, replaces `src/pages/prototypes/prototypeFlowLayout.ts` only when it is older than the runtime (it lacks an export the runtime imports or has an older `prototypeFlowLayoutSchemaVersion`) and is a helper version the skill shipped, unedited; an edited older helper stops the run instead, and installs `scripts/prototype-review/fingerprint.mjs` only when it is missing. It never writes `preview.js`, `manager.js`, `preset.js` or `.storybook/main.*`, and writes `prototype-inspector.css` only to remove UI Flow rules with `--strip-flow-css`. It reports, in order:

- `Updated UI Flow module set (<before> -> <after>)` and the six paths; `none` before means the project's `flow-canvas.js` predates `flowCanvasVersion`.
- The helper and fingerprint result (`Installed`, `Replaced (missing exports: …)` or `Reused`).
- `Missing --pi tokens: <names>` or `Missing --pi tokens: none`: the `--pi-*` tokens `flow-canvas.css` and the module scripts' inline styles read that the project does not define (step 4).
- `Missing shared rules in prototype-inspector.css: <classes>` or `… none`: classes the UI Flow renders whose rules live in the shared stylesheet (for example `.prototype-inspector__components-count` on frame labels and `.prototype-inspector__empty` for a flow without routes) that the project's file has no rule for (step 4). Rules the canvas cannot do without, such as `.prototype-inspector__visually-hidden`, ship in `flow-canvas.css` itself.
- `Stale UI Flow rules in prototype-inspector.css: <count>` with up to 10 selectors and their lines. `--strip-flow-css` removes exactly those rules, each together with the comments directly above it, the blank lines before it and the rest of its last line; comments a blank line separates from a removed rule (a section heading, say) and every other rule stay, and no two kept lines are joined. Without it they are kept, and the report warns that they still override the new canvas. Mixed rules follow in their own list and are never removed.

`--dry-run` and `--strip-flow-css` work only with `--ui-flow-only`, and `--ui-flow-only` refuses `--force` and `--token-prefix`; each of these combinations, and `--project-root` or `--token-prefix` without a value, exits 1 before any check. `--token-prefix` does not apply because `flow-canvas.css` reads only `--pi-*` tokens and this mode never rewrites the token layer.

### 4. Add missing tokens and shared rules

Copy each listed shared rule from the bundled `assets/prototype-inspector/prototype-inspector.css` into the project's file, adapted to the project's styling if it restyled that class elsewhere.

Define each listed token in the project's `prototype-inspector.css` the same way it wraps its other `--pi-*` tokens, with the light fallback from the bundled `assets/prototype-inspector/prototype-inspector.css` and, when the bundled layer also sets it in its `prefers-color-scheme: dark` block, the dark one there. For a project bridged with `--token-prefix acme`:

```css
.prototype-inspector {
  --pi-sys-color-annotation-touch-target: var(--acme-sys-color-annotation-touch-target, #db2777);
}
```

The installer never writes tokens or shared rules: the project's stylesheet is the project's.

### 5. Verify

- Rerun the dry run: `Would update UI Flow module set (<after> -> <after>)`, `Missing --pi tokens: none`, `Missing shared rules in prototype-inspector.css: none` and `Stale UI Flow rules in prototype-inspector.css: 0`.
- `git status --short` lists only the six files, plus `prototype-inspector.css` when rules were removed or tokens and shared rules added, and the helper or fingerprint when the report said so. `flow-canvas.css` (and a fingerprint or helper the report says it installed) shows up as a new, untracked file on the first update.
- In Storybook, open a prototype's UI Flow. In the browser console of the Storybook page, `document.querySelector("#storybook-preview-iframe").contentDocument.querySelector(".prototype-inspector--flow").dataset.flowCanvasVersion` equals the new version (the canvas renders inside the preview iframe). Pan, zoom, drag a frame and open the zoom menu. Then open the project's own modes (Components, Data) and confirm they still work.
- Run the project's own checks, such as its typecheck and any checks of its Inspector copy.

Never run the installer with `--force` on a customized project; files it overwrites come back only from version control.

## Bundled Prototype Inspector

The bundled addon reads `parameters.prototype` and provides a Storybook toolbar with the modes below. The toolbar tool renders only while the selected story (or its autodocs page) declares `parameters.prototype`; on every other story it is hidden entirely. Visibility is parameter-driven — sidebar category naming (`Prototypes/`, `Flows/`, ...) carries no meaning.

- `Story`: the original story.
- `Docs`: PRD, UI Spec, Flow Spec, Data Spec, Frontend Handoff, Implementation Guide, and Acceptance markdown.
- `UI Flow`: route frames, flow-only nodes, key transition lines, layout import, and layout export on a camera canvas; see UI Flow Canvas below for navigation, shortcuts, and when layout changes are saved.
- `Components`: an interactive three-pane workspace over `meta.components`.
  - A route rail on the left lists the flow routes in flow order (route title plus id badge); the first route with composition data is selected by default.
  - The middle pane shows one card per component of the selected route — name, origin badge (`shared` / `new` / `promoted`), story title, import path, and notes. When a `storyId` is present, the card's `Story` button opens `?path=/story/<storyId>` in a new tab (the same URL mechanism as `Open Static Flow`), with a secondary `Docs` link to the derived `--docs` path; without a `storyId`, the card shows the source path with no link.
  - The right pane is a live same-origin iframe preview of the selected route (the same `prototypeFlowPreview=true` + `prototypeRoute=<route-id>` URL the UI Flow cards use), scaled to fit and reloaded on route switch.
  - Hovering or focusing a card whose highlight selector resolves (see Component Composition Metadata above) outlines the matching element(s) inside the preview iframe, scrolls the first match into view, and shows the match count on the card. A selector that matches nothing in the preview's current state is normal: the card shows a muted "not in current state" chip instead of a highlight.
  - The reverse direction works too (mouse only): hovering a component's rendered instance inside the live preview outlines just that instance and emphasizes its card in the middle pane, scrolling the card into view; when several entries' selectors match, the deepest (most specific) element wins. Leaving the preview hands the highlight back to a still-focused card or clears it, and the listeners never intercept clicks or navigation inside the preview.
  - Everything degrades gracefully: entries without a resolvable selector (no `domSelector` and no `classPrefix`) keep their full card — origin, links, import path — just without the hover-highlight. A prototype without `meta.components` gets a friendly empty state, not an error; a selected route without a composition entry shows a "No composition data for this route" message while the preview still renders.
- `Data`: Fake fixture values, schema scope/confirmation, contract source and owner from the raw Data Authority registry, API replacement requirements, route data map, state rules, and raw metadata. Confirmed UI models are explicitly distinct from confirmed real transport contracts; legacy or invalid registries remain unverified.
- `Open Static Flow`: when `parameters.prototype.figmaExport.flowStoryId` is present, open the Figma-ready static flow story that uses the same saved layout.

UI Flow route frames also carry a compact components button in their frame label, sourced from the same `meta.components` data. The `Components` mode and route-card strip ship with the bundled addon: an existing install picks them up by running `install_prototype_inspector.mjs --upgrade` (with the same `--token-prefix <prefix>` when the project uses one). That rerun also installs `scripts/prototype-review/fingerprint.mjs`, which the current `preview.js` imports and earlier installer versions did not write.

Preview-size resolution for inspector installs: each card resolves `route.viewport` → `flow.viewport` → the form-factor tier CSS tokens → the built-in 375x812 constants. The tier tokens are read on the `.prototype-inspector` element first and `:root` second, so both the documented `--sbt-sys-size-viewport-*` bridge and legacy `:root`-level overrides work. Compatibility notes: the compact pair (`--prototype-inspector-viewport-compact-width/height`) keeps its phone semantics and remains the project-global default; the medium (`768px/1024px`) and wide (`1280px/800px`) pairs serve tablet and desktop form factors; the inspector sets `--prototype-inspector-active-viewport-width/height` inline per prototype so stylesheet layout caps follow the active prototype without redefining `compact`. Cards of prototypes that declare a viewport show a formFactor badge (for example `desktop · 1280x800`); legacy prototypes show none and keep their exact pre-viewport behavior.

### UI Flow Canvas

The UI Flow tab is a camera canvas, not a scrolling page: route frames, flow-only nodes and edges sit in one world layer moved by a single CSS transform, and the zoom group, layout group and dialogs stay fixed on screen. World coordinates are layout coordinates, so negative positions render in place and moving a frame past the content edge never shifts the other frames.

Gestures:

- Trackpad pinch, or Ctrl/Cmd/Alt + wheel, zooms around the pointer between 5% and 400%. In Safari the native pinch gesture does the same. Pinching over the zoom or layout controls still zooms the canvas, never the Storybook page.
- Two-finger scroll or a plain mouse wheel pans the canvas; on Windows and Linux, Shift + wheel pans horizontally. Wheel input over a scrollable side panel or menu keeps its normal scrolling.
- Space + drag, or a middle-button drag, pans from anywhere on the canvas. Cmd no longer pans: Cmd + drag on empty canvas leaves the camera where it is.
- Dragging a route frame or flow-only node moves it once the pointer travels 3 CSS pixels; a shorter press is a click that selects it and leaves the layout untouched. Press Escape before releasing to put the frames back.
- Hovering a frame emphasizes its connected edges and reveals the route id and `flowGroup` (or `navigationId`) next to its title.

Keyboard shortcuts (Cmd on macOS, Ctrl elsewhere):

| Keys | Action |
| --- | --- |
| Shift+1 | Fit all frames |
| Shift+0 or Cmd/Ctrl+0 | Zoom to 100% |
| `=` / `+` / keypad plus, or Cmd/Ctrl+`=` | Zoom in one step (5%, 10%, 25%, 50%, 100%, 200%, 400%) |
| `-` / keypad minus, or Cmd/Ctrl+`-` | Zoom out one step |
| Space (hold) | Pan mode while held |
| Escape | Close the zoom menu, the Reset dialog or the Auto Layout dialog; otherwise cancel an active drag, then an active marquee, then end interact mode, then clear the selection |
| Double-click a route frame, or Enter with one route frame selected | Interact with that frame (Escape leaves; Shift, Cmd/Ctrl and auto-repeated Enter do nothing) |
| Shift+2 | Zoom to the selection (at most 100%) |
| N / Shift+N | Select and fit the next / previous frame (route order; step order in a journey view), wrapping |
| Arrow keys / Shift+arrow keys | Move the selection 20 / 100 world pixels |
| Cmd/Ctrl+Z | Undo the last layout action |
| Shift+Cmd/Ctrl+Z, or Ctrl+Y on Windows and Linux | Redo |
| Cmd/Ctrl+A | Select every displayed frame |
| `[` / `]` | Previous / next journey, wrapping at the ends (only while the journey list is shown; with a modifier the keys stay with the browser and Storybook) |

The canvas consumes only the keys it handles, so Storybook never sees them. Unmodified 1, 2, 3, M and C, and every combination with Alt, stay reserved for Storybook and the browser: pressing 1 still focuses the Storybook sidebar. Typing in an input, textarea, select or contenteditable element is never intercepted. When a canvas control has keyboard focus (reached with Tab), Space, Enter and the arrow keys keep their native behaviour, so Space on a Tab-focused Zoom in zooms one step instead of starting pan mode; shortcuts that do not conflict with a control, such as Shift+1, keep working. While the zoom menu, the Reset dialog or the Auto Layout dialog is open, the canvas handles only Escape. Clicking a control with the mouse does not move focus to it, so Space pans right after a click. The editing keys are consumed only when they have something to act on: without a selection the arrow keys, Escape and Shift+2 reach Storybook unchanged, undo and redo pass through when there is nothing to undo or redo, and during a drag or a marquee undo, redo, Cmd/Ctrl+A and N are ignored. The percentage button opens a zoom menu with Zoom to fit, 50%, 100% and 200%, the Minimap and Sections toggles, and a list of the gestures and shortcuts.

Editing: the canvas arranges frames like a design tool. Frames and groups themselves come from the flow code, so the canvas never adds, removes or renames them.

- Selecting: click a frame or its name to select it, Shift+click to add or remove it, click blank canvas or press Escape to clear, and Cmd/Ctrl+A to select every displayed frame. The selection lives in memory only (it is neither stored nor exported) and is outlined 2 screen pixels outside each selected frame at every zoom; selected frames are preferred for live iframes.
- Marquee: drag on blank canvas to select every frame whose visible area the rectangle touches, with Shift to add to the selection; Escape during the drag restores the previous selection.
- Moving: dragging a selected frame moves the whole selection by the same offset (Auto Layout lane names follow their frames), and Shift keeps the axis with the larger movement; dragging an unselected frame selects it alone. The arrow keys move the selection 20 world pixels and Shift+arrow 100, deliberately coarser than Figma's 1 and 10 because prototype layouts sit on a 20-pixel grid. Repeated presses build one move, saved 500 ms after the last arrow key is released, or right before another layout action, an undo or redo, a selection change or the window losing focus.
- Alignment guides: while dragging, the left, centre and right edges and the top, middle and bottom of the dragged selection snap to those of the visible frames within 6 screen pixels (kept between 2 and 20 world pixels), and a guide line in `--pi-sys-color-annotation-touch-target` shows the match. Hold Ctrl while dragging to place frames freely, as in Figma.
- Undo and redo: Cmd/Ctrl+Z undoes the last layout action (a drag, an arrow-key move, Reset Layout, Import Layout, or Auto Layout together with its lane names), and Shift+Cmd/Ctrl+Z redoes it; Windows and Linux also accept Ctrl+Y, macOS does not. Up to 100 steps are kept while the UI Flow stays open; the camera and the selection are not part of the history, and each undo or redo saves the layout once.
- Minimap: a 176 × 120 panel at the bottom-left of the canvas (right of the journey list when it is shown) shows every frame and the visible area; click it to centre the camera on that point at the same zoom, or drag the visible-area rectangle to pan. It shows by default for flows of 8 or more frames (routes and flow-only nodes together); the zoom menu's Minimap toggle overrides that, stored per browser in localStorage under `prototype-inspector:flow-minimap`. The minimap is not a Figma feature; it follows React Flow and tldraw.
- Sections: every `flowGroup` used by at least two routes gets a section behind its frames, made of each member's frame with up to 32 world pixels of padding (less where a frame of another group is closer, none where frames overlap), filled with `--pi-sys-color-surface-raised` and named above its top-left member unless Auto Layout shows a lane name for the same group. Flow-only nodes join the section of their `flowGroup` but never start one. Sections follow drags; the zoom menu's Sections toggle hides them, stored under `prototype-inspector:flow-sections`.
- Finding frames: Shift+2 fits the selection and N / Shift+N select and fit the next / previous route in flow order, wrapping (with no route selected, N picks the first and Shift+N the last), never past 100%. These camera moves end the opening fit tracking, so screens measured later do not refit the whole flow.
- Journey views: only selecting and finding frames remain. Selection, the marquee, Cmd/Ctrl+A, the minimap and Shift+2 act on step occurrences (selecting one occurrence of a repeated screen leaves the other unselected), and N / Shift+N move by step index and wrap. Group drags, arrow-key moves, snapping, undo, redo and sections are off, and their keys reach Storybook. Opening a journey, switching journeys and returning to 全部 clear the selection but keep the undo history.

Comment screenshots keep sections but leave out selection outlines, the marquee, guides and the minimap.

Interact mode: double-click a route frame, or select one route frame and press Enter, to operate it in place. The frame stays live whatever the zoom (it holds the level of detail's pinned slot), reloads its route with `prototypeFlowInteractive=true`, takes focus, and shows a green outline with a 互動中 · Esc 結束 chip (plus the current route's title when the prototype navigates in-frame). A frame narrower than 300 screen pixels or partly off screen is fitted first, and entering always ends the opening fit tracking. Only one frame interacts at a time; flow-only nodes, the Static Flow story and armed comment capture never enter it.

- Inside the frame, clicks, typing and plain scrolling reach the prototype; every key except Escape belongs to it, so canvas shortcuts wait until focus is back on the canvas. Pinch or Cmd/Ctrl/Alt + wheel over the frame still zooms the canvas, scrolling past the frame's edges does not move Storybook back a page, and outside the frame the canvas pans and zooms as usual. An Escape that cancels IME composition does not leave.
- The frame keeps its box while interacting: content taller than it (for example after navigating to a longer route) scrolls inside, and its measured size is not saved until it has reloaded its own route.
- Interact mode ends on Escape, a press on blank canvas or on another frame, a double-click on another frame, selecting another journey list entry (including 全部), or leaving UI Flow. Space or middle-button pans, the zoom and layout groups, the zoom menu and the minimap leave it running. Leaving moves focus from the frame to the canvas, and a frame that is still live reloads its own route, so no scroll position or prototype state carries over; snapshots resume after that reload.
- In a journey view only the double-clicked step instance interacts; switching journeys ends interact mode first.
- Prototypes need to support `prototypeFlowInteractive` (see `references/ui-flow-contract.md`) to navigate inside the frame; others still scroll and take clicks, and a prototype that pins `prototypeRoute` stays on its route.

Camera memory: the UI Flow opens fitted to all frames, and Fit canvas stays pressed while the fit keeps tracking resizes and measured preview sizes; the first pan, zoom or frame move ends tracking. The camera of the complete flow is stored per prototype in sessionStorage under `prototype-inspector:flow-camera:<prototypeId>` whenever it comes to rest, and is restored when the UI Flow remounts in the same browser tab (for example after visiting Components). A missing or malformed value falls back to the fit. The camera is never written into the flow layout payload.

Journeys: when a flow declares `flow.journeys` or has branch nodes, a journey list sits in a column at the left edge of the tab (240 pixels wide, 40 collapsed), and the canvas, its controls and fitting start at the list's right edge. It lists 全部 for the full canvas, the declared journeys with their step counts, and an 自動分支 section with the derived branch journeys grouped by branch node (see `references/ui-flow-contract.md`); the selected entry lists its steps and the labels between them. A plain wheel over the list scrolls it; Ctrl/Cmd/Alt + wheel still zooms the canvas. Selecting an entry, or pressing `[` / `]`, shows a simplified view of that journey: one frame per step occurrence in a single row (a new row after 8 steps), with every transition between consecutive steps drawn whatever its flowLine; a step pair without a transition is a dotted line, and a derived journey that returns to an earlier step ends with a ↩ marker. The selection is stored per prototype in sessionStorage under `prototype-inspector:flow-journey:<prototypeId>`. The simplified view is read-only: frames cannot be dragged, Reset Layout and Import Layout are disabled (Export Layout still exports the full layout), and a notice reads 簡化檢視：位置不會儲存. It opens fitted, Fit canvas and Shift+1 fit the journey, and its camera is not stored; returning to 全部 restores the full canvas camera.

Saving happens on release: a frame drag updates only the moved frame and its connected edges until the pointer is released, then commits the rounded position as one layout action. Layout changes reach localStorage once per committed action (releasing frames that moved, saving an arrow-key move, confirming Reset Layout, a successful import, applying Auto Layout, an undo or a redo); opening the canvas, panning, zooming and mid-drag movement write nothing, so the `StaticFlow` story picks up a moved frame or node after the drag is released, not during it.

Auto Layout: the first button of the layout group rearranges the complete flow by feature, one lane per feature from the top, each read left to right. Lanes come from the first source the flow has: its declared journeys, its `flowGroup` values, the journeys derived from its branch points, else one lane of every screen; screens in no lane form a last lane, Other screens. Only key and reference transitions that are not returns or global navigation order a lane; a branch opens sub-rows below, and screens with no line between them sit side by side. A screen used by several features is placed once, in the first lane that lists it (open its journey to see a feature end to end). The result is saved like a drag, so it survives a reload, the Static Flow uses it and frames stay draggable; when a layout is already saved, a dialog asks first, and for 8 seconds after applying the layout group offers Undo, a shortcut for Cmd/Ctrl+Z that undoes the positions and the lane names together (an arrow-key move, an undo or a redo ends the offer). Screens measured after applying (on a first open, before every route has been measured) re-arrange the lanes once more, until the next layout action. When there is more than one lane, each lane's name is shown left of its first frame, follows that frame, and is stored per prototype in localStorage under `prototype-inspector:flow-lanes:<prototypeId>`; Reset Layout removes the names and Export / Import Layout carry them as `lanes`. While names are shown, fitting keeps 240 screen pixels at the left for them. Auto Layout is disabled in journey views. Comments on frames and lines move with their frames, but a comment on blank canvas keeps its canvas point; declaring journeys gives the clearest lanes.

Labels: frame titles, formFactor badges and edge labels are drawn in a screen-space layer, so they keep a readable size at every zoom level. A frame narrower than 48 screen pixels hides its label until hovered, and an edge label stays hidden until hovered when both of its frames are narrower than 150 screen pixels. In a journey view the 150-pixel rule does not apply: an edge label is truncated to the gap between its two frames (hover the label or its line for the full text) and hidden only while that gap is narrower than 24 screen pixels.

Level of detail: a frame loads its route only when it is large enough to read. Each time the camera comes to rest, every route frame takes one of four tiers:

- Culled: outside the canvas plus half a canvas on each side; only its box is positioned.
- Placeholder: narrower than 40 screen pixels; a flat surface.
- Snapshot: a cached image of the route UI, or a skeleton with the route title and id until the first snapshot exists.
- Live: the route's real iframe. A frame becomes live at 80% zoom or more with at least 40% of it on screen, or after the pointer rests on it for 200 ms at 40% zoom or more, and stays live down to 64% zoom while any of it is visible.

At most 6 frames are live at once, plus one frame another canvas feature pins live and the snapshot renderer, so the page never holds more than 8 route iframes. When more frames qualify, the frames showing the largest area on screen win, then frames that are already live, then those nearest the center. Only one iframe loads at a time, and a loading frame keeps its snapshot or skeleton on top until its story has rendered, so a frame never flashes blank when it becomes live. Route iframes are inert (`inert`, `tabindex="-1"`, `aria-hidden="true"`), so Tab never moves focus into a route document. Each route's measured preview size is cached with its snapshot, so frames keep their size in every tier.

Snapshots: one hidden renderer iframe, outside the comment canvas, loads the route preview URL and switches routes in place (Storybook's `FORCE_REMOUNT`); the Inspector draws its DOM into a WebP image. Captures run one at a time while the browser is idle, visible frames first, and pause while the canvas is panned, zoomed or dragged.

Snapshot cache: snapshots are kept per browser in the IndexedDB database `prototype-inspector-snapshots` (object store `tiles`, at most 300 records and 60 MB, least recently used first). Reopening the UI Flow shows the cached snapshots at their cached sizes at once, then recaptures each route once per page session and replaces only the snapshots whose markup changed. To clear the cache, delete the `prototype-inspector-snapshots` database in the browser's developer tools (Application > IndexedDB in Chrome) or clear the site data of the Storybook origin. When IndexedDB is unavailable, snapshots are kept in memory for the page session.

Code updates: in Storybook dev mode, every Vite hot update marks the open prototype's snapshots as out of date (their frame labels show a ↻ badge) and recaptures them, visible frames first, once the renderer has applied the same update; live frames refresh their own route's snapshot.

Known limitations:

- Storybooks served from the same origin (for example two projects that both run on `localhost:6006`) share the snapshot database: a frame can briefly show the other project's snapshot for the same story, prototype and route ids until its recapture replaces it.
- Snapshots are for finding your way around the flow, not for pixel review; zoom in until a frame is live to review the real route.
- Opening the UI Flow from the Static Flow story (`figmaExport.flowStoryId`) makes no snapshots: frames that are not live show skeletons.
- A story's `play` function runs every time the renderer or a live frame loads or remounts the story, so open the UI Flow from a story without a `play` function.
- The renderer relies on Storybook's `FORCE_REMOUNT` event and `storyRenderPhaseChanged` messages (verified with Storybook 10.4.1 and 11.1.0); when a route switch does not render in time, it reloads its iframe instead.

figma-export addon: when the addon's export workspace is open (`globals=figmaExport:on`, as in the tab Open Static Flow opens), the UI Flow canvas keeps its full size and the dock floats above it (the canvas pans, so anything under the dock can be moved into view); the zoom and layout groups move to the left edge of the canvas (right of the journey list when it is shown) so the addon's comments toggle and dock never cover them, and while the dock is expanded the layout group wraps within the width the dock leaves (side dock) or sits above it (bottom dock, below 720 pixels). The minimap moves to the top-left corner below the zoom group, clear of the layout group, and the zoom menu opens left-aligned and scrolls when the height runs out.

Comments on the UI Flow canvas: with figma-export addon 0.14.0 or later, the addon listed before the inspector preset in `.storybook/main.*` `addons` (`install_prototype_inspector.mjs` places it that way and reorders an inverted list), and the project calling `configureFigmaExportReview` in `.storybook/preview.*`, reviewers can comment on the canvas while Figma export is on:

- Where: on a route frame's page (the area below its name), on a flow-only node, on a key transition line, or on blank canvas between frames. The comment sticks to that frame, node, position along the line, or canvas point.
- Pins follow: panning, zooming and dragging frames move the pins in the same animation frame, and a pin on blank canvas keeps its canvas position.
- Zoomed out: frames that are not live show cached snapshots. A comment on such a frame still sticks to its route; screenshots of line and canvas comments draw the pages of live frames only, and the other frames appear as their snapshots or skeletons.
- Separate from Story comments: UI Flow comments are recorded in the `ui-flow` view; the comments panel lists the current view's comments (the **Comment views** switch shows the others), and reports filter by view. **Show location** on a comment whose pin is off screen moves the camera to its frame, line or point.
- Journey views: only the first instance of a repeated route or node, and the first occurrence of a transition, carries a comment anchor; a comment on blank canvas gets no canvas point there, and existing canvas-point comments hide their pins in that view. Right after a switch, the screenshot of a line or canvas comment can show frames that are still loading as blank.
- Interact mode: armed comment capture takes presses on an interacting frame too, so the pin lands on that frame's route. A comment placed after the frame navigated in-frame (for example from intake to review) still sticks to the frame's own route, while its screenshot shows the page the frame displays.
- Figma export: UI Flow does not export a Figma payload. The export panel says **Open Static Flow to export this flow.** and links the Static Flow story when the prototype declares `figmaExport.flowStoryId`. Docs, Components and Data modes offer neither comments nor export.

The canvas talks to the addon only through DOM attributes (`data-sbfx-view`, `data-sbfx-anchor`, `data-sbfx-canvas`, `data-sbfx-export`, `data-sbfx-comments`) and DOM events (`sbfx:anchors-moved`, `sbfx:reveal-anchor`); the Inspector imports nothing from the addon, so without it the canvas behaves exactly as before.
