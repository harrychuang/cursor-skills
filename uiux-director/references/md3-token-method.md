# Material Design 3 Token Method

The product's design tokens follow Google Material Design 3 (M3): three tiers, M3 role names, and color palettes generated from key colors. Decisions are recorded in `DESIGN_DIRECTION.md` › Material Design 3 Token Plan, created from [../assets/DESIGN_DIRECTION.template.md](../assets/DESIGN_DIRECTION.template.md).

## Method, Not Look

Take from M3: the tier structure, the role vocabulary, palettes derived from key colors, the typescale roles, the shape scale, state layers, and the density scale.

Do not inherit by default:

- The M3 baseline scheme, whose primary is `#6750A4`. An unchosen violet palette is one of the most recognizable generic AI-look tells (`anti-ai-style`).
- Roboto as the typeface.
- Material component visuals and Google sample layouts.

A baseline value is used only when evidence supports it (the product already uses it, the brand guide specifies it) or the PM explicitly chooses it. Record the source next to the value.

## Three Tiers

| Tier | Holds | Aliases | Code name | Figma name | Example |
| --- | --- | --- | --- | --- | --- |
| ref | Raw values: palette tones, spacing steps, radii, type primitives, opacities | Nothing | `--md-ref-*` | `ref/…` | `--md-ref-palette-primary-40: #2f4f8a;` |
| sys | Shared roles used across the product | ref | `--md-sys-*` | `sys/…` | `--md-sys-color-primary: var(--md-ref-palette-primary-40);` |
| comp | Slots of one component or region | sys | `--md-comp-*` | `comp/…` | `--md-comp-primary-button-container-color: var(--md-sys-color-primary);` |

- The code names follow `design-system-extractor/references/token-architecture.md`; the Figma names follow `figma-m3-variables`.
- Key-color palettes use `--md-ref-palette-{key}-{tone}`, matching M3's own `md.ref.palette.primary40`. Other colors use `--md-ref-color-{hue}-{tone}`. When the target already follows a convention (for example the extractor's hue-only reference names), use the target's convention.
- M3 system token names convert to CSS by replacing dots with hyphens: `md.sys.color.primary` → `--md-sys-color-primary`, `md.sys.typescale.body-large.size` → `--md-sys-typescale-body-large-size`, `md.sys.shape.corner.medium` → `--md-sys-shape-corner-medium`, `md.sys.state.hover.state-layer-opacity` → `--md-sys-state-hover-state-layer-opacity`.
- Reference names describe the value or scale step, never a component or a screen.

## Color

How to choose colors and check them for contrast, color vision, dark theme, and charts: [color-system.md](color-system.md). Every number comes from [../scripts/color-check.mjs](../scripts/color-check.mjs).

1. **Key colors.** Take the primary key color from evidence: the brand guide, the logo, the existing product. Without evidence, derive it from a stated audience or domain reason and offer it as a candidate for the PM to choose. Secondary, tertiary, neutral, and neutral-variant are derived from the primary unless evidence gives them.
2. **Tonal palettes.** Generate tones 0–100 for each key color with `scripts/color-check.mjs palette` (an approximation with exact tones; see color-system.md), Material Theme Builder (keep the export), `@material/material-color-utilities` (record the version), or a designer-supplied palette. Record the tool in Palette source. Do not hand-pick tones by eye and call the result a palette.
3. **System roles.** Map roles to tones with the mapping the palette tool produces, for light and, when the product needs it, dark. Change a mapping by hand only for an accessibility remap, or for a key color used directly as the action color (color-system.md › Choosing The Key Color, step 3), and record the reason.
4. **Contrast.** Measure every `on-*` pair against its background with the script, never by eye: at least 4.5:1 for body text and 3:1 for large text and UI component boundaries (WCAG 2.x AA; color-system.md › Contrast Minimums).
5. **Accent restraint.** `primary` is reserved for the role written in the direction, usually the one main action per region. Everything else starts neutral.
6. **Extension roles.** A domain meaning M3 does not cover gets its own named role with `on-` and `-container` variants as needed: `--md-sys-color-sale`, `--md-sys-color-in-stock`, `--md-sys-color-success`, `--md-sys-color-warning`. Never reuse `error` or `primary` for a domain meaning. In Taiwan shopping apps red marks a sale price, where it means a deal and not a problem, which is exactly why `error` must not stand in for "on sale". When an extension role ends up close in value to another role (a red `sale` next to `error`), keep both named roles and make sure neither relies on color alone: a sale carries the word 特價 and the struck-out original price, errors carry text.

M3 system color roles, for reference:

| Group | Roles |
| --- | --- |
| Accent | `primary`, `on-primary`, `primary-container`, `on-primary-container`; the same four for `secondary` and `tertiary` |
| Error | `error`, `on-error`, `error-container`, `on-error-container` |
| Surface | `surface`, `on-surface`, `on-surface-variant`, `surface-dim`, `surface-bright`, `surface-container-lowest`, `surface-container-low`, `surface-container`, `surface-container-high`, `surface-container-highest` |
| Outline | `outline` (borders), `outline-variant` (dividers, subtle borders) |
| Inverse | `inverse-surface`, `inverse-on-surface`, `inverse-primary` |
| Utility | `scrim`, `shadow` |

## Type

- M3 has two typeface roles, `brand` (display, headline, title-large) and `plain` (the rest). Choose each family from evidence. When the product shows Chinese text, name the CJK face and its Latin pairing. Roboto needs a recorded reason. Which faces, how they reach the device, and the stacks are the typeface plan ([typeface-plan.md](typeface-plan.md)).
- Use only the typescale roles the product needs. M3 baseline sizes (size / line height in px):

| Role family | large | medium | small | Typical use |
| --- | --- | --- | --- | --- |
| display | 57 / 64 | 45 / 52 | 36 / 44 | Rare: one large number or hero statement |
| headline | 32 / 40 | 28 / 36 | 24 / 32 | Page-level headings |
| title | 22 / 28 | 16 / 24 | 14 / 20 | Screen titles, section and card titles |
| body | 16 / 24 | 14 / 20 | 12 / 16 | Running text and data |
| label | 14 / 20 | 12 / 16 | 11 / 16 | Buttons, tabs, chips, captions |

- Adjust for the audience with a recorded reason. An off-scale step is named after the step below it with `-plus`, for example `body-large-plus` at 18 / 30 for older readers (a line height of 1.6 or more, because their text often wraps). Check line height with real Chinese copy before confirming it.
- **The baseline sizes are a starting ladder, not the product's voice.** Kept unchanged, they make every product read like a Material sample. Record the **type character** in the Token Plan: the size relation between the lead text and the body text on the core-task screen (for example "the month's figure is three times the body size"), with its audience or task reason. Then set the sizes of the roles in use to produce it; the role names and the tiers do not change. Craft rules for contrast and Chinese text: [visual-craft.md](visual-craft.md) › Type Contrast And Chinese Typography.

## Shape

| Step | Value (px) |
| --- | --- |
| `corner-none` | 0 |
| `corner-extra-small` | 4 |
| `corner-small` | 8 |
| `corner-medium` | 12 |
| `corner-large` | 16 |
| `corner-large-increased` | 20 |
| `corner-extra-large` | 28 |
| `corner-extra-large-increased` | 32 |
| `corner-extra-extra-large` | 48 |
| `corner-full` | pill |

Assign steps by component size and role (inputs and chips small, cards medium, sheets extra-large at the top edge). One large radius on everything is a generic default, not a decision.

The scale is a starting ladder too. Record the **shape character** in the Token Plan: sharp, soft, or round, which kind of component takes which step, and the reason ([visual-craft.md](visual-craft.md) › Shape And Surface Character). A product may use only two or three of these steps, or set a step to a different value with a recorded reason; the step names do not change.

## Surface And Elevation

- Separate page regions and sections with surface-container tones (`surface-container-lowest` through `surface-container-highest`) or with space and dividers, one method per level, as recorded in Surface And Elevation.
- Elevation levels 1–5 (1, 3, 6, 8, 12 dp) are for layers above the page: menus, sheets, dialogs, and the snackbar. Cards on the page do not need shadows to be cards.

## State Layers

Interaction feedback is an overlay of the content color at a fixed opacity, not a new color:

| State | Opacity |
| --- | --- |
| hover | 8% |
| focus | 10% |
| pressed | 10% |
| dragged | 16% |
| disabled content | 38% |
| disabled container | 12% by default; M3 varies it by component |

Hover applies only on pointer devices; touch uses pressed feedback.

## Density And Layout

- **M3 density scale.** `0` is the default; `-1`, `-2`, and `-3` each make a component 4dp shorter. Use negative density for data-dense screens on pointer devices. On touch devices keep touch targets at least 48 × 48dp even when the visible component is shorter.
- **Spacing ladder.** M3 does not publish spacing tokens. Use the ladder shared with `figma-m3-variables`: `3xs` 2, `2xs` 4, `xs` 8, `sm` 12, `md` 16, `lg` 20, `xl` 24, `2xl` 32, `3xl` 40, `4xl` 48, `5xl` 64 (px), with the roles `inset-horizontal`, `inset-vertical`, `inset`, `gap-inline`, and `gap-stack`: for example `--md-sys-spacing-gap-stack-xs`.
- **Window size classes and margins.** Compact (narrower than 600px) uses 16px margins; medium (600–839px), expanded (840–1199px), large (1200–1599px), and extra-large (1600px and wider) use 24px margins and 24px between panes, unless the direction records a reason to differ.

Starting points per density level, adjusted with audience reasons in the Density Profile:

| Density level | M3 density scale | Gap between related elements | Gap between sections | Body text role |
| --- | --- | --- | --- | --- |
| compact | `-1` to `-2` (`-3` only for desktop data tables) | `2xs`–`xs` (4–8px) | `md` (16px) | `body-medium` |
| regular | `0` | `xs`–`sm` (8–12px) | `xl`–`2xl` (24–32px) | `body-medium` or `body-large` |
| spacious | `0` | `sm`–`md` (12–16px) | `2xl`–`3xl` (32–40px) | `body-large` or a `body-large-plus` step |

## Motion

Durations and easing curves are tokens like any other value. Which ones a product uses, and for what, is its motion character: [motion-design.md](motion-design.md).

Duration tokens, `--md-sys-motion-duration-{step}` (ms):

| Family | 1 | 2 | 3 | 4 | Typical use |
| --- | --- | --- | --- | --- | --- |
| `short` | 50 | 100 | 150 | 200 | A control changing state: press, hover, toggle, selection |
| `medium` | 250 | 300 | 350 | 400 | Part of the screen: a menu, a sheet, an expanding row |
| `long` | 450 | 500 | 550 | 600 | The whole screen (`long1`, `long2`); a signature moment (`long3`, `long4`) |
| `extra-long` | 700 | 800 | 900 | 1000 | Rare: determinate progress, one acknowledged moment |

Easing tokens, `--md-sys-motion-easing-{name}`:

| Name | `cubic-bezier` | Use for |
| --- | --- | --- |
| `standard` | 0.2, 0, 0, 1 | Something that stays on screen and moves or changes size |
| `standard-decelerate` | 0, 0, 0, 1 | Entering |
| `standard-accelerate` | 0.3, 0, 1, 1 | Leaving |
| `emphasized` | 0.2, 0, 0, 1 | As `standard`, in a direction that uses the emphasized family |
| `emphasized-decelerate` | 0.05, 0.7, 0.1, 1 | Entering, with a longer settle |
| `emphasized-accelerate` | 0.3, 0, 0.8, 0.15 | Leaving, quickly |
| `linear` | 0, 0, 1, 1 | Progress, continuous rotation, opacity-only fades |

- The values are those of Google's `material-web` token file (`_md-sys-motion.scss`). There, `emphasized` and `standard` share one curve, because M3's emphasized curve is a two-part path that a single `cubic-bezier` cannot express; the two families differ in their decelerate and accelerate variants. The file also carries `legacy` curves from Material 2; use them only when the product already does.
- A direction uses one easing family and a few duration steps, usually three: one each for a small, a medium, and a large change. Record them in the Token Plan's motion token table.
- Component slots alias them, with entering and leaving kept apart: `--md-comp-sheet-enter-duration: var(--md-sys-motion-duration-medium2);` and `--md-comp-sheet-exit-duration: var(--md-sys-motion-duration-short4);`.
- Springs (overshoot) are used only where the platform or the project's existing animation library provides them, and are recorded in the motion table with that platform's own parameters. This file gives no spring values.
- An existing motion system that is not M3 is mapped like any other (Existing Token Systems below): `medium2` → `--duration-normal`, and UI code keeps using the existing names.
- Animate only the changes recorded in the direction's motion table, and honor the platform's reduce-motion setting.

## Existing Token Systems

Discover the target's tokens first (the `design-system-governance` discovery phase).

- **Target already uses `--md-*` tokens:** use them and extend within them.
- **Target uses another system:** fill Existing Token Mapping in `DESIGN_DIRECTION.md` with MD3 role → existing token, for example `primary` → `--brand-blue-500` and `on-surface` → `--text-primary`. Use MD3 role names in documents and conversation; UI code keeps using the existing tokens. A role with no match is written as "no match" and listed as an open question; an addition is proposed through the `design-system-governance` Token Gate in the target's naming. Do not create a parallel `--md-sys-*` layer and do not migrate the existing system.

## No Token System: Starter Set Through The Token Gate

When `build` needs tokens and the target has none:

1. List the smallest starter set the current work needs, with values from `DESIGN_DIRECTION.md`: the system color roles in use (including extension roles), the typescale roles in use, the shape steps in use, the spacing ladder steps in use, the size roles in use (Using Tokens In UI), the state-layer opacities, the motion duration and easing tokens in use, and the reference palette tones they alias.
2. Propose a file location that follows the target's conventions, and present the list through the `design-system-governance` Token Gate. Write nothing until the PM or the owner approves.
3. After approval, write the ref and sys tiers, and comp tokens only for the components being built. Record the approval in `DECISION_LOG.md`.
4. When the proposal is declined, record it and follow the `design-system-governance` declined path. Do not fall back to literal values silently.

## Using Tokens In UI

UI code references `--md-comp-*` for component slots and `--md-sys-*` for page-level styling. It never references `--md-ref-*` and never writes literal colors, spacing, radii, type values, durations, or easing curves. Structural values (`0`, `0s`, `100%`, layout fractions), font weights, sizes relative to a token (`em`, such as a unit at `0.6em` beside a lead figure), and `calc()` over tokens do not need tokens.

**Sizes are tokens too.** A line or outline width other than a hairline, an indicator's thickness, a fixed control or region height, an icon size, and the maximum content width recorded in the Density Profile each get a size token, in the tiers like any other value, or under the target's own names. Layout margins are spacing roles.

```css
--md-ref-size-3: 3px;
--md-sys-size-indicator-thickness: var(--md-ref-size-3);
--md-comp-tab-active-indicator-height: var(--md-sys-size-indicator-thickness);
```

Two sizes are written as literal values:

- **A 1px hairline** for a divider or a control's outline. It is the thinnest line the screen draws, not a design value.
- **A breakpoint in a media query,** where a custom property cannot be used. It equals a window size class boundary recorded in the direction (Density And Layout).

A dimension that one element uses once, such as an illustration's width, may stay literal.

```css
/* Good */
.buy-button {
  background: var(--md-comp-primary-button-container-color);
  border-radius: var(--md-sys-shape-corner-full);
  transition: background-color var(--md-sys-motion-duration-short2) var(--md-sys-motion-easing-standard);
}

/* Findings: a literal color, a reference token used in UI, and a transition with no named property, a literal duration, and a literal curve */
.buy-button {
  background: #2f4f8a;
  color: var(--md-ref-palette-primary-100);
  transition: all 0.3s ease;
}
```

## Changing Tokens While Building

`build`, `fix`, and the implementation step of `feature-change` meet four kinds of token change. What each needs depends on how far it reaches.

| The work needs | Reaches | Do |
| --- | --- | --- |
| A component token that aliases an existing system token, for the component or region being built | That component | Add it without asking, in the project's token file and naming. A project whose token system has two tiers gets no component tier: use the system token directly |
| A value no system or reference token provides: a new role, step, or size | Every later screen | Propose the smallest addition through the `design-system-governance` Token Gate, with an existing alternative and its trade-off, and wait. State every value the addition needs (a type step: its size and its line height) and the side effects you can foresee; a yes covers what the question stated. After approval, write it and record it in the Token Plan; when the plan has no section for it, add the section with the new entry and an Open Question to record the rest |
| Another value for a system or reference token that already exists | Every screen that uses it | When the Token Plan records the value, this is a direction change (SKILL.md › Authority): count where the token is used, say the count, ask, and log the answer before changing it |
| Something about one screen or component (「這頁的字大一點」) | That screen | Change that screen's role assignment (`body-large` in place of `body-medium`) or its component token. Never change a shared token to make one screen look right. When the words could mean one screen or the whole product, the screen that was named is the scope. When no existing role fits without matching another element (the next step up is the title's size), it is the second row |

A token added or changed is checked like any other: an `on-*` pair is measured again with `color-check.mjs check`, a meaning or accent color placed on a surface it has not sat on before is measured with `contrast` (`check` reads only `on-*` pairs), and a size keeps touch targets at 48 × 48dp.

## Figma

When the design is maintained in Figma and `figma-m3-variables` is available, hand it the Token Plan: Workflow B creates a new token system, Workflow F tokenizes an existing design. Its names (`ref/palette/primary/40`, `sys/color/primary`) map one-to-one to the code names above. Without it, give the designer the Token Plan table.

## Review Checks

`review` reports each of these as a finding:

- Literal color, spacing, radius, or type values in UI code, and literal durations or easing curves in transitions and animations.
- `--md-ref-*` referenced outside the token definition files.
- Baseline values (`#6750A4`, Roboto) with no recorded source.
- A domain meaning expressed by reusing `error` or `primary`.
- An `on-*` pair below the contrast minimum.
- A line width other than a 1px hairline written as a literal, and a content width that departs from the recorded Maximum content width. Other literal dimensions are not findings. Both rank P2.
- The color checks C1–C9 in [color-system.md](color-system.md) › Review Checks, measured with `scripts/color-check.mjs check` when the product defines color tokens.
