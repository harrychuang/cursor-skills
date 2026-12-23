# Visual Craft

The rest of this skill keeps a product usable and stops it from looking generated. This file is about the other half: making it look designed, and designed for this product. It holds how to turn a PM's feeling words into decisions, how to write a design concept and signature, the craft moves that carry them out, and a numbered checklist that `build`, `fix`, and `review` share. How the product moves has its own file and its own checklist: [motion-design.md](motion-design.md).

Nothing here overrides [design-direction.md](design-direction.md) › Where Answers Come From. Every move still needs an audience, task, or evidence reason. What changes is that a look with character is the goal, not a risk to avoid.

## When To Read

| Moment | Read |
| --- | --- |
| `discover`, drafting candidate directions | Feeling Words Into Moves; Concept And Signature; Composition; Look At The Comparison Page |
| `build` and `fix`, before and after making a screen | Craft Moves; Look At The Result |
| `review` | The Craft Checklist; Craft Checks In Review |
| `anti-ai-style` is unavailable | Baseline Rules |

## Feeling Words Into Moves

A PM describes the look they want with feeling words: 沉穩, 專業, 溫暖, 高級, 活潑. Do not reject the word, and do not accept it as a reason. The word is an input; the moves are the decision; the reason still comes from the audience.

1. **Ask at most one question**, unless the PM already said it: 「『<word>』是希望使用者看到畫面時感覺到什麼、或更容易做到什麼？有沒有哪個產品給你這種感覺？」 A reference the PM names is handled by [product-research.md](product-research.md) › Start From The PM's References.
2. **Write what the word means for this audience** in one phrase, in the PM's words where possible: 「看了不緊張、數字不會看錯」.
3. **Translate it into three to five moves** across type, color, spacing, shape, and motion. Start from the table, then keep only the moves this audience and core task support. The same word sets the motion character: tempo, easing, travel, and what never moves ([motion-design.md](motion-design.md) › Motion Character).
4. **Record** the word, the meaning, the moves, and each move's reason in `DESIGN_DIRECTION.md` › Concept And Signature › Intended Feel.

| Word | What it often has to do | Starting moves | The cliché it is not |
| --- | --- | --- | --- |
| 沉穩, 可靠 (calm, reliable) | Nothing alarms; figures are not misread | A low-chroma palette with one action color; neutrals tinted toward the key color; body text one step larger with generous line height; corners 4–8px; motion slow and short, no bounce; figures do not flash | Navy and gold; huge empty margins |
| 專業 (professional) | Complete information, no guessing, fast to operate | Dense but ordered: strict alignment, tabular numerals, visible units and timestamps; small corners; color only where it carries meaning; exact domain vocabulary in labels | A grey-blue dashboard of equal KPI tiles |
| 溫暖, 親切 (warm, friendly) | Not afraid of pressing the wrong thing; it sounds like a person | Neutrals from a warm key color; rounder corners (12–16px) on touch targets; larger targets and gaps; copy in the user's own words; real objects and photos from the product; success is acknowledged | Pastel blobs, a mascot, emoji |
| 高級, 質感 (premium) | The thing itself is good; nothing pushes | Fewer elements per screen and one unmistakable lead; strong type contrast (a large lead, small quiet labels); a near-neutral palette whose accent appears rarely; exact margins; large uncropped imagery; no badges or promotional stickers | Black and gold, thin grey text, an empty hero |
| 活潑, 年輕 (lively, young) | It invites a tap and answers back | One saturated accent with a contrasting secondary for categories; large or pill corners; heavier headings; quick motion on what the user triggers; unequal tiles instead of a uniform grid | Rainbow gradients, confetti, emoji as icons |
| 簡單, 乾淨 (simple, clean) | What to do next is obvious | One primary action per screen; remove before restyling; fewer text sizes; secondary features behind one step; labels instead of bare icons | Emptiness: missing labels, grey text on grey |
| 科技感 (technical) | Precise and live | Tabular or monospaced figures; visible status and update time; a tight grid; high-contrast neutrals; sharp corners | Neon glow on black, glass panels |

The same word gives different moves for different audiences, because step 2 differs. 「沉穩」 for retired investors becomes larger text and no motion on prices; for a meditation product it becomes slow transitions and quiet surfaces. A value whose only reason is the word itself ("more whitespace because premium") still fails: add the audience, task, or evidence reason, or change the value. When the PM has no word and no preference, do not press; leave Intended Feel empty with a note and derive the direction from the brief.

## Concept And Signature

A direction without these is a set of token values, and any product in the category could wear it.

**Design concept.** One sentence saying what the product's look expresses and why that fits the audience and the core task. Name what the screen is like and what it puts first:

- Works: 「一張不用戴眼鏡也看得懂的月結單：先回答『這個月領了多少』，其他都排在後面。」
- Does not: 「簡約現代的金融風格。」 It names a style, not what the screen does for anyone.

**Signature elements.** One or two recurring, recognizable treatments of the product's own content. Look for them in:

- the key number or answer (how the one figure the user came for is shown);
- the main list row (what a row leads with, how it reads at a glance);
- the typographic voice (a serif headline on a reading product, tabular figures as the visual texture of a trading product);
- the product's own object drawn as itself (a ticket, a receipt, a statement, a route);
- a state moment the user meets often (how "done" or "nothing yet" looks).

Rules:

- Each comes from the product's content, the brand evidence, or an audience reason. Decoration is not a signature: a background shape, a tilted label, a mascot with no brand evidence, an accent gradient. `anti-ai-style` calls that manufactured personality.
- **Removal test.** Take it away. If only ornament is lost, it was decoration; replace it with a treatment of content or drop it.
- **Swap test.** Replace the product name and logo with a competitor's. If the screen could now be anyone's, the direction has no signature yet.
- Record where each appears and where it never appears. A signature used everywhere stops being one.
- Keep it to one or two. Three signatures compete.

In `build`, a core-task screen carries the recorded signature elements. When one does not apply to the screen, say why inside the result ([build-rules.md](build-rules.md) › The Reply), unless the direction already lists the screen under that element's Never appears.

## Craft Moves

### Composition

Decide the composition before the styling. The same content can be arranged several ways, and candidate directions differ here first:

| Composition | The screen leads with | Suits |
| --- | --- | --- |
| List-led | The list itself; the summary is one line | Scanning and comparing many items |
| Summary-led | One figure or sentence that answers the main question | Checking a status calmly |
| Grouped | The user's own categories, each with a subtotal | Content the user already sorts in their head |
| Comparison | Two or more items side by side on the same attributes | Choosing between options |
| Sequence | Time or step order | Histories, progress, tasks with a next step |
| Object-led | The product's object drawn as itself | Tickets, receipts, cards, routes |

- **One lead.** Choose what the eye lands on first. A single figure or sentence leads by size (Type Contrast below). A list or a set of groups leads by position, area, and weight, not by a larger size.
- **Unequal splits.** Divide space by importance: 2:1 or 3:2. Equal halves and uniform tile grids are for items of equal importance only.
- **Group by the user's question, not by data type.** "How am I doing this month" is a group; "all percentages" is not.

### Type Contrast And Chinese Typography

- **Skip steps.** A heading and the text it introduces need a clear step: at least 1.25 times the body, or a change of weight. A 2px difference between those two reads as a mistake. Body text and its label or caption can sit one ladder step apart (14 and 12). The one figure that leads a screen or a region is at least twice the body size. That is one figure, not one in every row: in a table or a dense list, the leading column gets weight and position, not a larger size.
- **Few sizes.** At most four text sizes and two weights on one screen. Use weight and color for emphasis before adding a size.
- **Chinese running text** (sentences and paragraphs) reads at a line height of 1.6–1.8 (Latin text sits at 1.4–1.5), in lines of at most about 40 full-width characters. Single-line rows, labels, and headings keep the line height of their typescale role (M3's 14 / 20 is fine for one line). Keep body text at 14px or larger and nothing under 12px.
- **No italic for Chinese.** There is no true italic; emphasize with weight or color. Avoid weights above 600 under 14px, where strokes fill in.
- **Mixed Chinese and Latin.** Put the Latin face first in the font stack so figures and Latin words use it. Use full-width punctuation with Chinese text, keep punctuation off the start of a line (`line-break: strict`), and stop a heading from ending in a single orphaned character (`text-wrap: balance`).
- **Figures.** Use tabular numerals (`font-variant-numeric: tabular-nums`) in tables and for any number that changes. Beside a lead figure, set the unit smaller, around 60% of the figure's size and never under 12px. Beside a body-size figure, keep the unit the same size in the variant color. A unit does not count as one of the four text sizes.
- **The typeface is a voice.** A 明體 or serif headline is a legitimate choice for a calm or editorial product when the brand evidence or the audience supports it. Which faces, the figure face, the weights, and how they reach the device are the typeface plan ([typeface-plan.md](typeface-plan.md)).

Record the type character in the direction: the size relation between the lead text and the body text on the core-task screen, with its reason ([md3-token-method.md](md3-token-method.md) › Type).

### Spacing Rhythm

- **Three distances that differ at a glance:** inside a group, between groups, between sections. Each is at least 1.5 times the one before (8 / 16 / 32, or 4 / 12 / 32), all from the spacing ladder. The Density Profile records the first as Gap between related elements and the third as Gap between sections; the middle one is a ladder step between them. Measure between contents, so a row's own padding counts as distance inside its group.
- **Proximity before lines.** Group with space first; add a divider only where space cannot do it.
- **A heading belongs to what follows.** Give it more space above than below.
- **Inside is tighter than outside.** A container's padding does not exceed the gap between containers.

### Alignment

- **Few edges.** In one column, text and controls share at most three left edges. Count them on the rendered screen.
- **Numbers** are right-aligned in a column with the same number of decimals, so the decimal points line up.
- **Baselines.** A label and its value share a baseline; do not center boxes of different text sizes against each other.
- **Optical centering.** An icon beside text is centered on the text's visual middle and sized to its line height.
- **Left-align tools and data.** Center only short standalone messages, such as an empty state.

### Shape And Surface Character

- **Choose the character.** Sharp (0–4px) reads precise, dense, or editorial; soft (8–12px) reads approachable; round (16px and up, or pills) reads friendly and touch-first. Record it with its reason ([md3-token-method.md](md3-token-method.md) › Shape).
- **Size follows the component.** Smaller components take smaller corners. A nested corner is smaller than the one around it: the outer corner minus the padding between them, when the padding is smaller than the corner.
- **One separation method per level:** a surface tone, a line, or a shadow. Never all three on one element.
- **Tinted neutrals.** Neutrals that carry a little of the key color's hue read as chosen; pure grey reads as a default.
- **Color restraint.** Neutrals carry the page. The primary color appears where the direction says, usually the main action and the current state, and each color means one thing.

### Icons And Imagery

- One icon family, one stroke weight, one size grid. Icons mark navigation, status, and actions; any icon that is not universally understood gets a text label.
- Imagery is product content: the item's photo, the chart, the map. No stock illustration, and no emoji standing in for icons.
- An illustrated empty state needs an illustration style in the brand evidence.

### Data Display

- **The key figure** is the largest text in its region, tabular, with its unit, and with a sign or mark (▲▼, +−) so direction never depends on color alone.
- **Consistent precision** and thousands separators within a column.
- **Tables.** Text left, numbers right, headers quieter than the data; row lines or alternating tones, not both.
- **Show the comparison the user needs** (against yesterday, against cost, against a target), not only the raw value.
- **Charts.** Label series directly instead of through a legend, keep axes light, and emphasize one series.

### State Voice

- Empty, loading, error, and success screens are the product speaking. Each says what happened, what it means, and the next step, in the product's vocabulary and the same type and spacing system.
- Design the core-task screen's empty state early: it is what a new user sees first.
- A skeleton matches the layout it stands in for.
- The tone follows Intended Feel. A calm product does not say "Oops!".

### Motion

Motion is designed, not left to defaults: every press is answered, whatever opens or closes shows where it came from, and the product moves in its own recorded character. What motion is for, the motion character, patterns, craft rules, and reduce-motion are in [motion-design.md](motion-design.md). Motion has its own checklist there (MO1–MO10), because a still screenshot cannot show it; the checklist below is for what a rendered screen shows.

## The Craft Checklist

Run each check on a rendered screen, not on source code. Each gives **pass**, **fail**, or **not applicable**, written with its ID; a fail names the element that fails. IDs are stable: new checks are appended, never renumbered. Where a pass condition is a measurement (a text size, a line height, the number of sizes or weights), read the computed value from the rendered page when the host allows; otherwise estimate from the image and say it was estimated. A check about a state or a screen that was not rendered is not applicable.

| ID | Check | Pass when |
| --- | --- | --- |
| V1 | One lead | Squinting, or at 25% zoom, one element is seen first on the core-task screen, and it is the answer or action that task needs (the Hierarchy decision). |
| V2 | Type contrast | The lead text and the body text have the size relation recorded as the type character; the screen uses at most four text sizes and two weights. |
| V3 | Chinese typography | Chinese sentences that run to two or more lines have a line height of at least 1.6, and single-line rows, labels, and headings use the line height of their recorded typescale role; lines hold at most about 40 full-width characters; no Chinese text is italic; figures in tables, and figures that change while the screen is open, are tabular; no text is under 12px. |
| V4 | Spacing rhythm | Three distances can be told apart at a glance (inside a group, between groups, between sections); a heading sits closer to what it introduces than to what precedes it. |
| V5 | Alignment | In each column, text and controls share at most three left edges; a column of numbers is right-aligned with equal decimals; a label and its value share a baseline. |
| V6 | Proportion | Region sizes follow importance: the lead region is visibly larger than its neighbors, and equal tiles hold only items of equal importance. |
| V7 | Shape and surface | Corners match the recorded shape character, the same kind of component has the same corner, nested corners get smaller inward, and each grouping level uses one separation method. |
| V8 | Color restraint | The primary color appears only where the direction says; each color means one thing on the screen; neutrals carry the page. |
| V9 | Icons and imagery | Icons come from one family with one stroke weight and size; no emoji stands in for an icon; images show product content. |
| V10 | Data display | Key figures have units and consistent precision; a rise, a fall, or a status carries a cue other than color. |
| V11 | State voice | Each empty, loading, error, or success state that was rendered says what happened and offers a next step, in the same type and spacing system as the rest. |
| V12 | Signature present | Each recorded signature element appears on the core-task screens listed under Appears and on none listed under Never appears, among the screens that were rendered. |
| V13 | Swap test | With the product name and logo replaced by a competitor's, the screen is still recognizable as this direction by its signature, type character, or composition. |
| V14 | Typeface | Text shows in the recorded face or the fallback the plan names for this platform; every weight on screen is one the plan lists and none is thickened by the browser; figures use the recorded figure face and are tabular where the plan says ([typeface-plan.md](typeface-plan.md) › Typeface Checks). |
| V15 | Reference finish | Set next to the reference screen in `DESIGN_DIRECTION.md` › Reference Screen, the screen has the same finish: the same look of the top bar and the navigation, the same icon family and stroke, the same type roles and figure styling, and the signature drawn the same way; no part is reduced to a placeholder (an empty box, a letter in a square, an emoji, a line of text where the reference draws a chart or an image) ([design-direction.md](design-direction.md) › The Reference Screen). |

V12 and V13 are not applicable when `DESIGN_DIRECTION.md` has no Concept And Signature section, V14 when it records no typeface plan, and V15 when its Reference Screen names no screenshots. Say so in one sentence and offer to add it; do not invent a signature or a plan in order to check it. In the same way, the parts of V2, V7, and V8 that compare against a recorded type character, shape character, or color placement are not applicable when the direction does not record them (an older `DESIGN_DIRECTION.md`, or a request done without a direction); check the rest of each.

A rendered state that holds none of the content a signature element presents (an empty list, loading, an error) is not applicable for the first half of V12, not failed: name the state. The second half still applies there: the signature does not show where the direction says it never appears.

## Look At The Result

An agent that never looks at the screen ships work that is tidy in the source and slightly off in the render. In `build` and `fix`, after the requested change is made:

1. **Render** the changed screen at the target viewport from the brief (the device the audience uses), with whatever the host exposes: a browser tool, a headless browser screenshot, Storybook, a simulator. In `build`, save the screenshot to a temporary location outside the project (step 8 keeps the final one); `fix` renders at the viewport of each finding's before screenshot and saves `after-<ID>.png`, saving it again when step 3 changed the screen. A headless browser may refuse a window as narrow as a phone (Chrome stops at 500px): render the page inside an iframe of the phone's width, or use device emulation. To reach a state behind an interaction in a `file://` iframe, launch Chrome with `--allow-file-access-from-files`; without it the parent page cannot script the iframe (checked 2026-12-04).
2. **Look at the image.** Squint first (V1), then go down the checklist against `DESIGN_DIRECTION.md`: the concept, the signature elements, the type and shape character, the density. For V15, open the reference screenshots next to the render and compare the two. When the direction records design principles, ask of each one that applies to this screen whether the screen follows it ([design-principles.md](design-principles.md) › Deciding With Principles).
3. **Correct once.** Fix the failed checks whose fix lies inside what the PM asked for, in one pass, and render again to confirm the fixes landed. Do not start a second round, and do not change what the PM asked for.
4. **Report in one sentence** what was checked and what was adjusted: 「已用 390px 看過畫面：V4、V5 調整了間距與數字對齊，其餘通過。」 This is the Check sentence of the reply ([build-rules.md](build-rules.md) › The Reply); when motion was checked as well (step 7), the same sentence says how far.
5. **Outside the request.** A failed check whose fix would touch something the request did not cover, such as a shared component, is left unapplied and goes into the director advice in `build`, which keeps its two-sentence limit, or into the summary in `fix`. A check that the request itself makes fail (a fifth text size after an enlargement the PM asked for) is not corrected against the request either: say it in the advice, or in the blocking question when one comes first.
6. **Cannot render.** Say so and why: 「這次沒辦法把畫面跑出來（專案無法在這裡啟動），視覺自我檢查略過。」 Deliver the requested change regardless.
7. **Motion.** When the change made or altered motion, check it separately, at the deepest level the host allows, and say which level was reached, in that same sentence ([motion-design.md](motion-design.md) › Check The Motion).
8. **Keep it.** Once the screen is as it will be handed over, keep a snapshot of each changed screen in `product-design/history/` ([screen-history.md](screen-history.md) › Keeping A Snapshot).

The self-check never blocks the requested change.

## Look At The Comparison Page

In `discover`, before showing the comparison page to the PM, render it wide and narrow, and once more with `#no-color` at the end of the address, which shows the candidates in greyscale. Each candidate must be recognizable without its header and without color. When two cannot be told apart, change a composition, not a hue. Press each demo's primary action as well: look at the open state, and check the motion as [motion-design.md](motion-design.md) › Check The Motion describes. Run the checklist on each demo at rest and open, and fix what fails before the PM sees it ([design-direction.md](design-direction.md) › Build the demo). The greyscale view tests structure, not color: action and meaning colors that share a tone turn the same grey there, and that is expected. For a product used on a desktop browser, lay out and scale the wide demos as [design-direction.md](design-direction.md) › Build the demo says.

## Craft Checks In Review

In `review`, run the checklist on the rendered core-task screens (SKILL.md › Review, step 5).

- Each failure is one finding whose Basis names the check ID, for example `V1 One lead`, with the screen's screenshot.
- **P1** when the failure hides the lead element or the core action of a core-task screen; **P2** otherwise. A craft finding is never P0; P0 is for tasks that cannot be completed.
- When the team has a designer and the finding has more than one defensible fix that shapes the product's look, mark it as needing the designer's decision and give the options.
- When an `anti-ai-style` tell already covers the same element, keep one finding and cite both.
- When the screens cannot be rendered, write under the report's Limits that the craft checks were not run, and why.

## Baseline Rules

When `anti-ai-style` is unavailable, apply these and say in the output that the baseline was used instead of the `anti-ai-style` catalog. Each yields to evidence or a recorded direction:

- No unchosen gradients, glows, or glass blur.
- No card inside a card; one separation method per grouping level; never border, shadow, and tinted fill on one element.
- No decorative emoji or icons; icons mark navigation, status, and actions.
- No placeholder content (Lorem ipsum, 「測試 123」, "User A", tidy round numbers); use realistic, uneven domain content.
- No centering everything; tools and data screens are left-aligned.
- No unchosen violet or indigo palette, including the M3 baseline scheme.
- Spacing comes from the ladder, in multiples of 4px.
