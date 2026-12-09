# Typeface Plan

Most of what a product screen shows is type, and the typeface is the first thing that makes two tidy screens look like one template: an unplanned product arrives in the system face at the default weights, with figures in whatever the Chinese face happens to carry. Decision 5, Type, therefore records more than a family name. It records which faces, why these for this audience, how they reach the user's device, and what the screen shows when they do not.

This file holds where a typeface comes from, what each kind of Chinese typeface says, the choice between system faces and loaded ones, the plan that is recorded, how the comparison page shows a typeface honestly, and how `build` and `review` use the plan. Sizes and contrast between sizes are in [visual-craft.md](visual-craft.md) › Type Contrast And Chinese Typography; the typescale roles and tiers are in [md3-token-method.md](md3-token-method.md) › Type.

## When To Read

| Moment | Read |
| --- | --- |
| `discover`, giving each candidate its type | Where The Typeface Comes From; Kinds Of Chinese Typeface; System Or Loaded; The Plan |
| `discover`, building the comparison page | Showing The Typeface Before It Is Chosen |
| `build` or `fix`, when text is styled or a font is about to be added | Using The Plan |
| `review` | Typeface Checks |

## Where The Typeface Comes From

In this order. It is [design-direction.md](design-direction.md) › Where Answers Come From, read for type.

1. **Brand evidence.** The brand guide, the face beside the logo, the existing product. A licensed brand face is used as its license allows: record whether the license covers the web, an app, or both.
2. **The platform.** A native app uses the platform's system faces for body and data text unless brand evidence says otherwise; a face for the brand role alone can still ship when the voice calls for it (System Or Loaded). The user's text-size setting and every system control already use the system faces.
3. **The audience and the task.** What has to be read, at what size, for how long. Older readers need an open, regular-weight face at a larger size. Scanning data needs figures that line up and cannot be mistaken for each other. Long reading can take a 明體 on a high-density screen.
4. **The voice.** The kind of face as part of the design concept (next section). It comes last and still needs a reason from 1 to 3.

A face chosen because it "looks premium" has no reason yet: translate the word first ([visual-craft.md](visual-craft.md) › Feeling Words Into Moves).

## Kinds Of Chinese Typeface

| Kind | Reads as | Suits | Watch for |
| --- | --- | --- | --- |
| 黑體 (sans) | Neutral, current, a tool | Interfaces, data, small sizes | Every default product uses it, so the character has to come from size contrast, weight, spacing, and the figure face |
| 明體／宋體 (serif) | Calm, literary, authoritative | Headlines, a lead figure, long reading at 16px and larger | Its thin horizontal strokes break up under about 14px and on low-density screens; not for dense tables |
| 圓體 (rounded) | Friendly, soft, young | Lifestyle, food, children; headings and buttons | Reads as a toy beside money, health, or legal content |
| 楷體 (regular script) | Formal, traditional, written by hand | One name, one quotation, a certificate-like moment | Not interface text; weak at small sizes |
| Display and handwriting | One personality | One headline, or the logo lockup | Never body text; many have incomplete character sets, and a missing character falls back to another face in the middle of a line |

- **Body and data text is 黑體 or 明體.** Any other kind appears only in the brand role: a headline or the lead figure.
- **At most two families:** one for the brand role and one for the plain role, or one for both. A third is a figure face (below), nothing else.
- **Weights.** Two weights for Chinese text, three on the whole screen at most. Every weight in use has to exist in the face: a bold the browser thickens by itself is a failure, not a weight.

### The Latin And Figure Face

In a product that shows numbers, the figures are read more than the words. Choose the face they are set in.

- Put the Latin face first in the stack, so figures and Latin words use it and Chinese characters fall through to the Chinese face.
- Choose it for its figures: lining and tabular, a zero that is not a letter O, a one that is not a lowercase L.
- Match it to the Chinese face by eye on a real line, such as 「手沖濾杯 NT$680 ×2」: the same apparent weight, and figures that sit level with the Chinese characters, neither taller nor visibly smaller.
- One Latin face. A monospace face is added only where digits must line up outside a table (a code, a timer).
- **The platform's own Latin face** is written `system-ui`, before the named Chinese face: `system-ui, "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif`. It is SF Pro on Apple (checked on one Mac, 2026-12-04), and Segoe UI on Windows and Roboto on Android as general knowledge. In Chrome on macOS, `system-ui` alone set Chinese in another face than PingFang TC, `-apple-system` did not reach SF Pro, and `"SF Pro"` by name showed only because it had been installed separately (checked 2026-12-04). Windows and Android were not checked: where a platform's `system-ui` carries Chinese characters it would draw them ahead of the named face, and the comparison page says so when that happens.

## System Or Loaded

| | System faces | A loaded face |
| --- | --- | --- |
| What users see | Each platform's own face: Apple, Windows, and Android differ | The same face everywhere |
| Cost | None | Font files to ship. A Traditional Chinese face holds thousands of characters, so one weight is megabytes: measure the files, never quote a size from memory |
| Where character comes from | Size contrast, weight, spacing, and the figure face | The face carries part of it |
| Risk | Metrics differ by platform: check each one the audience uses | A flash of the fallback face, the license, and rare characters (names of people and places) that the face lacks |

- **Default:** system faces for body and data text. Load a face for the brand role when the voice calls for it, and say what it costs.
- **A loaded Chinese body face** needs a recorded reason and the measured size of what the first screen loads. It ships as subsets split by `unicode-range`, or it is not loaded.
- **Self-host.** Font files live in the project. Do not link a font service: it fails offline and tells a third party who opened the page.
- **Name every fallback.** A stack lists the intended face, then the system face of each platform the audience uses, then a generic family. The generic family at the end does not choose the Chinese fallback: in Chrome on macOS, `"Helvetica Neue", serif` showed Chinese text in PingFang TC, a 黑體, where a 明體 was meant (checked 2026-12-04). The Chinese face is always named.
- **Test the rare characters** the product will show, in the loaded face, before recording it.

System Chinese faces, as a starting point only. The Apple row was checked on one Mac on 2026-12-04; the other rows are general knowledge. What a given computer can show is checked by rendering, not from this table.

| Platform | 黑體 | 明體 | 楷體 |
| --- | --- | --- | --- |
| Apple (macOS, iOS) | PingFang TC | Songti TC | Kaiti TC |
| Windows | Microsoft JhengHei | PMingLiU | DFKai-SB |
| Android | Noto Sans CJK, reached through `sans-serif` | None to rely on | None |

## The Plan

The typeface plan is recorded in `DESIGN_DIRECTION.md` › Material Design 3 Token Plan › Typescale, above the typescale roles. It is part of decision 5.

| Item | Records |
| --- | --- |
| Brand role face | The Chinese face and the Latin face for headlines and the lead figure, with the reason and its source |
| Plain role face | The same for body and data text |
| Figure face | Which face sets figures, and where they are tabular |
| Weights in use | Each weight and what it is for |
| Font stacks | The two stacks in order, as the values of `--md-sys-typescale-brand-font` and `--md-sys-typescale-plain-font` |
| Delivery | `system faces only`, or the files that ship: path, format, the measured size of each, and what the first screen loads |
| License | The license name and the page it was read on, with the date, and what it covers (web, app, embedding) |

```css
--md-sys-typescale-brand-font: "Noto Serif TC", "Songti TC", "PMingLiU", serif;
--md-sys-typescale-plain-font: "Inter", "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif;
```

- A license is read at its source in this session and linked. A license remembered and not read is written `unverified`. System faces used from the platform ship with it: write `system faces, no license to record`, and never copy their files into the product or into `product-design/fonts/`.
- The plan and the type character ([md3-token-method.md](md3-token-method.md) › Type) are confirmed together when the PM chooses a direction whose demo showed the intended faces. When the demo showed a substitute, the face stays `unconfirmed`: the PM has not seen it. When a row covers two platforms and the page showed only one, give each its state: `confirmed (iOS) / unconfirmed (Android)`.

## Showing The Typeface Before It Is Chosen

A PM cannot choose a typeface from its name. The comparison page has to show it, or say plainly that it does not.

1. **Each candidate names its faces** in its facts, with the reason, and puts the intended families first in its `--md-sys-typescale-brand-font` and `--md-sys-typescale-plain-font`: a Latin or figure face when there is one, then the Chinese face, then the fallbacks. In the page's 字型 row each intended name is marked (`data-face`), spelled as in the stack. Only names are marked: `system-ui` and the other generic families cannot be checked, so the row says them in words (「數字與英文用各平台的系統字，iPhone 是 SF Pro」) and marks the Chinese face. A face for a platform the page is not opened on (Noto Sans CJK TC for Android, on a Mac) goes after the marked faces in the stack and is written in the row without a mark: 「Android 用 Noto Sans CJK TC，這頁看不到」.
2. **The page shows a face for real in two cases only:** the computer that opens the page has it installed, or its files are in the project under `product-design/fonts/` and the page loads them with `@font-face` from that relative path. Both work offline. The page never loads a font from the network.
3. **The page says what it is showing.** Its script checks, for each face the candidate marks as intended, whether this computer has it, and writes the result under the candidate: 「這台電腦有預定的「Songti TC」「PingFang TC」，現在看到的就是。」 or 「這台電腦沒有預定的「Noto Serif TC」，現在改用「Songti TC」顯示。」 It also reports a marked name that is missing from the stack, an intended face that sits behind another face in its stack and so never shows, and a generic family at the front of a stack that draws the Chinese characters itself. The PM's computer decides, not the one the page was built on, so this line is written when the page is opened.
4. **Font files get into `product-design/fonts/` three ways:** the PM supplies the brand's files; an openly licensed face is downloaded after the PM agrees, with its size and license stated in the question; or not at all. Never download or add a font silently. When the license page or the file cannot be reached in this session, the question says so: the license name as remembered, `unverified`, and the size unknown until the files are downloaded. These files are for the comparison: shipping a face in the product is the Delivery row of the plan.
5. **A candidate whose point is its typeface** (a 明體 headline against a 黑體 one) needs a face of that kind on screen. When the intended face is missing, put a face of the same kind that this computer has next in the stack, so the demo shows the kind, and let the page say which face it is. A candidate that is about 明體 and is shown in 黑體 is misleading: fix the stack before the PM sees it.
6. **Look before showing.** Render the page and read the line under each candidate ([visual-craft.md](visual-craft.md) › Look At The Result).

Whether a browser has a face cannot be asked directly: in Chrome, `document.fonts.check()` answered true for faces that were not installed (checked 2026-12-04). The page's script measures a line of text in the named face against the generic families instead; a face is there when the measurement changes. The measurement cannot tell which face in a stack supplies the Chinese characters when a Latin face comes first, which is why the candidate marks its intended faces and the script checks those.

## Using The Plan

In `build` and `fix`:

- **Use the two stacks through their tokens.** Text takes `--md-sys-typescale-brand-font` or `--md-sys-typescale-plain-font`, or the mapped existing tokens, never a family written into a component.
- **Ask before adding a font.** No font file, font package, or link to a font service is added to the project without asking, and the question states the size and the license. This is the same rule as for an animation dependency.
- **No weight the face lacks.** Use the weights the plan lists. When a design needs another, it is a change to the plan (SKILL.md › Authority), not a `font-weight` typed into a rule.
- **Figures** use the figure face and `font-variant-numeric: tabular-nums` where the plan says.
- **A loaded face** is declared with `font-display: swap`, and only the faces the first screen needs are loaded early.
- **On a native platform,** text follows the user's text-size setting (Dynamic Type, `sp`), and the plan says which roles stop growing and where.
- **Without a recorded plan** (an older direction, or no direction): use the faces the product already uses, invent no plan, and add no font.

## Typeface Checks

The craft checklist's V14 ([visual-craft.md](visual-craft.md) › The Craft Checklist) passes when, on the rendered screen:

- text is shown in the recorded face, or in the fallback the plan names for this platform;
- every weight on the screen is one the plan lists, and none is thickened by the browser;
- figures use the recorded figure face and are tabular where the plan says.

Check that each recorded face is there with the test the comparison page uses (a line measured in the named face against the generic families), in the order of the element's computed `font-family`; when the host cannot run it, read the stack from source and say the face was not seen. V14 is not applicable when the direction records no typeface plan: say so in one sentence and offer to add it, and do not invent a plan in order to check it.

In `review`, a V14 failure is a finding like any other craft failure: P2, or P1 when text on a core-task screen cannot be read as a result (a missing character shown as a box, a weight that fills in at its size). A product that uses the system faces with no recorded plan is not a finding.
