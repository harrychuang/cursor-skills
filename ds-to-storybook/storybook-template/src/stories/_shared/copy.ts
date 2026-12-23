export const storybookCopy = {
  colorGuides: {
    eyebrow: "Foundations",
    title: "Color Guides",
    lead:
      "Starter color guidance for the neutral token set. Use system color roles for product semantics, then bind component slots to those roles.",
    rulesTitle: "Color operating rules",
    semanticTitle: "Semantic color roles",
    referenceTitle: "Reference palette",
    tokenLabel: "Token",
    foregroundLabel: "Foreground",
    valueLabel: "Authored",
    resolvedLabel: "Resolved",
    guidanceLabel: "Use",
    avoidLabel: "Avoid",
    noForeground: "No paired foreground token",
    unknownValue: "Unknown token",
    rules: [
      "Background, surface, raised surface, and hover surface are functional depth levels, not decorative panels.",
      "Filled surfaces must use the matching on-* foreground role whenever one exists. Do not assume white or black text.",
      "The primary role is neutral until the project supplies a brand color. Replace the value, not the role name.",
      "Status colors carry meaning. Do not reuse success, warning, error, or info as decoration.",
      "Reference colors are raw palette steps. Component code should consume system or component tokens instead of ref tokens.",
    ],
    sections: [
      {
        title: "Shell And Surfaces",
        summary: "Shell colors set the depth levels that every screen is built on.",
        roles: [
          {
            label: "App background",
            token: "--sbt-sys-color-background",
            onToken: "--sbt-sys-color-on-background",
            guidance: "Use for the app canvas behind all content.",
            avoid: "Do not replace it with gradients or decorative page chrome.",
          },
          {
            label: "Default surface",
            token: "--sbt-sys-color-surface",
            onToken: "--sbt-sys-color-on-surface",
            guidance: "Use for cards, panels, sheets, and stable module fills.",
            avoid: "Do not stack surfaces only to add visual weight.",
          },
          {
            label: "Raised surface",
            token: "--sbt-sys-color-surface-raised",
            onToken: "--sbt-sys-color-on-surface-raised",
            guidance:
              "Use for headers, selected containers, and content that sits above a surface.",
            avoid: "Do not add a shadow unless a component token already defines one.",
          },
          {
            label: "Hover surface",
            token: "--sbt-sys-color-surface-hover",
            onToken: "--sbt-sys-color-on-surface-hover",
            guidance: "Use for the hover and pressed step of a neutral control.",
            avoid: "Do not use it as a permanent selected state without a component slot.",
          },
          {
            label: "Inverse surface",
            token: "--sbt-sys-color-inverse",
            onToken: "--sbt-sys-color-on-inverse",
            guidance: "Use for short, high-contrast surfaces such as a tooltip.",
            avoid: "Do not use it for full-page sections.",
          },
        ],
      },
      {
        title: "Text Emphasis",
        summary: "Text roles rank information on a surface from strongest to quietest.",
        roles: [
          {
            label: "Strong text",
            token: "--sbt-sys-color-on-surface-strong",
            guidance: "Use for titles and the value a person is looking for.",
            avoid: "Do not use it for every line, or the ranking disappears.",
          },
          {
            label: "High text",
            token: "--sbt-sys-color-on-surface-high",
            guidance: "Use for important text next to a stronger title.",
            avoid: "Do not use it for helper text.",
          },
          {
            label: "Secondary text",
            token: "--sbt-sys-color-on-surface-secondary",
            guidance: "Use for supporting values such as codes and token names.",
            avoid: "Do not use it for disabled content.",
          },
          {
            label: "Medium text",
            token: "--sbt-sys-color-on-surface-medium",
            guidance: "Use for body copy and descriptions.",
            avoid: "Do not lower it further with opacity.",
          },
          {
            label: "Subtle text",
            token: "--sbt-sys-color-on-surface-subtle",
            guidance: "Use for labels and metadata.",
            avoid: "Do not use it for the only copy that explains an action.",
          },
          {
            label: "Quiet text",
            token: "--sbt-sys-color-on-surface-quiet",
            guidance: "Use for the least important text that must still be readable.",
            avoid: "Do not use it on hover or selected surfaces without checking contrast.",
          },
        ],
      },
      {
        title: "Primary Action",
        summary: "Primary roles mark the main action and the current selection.",
        roles: [
          {
            label: "Primary",
            token: "--sbt-sys-color-primary",
            onToken: "--sbt-sys-color-on-primary",
            guidance: "Use for the main action and the selected navigation item.",
            avoid: "Do not give one view several primary actions.",
          },
          {
            label: "Primary container",
            token: "--sbt-sys-color-primary-container",
            onToken: "--sbt-sys-color-on-primary-container",
            guidance: "Use for selected chips and filled labels.",
            avoid: "Do not pair it with a surface text role.",
          },
          {
            label: "Primary container subtle",
            token: "--sbt-sys-color-primary-container-subtle",
            onToken: "--sbt-sys-color-on-primary-container",
            guidance: "Use for low-emphasis selected rows and notices.",
            avoid: "Do not use it as a generic card fill.",
          },
        ],
      },
      {
        title: "Status",
        summary: "Status roles report a result or a condition.",
        roles: [
          {
            label: "Success",
            token: "--sbt-sys-color-success",
            guidance: "Use when an action finished as intended.",
            avoid: "Do not use it for a positive number that is not a status.",
          },
          {
            label: "Warning",
            token: "--sbt-sys-color-warning",
            guidance: "Use when a person should check something before continuing.",
            avoid: "Do not use it as an accent color.",
          },
          {
            label: "Error",
            token: "--sbt-sys-color-error",
            guidance: "Use for failed actions and invalid input.",
            avoid: "Do not use it without text that explains the problem.",
          },
          {
            label: "Info",
            token: "--sbt-sys-color-info",
            guidance: "Use for neutral system messages.",
            avoid: "Do not use it for links or primary actions.",
          },
          {
            label: "Disabled",
            token: "--sbt-sys-color-disabled-container",
            onToken: "--sbt-sys-color-on-disabled-container",
            guidance: "Use for controls that cannot be used right now.",
            avoid: "Do not use it for read-only content that people still need to read.",
          },
        ],
      },
      {
        title: "Outline And Annotation",
        summary: "Outline roles separate surfaces. Annotation roles belong to review tools only.",
        roles: [
          {
            label: "Outline low",
            token: "--sbt-sys-color-outline-low",
            guidance: "Use for the quietest separators.",
            avoid: "Do not use it as the only boundary of an input.",
          },
          {
            label: "Outline",
            token: "--sbt-sys-color-outline",
            guidance: "Use for default borders of cards and controls.",
            avoid: "Do not use it as a fill.",
          },
          {
            label: "Outline contrast",
            token: "--sbt-sys-color-outline-contrast",
            guidance: "Use where the default outline is too weak on a raised surface.",
            avoid: "Do not use it for every border.",
          },
          {
            label: "Outline strong",
            token: "--sbt-sys-color-outline-strong",
            guidance: "Use for emphasized borders and swatch frames.",
            avoid: "Do not use it to signal an error.",
          },
          {
            label: "Flow annotation",
            token: "--sbt-sys-color-annotation-flow",
            guidance: "Use for the first flow-line color in the Prototype Inspector.",
            avoid: "Do not ship annotation colors in product UI.",
          },
          {
            label: "Ratio annotation",
            token: "--sbt-sys-color-annotation-ratio",
            guidance: "Use for the second flow-line color and ratio marks.",
            avoid: "Do not ship annotation colors in product UI.",
          },
          {
            label: "Tertiary annotation",
            token: "--sbt-sys-color-annotation-tertiary",
            guidance: "Use for the third flow-line color.",
            avoid: "Do not ship annotation colors in product UI.",
          },
          {
            label: "Touch target annotation",
            token: "--sbt-sys-color-annotation-touch-target",
            guidance: "Use for touch-target overlays in review tools.",
            avoid: "Do not ship annotation colors in product UI.",
          },
        ],
      },
    ],
    palettes: [
      {
        title: "Neutral Ramp",
        summary: "Raw steps behind the shell, surface, outline, and text roles.",
        tokens: [
          {
            label: "Neutral 0",
            token: "--sbt-ref-color-neutral-0",
          },
          {
            label: "Neutral 12",
            token: "--sbt-ref-color-neutral-12",
          },
          {
            label: "Neutral 15",
            token: "--sbt-ref-color-neutral-15",
          },
          {
            label: "Neutral 20",
            token: "--sbt-ref-color-neutral-20",
          },
          {
            label: "Neutral 24",
            token: "--sbt-ref-color-neutral-24",
          },
          {
            label: "Neutral 29",
            token: "--sbt-ref-color-neutral-29",
          },
          {
            label: "Neutral 36",
            token: "--sbt-ref-color-neutral-36",
          },
          {
            label: "Neutral 42",
            token: "--sbt-ref-color-neutral-42",
          },
          {
            label: "Neutral 50",
            token: "--sbt-ref-color-neutral-50",
          },
          {
            label: "Neutral 56",
            token: "--sbt-ref-color-neutral-56",
          },
          {
            label: "Neutral 62",
            token: "--sbt-ref-color-neutral-62",
          },
          {
            label: "Neutral 70",
            token: "--sbt-ref-color-neutral-70",
          },
          {
            label: "Neutral 75",
            token: "--sbt-ref-color-neutral-75",
          },
          {
            label: "Neutral 80",
            token: "--sbt-ref-color-neutral-80",
          },
          {
            label: "Neutral 85",
            token: "--sbt-ref-color-neutral-85",
          },
          {
            label: "Neutral 92",
            token: "--sbt-ref-color-neutral-92",
          },
          {
            label: "Neutral 96",
            token: "--sbt-ref-color-neutral-96",
          },
          {
            label: "Neutral 100",
            token: "--sbt-ref-color-neutral-100",
          },
        ],
      },
      {
        title: "Status Hues",
        summary:
          "Raw hues behind success, warning, error, and info. The darker step serves the light theme.",
        tokens: [
          {
            label: "Red 40",
            token: "--sbt-ref-color-red-40",
          },
          {
            label: "Red 70",
            token: "--sbt-ref-color-red-70",
          },
          {
            label: "Amber 40",
            token: "--sbt-ref-color-amber-40",
          },
          {
            label: "Amber 75",
            token: "--sbt-ref-color-amber-75",
          },
          {
            label: "Green 40",
            token: "--sbt-ref-color-green-40",
          },
          {
            label: "Green 70",
            token: "--sbt-ref-color-green-70",
          },
          {
            label: "Blue 40",
            token: "--sbt-ref-color-blue-40",
          },
          {
            label: "Blue 70",
            token: "--sbt-ref-color-blue-70",
          },
        ],
      },
      {
        title: "Annotation Hues",
        summary: "Raw hues for review annotations. They are not product UI colors.",
        tokens: [
          {
            label: "Violet 50",
            token: "--sbt-ref-color-violet-50",
          },
          {
            label: "Violet 70",
            token: "--sbt-ref-color-violet-70",
          },
          {
            label: "Teal 40",
            token: "--sbt-ref-color-teal-40",
          },
          {
            label: "Teal 70",
            token: "--sbt-ref-color-teal-70",
          },
          {
            label: "Blue 60",
            token: "--sbt-ref-color-blue-60",
          },
          {
            label: "Pink 40",
            token: "--sbt-ref-color-pink-40",
          },
          {
            label: "Pink 70",
            token: "--sbt-ref-color-pink-70",
          },
        ],
      },
      {
        title: "Alpha Paints",
        summary: "Raw transparent paints for backdrops and empty fills.",
        tokens: [
          {
            label: "Black Alpha 50",
            token: "--sbt-ref-color-black-alpha-50",
          },
          {
            label: "White Alpha 0",
            token: "--sbt-ref-color-white-alpha-0",
          },
        ],
      },
    ],
  },
  tokenCatalog: {
    eyebrow: "Foundations",
    title: "Token Catalog",
    lead:
      "Storybook reads the existing CSS token files and shows each reference, system, and component token with its authored value and browser-resolved value.",
    summaryLabel: "Token summary",
    layerLabel: "Layer",
    familyLabel: "Family",
    allLayers: "All layers",
    allFamilies: "All families",
    tokenColumn: "Token",
    valueColumn: "Authored value",
    resolvedColumn: "Resolved value",
    previewColumn: "Preview",
    noPreview: "No visual preview",
    emptyState: "No tokens match the selected filters.",
  },
  typographyGuides: {
    eyebrow: "Foundations",
    title: "Typography Guide",
    lead:
      "Starter typography guidance. Use system typeface, weight, and typescale roles directly, then bind component slots to the same roles.",
    typefaceTitle: "Typeface roles",
    typescaleTitle: "Type scale roles",
    rulesTitle: "Typography operating rules",
    tokenLabel: "Token",
    typefaceLabel: "Typeface",
    weightLabel: "Weight",
    sizeLabel: "Size",
    lineHeightLabel: "Line height",
    valueLabel: "Authored",
    resolvedLabel: "Resolved",
    usageLabel: "Use",
    unknownValue: "Unknown token",
    rules: [
      "Interface text uses the plain stack first, with CJK support and Latin roles as fallback layers.",
      "Type scale roles are semantic roles, not a generic heading ladder. Reuse the role that matches the content.",
      "Add a numeric role only when the project has columns of figures that must line up.",
      "Component code should consume sys or comp type tokens. Do not bypass the system layer with raw ref size values.",
    ],
    typefaces: [
      {
        label: "Plain UI",
        token: "--sbt-sys-typeface-plain",
        sample: "設定與通知 Settings",
        guidance: "Primary interface copy.",
      },
      {
        label: "CJK Support",
        token: "--sbt-sys-typeface-cjk-support",
        sample: "帳號與安全",
        guidance: "Fallback when the plain face lacks a CJK glyph.",
      },
      {
        label: "Latin UI",
        token: "--sbt-sys-typeface-latin",
        sample: "Component Tokens",
        guidance: "Latin fallback, codes, and documentation labels.",
      },
    ],
    sections: [
      {
        title: "Titles And Content",
        summary: "Titles and body text carry the main reading order of a screen.",
        roles: [
          {
            label: "Title LG",
            sizeToken: "--sbt-sys-typescale-title-lg-size",
            lineHeightToken: "--sbt-sys-typescale-title-lg-line-height",
            weightToken: "--sbt-sys-weight-semibold",
            typefaceToken: "--sbt-sys-typeface-plain",
            sample: "Project overview",
            guidance: "Page and section titles.",
          },
          {
            label: "Title MD",
            sizeToken: "--sbt-sys-typescale-title-md-size",
            lineHeightToken: "--sbt-sys-typescale-title-md-line-height",
            weightToken: "--sbt-sys-weight-semibold",
            typefaceToken: "--sbt-sys-typeface-plain",
            sample: "Team settings",
            guidance: "Card, sheet, and dialog titles.",
          },
          {
            label: "Title SM",
            sizeToken: "--sbt-sys-typescale-title-sm-size",
            lineHeightToken: "--sbt-sys-typescale-title-sm-line-height",
            weightToken: "--sbt-sys-weight-semibold",
            typefaceToken: "--sbt-sys-typeface-plain",
            sample: "Notifications",
            guidance: "Row names and compact headings.",
          },
          {
            label: "Body SM",
            sizeToken: "--sbt-sys-typescale-body-sm-size",
            lineHeightToken: "--sbt-sys-typescale-body-sm-line-height",
            weightToken: "--sbt-sys-weight-regular",
            typefaceToken: "--sbt-sys-typeface-plain",
            sample: "Choose who can see this project.",
            guidance: "Descriptions and body copy.",
          },
        ],
      },
      {
        title: "Labels, Metadata, Tables",
        summary:
          "Small roles keep supporting information easy to scan without competing with titles.",
        roles: [
          {
            label: "Label SM",
            sizeToken: "--sbt-sys-typescale-label-sm-size",
            lineHeightToken: "--sbt-sys-typescale-label-sm-line-height",
            weightToken: "--sbt-sys-weight-semibold",
            typefaceToken: "--sbt-sys-typeface-plain",
            sample: "Status",
            guidance: "Field and control labels.",
          },
          {
            label: "Caption SM",
            sizeToken: "--sbt-sys-typescale-caption-sm-size",
            lineHeightToken: "--sbt-sys-typescale-caption-sm-line-height",
            weightToken: "--sbt-sys-weight-semibold",
            typefaceToken: "--sbt-sys-typeface-plain",
            sample: "Ready for review",
            guidance: "Eyebrows, chips, and short captions.",
          },
          {
            label: "Table Header",
            sizeToken: "--sbt-sys-typescale-table-header-size",
            lineHeightToken: "--sbt-sys-typescale-table-header-line-height",
            weightToken: "--sbt-sys-weight-medium",
            typefaceToken: "--sbt-sys-typeface-plain",
            sample: "Last updated",
            guidance: "Column headers.",
          },
          {
            label: "Metadata SM",
            sizeToken: "--sbt-sys-typescale-metadata-sm-size",
            lineHeightToken: "--sbt-sys-typescale-metadata-sm-line-height",
            weightToken: "--sbt-sys-weight-regular",
            typefaceToken: "--sbt-sys-typeface-plain",
            sample: "Edited 2 hours ago",
            guidance: "Timestamps, counts, and secondary details.",
          },
          {
            label: "Metadata XS",
            sizeToken: "--sbt-sys-typescale-metadata-xs-size",
            lineHeightToken: "--sbt-sys-typescale-metadata-xs-line-height",
            weightToken: "--sbt-sys-weight-regular",
            typefaceToken: "--sbt-sys-typeface-plain",
            sample: "Version 3",
            guidance: "Dense metadata in review tools.",
          },
          {
            label: "Metadata XXS",
            sizeToken: "--sbt-sys-typescale-metadata-xxs-size",
            lineHeightToken: "--sbt-sys-typescale-metadata-xxs-line-height",
            weightToken: "--sbt-sys-weight-regular",
            typefaceToken: "--sbt-sys-typeface-plain",
            sample: "Draft",
            guidance: "Annotation labels in review tools only.",
          },
        ],
      },
    ],
  },
  spacingGuides: {
    eyebrow: "Foundations",
    title: "Spacing Guide",
    lead:
      "Starter spacing guidance. Use system spacing roles for shared layout rhythm and component tokens for component-specific slots.",
    rulesTitle: "Spacing operating rules",
    spacingTitle: "System spacing roles",
    groupTitle: "Spacing groups",
    tokenLabel: "Token",
    valueLabel: "Authored",
    resolvedLabel: "Resolved",
    usageLabel: "Use",
    unknownValue: "Unknown token",
    rules: [
      "Spacing roles are semantic aliases over the raw size scale. Prefer sys spacing in shared layouts and comp spacing in component slots.",
      "Keep one step between related items and a larger step between groups.",
      "Hairline is a spacing token for 1px separators and borders; do not substitute it for a color or opacity token.",
      "Screen gutter and container roles set layout rhythm. Keep them separate from the padding inside a row.",
    ],
    sections: [
      {
        title: "Core Increments",
        summary: "Small roles cover icon-label gaps, compact padding, and one-pixel separators.",
        roles: [
          {
            label: "None",
            token: "--sbt-sys-spacing-none",
            guidance: "Reset margin, padding, and list spacing.",
          },
          {
            label: "Hairline",
            token: "--sbt-sys-spacing-hairline",
            guidance: "One-pixel separators, borders, and divider thickness.",
          },
          {
            label: "XXS",
            token: "--sbt-sys-spacing-xxs",
            guidance: "Micro gaps inside compact controls.",
          },
          {
            label: "XXS Plus",
            token: "--sbt-sys-spacing-xxs-plus",
            guidance: "Optical correction between XXS and XS.",
          },
          {
            label: "XS",
            token: "--sbt-sys-spacing-xs",
            guidance: "Gaps between an icon and its label.",
          },
          {
            label: "SM",
            token: "--sbt-sys-spacing-sm",
            guidance: "Compact vertical padding in small controls.",
          },
          {
            label: "MD",
            token: "--sbt-sys-spacing-md",
            guidance: "Default gap between related items.",
          },
          {
            label: "L",
            token: "--sbt-sys-spacing-l",
            guidance: "Padding inside rows and inputs.",
          },
          {
            label: "XL",
            token: "--sbt-sys-spacing-xl",
            guidance: "Gap between groups inside one container.",
          },
        ],
      },
      {
        title: "Layout Rhythm",
        summary: "Layout roles set gutters and container padding.",
        roles: [
          {
            label: "Screen Gutter",
            token: "--sbt-sys-spacing-screen-gutter",
            guidance: "Horizontal page gutter on compact screens.",
          },
          {
            label: "Container LG",
            token: "--sbt-sys-spacing-container-lg",
            guidance: "Default padding of cards and panels.",
          },
          {
            label: "Container XL",
            token: "--sbt-sys-spacing-container-xl",
            guidance: "Padding of page sections and dialogs.",
          },
        ],
      },
    ],
  },
  shapeGuides: {
    eyebrow: "Foundations",
    title: "Shape Guide",
    lead:
      "Starter shape guidance. Use system corner roles for shared geometry and component corner-radius tokens for component-specific slots.",
    rulesTitle: "Shape operating rules",
    cornerTitle: "System corner roles",
    groupTitle: "Shape groups",
    tokenLabel: "Token",
    valueLabel: "Authored",
    resolvedLabel: "Resolved",
    usageLabel: "Use",
    unknownValue: "Unknown token",
    rules: [
      "Corner roles describe the kind of element, not decoration. Choose the role that matches the component slot.",
      "A nested element uses a smaller corner than its container.",
      "Pill and full corners are distinct roles. Use pill for labels and full for circles.",
      "Do not add a new radius value before checking whether an existing role fits.",
    ],
    sections: [
      {
        title: "Corner Semantics",
        summary: "System corner roles map raw radius values to reusable geometry.",
        roles: [
          {
            label: "None",
            token: "--sbt-sys-shape-corner-none",
            guidance: "Square edges and resets.",
          },
          {
            label: "XS",
            token: "--sbt-sys-shape-corner-xs",
            guidance: "Small controls, cells, and swatches.",
          },
          {
            label: "SM",
            token: "--sbt-sys-shape-corner-sm",
            guidance: "Inputs and compact buttons.",
          },
          {
            label: "MD",
            token: "--sbt-sys-shape-corner-md",
            guidance: "Default cards and panels.",
          },
          {
            label: "LG",
            token: "--sbt-sys-shape-corner-lg",
            guidance: "Large cards and media.",
          },
          {
            label: "XL",
            token: "--sbt-sys-shape-corner-xl",
            guidance: "Dialogs and sheets.",
          },
          {
            label: "Pill",
            token: "--sbt-sys-shape-corner-pill",
            guidance: "Labels, chips, and tabs.",
          },
          {
            label: "Full",
            token: "--sbt-sys-shape-corner-full",
            guidance: "Circles such as avatars and round icon buttons.",
          },
        ],
      },
    ],
  },
  shadowGuides: {
    eyebrow: "Foundations",
    title: "Shadow Guide",
    lead:
      "Starter shadow guidance. Use system shadow roles for shared depth and component shadow slots for specific component behavior.",
    rulesTitle: "Shadow operating rules",
    shadowTitle: "Shadow roles",
    groupTitle: "Shadow groups",
    tokenLabel: "Token",
    valueLabel: "Authored",
    resolvedLabel: "Resolved",
    usageLabel: "Use",
    unknownValue: "Unknown token",
    rules: [
      "Shadows show that something sits above the page. They are not decoration.",
      "The template ships one raised-surface shadow. Add a second level only when two levels appear on one screen.",
      "Do not combine a strong outline, a strong shadow, and a contrasting fill on the same card.",
      "Component shadow tokens bind a slot to a system role. Product code should consume the component token when it exists.",
    ],
    sections: [
      {
        title: "System Shadow Roles",
        summary: "System shadow roles map raw shadow values to shared depth behavior.",
        roles: [
          {
            label: "Raised surface",
            token: "--sbt-sys-shadow-raised-surface",
            guidance: "Cards, popovers, and dialogs that sit above other content.",
          },
        ],
      },
      {
        title: "Component Shadow Slots",
        summary: "Component shadow slots inherit from system shadow roles.",
        roles: [
          {
            label: "Example card",
            token: "--sbt-comp-example-card-container-shadow",
            guidance: "Starter card container.",
          },
        ],
      },
    ],
  },
  sizeGuides: {
    eyebrow: "Foundations",
    title: "Size Guide",
    lead:
      "Starter size guidance for viewports, icons, and controls. Use system size roles for shared sizing and component size slots for component-specific contracts.",
    rulesTitle: "Size operating rules",
    sizeTitle: "System size roles",
    groupTitle: "Size groups",
    tokenLabel: "Token",
    valueLabel: "Authored",
    resolvedLabel: "Resolved",
    usageLabel: "Use",
    unknownValue: "Unknown token",
    rules: [
      "Size roles represent fixed dimensions. Do not substitute spacing tokens for width, height, or icon size slots.",
      "Viewport sizes name three form-factor reference shells — compact (phone), medium (tablet), wide (desktop) — consumed per prototype through its flow.viewport declaration; they are not responsive breakpoint tokens.",
      "Icon sizes and control sizes are distinct roles. Keep icon glyph sizing separate from control hit-area sizing.",
      "Sizes that describe one component's structure belong in that component's own slots.",
    ],
    sections: [
      {
        title: "Viewports",
        summary:
          "Three form-factor reference shells. Prototypes pick their shell through flow.viewport; these are reference sizes, not breakpoints.",
        roles: [
          {
            label: "Compact viewport width (phone)",
            token: "--sbt-sys-size-viewport-compact-width",
            guidance: "Reference width for phone-form-factor screens.",
            preview: "width",
          },
          {
            label: "Compact viewport height (phone)",
            token: "--sbt-sys-size-viewport-compact-height",
            guidance: "Reference height for phone-form-factor screens.",
            preview: "height",
          },
          {
            label: "Medium viewport width (tablet)",
            token: "--sbt-sys-size-viewport-medium-width",
            guidance: "Reference width for tablet-form-factor screens.",
            preview: "width",
          },
          {
            label: "Medium viewport height (tablet)",
            token: "--sbt-sys-size-viewport-medium-height",
            guidance: "Reference height for tablet-form-factor screens.",
            preview: "height",
          },
          {
            label: "Wide viewport width (desktop)",
            token: "--sbt-sys-size-viewport-wide-width",
            guidance: "Reference width for desktop-form-factor screens.",
            preview: "width",
          },
          {
            label: "Wide viewport height (desktop)",
            token: "--sbt-sys-size-viewport-wide-height",
            guidance: "Reference height for desktop-form-factor screens.",
            preview: "height",
          },
        ],
      },
      {
        title: "Icon Sizes",
        summary: "Icon sizes set the glyph, not the area a person can tap.",
        roles: [
          {
            label: "Icon SM",
            token: "--sbt-sys-size-icon-sm",
            guidance: "Icons inside small labels and dense rows.",
            preview: "square",
          },
          {
            label: "Icon MD",
            token: "--sbt-sys-size-icon-md",
            guidance: "Icons next to body text and in buttons.",
            preview: "square",
          },
          {
            label: "Icon LG",
            token: "--sbt-sys-size-icon-lg",
            guidance: "Navigation and stand-alone icon buttons.",
            preview: "square",
          },
        ],
      },
      {
        title: "Controls",
        summary: "Control roles set heights and border thickness.",
        roles: [
          {
            label: "Control height SM",
            token: "--sbt-sys-size-control-height-sm",
            guidance: "Compact controls in toolbars and filters.",
            preview: "height",
          },
          {
            label: "Control height MD",
            token: "--sbt-sys-size-control-height-md",
            guidance: "Default buttons and inputs on pointer devices.",
            preview: "height",
          },
          {
            label: "Control height LG",
            token: "--sbt-sys-size-control-height-lg",
            guidance: "Main actions and touch-first controls.",
            preview: "height",
          },
          {
            label: "Control border width",
            token: "--sbt-sys-size-control-border-width",
            guidance: "Default control border.",
            preview: "height",
          },
          {
            label: "Control border width strong",
            token: "--sbt-sys-size-control-border-width-strong",
            guidance: "Focus and emphasized control borders.",
            preview: "height",
          },
        ],
      },
    ],
  },
  opacityGuides: {
    eyebrow: "Foundations",
    title: "Opacity Guide",
    lead:
      "Starter opacity guidance for state layers and transparent paints. Use state opacity roles for layering and color roles for transparent paints.",
    rulesTitle: "Opacity operating rules",
    opacityTitle: "Opacity and alpha roles",
    groupTitle: "Opacity groups",
    tokenLabel: "Token",
    valueLabel: "Authored",
    resolvedLabel: "Resolved",
    usageLabel: "Use",
    unknownValue: "Unknown token",
    rules: [
      "State opacity tokens describe layering strength; do not use them as color roles.",
      "Alpha color roles already include color and transparency. Use the named color role instead of combining color and opacity.",
      "Annotation opacity roles are for review tools only. Do not ship them in product UI.",
      "Transparent roles are intentional paint values and should not be replaced with display none or removed fills.",
    ],
    sections: [
      {
        title: "State Opacity",
        summary: "State opacity roles provide reusable strengths for state layers and annotations.",
        roles: [
          {
            label: "None",
            token: "--sbt-sys-state-opacity-none",
            guidance: "Fully transparent state layer.",
            kind: "opacity",
          },
          {
            label: "Subtle",
            token: "--sbt-sys-state-opacity-subtle",
            guidance: "Hover-strength layer.",
            kind: "opacity",
          },
          {
            label: "Medium",
            token: "--sbt-sys-state-opacity-medium",
            guidance: "Pressed or selected layer.",
            kind: "opacity",
          },
          {
            label: "Annotation medium",
            token: "--sbt-sys-state-opacity-annotation-medium",
            guidance: "Flow lines that are not selected.",
            kind: "opacity",
          },
          {
            label: "Annotation strong",
            token: "--sbt-sys-state-opacity-annotation-strong",
            guidance: "Flow lines that are active.",
            kind: "opacity",
          },
        ],
      },
      {
        title: "Alpha Color Roles",
        summary: "Alpha color roles are transparent paints with a fixed purpose.",
        roles: [
          {
            label: "Backdrop",
            token: "--sbt-sys-color-outline-inverse",
            guidance: "Dimmed layer behind dialogs in the Prototype Inspector.",
            kind: "color",
          },
          {
            label: "Transparent",
            token: "--sbt-sys-color-transparent",
            guidance: "Empty fill that keeps a paint slot.",
            kind: "color",
          },
        ],
      },
    ],
  },
  strokeGuides: {
    eyebrow: "Foundations",
    title: "Border Guide",
    lead:
      "Starter border guidance. Pair a width token with an outline color role instead of hardcoding border values.",
    rulesTitle: "Border operating rules",
    strokeTitle: "Border roles",
    groupTitle: "Border groups",
    widthLabel: "Width",
    colorLabel: "Color",
    valueLabel: "Authored",
    resolvedLabel: "Resolved",
    usageLabel: "Use",
    unknownValue: "Unknown token",
    rules: [
      "Border width and border color are separate token decisions. Do not hide a missing outline role inside a one-off border shorthand.",
      "Use hairline for separators and control-border width for controls; use strong width only where the component contract calls for emphasis.",
      "Outline color roles describe contrast level. Do not use outline colors as filled surfaces.",
      "A primary outline marks an action or a selection. Do not use it as a warning.",
    ],
    sections: [
      {
        title: "Neutral Strokes",
        summary: "Neutral strokes cover separators, panel borders, and controls.",
        roles: [
          {
            label: "Hairline low",
            widthToken: "--sbt-sys-spacing-hairline",
            colorToken: "--sbt-sys-color-outline-low",
            guidance: "Quiet separators and panel borders.",
          },
          {
            label: "Hairline default",
            widthToken: "--sbt-sys-spacing-hairline",
            colorToken: "--sbt-sys-color-outline",
            guidance: "Default card border.",
          },
          {
            label: "Control border",
            widthToken: "--sbt-sys-size-control-border-width",
            colorToken: "--sbt-sys-color-outline-contrast",
            guidance: "Default input and button border.",
          },
          {
            label: "Strong border",
            widthToken: "--sbt-sys-size-control-border-width-strong",
            colorToken: "--sbt-sys-color-outline-strong",
            guidance: "Emphasized control border.",
          },
        ],
      },
      {
        title: "Action And Status Strokes",
        summary: "Action and status strokes mark a selection or a problem.",
        roles: [
          {
            label: "Primary border",
            widthToken: "--sbt-sys-size-control-border-width-strong",
            colorToken: "--sbt-sys-color-primary",
            guidance: "Selected or focused element.",
          },
          {
            label: "Error border",
            widthToken: "--sbt-sys-size-control-border-width",
            colorToken: "--sbt-sys-color-error",
            guidance: "Invalid input, together with an error message.",
          },
        ],
      },
    ],
  },
  governance: {
    eyebrow: "Governance",
    title: "Storybook Architecture",
    lead:
      "This workspace is the design-system verification surface. Product source remains in tokens and design-system specs; Storybook proves the contract through browsable stories.",
    findingsTitle: "Discovered project conventions",
    workflowTitle: "Future development workflow",
    architectureTitle: "Folder contract",
    findings: [
      "Token prefix comes from .storybook/project.config.ts and uses three layers: ref, sys, and comp.",
      "Token inheritance is ref to sys to comp. Component tokens must never reference ref tokens directly.",
      "Starter evidence is intentionally small. Project-specific evidence should be added before broadening component coverage.",
      "Motion tokens and a named app grid class are not established yet, so Storybook does not introduce them.",
      "Component source and component stories are colocated under src/components/<component>/; page source and page stories are colocated under src/pages/<page>/.",
    ],
    workflow: [
      "Before creating a component story, check the component catalog and design-system/components/ and reuse an existing contract when available.",
      "If a state needs new visual semantics, add or approve sys and comp tokens first.",
      "Implement product components only after token mapping is confirmed.",
      "Every interactive component story should cover Default, Hover, FocusVisible, and Disabled when those states are evidenced.",
      "If evidence is missing, mark the state as missing instead of inventing the visual treatment.",
    ],
    folders: [
      "tokens/: CSS custom properties and the design-token source of truth.",
      "design-system/: architecture notes, tooling notes, and component specs.",
      "src/components/: component source, CSS, exports, and colocated component stories.",
      "src/pages/: page source, page CSS, and colocated page stories.",
      "src/stories/: foundations, governance, and shared Storybook guide content.",
      "src/stories/foundations/: token and foundation stories.",
      "src/stories/governance/: governance and workflow stories.",
      "src/storybook/: Storybook tooling only.",
    ],
  },
  componentCatalog: {
    eyebrow: "Governance",
    title: "Component Catalog",
    lead:
      "A browsable index of Storybook component categories, semantic roles, assembly hints, and AI-readable metadata used by every component story.",
    statsTitle: "Catalog coverage",
    categoriesLabel: "Categories",
    componentsLabel: "Components",
    metadataLabel: "AI metadata",
    metadataValue: "title, purpose, useWhen, dependencies, keywords",
    tableHeaders: {
      component: "Component",
      role: "Role",
      useWhen: "Use when",
      dependencies: "Dependencies",
      keywords: "Keywords",
    },
    emptyDependencies: "None",
  },
};
