# Implementation Map

Read this when creating `STORYBOOK_IMPLEMENTATION_MAP.md` and when an entry type below changes. `next_component.mjs` and `audit_storybook_gates.mjs` find a component by its name in a table row or a level-three heading, so use the name from the component queue.

Before editing code, create or update the implementation map: `design-system/STORYBOOK_IMPLEMENTATION_MAP.md` when the design-system package lives in the product repo, otherwise `docs/design-system/storybook-implementation.md` in the product repo.

| Design-system item | Source file | Product target | Decision | Status |
|---|---|---|---|---|
| token layer or component | extracted doc/token path | target token/component/story path | reuse, extend, create, defer | planned, done, blocked |

Also record:

- selected app/workspace root; framework, meta-framework, rendering mode, language, package manager, and styling conventions
- Storybook renderer, builder, version or catalog alternative; source/story extensions and framework-native authoring convention
- decision source and evidence, unresolved ambiguity, user approval when asked, and whether migration is `none` or explicitly approved
- Storybook template decision, target root, project name, token prefix, package name, Figma URL, and installer command when template bootstrap is used or declined
- target layout roots for co-located components, foundation docs, and pages
- Figma export addon status and options
- bundled addon tarball path and installed addon version in the product repo
- generated `.storybook/figma-export.config.ts` path and inferred project-specific values
- Figma import plugin version, chosen distribution channel (skill-folder manifest or committed repo copy) with its manifest path, machine setup status, and Figma Desktop loading instructions
- Figma export readiness decisions: root `data-component` / `data-variant` naming, `componentClassPrefixes`, `absoluteFidelityComponents`, embedded SVG mappings, export payload validation results, and any accepted validator warnings
- source trace path and per-component source IDs
- component dependency plan path, recommended order, and current dependency decisions
- per-component state coverage list (`evidenced` / `inferred` / `out-of-scope`) and the user confirmation that approved it
- per-component design parity report path (`reports/design-pixel-align/<component>/`), its open/adjudicated `strict` drift count, the capture's font environment status, and the fidelity mode captured when the toolbar exists
- fidelity toolbar decision when the package records accessibility remaps: installed, declined, or not applicable
- component documentation provenance: extracted, brief-derived, implementation-derived, or needs-review
- original Figma nodes, local images, frontend folders, and rendered routes used for implementation
- token import strategy
- components reused from the product repo
- current batch, when using a queue
- open questions and blocked specs
- capability status for core Storybook, bundled exporter, importer payload path, and template-only Prototype Inspector/Static Flow helpers

## Design Parity Table

Keep parity results under a `## Design Parity` heading with these columns:

| Component | Report | Open strict | Font environment | Fidelity mode | Blocked reason |
|---|---|---|---|---|---|
| component name | `reports/design-pixel-align/<component>/` | number of open strict findings | aligned or mismatched | accessible, authored, or `-` | why no report could be produced, otherwise `-` |

`Report` may name a folder, its `index.html`, or its `findings.json`, relative to the product root or the package root. Fill `Blocked reason` only when the source is unavailable or capture is blocked; the gate audit then accepts the missing report. An unread or postponed report is not a blocked reason.
