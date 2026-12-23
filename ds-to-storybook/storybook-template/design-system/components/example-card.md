# Example Card

Status: `needs-review`. This starter specification describes the template's own
sample component. Replace it when the project adds its first real component.

## Purpose

Shows one titled piece of content with a short description and a status label.
It proves that tokens, catalog metadata, and Storybook stories are connected.

## Evidence

| Evidence ID | Source | Region | Notes |
|---|---|---|---|
| E1 | `src/components/example-card/ExampleCard.tsx` | Whole component | Implementation-derived. No design file backs this component. |

## Anatomy

1. Container
2. Header row: eyebrow on the left, status label on the right
3. Title
4. Description

## Variants

None. The `status` property changes the label text only.

## States

Static display component. It has the default state only: no hover, pressed,
focus-visible, disabled, selected, loading, or error state.

## Token Contract

| Component token | Maps to system token | Purpose | State |
|---|---|---|---|
| `--sbt-comp-example-card-container-color` | `--sbt-sys-color-surface` | Container fill | Default |
| `--sbt-comp-example-card-container-outline-color` | `--sbt-sys-color-outline` | Container border color | Default |
| `--sbt-comp-example-card-container-outline-width` | `--sbt-sys-spacing-hairline` | Container border width | Default |
| `--sbt-comp-example-card-container-corner-radius` | `--sbt-sys-shape-corner-md` | Container corners | Default |
| `--sbt-comp-example-card-container-shadow` | `--sbt-sys-shadow-raised-surface` | Container depth | Default |
| `--sbt-comp-example-card-container-padding` | `--sbt-sys-spacing-container-lg` | Container padding | Default |
| `--sbt-comp-example-card-container-gap` | `--sbt-sys-spacing-md` | Gap between rows and inside the header | Default |
| `--sbt-comp-example-card-text-color` | `--sbt-sys-color-on-surface` | Inherited text color | Default |
| `--sbt-comp-example-card-eyebrow-color` | `--sbt-sys-color-primary` | Eyebrow text | Default |
| `--sbt-comp-example-card-title-color` | `--sbt-sys-color-on-surface-strong` | Title text | Default |
| `--sbt-comp-example-card-description-color` | `--sbt-sys-color-on-surface-medium` | Description text | Default |
| `--sbt-comp-example-card-status-color` | `--sbt-sys-color-on-primary-container` | Status text | Default |
| `--sbt-comp-example-card-status-container-color` | `--sbt-sys-color-primary-container` | Status fill | Default |
| `--sbt-comp-example-card-status-corner-radius` | `--sbt-sys-shape-corner-pill` | Status corners | Default |
| `--sbt-comp-example-card-status-padding-block` | `--sbt-sys-spacing-xxs` | Status vertical padding | Default |
| `--sbt-comp-example-card-status-padding-inline` | `--sbt-sys-spacing-md` | Status horizontal padding | Default |

Type sizes, weights, and line heights use the shared `--sbt-sys-typescale-*` and
`--sbt-sys-weight-*` roles directly.

## Layout Rules

- The card fills its container up to a maximum width of `--sbt-ref-size-375`.
- The status label never shrinks; the eyebrow takes the remaining width.
- Height follows the content.

## Content Rules

- Eyebrow: one short phrase.
- Title: one line where possible.
- Description: one or two sentences.
- Status: `Ready`, `Draft`, or `Review`.

## Accessibility Rules

- The container is an `article` and the title is an `h3`.
- The status is text, so its meaning does not depend on color.

## Do / Don't

- Do use this component as a reference for file layout and token wiring.
- Don't ship it as a product component without a reviewed specification.

## Implementation Notes

- Source: `src/components/example-card/`
- Story: `Components/Examples/Example Card`
- Catalog id: `example-card`
