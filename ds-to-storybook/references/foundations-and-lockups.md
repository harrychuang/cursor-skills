# Foundations And Typographic Components

Read this when the pass touches Storybook foundation docs, accessibility remaps, or typographic components (text lockups).

## Foundation Docs

Create or update foundations stories/docs for the token groups touched by this pass:

- colors: reference palettes, semantic roles, foreground/background pairings
- typography: font family, size, line-height, weight, display/body roles
- typographic composition: lockup gaps, hierarchy ratios, alignment roles, max line lengths, line-break behavior, and slot-specific type/color mappings when extracted
- spacing and layout density
- radius and shape
- elevation, borders, opacity
- motion duration, easing, and reduced-motion behavior when specified

Use the project's existing docs style. If none exists, create the smallest useful Storybook docs page that displays token names, rendered examples, and usage notes.

Foundation guides may use the product's Storybook docs folder, normally `stories/` or `src/stories/`. Keep these docs separate from component folders because they describe token systems rather than a single reusable component.

## Fidelity Mode For Accessibility Remaps

When `TOKEN_ARCHITECTURE.md` contains `Accessibility Remap Decisions` (authored values replaced by WCAG-compliant values at the `sys` layer), add an optional Storybook global toolbar so designers can review both renderings instead of concluding "the colors were changed":

- `fidelity: accessible` (default, the shipped state) — sys tokens resolve to the accessible values.
- `fidelity: authored` — only the remapped sys tokens are overridden back to their authored ref tokens, producing the Figma-faithful rendering for design review.

Recommended shape (adapt to the repo's renderer and preview conventions):

```ts
// .storybook/preview.ts
export const globalTypes = {
  fidelity: {
    description: "Token fidelity mode",
    toolbar: {
      title: "Fidelity",
      items: [
        { value: "accessible", title: "Accessible (shipped)" },
        { value: "authored", title: "Authored (Figma)" },
      ],
    },
  },
};
export const initialGlobals = { fidelity: "accessible" };
// decorator: set document.documentElement.dataset.fidelity = context.globals.fidelity
```

```css
/* tokens/tokens-fidelity-authored.css — one override per a11y-remap record, nothing else */
[data-fidelity="authored"] {
  /* a11y-remap D-56: authored #f14f2b -> accessible #e21e28 */
  --lp-sys-color-warning-text: var(--lp-ref-color-orange-55);
}
```

Rules: the override file contains only the remapped sys tokens, generated from the `a11y-remap` records; production builds never load it; every capture or parity report records which fidelity mode was active. Ship accessible, review either.

## Typographic Components

1. Implement them as editable display components, not raster images, unless the extraction explicitly says the artwork must stay raster.
2. Model observed text slots as props or children, such as kicker, headline, subhead, body excerpt, number, unit, caption, attribution, label, and value.
3. Preserve slot order, hierarchy ratio, text alignment, line-height, max line length, line-break behavior, responsive wrapping, and language/script behavior from the component spec.
4. Use semantic markup where practical, such as heading elements for heading lockups, `figure` / `blockquote` for quote lockups, and grouped text with accessible labels for metric or label/value lockups.
5. Mark interactive states as `not applicable` when the component is display-only, but still implement documented modes such as scale, density, emphasis, theme, alignment, overlay, and responsive variants.
6. Keep every slot style token-backed through `sys` and `comp` tokens; do not collapse distinctive lockup rules into generic heading/subheading CSS.

Display-only typographic components need stories for the documented modes instead of interaction states:

- default lockup with realistic copy
- short and long copy when line breaks or wrapping are part of the spec
- scale, density, emphasis, alignment, and theme modes when documented
- responsive viewport examples that prove max line length, wrapping, and slot gaps remain stable
- locale or script examples when the extraction documents language/script behavior
