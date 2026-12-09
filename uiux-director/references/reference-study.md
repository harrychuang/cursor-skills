# Reference Study

A PM who says 「我喜歡這個 App 的感覺」 is pointing at something real that neither of you has named. Recording it as "borrow: clean layout" loses it, and the result is the template the PM was trying to get away from. A reference study finds what on the reference produces the quality the PM likes, as things that can be counted or measured, and turns each one into a move for this product.

It applies to liked references only: someone else's website, app, or screenshot. Brand materials are evidence and are read for what they decide ([product-research.md](product-research.md) › Start From The PM's References, step 1).

## When To Read

| Moment | Read |
| --- | --- |
| `discover`, working through the PM's liked references | The whole file |
| Any mode, when the PM supplies a screenshot or names a product as a reference | The whole file; a change to a confirmed entry is asked about first (SKILL.md › Authority) |
| Drafting candidates from a studied reference | From Reading To Move |

Study at most three references in depth, the ones the PM cares about most. The others keep their Borrow and Not borrow entries without measurements.

## What To Read

Start from what the PM said they like, then read the reference for what could be producing it. Each reading is a count or a ratio.

| Reading | What to count or measure | Decision it informs |
| --- | --- | --- |
| Composition | What leads the screen, from the table in [visual-craft.md](visual-craft.md) › Composition, and how much of the first viewport it takes | Hierarchy, and the design concept |
| Type contrast | The lead text's size divided by the body text's size; how many text sizes; how many weights | Type (the type character) |
| Typeface | The kind of face for the lead and for the body ([typeface-plan.md](typeface-plan.md) › Kinds Of Chinese Typeface); whether figures are tabular | Type (the typeface plan) |
| Spacing rhythm | The three distances (inside a group, between groups, between sections) and their ratio | Density |
| Density | Primary items in the first viewport; the height of one row | Density |
| Color proportion | The share of the area that is neutral, tinted neutral, and chromatic; how many hue groups; where the accent sits | Color roles |
| Shape and surface | Corner size against component height; how regions are separated (space, tone, line, shadow) | Surface |
| Alignment | The left edges in the main column | A craft check, V5 |
| Motion, on a live product only | What moves on the core action, and for about how long | Motion |

Read only the rows that could produce what the PM likes: two to four of them. A study that fills every row has stopped listening to the PM.

| The PM says | Usually produced by |
| --- | --- |
| 乾淨, 清爽 | Color proportion (little chromatic area, few hue groups), few text sizes, a wide gap between sections |
| 有質感, 高級 | Type contrast, the typeface, a steady spacing rhythm, restrained shape |
| 一眼就看懂 | Composition and how much of the viewport the lead takes, few primary items |
| 專業, 資訊很多但不亂 | Alignment (few left edges), tabular figures, a tight and regular rhythm |
| 親切, 好上手 | Round shape, larger rows, everyday wording, one clear action |

The table is a starting point. What the PM points at on the screen decides.

## How To Measure

Three sources, most exact first. Write each reading with its label.

1. **A live page the host can open in a browser tool.** Read computed styles and element boxes: font sizes, line heights, margins, corner radii. Label: `measured (live page)`.
2. **A screenshot file.** Run the script, then match its bands to what the image shows by their positions. Label: `measured (screenshot)`.

   ```bash
   node <skill>/scripts/reference-measure.mjs product-design/references/bank-home.png
   node <skill>/scripts/reference-measure.mjs shot.png --scale 3 --region 0,180,1170,1600
   ```

   It reports the image size and scale, the share of the area each color takes with the neutral, tinted, and chromatic totals and the hue groups, the content bands down the screen with the gap after each, and the left edges they start at. `--region` limits it to the interface when the screenshot holds photos or a keyboard. It reads PNG; convert another format first (`sips -s format png in.jpg --out out.png` on macOS).
3. **An image seen only in the conversation,** or one the script cannot read. Estimate by eye, in counts and ratios only: how many sizes, how many hues, "the lead is about three times the body". Label: `estimated`. Do not write pixel values from an estimate.

Reading the script's output:

- **A band is a row of text or detail, not a container.** The sides of a card, a flat filled block, and a hairline are not bands, so a gap is the distance between contents, which is how [visual-craft.md](visual-craft.md) › Spacing Rhythm measures.
- **Band height is ink height, not font size.** On screens with a known stylesheet (PingFang TC, 2026-12-04), Chinese text gave a band about 0.93 to 0.95 of its font size (13px → 12pt, 16px → 15pt, 22px → 21pt) and figures alone about 0.75 (32px → 24pt, 48px → 36pt). A comma or a currency sign makes a figure band taller (「12,480」 at 48px → 43pt), and a line that holds Chinese and figures is as tall as the Chinese. Compare Chinese with Chinese and plain figures with plain figures; a ratio between two bands of the same kind is the size ratio. When the figures share their lines with Chinese (a name on the left, an amount on the right), run the script again with `--region` around the figure column, and around the lead figure, so each is measured alone; the region is in pixels of the original image.
- **The three distances** are the gap sizes that repeat: the smallest that repeats is inside a group, the next is between groups, and the largest is between sections. Check each against the image before recording it.
- **The scale** is taken from the image width when it matches a common screenshot size. When the script says it assumed 1, pass `--scale`, or record ratios only.
- **Shares are of the whole image.** A photo or a map counts as color. Use `--region`, and say which region.

## From Reading To Move

1. **Tie each reading to what the PM likes.** 「乾淨」 on this reference is "one hue group on 2% of the area, three text sizes, and sections four times further apart than rows", not "clean layout".
2. **Borrow the relation, not the number.** The reference sets body text at 13px for young professionals; this product's older readers need 18px. What carries over is "the lead is three times the body, in two weights", not 13px.
3. **Check it against this audience.** A reading that works against the brief (a density too high for these readers, a contrast too low) is not borrowed: say so to the PM with the reason, and record it under Not borrow.
4. **Never borrow identity:** the logo, the signature hues, the illustration style, the product's name or its distinctive wording. Proportions and structure are not identity; the exact colors are.
5. **Tell the PM what was found,** in two or three sentences, before drafting candidates, and ask whether that is it: 「你說喜歡它很乾淨。量下來主要是三件事：整個畫面只有一種強調色，面積不到 3%；字只有三種大小；區塊之間的距離是區塊內的四倍。你喜歡的是這幾點嗎？」 A PM who hears why they like something can agree or correct it, and the correction is worth more than the measurement. In `discover` this goes in the same message as the research summary, and one answer confirms both ([product-research.md](product-research.md) › Output).
6. **Record it once the PM agrees or corrects,** in `PRODUCT_BRIEF.md` › PM References › Reference Study, one row per reading, and write the resulting move into that reference's Borrow cell in Liked References. A brief without a Reference Study table gets the one in [../assets/PRODUCT_BRIEF.template.md](../assets/PRODUCT_BRIEF.template.md), under PM References.

Each candidate direction that draws on a studied reference names the reading it carries in its reference entry ([design-direction.md](design-direction.md) › Draft the candidates, step 4). A candidate does not have to carry all of them: two candidates can take different readings from the same reference. A candidate that keeps a relation only in part (a lead figure two and a half times the body where the reading said three) says so in that entry, with the reason, so the PM does not take it for the relation they agreed to.

## Limits

- A screenshot is one state of one screen. A product's rhythm is better read from two or three of its screens.
- The bands assume a screen that is mostly flat color. On a photo-heavy screen they follow the photos; the script says so when the most common color covers under 40% of the area.
- A label closer than 8pt to the curved end of a chip or a button can come out taller than its ink. Check a band that looks too tall against the image.
- The neutral and chromatic thresholds are rules of thumb. A very light tint counts as neutral.
- Nothing here measures motion, wording, or how the product feels in use. Those are observed on the live product and written as observations.
