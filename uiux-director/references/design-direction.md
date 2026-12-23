# Design Direction

Use this in `discover` to turn a confirmed brief into a direction the PM can see and choose, and in `build` and `review` to read what was chosen. The result is `DESIGN_DIRECTION.md`, created from [../assets/DESIGN_DIRECTION.template.md](../assets/DESIGN_DIRECTION.template.md). `anti-ai-style` treats this file as the product's recorded Design Direction.

## Where Answers Come From

In this order of preference:

1. The audience and core tasks in `PRODUCT_BRIEF.md`.
2. Design evidence: the brand guide, the logo, Figma, the existing product as rendered, existing tokens.
3. Platform conventions (iOS, Android, the web) and domain conventions from the research.
4. Taste, last, and only with a stated reason.

A feeling word from the PM (沉穩, 專業, 溫暖, 高級, "modern", "clean") is welcome as an input and is never a reason by itself. Translate it: ask what it has to make this audience feel or do, turn that into concrete moves, and record the word with its meaning and moves ([visual-craft.md](visual-craft.md) › Feeling Words Into Moves). Each move then draws its reason from 1–3. A choice whose only reason is still the word is a default with a reason attached afterward.

Once a direction is recorded, a choice its documents do not answer goes to the product's design principles first: they are these four sources weighed once for this product ([design-principles.md](design-principles.md) › Deciding With Principles).

Taste comes last as a source of reasons, not as a goal. A direction that is correct and has no character has not finished the job: every direction states a design concept and one or two signature elements (Concept And Signature below).

## The Eight Decisions

The decisions and their order come from `anti-ai-style/references/decisions.md`; each one constrains the next. Write each as one sentence that names its source or audience reason.

| # | Decision | The question | Recorded in `DESIGN_DIRECTION.md` |
| --- | --- | --- | --- |
| 1 | Genre | What kind of screens are these, and what does the user do on them? | Design Decisions |
| 2 | Content | Which real objects appear, how many, and what are the longest and emptiest cases? | Design Decisions |
| 3 | Hierarchy | What does the eye land on first on the core-task screen, and what second? | Design Decisions |
| 4 | Density | How much must be visible at once, and how much breathing room does this audience need? | Density Profile |
| 5 | Type | Which families, which typescale roles, which roles get weight, and how far the lead text stands from the body text? | Token Plan › Typescale, including its typeface plan and its Character row |
| 6 | Color roles | What is each color for; where does the accent appear and where never? | Token Plan › Key Colors, System Color Roles, Extension Roles |
| 7 | Surface | How are regions, sections, and items separated; what is elevated; are shapes sharp, soft, or round? | Token Plan › Surface And Elevation, and Shape with its Character row |
| 8 | Motion | How does the product move: which changes move and what each motion is for, how fast and how far, and what never moves? | Token Plan › Motion, including its Character rows |

Decision 8 is a design decision like the others, not an afterthought: the director is also the product's motion designer, and the product's motion character is chosen for its audience ([motion-design.md](motion-design.md)).

Finish with Not Doing: the two or three defaults most tempting for this product, named in advance so they do not arrive unannounced.

## Concept And Signature

The eight decisions make a direction correct. They do not make it recognizable: two products in one category can answer all eight sensibly and still look alike. So every candidate, and the chosen direction, also states:

- **A design concept:** one sentence saying what the look expresses and what the screen puts first, for this audience and core task. It is not a style name.
- **One or two signature elements:** recurring, recognizable treatments of the product's own content, each with where it appears, where it never appears, and a source or audience reason. Each passes the removal test and the swap test. Decoration is never recorded as a signature.
- **Intended feel:** the PM's feeling word, when there is one, with what it means for this audience and the moves that carry it.

How to write them, with examples and the two tests: [visual-craft.md](visual-craft.md) › Feeling Words Into Moves and › Concept And Signature. They are recorded in `DESIGN_DIRECTION.md` › Concept And Signature, a section of its own. The eight decisions keep their names and numbers, so `anti-ai-style` reads the file exactly as before and treats the concept and signature as part of the recorded direction, not as tells.

After the direction is confirmed, `build` puts the recorded signature elements on every core-task screen it makes, or says in one sentence why one does not apply to that screen.

## Design Principles

The concept says what the screen is like, and the eight decisions say what was chosen. Neither says how to choose in a case nobody has met yet. So the direction also records three to five design principles: each names which of two defensible options this product takes, what it gives up for that, the audience, task, or evidence reason, and one case from this product that it decides. They are listed in priority order, and the earlier one wins when two disagree.

- **Drafted before the candidates.** Principles come from the audience and the task, not from a look. Every candidate follows the same set and differs in how it carries them out.
- **Five tests.** A principle takes a side another product could refuse, costs something, comes from this audience, decides a real case, and is not a decision or a universal rule restated. 「簡單易用」 fails the first test and is never recorded.
- **Recorded in their own section,** `DESIGN_DIRECTION.md` › Design Principles, between Concept And Signature and Design Decisions. The eight decisions keep their names and numbers.

The tests, where to look, examples, how they are confirmed, and how `build` and `review` use them: [design-principles.md](design-principles.md).

## Density Profile: Breathing Room

Breathing room is not "more whitespace". `anti-ai-style` lists inflated whitespace as a generic AI-look tell. Breathing room is spacing that fits how this audience reads and acts, written as numbers so the next agent can apply and check it.

### 1. Read the audience signals

| Signal in the brief | Points toward |
| --- | --- |
| Comparing many items at once; expert users; daily or intraday use; pointer and keyboard | compact |
| Mixed tasks; regular users; a mix of reading and acting | regular |
| Reading and deciding calmly; infrequent use; novices or older users; touch input; anxious or high-stakes decisions | spacious |

When signals conflict, the core task decides: the density that makes the most frequent core task easiest wins. Different regions can differ (a compact table inside a regular page) when the direction says so.

### 2. Choose the level and fill the values

Start from the per-level table in [md3-token-method.md](md3-token-method.md) › Density And Layout, then fill every row of the Density Profile:

| Value | What to decide | Material Design 3 term |
| --- | --- | --- |
| Spacing scale | The base unit and the ladder steps in use | spacing ladder labels |
| Gap between related elements | Space inside a group: label and value, rows of one list | `gap-stack-*` / `gap-inline-*` |
| Gap between sections | Space between the sections of a screen: the largest of the three distances in [visual-craft.md](visual-craft.md) › Spacing Rhythm | ladder label, e.g. `2xl` |
| Body text size / line height | The size most text is read at | typescale role |
| Maximum content width | Where line length or table width stops growing | — |
| Primary items visible in first viewport | The count with real content at the target viewport | — |
| Component height density | Default or tighter controls and rows | M3 density scale `0` to `-3` |
| Layout margins | Outer margins per window size class | window size class margins |

Every row carries an audience or task reason.

### 3. Check with real content

- **Squint.** One element leads on the core-task screen, one follows.
- **Edge content.** The longest name, a zero, an empty list, an error all keep the layout intact.
- **First viewport.** Count the primary items with real content at the target size. If the count misses the target, change density, not font size alone.

### When the reason is a feeling word

When a value's only reason is a feeling word ("more whitespace feels premium", "tighter looks professional"), do not discard the word. Find what it means for this audience ([visual-craft.md](visual-craft.md) › Feeling Words Into Moves), then give the value an audience or task reason, or change the value.

### Examples

Professional traders and retired investors need opposite densities for the same kind of product:

| Field | Professional traders (compact) | Retired investors checking weekly (spacious) |
| --- | --- | --- |
| Reason | Scan many quotes quickly during market hours | Read calmly; larger targets and text reduce errors |
| M3 density scale | −2 | 0 |
| Gap between related elements | `gap-stack-2xs` to `gap-stack-xs` (4–8px) | `gap-stack-sm` to `gap-stack-md` (12–16px) |
| Gap between sections | `md` (16px) | `2xl` to `3xl` (32–40px) |
| Body text role | `body-medium` (14/20) | `body-large` raised to a custom step `body-large-plus` (18/30) for older readers |
| Primary items visible in first viewport | 15 or more quote rows | 5–6 holdings |
| Spacing scale | 4px base; `2xs`–`xl` | 4px base; `xs`–`3xl` |
| Maximum content width | Full width; columns grow with the window | 720px for reading areas |
| Layout margins | 16px compact window, 24px wider | 16px compact window, 24px wider |

## Candidate Directions And The Comparison Page

The PM chooses by looking, not by reading adjectives. Build `product-design/direction-comparison.html` from [../assets/direction-comparison.template.html](../assets/direction-comparison.template.html).

### Draft the candidates

Before the candidates, draft the product's design principles from the confirmed brief and research ([design-principles.md](design-principles.md) › Drafting). Every candidate below follows all of them; a candidate that would break one is changed, or the principle is.

1. Draft two or three candidates that differ in a way that matters to this audience. Start from composition, not color: what leads on the core-task screen, how the content is grouped, and how the key figure or object is shown ([visual-craft.md](visual-craft.md) › Composition). Density, type, color, and shape follow from that.
   - At least one candidate has a different composition from the others. Candidates never differ in hue alone; do not pad the set with a third that only changes color.
   - Label each candidate 穩健 (steadier: close to what the category already does) or 大膽 (bolder: easier to remember, further from the category's habits). Offer at least one of each, so the PM always sees one safe option and one that takes a position.
2. Give each candidate a short name, a design concept in one sentence, and one or two signature elements (Concept And Signature above). When the PM gave a feeling word, each candidate is one way of carrying it out, and the candidates use different means: what leads, how things are grouped, the order they are read in, what is left out, or the voice of the copy. Two candidates never share a signature idea; three ways of making one number large are one idea.
3. Fill its Density Profile values and its Material Design 3 choices: key colors with their source or audience reason (run `palette` for each candidate and take every ratio from its output, [color-system.md](color-system.md)), the main system color roles, extension roles, the typefaces with the reason for each ([typeface-plan.md](typeface-plan.md)), the typescale roles in use, and the shape steps in use ([md3-token-method.md](md3-token-method.md)). Give it a motion character as well: tempo, easing, travel, and choreography, with the duration and easing tokens it uses ([motion-design.md](motion-design.md) › Motion Character). Two candidates for different audiences do not move alike. When a candidate's spacing falls between two density levels, record the level of its core-task screen and note the value that departs from it. When it has not come up, ask whether the product needs a dark theme ([color-system.md](color-system.md) › Dark Theme). Ask it, together with a font file the page would need ([typeface-plan.md](typeface-plan.md) › Showing The Typeface Before It Is Chosen), in one message once the candidates are drafted and before the page is built; log the answers in `DECISION_LOG.md` and copy them into the Direction Summary when `DESIGN_DIRECTION.md` is written.
4. Attach at least two real reference products to each candidate: the name, the source URL, what to borrow, and what not to borrow. Put the PM's own liked references first where they fit the candidate, then references from research; when research was skipped or found fewer, attach the ones there are ([product-research.md](product-research.md) › Output). A candidate that draws on a studied reference names the reading it carries, as a relation and not as the reference's own numbers, and says so when it keeps the relation only in part ([reference-study.md](reference-study.md) › From Reading To Move). Link to sources; show images only when the PM supplied them (from `product-design/references/`).

### Build the demo

- **Same content, same primary action.** Every demo shows the same items, figures, and main action, so the comparison stays fair. Use the PM's own core-task screen when the product exists: its real content. For a new product, draft the content from `PRODUCT_BRIEF.md`, realistic and uneven, and label it as sample data. The shared content includes the edge cases a real list has, such as the longest name and a zero or a negative value; empty and error states are not part of the comparison. An action repeated on every row is a secondary control (outlined or text); the filled primary appears at most once per region.
- **The principles after the demos.** Below the candidates, the page lists the drafted design principles in priority order: each with its name, what it chooses over what, its reason, and where it shows in the demos. They are the part that is the same in every candidate. The demos stay in the first viewport, because the PM chooses by looking, and a line in the page header links down to the principles.
- **Its own composition.** Each demo has its own markup and arranges that content its own way. The template's three examples show one list of regularly bought products as a list, as groups with subtotals, and led by one large figure; replace them with compositions that suit this product.
- **Tokens only.** Each candidate is one CSS block of `--md-sys-*` values plus `--md-comp-*` slots that alias them (for example which spacing step list rows use, or which corner step the main button uses). The demo markup and its CSS use only `var(--md-sys-*)` and `var(--md-comp-*)`: no hex values and no `--md-ref-*`. This governs color, type size, spacing, shape, and the durations and easing curves of motion; font weights, proportions in `em`, `%`, or `fr`, and `calc()` over tokens need no slot.
- **It moves.** Each demo plays one change that belongs to the core task, in that candidate's motion, when the viewer presses the demo's primary action: a panel opening, a row expanding, a step changing. Entering and leaving have their own duration slots, and leaving is not the longer one. Nothing on the page moves until the viewer presses something: no entrance animation, no autoplay, no loop. With reduce-motion on, the change happens at once or as a plain fade. The page's inline script does two things only, switching a demo between its two states and reporting the typeface (below); every duration and curve stays in the candidate's tokens. List the candidate's motion character among its facts.
- **A finished screen.** Each demo is the screen as it will ship, not a sketch of it: the choice confirms what it shows, and `build` is held to that finish (The Reference Screen below). Draw the whole screen at the device viewport: on a phone the system bar area (time and battery, drawn plainly), then the top bar with its actions, the product's navigation, and content to the bottom edge. The navigation is the one the product has, or one drawn from the core tasks; its items are the same in every candidate and are settled in the experience map step, while its look belongs to the candidate. Icons come from one family, drawn as inline SVG (each `<symbol>` once, `<use>` in every demo) or taken from the project's own icon files, with the stroke and corners of the candidate's shape character; never emoji. Draw what the content has: a trend as a chart from the sample data, a photo or an illustration as the product's own file copied to `product-design/direction-assets/` and loaded by relative path (a third-party image only when the PM supplied it). Draw the signature elements as they will ship, and keep the small things a shipped screen has: units, the time a figure is as of, the selected tab, the separators the shape character names. No part is a placeholder: no empty box, no letter in a square, no line of text standing for a chart or an image.
- **Checked like a built screen.** Before showing the page, render each demo at the device viewport at rest and open, run checks V1 to V11 and V13 of the craft checklist on both ([visual-craft.md](visual-craft.md) › The Craft Checklist), and fix every failure. Two finished candidates are better than three rough ones: when time is short, draw two.
- **The audience's device.** Draw each demo at the viewport of the primary device in the brief. Phone demos sit side by side, as the template shows. For a desktop product, give each demo its full width, stack the candidates, scale a demo down when the window is narrower than it, and open the page with the three demos scaled down side by side, so the PM still compares them at a glance.
- **Told apart without color.** The page shows the candidates in greyscale when `#no-color` is added to its address, and has a link for the PM to do the same. Render both views and look at them before showing the page ([visual-craft.md](visual-craft.md) › Look At The Comparison Page), and press each demo's primary action to check its open state and its motion ([motion-design.md](motion-design.md) › Check The Motion). When two candidates cannot be told apart in greyscale, change a composition, not a hue.
- **Works offline.** No font service, CDN scripts, or remote images. A typeface shows for real when the computer that opens the page has it installed, or when its files are in `product-design/fonts/` and the page loads them by relative path; no font file is added without asking the PM.
- **Honest about the typeface.** Each candidate marks the faces it intends, and the page writes under the candidate, when it is opened, whether this computer has them and which face stands in when it does not. Read that line for every candidate before showing the page. When a candidate is about a kind of typeface and a face of another kind stands in, fix the stack first ([typeface-plan.md](typeface-plan.md) › Showing The Typeface Before It Is Chosen).
- **Say what stands in.** When the real material of an element does not exist yet (a 3D model, an illustration set, photography), the nearest real asset the product has stands in for it, and the notice under the page header names it: 「角色目前用平面插圖代替，正式版是 3D 模型。」 The notice also says which content is sample data, and that screens built in the chosen direction reach the finish of its demo. Never call a demo a sketch or not the final design.
- **Not a tell itself.** The page follows the same rules it demonstrates: no unchosen gradients, glass, or stacked border-shadow cards, and no decorative emoji. Run `node <anti-ai-style>/scripts/scan_ai_tells.mjs product-design/direction-comparison.html` when `anti-ai-style` is available.

### Let the PM choose

1. Tell the PM where the file is and how to open it, summarize the candidates in two or three lines each in the conversation, and list the design principles ([design-principles.md](design-principles.md) › Confirming, step 2), asking: 「這幾條設計原則，有沒有哪一條不對，或少了什麼？」
2. Ask once more: 「有沒有哪個網站、App 或截圖，比這幾個方向更接近你想要的？」 Seeing candidates often reminds the PM of one. Handle a new reference as in [product-research.md](product-research.md) › Start From The PM's References, and adjust or add a candidate when it changes the picture.
3. The PM may pick one candidate or mix parts ("density of A, the large figure of C"). Ask about any part a mix leaves ambiguous, and restate the concept and the signature elements of the mix in one sentence so the PM confirms what the product will be recognized by. A choice confirms everything the chosen demo and its facts show: the concept, the signature elements, the composition, the density, the type and shape character, the colors, the motion character with the change the demo plays, and the finish: the look of the top bar and the navigation, the icon family, and how figures, charts, and images are drawn. For a mix, that one sentence says which candidate each of these comes from, and a part the PM did not mention follows the candidate whose layout was chosen. Then draw the mix as one more demo, first among the candidates and named 選定的組合, held to the same rules, and show it: the PM agrees to what they see, not to the sentence. After the PM agrees these are `confirmed`; only what the page did not show (a dark theme, the other rows of the motion table, state screens, a typeface or an asset that the demo showed through a stand-in) stays `unconfirmed`. The design principles are confirmed by the PM's answer about them, as they are or edited, and not by the choice of a candidate: when the PM chooses and says nothing about them, record them as `unconfirmed`, add an Open Question, and say so in one sentence ([design-principles.md](design-principles.md) › Confirming).
4. Write the chosen or combined direction to `DESIGN_DIRECTION.md` with Chosen from and Confirmed filled in, including Concept And Signature, the Design Principles, the typeface plan ([typeface-plan.md](typeface-plan.md) › The Plan), the type and shape character, and the motion plan ([motion-design.md](motion-design.md) › The Motion Plan), and append a `DECISION_LOG.md` entry naming the candidates and the parts taken from each. Save the reference screen and fill `DESIGN_DIRECTION.md` › Reference Screen (The Reference Screen below). Then write `product-design/color-system.html` (color-system.md › The Color System Page) and tell the PM where it is.
5. Keep the comparison page as the record of what was considered, add a dated line at its top saying what was chosen, including the parts of a mix, and bring the principles on the page in line with what was recorded: the edited wording, and （草稿） replaced by the date once they are confirmed. When the direction changes later, update the page or add a new one; do not leave the old page implying a different choice.

## The Reference Screen

The chosen demo is the finish every screen in this direction is built to. Kept as screenshots, it can be set next to any later render (V15 in [visual-craft.md](visual-craft.md) › The Craft Checklist).

1. **Save it.** Once the PM has chosen (for a mix, once they agreed to the mix's demo), render the chosen demo at the device viewport, at rest and with its primary action pressed, and save `product-design/reference-screens/<YYYY-MM-DD>-rest.png` and `<YYYY-MM-DD>-open.png`. The files the demo loads stay in `product-design/direction-assets/`, where `build` reuses them.
2. **Record it.** Fill `DESIGN_DIRECTION.md` › Reference Screen: the two files, the source as the demo's anchor on the comparison page (`direction-comparison.html#candidate-b-name`), the viewport, and what stands in for what. Its confirmation is the choice's: `confirmed` once the PM agreed. Say in one sentence where it is.
3. **Use it.** In `build` and `fix` the screenshots are opened next to the render, and V15 asks whether the screen reaches their finish; `review` reports a V15 failure like any craft finding. The reference sets the finish, not the content: a screen with other data, another layout, or another feature passes when its top bar, navigation, icons, type and figures, and signature are drawn the same way.
4. **When the direction changes.** A direction change that alters something the reference screen shows (a color, the look of the navigation, a signature) leaves that part out of date: V15 follows the recorded entry for it, and the reply that records the change offers once to replace the screen. A replacement is saved under its own date; the older files stay and the table points to the new ones. A redesign makes a new one in its direction step.
5. **A direction recorded without one.** When `DESIGN_DIRECTION.md` › Reference Screen names no screenshots, V15 is not applicable: say so in the check sentence and offer, once per session, to make one: 「V15 沒有檢查：這個方向還沒有基準畫面。要我照現在的設計方向畫一張做完的核心畫面，之後的畫面都照它的完成度做嗎？」 After a yes, draw the core-task screen from the recorded Token Plan and documents, held to Build the demo › A finished screen, in a section headed 基準畫面 at the top of the comparison page (without a page, in a new one from the template holding only that section), and show it before saving anything. It confirms the finish only and changes no recorded entry: where drawing it shows that a recorded entry would look wrong, that is a direction change (SKILL.md › Authority), asked about and logged before the screen follows it.
