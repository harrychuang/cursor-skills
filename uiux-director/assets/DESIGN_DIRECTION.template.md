# Design Direction

<!--
Written by uiux-director into the target project's product-design/ folder.
- Headings and table headers stay in English. When the Document Language in DECISION_LOG.md is not English, append the translation in full-width parentheses. Write narrative content in the document language.
- Every entry carries a Confirmation value: `confirmed` or `unconfirmed`. Every `unconfirmed` entry is also covered by a row under Open Questions in DECISION_LOG.md: its own, or one shared by the entries a single request added.
- When the team has a designer (DECISION_LOG.md › Designer), the designer has the final word on this document. The PM's choice makes an entry `confirmed` and usable; an entry the designer decided or reviewed is written `confirmed (designer)`. Changing a `confirmed (designer)` entry needs a logged reason and an open question for the designer.
- A decision is made when it can be written as one sentence that names a source or an audience reason. "Clean and modern" is not a decision.
- Concept And Signature says what makes this product recognizable. It is separate from the eight Design Decisions, whose names and numbers do not change.
- anti-ai-style reads this file as the product's recorded Design Direction.
-->

## Direction Summary

<One sentence that ties the look and feel to the primary audience and core task.>

| Item | Answer |
| --- | --- |
| Design concept | <one sentence: what the look expresses and what the screen puts first, for whom; see Concept And Signature> |
| Chosen from | <candidate name(s) on product-design/direction-comparison.html, or "mixed: density of A, color of B"> |
| Confirmed | <YYYY-MM-DD, by whom> |
| Themes | <light only \| light and dark \| dark only; who or what calls for it> |
| Designer check | <waiting \| partly YYYY-MM-DD \| YYYY-MM-DD, by whom \| none: the team has no designer> |

## Reference Screen

The finished screen this direction is built to (design-direction.md › The Reference Screen). Screens built in this direction reach its finish: the same look of the top bar and navigation, the same icon family, type roles, and figure styling, and the signature drawn the same way, reusing the files in `product-design/direction-assets/`. Until one is saved, write "none yet" in At rest.

| Item | Value |
| --- | --- |
| At rest | <reference-screens/YYYY-MM-DD-rest.png> |
| Open | <reference-screens/YYYY-MM-DD-open.png: the demo with its primary action pressed> |
| Source | <direction-comparison.html#candidate-b-name, or the 基準畫面 section of that page> |
| Viewport | <e.g. 390 × 844, the primary device in the brief> |
| Stands in | <none, or what stands in for what, e.g. the flat illustration direction-assets/hero.png for the 3D character> |

Confirmation: <confirmed | unconfirmed>

## Concept And Signature

What makes a screen recognizably this product once the logo is gone. A feeling word is recorded with what it means and the moves that carry it; the word alone is never the reason.

| Item | Answer | Confirmation |
| --- | --- | --- |
| Design concept | <one sentence that names what the screen is like and what it puts first, e.g. 「一張不用戴眼鏡也看得懂的月結單：先回答這個月領了多少」; not a style name> | |

### Intended Feel

<Leave one row reading "no preference stated" when the PM gave no feeling word.>

| Word | Meaning for this audience | Moves | Reason |
| --- | --- | --- | --- |
| <the PM's own word, e.g. 沉穩> | <what it has to make the user feel or do, e.g. 看了不緊張、數字不會看錯> | <three to five concrete moves across type, color, spacing, shape, and motion (tempo, easing, travel)> | <audience, task, or evidence reason for each move> |

### Signature Elements

One or two. Each is a treatment of the product's own content, passes the removal test (taking it away loses information or function) and the swap test (the screen stays recognizable under a competitor's logo), and is never decoration.

| Signature element | Appears | Never appears | Source or audience reason | Confirmation |
| --- | --- | --- | --- | --- |
| <e.g. the month's dividend as the single largest figure, tabular, unit in small text> | <core-task screens> | <e.g. settings, forms, rows with more than one figure> | | |

## Design Principles

How to choose when these documents give no answer. In priority order: when two disagree, the one listed first wins.

<Keep the paragraph above, in the document language. Three to five rows. Each principle takes a side that another product could reasonably refuse, names what it gives up, and rests on the audience, the task, or evidence, never on a feeling word alone. A recorded decision restated, or a rule every product follows, is not a principle. Remove this note.>

| # | Principle | Chooses … over … | Audience, task, or evidence reason | Decides, for example | Confirmation |
| --- | --- | --- | --- | --- | --- |
| 1 | <a short name the team can say aloud, e.g. 「先答案，後明細」> | <what it puts first, and what it gives up for that> | <who needs it and why, with where that comes from: a brief section, a research finding, a PM reference, `design-system/DESIGN_PRINCIPLES.md`> | <one case from this product: the situation, the two options, and the one this principle picks> | |
| 2 | | | | | |
| 3 | | | | | |

## Design Decisions

| # | Decision | Answer | Source or audience reason | Confirmation |
| --- | --- | --- | --- | --- |
| 1 | Genre | <what kind of screens; what the user does on them> | | |
| 2 | Content | <the real objects shown, typical count, the longest and the emptiest case> | | |
| 3 | Hierarchy | <the one element that leads on the core-task screen; what is second> | | |
| 4 | Density | See Density Profile | | |
| 5 | Type | See Material Design 3 Token Plan › Typescale | | |
| 6 | Color roles | See Material Design 3 Token Plan › System Color Roles | | |
| 7 | Surface | See Material Design 3 Token Plan › Surface And Elevation | | |
| 8 | Motion | See Material Design 3 Token Plan › Motion | | |

## Density Profile

| Item | Answer |
| --- | --- |
| Density level | <compact \| regular \| spacious> |
| Audience or task reason | <why this audience needs this density> |
| Confirmation | |

| Value | Setting | Material Design 3 term | Audience or task reason | Confirmation |
| --- | --- | --- | --- | --- |
| Spacing scale | <base unit and ladder in use> | spacing ladder labels in use | | |
| Gap between related elements | <px> | <e.g. gap-stack-xs> | | |
| Gap between sections | <px> | <e.g. 2xl> | | |
| Body text size / line height | <px / px> | <typescale role, e.g. body-large> | | |
| Maximum content width | <px or "full width"> | — | | |
| Primary items visible in first viewport | <count, at which viewport size> | — | | |
| Component height density | <default or tighter> | M3 density scale <0 \| -1 \| -2 \| -3> | | |
| Layout margins | <px per window size class> | window size class margins | | |

## Material Design 3 Token Plan

Material Design 3 is the method here, not the look. Every value below traces to evidence, the PM's explicit choice, or an audience reason.

| Item | Answer |
| --- | --- |
| Token system in the target | <none \| MD3 (`--md-*`) \| other: name and file> |
| Naming | <`--md-ref-*` / `--md-sys-*` / `--md-comp-*`, or the target's existing convention> |
| Figma naming | <`ref/` / `sys/` / `comp/`, or "no Figma file"> |
| Palette source | <uiux-director color-check.mjs (approximation) with the date, Material Theme Builder export, @material/material-color-utilities with version, or designer-supplied file> |

### Key Colors

| Key color | Value | Source or audience reason | Confirmation |
| --- | --- | --- | --- |
| primary | <hex> | | |
| secondary | <hex or "derived from primary"> | | |
| tertiary | <hex or "not used"> | | |
| neutral | <hex or "derived"> | | |
| neutral-variant | <hex or "derived"> | | |
| error | <hex or "derived"> | | |

### System Color Roles

| Role | Light value or alias | Dark value or alias | Meaning in this product | Confirmation |
| --- | --- | --- | --- | --- |
| primary | <e.g. var(--md-ref-palette-primary-40)> | | <the one action color; where it never appears> | |
| on-primary | | | | |
| primary-container | | | | |
| surface | | | | |
| surface-container | | | | |
| on-surface | | | | |
| on-surface-variant | | | | |
| outline-variant | | | | |
| error | | | <only errors and destructive actions> | |

### Extension Roles

Domain meanings that the M3 roles do not cover. Never reuse `error` or `primary` for a domain meaning.

| Role | Value or alias | Domain meaning | Source | Confirmation |
| --- | --- | --- | --- | --- |
| <e.g. price-rise> | | | <URL or brand guide> | |

### Typescale

The typeface plan comes first (references/typeface-plan.md › The Plan). A face shown on the comparison page through a stand-in stays `unconfirmed`. A license that was not read at its source in this session is written `unverified`.

| Item | Answer | Source or reason | Confirmation |
| --- | --- | --- | --- |
| Brand role face | <the Chinese face and the Latin face for headlines and the lead figure> | <brand evidence, platform, audience and task, or the concept> | |
| Plain role face | <the same for body and data text: a 黑體 or a 明體> | | |
| Figure face | <which face sets figures, and where they are tabular> | | |
| Weights in use | <each weight and what it is for, e.g. 400 text, 600 titles and the lead figure> | | |
| Font stacks | brand: `<"Latin face", "Chinese face", platform fallbacks, generic>`; plain: `<...>` | <the values of --md-sys-typescale-brand-font and --md-sys-typescale-plain-font> | |
| Delivery | <`system faces only`, or each shipped file: path, format, measured size, and what the first screen loads> | | |
| License | <license name, the page it was read on and the date, what it covers (web, app, embedding); or `unverified`> | | |

| Typescale role | Used for | Size / line height | Confirmation |
| --- | --- | --- | --- |
| <e.g. title-large> | <screen titles> | | |
| <e.g. body-large> | <body text> | | |
| <e.g. label-large> | <buttons> | | |

| Item | Answer | Audience or task reason | Confirmation |
| --- | --- | --- | --- |
| Character | <the size relation between the lead text and the body text on the core-task screen, e.g. "the month's figure is 3× the body size; two weights only"> | | |

### Shape

| Shape step | Used for | Confirmation |
| --- | --- | --- |
| <e.g. corner-small> | <inputs, chips> | |

| Item | Answer | Audience or task reason | Confirmation |
| --- | --- | --- | --- |
| Character | <sharp \| soft \| round, and which kind of component takes which step> | | |

### Surface And Elevation

One separation method per level.

| Level | Separation method | Surface role or elevation level | Confirmation |
| --- | --- | --- | --- |
| Page regions | | | |
| Sections | | | |
| Items in a list | | | |
| Layers above the page | | | |

### State Layers

| State | Opacity | Confirmation |
| --- | --- | --- |
| hover | <8 unless the evidence differs> | |
| focus | <10> | |
| pressed | <10> | |
| dragged | <16> | |

### Motion

How the product moves. Every motion does one of five jobs (feedback, continuity, attention, waiting, signature moment); what has none of them does not move.

| Item | Answer | Audience or task reason | Confirmation |
| --- | --- | --- | --- |
| Character: tempo | <durations for a small / medium / large change, e.g. `short4` / `medium2` / `long1` (200 / 300 / 450ms)> | | |
| Character: easing | <standard \| emphasized; whether anything overshoots> | | |
| Character: travel | <in place \| short (8–16px with a fade) \| full (from the edge or the trigger)> | | |
| Character: choreography | <one thing at a time \| a short sequence; whether a group may stagger> | | |
| Signature motion | <at most one, with where it plays and where it never plays; or `none`> | | |
| Never animates | <what stays still by decision, e.g. prices, table rows on sort> | | |

| Motion token | Value | Used for | Confirmation |
| --- | --- | --- | --- |
| <e.g. `--md-sys-motion-duration-medium2`> | <300ms> | <sheets and menus entering> | |
| <e.g. `--md-sys-motion-easing-standard-decelerate`> | <cubic-bezier(0, 0, 0, 1)> | <anything entering> | |

One row per kind of change the product has. A row the PM has not seen playing stays `unconfirmed`. A change left without motion by decision is a row too: What moves reads `nothing`, followed by the reason.

| Change | Job | What moves | Duration and easing token | With reduce-motion | Confirmation |
| --- | --- | --- | --- | --- | --- |
| <e.g. the add sheet opens> | <continuity> | <the sheet rises from the bottom edge> | <`medium2`, `standard-decelerate`> | <appears at once> | |
| <e.g. the add sheet closes> | <continuity> | <the sheet returns to the bottom edge> | <`short4`, `standard-accelerate`> | <disappears at once> | |
| <e.g. a button is pressed> | <feedback> | <a state layer over the button> | <`short2`, `standard`> | <unchanged> | |

### Existing Token Mapping

Fill only when the target already has a token system that does not follow MD3. Map roles; do not create a parallel `--md-sys-*` system.

| MD3 role | Existing token | Note | Confirmation |
| --- | --- | --- | --- |
| <primary> | <existing token name> | <"no match" when none fits; list it as an open question> | |

## Not Doing

- <The two or three defaults most tempting for this product, and what is done instead.>
