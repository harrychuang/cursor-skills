# Color System

How uiux-director chooses a product's colors, checks them, and shows them. [md3-token-method.md](md3-token-method.md) › Color gives the Material Design 3 roles and names; this file gives the judgment behind them and the checks. Colors follow from the audience and the evidence, like every other decision in the direction.

## Numbers Come From The Script

Every contrast ratio, tonal palette, and color-vision result written into a document, the comparison page, or the color system page comes from [../scripts/color-check.mjs](../scripts/color-check.mjs) (Node, no dependencies) or from another recorded palette tool. Never estimate a ratio by eye or in your head. When Node is not available, say so and mark the numbers unverified.

| Command | Use |
| --- | --- |
| `node <skill>/scripts/color-check.mjs palette --primary <hex> [--secondary/--tertiary/--neutral/--error <hex>] [--extra name=<hex> ...]` | Tone 0–100 palettes, light and dark role mappings, the contrast of every role pair, whether the key color works as an action color, and color-vision checks between extension colors |
| `... contrast <fg> <bg> [<fg> <bg> ...]` | WCAG 2.x ratio and the text, large-text, and non-text results for any pair |
| `... cvd <hex> <hex> [<hex> ...]` | CIEDE2000 distance under simulated protanopia, deuteranopia, and tritanopia for every pair: clear, weak, or not distinct |
| `... check <file.css> [...]` | Every `--md-sys-color-on-*` pair in existing CSS, grouped by selector, with `var()` aliases resolved |

Add `--json` for the color system page. The palettes approximate Material's HCT in CIELAB LCh: a tone is exactly L*, so contrast between tones holds, while hue and chroma can differ slightly from Material Theme Builder. Record `uiux-director color-check.mjs (approximation)` as the Palette source; when the palette must match Material's tools exactly, use Material Theme Builder and record that instead.

## How Color Behaves

- **Hue, chroma, tone.** Describe a color by its hue (which color), chroma (how vivid), and tone (how light, 0 black to 100 white). Tone is CIELAB L*, the lightness people perceive.
- **Tone decides contrast.** Two colors about 40 tones apart reach about 3:1, about 50 apart about 4.5:1. Use this to plan; measure to decide.
- **Same tone, different hue, looks the same in grey.** Red and green at the same tone are hard to tell apart in greyscale and for most color-blind users. Meaning that rests on hue alone fails.
- **The screen limits chroma.** sRGB cannot show a dark vivid yellow or a light vivid blue. The script keeps as much chroma as fits; very light and very dark tones get duller.
- **Large areas want low chroma.** Vivid color tires the eye over large areas. Keep high chroma for small accents and let surfaces stay near neutral.

## Choosing The Key Color

1. **Evidence first.** The brand guide, logo, existing product, or Figma decide the primary key color. A website the PM likes is a direction reference: borrow what they like about it, never its brand color ([product-research.md](product-research.md)).
2. **Without evidence, reason from the audience.** Offer candidates with a stated audience or domain reason. At least one candidate on the comparison page steps outside the domain's default (shopping in orange-red, health in green, children's products in rainbow) and says what it gains and risks. No M3 baseline violet `#6750A4` and no default indigo or violet without a recorded reason.
3. **Test it.** Run `palette`. The key color does not need to be the action color: the palette supplies tone 40 for actions in light and tone 80 in dark. When the brand requires its exact color for actions, or the direction chooses a dark near-neutral ink as the action color (tone 40 would turn it into a mid grey), and `palette` reports it usable as the action color (white text on it at least 4.5:1, at least 3:1 against the surface), map light `primary` to the key color itself instead of tone 40, keep `on-primary` and the containers from the palette, re-check with `contrast`, and record why.
4. **A key color with no hue.** Black, grey, or white brands have no hue to derive from: `palette` reports `hue none` and every derived palette is neutral grey. Choose the action and accent colors from the audience or other brand evidence and pass them as `--secondary` and `--tertiary`, or pick a colored primary and keep the grey for brand moments.
5. **Keep it apart from meanings.** For every candidate, run `cvd` between the action color and each meaning color shown beside it (error, and extension colors such as sale and in stock), and between the meaning colors themselves; `palette` reports only the extension pairs. Where a pair is not distinct, carry the difference with shape and text, not hue alone. A red or green brand needs this most.

## Deriving The Other Colors

Unless evidence gives them (a designer palette, brand secondaries), derive them from the primary; `palette` does this by default:

| Palette | Derived as | Used for |
| --- | --- | --- |
| secondary | Same hue, low chroma (about 16) | Supporting controls: filter chips, toggles, selected states that should not compete with the main action |
| tertiary | Hue turned about 60°, chroma about 24 | Occasional contrasting accents; optional, and absent from most screens |
| neutral | Primary hue, chroma about 6 | Surfaces and text; greys lean warm or cool with the brand instead of being flat grey |
| neutral-variant | Primary hue, chroma about 8 | Outlines, dividers, secondary text |
| error | Red | Errors only |

## Proportion And Hierarchy

- Most of every screen is neutral surface, with text in `on-surface` and `on-surface-variant`.
- `primary` marks the one main action per region and the current navigation item, as written in the direction. Not headings, not decorative icons, not backgrounds.
- `*-container` colors mark selected or emphasized states, not decoration.
- At most one accent hue besides primary in a region, plus semantic colors where they carry a meaning, unless the direction records why.
- **Greyscale test.** In greyscale, the main action, the current location, and errors must still stand out. When they do not, the hierarchy rests on hue alone.

## A Brand Color That Cannot Be The Action Color

When `palette` reports that the key color does not work as an action color (for example a light yellow below 3:1 against the surface, or white text on it below 4.5:1):

- Keep the brand color for brand moments: the logo, illustrations, onboarding or marketing areas, never small text or controls.
- Use `primary` (tone 40 in light, tone 80 in dark, same hue) for actions.
- Record the decision and the measured ratios in `DECISION_LOG.md`.

## Meaning Colors And Local Conventions

- **Semantic roles.** success, warning, error, and info are named roles with `on-` and `-container` variants. Warning is usually amber with dark text on it; yellow text on white never passes.
- **Local conventions.** Shopping apps in Taiwan and much of East Asia mark sale prices in red, where red signals a deal, not a problem. Use the extension role `sale` (and `in-stock` for availability), record the convention in the direction, and never reuse `error` for a sale price or a sold-out item.
- **Never color alone.** Every meaning also carries a non-color cue: ▲ and ▼, a plus or minus sign, an icon, or text.
- **One meaning, one color.** The same meaning uses the same role everywhere.

## Color Vision

Common figures are about 8% of men of Northern European descent and about 5% of men in East Asia with a color vision deficiency, mostly red–green. For each pair of colors that carries different meanings (sale and in stock, success and error, chart categories), run `cvd`:

- **clear**: fine.
- **weak** or **not distinct**: require a non-color cue, and where the design allows, widen the lightness gap (one tone lighter, the other darker; about 15–20 L* apart helps most).

Taiwan's red and green price colors usually come out not distinct for deuteranopes, which is why the arrows or signs are required, not optional. The bands (clear at 20 or more, weak at 10 or more) are common rules of thumb, not measured for this product.

## Dark Theme

- Ask in `discover` whether the product needs a dark theme; plan one when the platform or the audience expects it.
- Use the palette's dark mapping: surfaces near tone 6, containers from tone 4 to 22, primary near tone 80. Never invert the light colors.
- No pure black for large surfaces. Show elevation with lighter surface containers, not shadows alone.
- Accents at tone 80 are lighter and calmer; a vivid tone-40 color on a dark surface vibrates.
- Semantic and extension colors need their dark tones too. Check every pair in both themes, and re-check charts and illustrations.

## Charts

- **Categories.** Up to 6–8 colors at similar tone with hues spread apart, checked with `cvd` across all pairs. Beyond that, group or label directly.
- **Ordered values.** One hue from light to dark tones; on a light theme, more is darker.
- **Values around a midpoint.** Two hues on either side of a neutral middle. Sales above and below last month use two named roles, such as `sales-up` and `sales-down`.
- Do not reuse semantic colors as categories, and give primary only to the main series.
- Prefer direct labels to legends, and add a second encoding (marker shape, line style) when colors are not clear apart.
- When the project or host has a charting guideline, follow it for the details.

## Contrast Minimums

WCAG 2.x AA:

| What | Minimum |
| --- | --- |
| Body text, including placeholder text | 4.5:1 |
| Large text: 24px, or 18.66px bold, and larger | 3:1 |
| Non-text UI: input borders, icons that carry meaning, focus indicators, chart marks needed to read the chart | 3:1 |
| Disabled controls | No minimum, but recognizably disabled |
| Pure decoration | No minimum |

APCA from the WCAG 3 draft may be mentioned as a second opinion, never as the pass mark.

## The Color System Page

After `discover` confirms a direction, and whenever the colors change later, write `product-design/color-system.html` from [../assets/color-system.template.html](../assets/color-system.template.html):

1. Run `palette --json` with the key colors and extension colors recorded in `DESIGN_DIRECTION.md`.
2. Fill the page from that output and the direction: key colors with their source, the tonal palettes, the light and dark role mappings, the contrast table with each result, semantic and extension colors with their meanings, the color-vision results, and a light and dark preview built from the roles.
3. Generate the whole page each time; never edit it by hand. Tell the PM the path and how to open it.

## Review Checks

`review` reports each of these as a finding, with the measured value as its basis:

| # | Check | Measure with |
| --- | --- | --- |
| C1 | An `on-*` pair or other text below its contrast minimum, in either theme | `check` on the token CSS, `contrast` for literal pairs |
| C2 | A meaning carried by color alone: prices, status, required fields, chart series | `cvd` result and the screen |
| C3 | `primary` used beyond the main action and current location, or as decoration | The screen |
| C4 | More than one extra accent hue in a region without a recorded reason | The screen |
| C5 | One meaning shown in different colors, or one color used for different meanings | Tokens and screens |
| C6 | A semantic role reused for another meaning, such as `error` for a sold-out item | Tokens |
| C7 | A dark theme made by inverting colors, pure black large surfaces, or dark pairs below the minimum | `check` on the dark selector |
| C8 | Colored text on a colored or vivid background | `contrast` |
| C9 | A brand color used for small text or controls below the minimum | `contrast` |
