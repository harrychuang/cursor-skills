# Motion Design

The director is also the product's motion designer. How a product moves is part of its design direction, chosen with the same care as its type and color: motion answers the user's actions, shows where things come from and go, and gives the product a manner of its own. A screen whose buttons show nothing when pressed and whose panels cut in and out is unfinished, in the same way a misaligned screen is.

This file holds what motion is for, how to describe a product's motion character, the motion plan in `DESIGN_DIRECTION.md`, the patterns and craft rules, how to build and check motion, and a numbered checklist that `build`, `fix`, and `review` share. Nothing here overrides [design-direction.md](design-direction.md) › Where Answers Come From: every motion still needs an audience, task, or evidence reason.

## When To Read

| Moment | Read |
| --- | --- |
| `discover`, drafting candidate directions | Motion Character; The Motion Plan |
| `build` and `fix`, before making a screen or component | What Motion Is For; Patterns; Craft Rules; Reduced Motion And Safety; Building It |
| `build` and `fix`, after making it | Check The Motion |
| `review` | The Motion Checklist; Motion Checks In Review |

## What Motion Is For

Every motion does one of five jobs. A motion with none of them is not made.

| Job | What it tells the user | Typical changes |
| --- | --- | --- |
| Feedback | "That registered." | Press, hover, focus, toggle, selection, a field's validation result |
| Continuity | Where this came from and where it went | An overlay opening and closing, going into a detail and back, expanding, an item added or removed |
| Attention | What changed without being asked | A value updated, a new item arrived, an error appeared |
| Waiting | Something is happening, and for how long | A skeleton, progress, a refresh |
| Signature moment | The product's own acknowledged moment | The core task completed, the key figure arriving |

- **Content that is simply there does not animate in.** A screen may arrive as one transition; its sections, cards, and rows do not each fade or slide in because the page loaded or scrolled.
- **Nothing loops for ambience.** The only motion that runs by itself is an indicator of waiting.
- **More motion means more of the first two jobs done well**, not more things moving. A product feels refined when every press is answered and every panel has an origin, long before it has a flourish.

`anti-ai-style` lists motion with no job as tells (M1 `transition: all`, M2 hover lift on everything, M3 entrance animation on everything, M4 ambient loops). Motion that has a job and is recorded in the direction is a chosen direction, not a tell.

## Motion Character

Describe how the product moves with four dials, each with an audience or evidence reason:

- **Tempo.** Three durations: a small change (a control changing state), a medium change (part of the screen: a menu, a sheet, an expanding row), and a large change (the whole screen).
- **Easing.** The standard family (plain, utilitarian) or the emphasized family (a quicker start and a longer settle), and whether anything overshoots. No overshoot is the default.
- **Travel.** How far things move: in place (tone and opacity only), short (8–16px with a fade), or full (from the edge, or growing from the thing that was pressed).
- **Choreography.** One thing at a time, or a short sequence; whether a group may stagger.

Translate a PM's feeling word into these dials together with the other moves ([visual-craft.md](visual-craft.md) › Feeling Words Into Moves). Start from the table and keep what this audience and core task support. Durations are Material Design 3 duration tokens ([md3-token-method.md](md3-token-method.md) › Motion).

| Word | Tempo: small / medium / large | Easing | Travel | Signature moment | Never |
| --- | --- | --- | --- | --- | --- |
| 沉穩, 可靠 (calm, reliable) | `short4` / `medium2` / `long1` (200 / 300 / 450ms) | Standard, decelerating in; no overshoot | Short, with a fade | None, or the key figure settling once | Figures that roll or flash; anything that loops |
| 專業 (professional) | `short2` / `short4` / `medium2` (100 / 200 / 300ms) | Standard | In place; panels from their edge | None | Stagger; motion on data updates beyond a brief tone behind the value |
| 溫暖, 親切 (warm, friendly) | `short3` / `medium2` / `medium4` (150 / 300 / 400ms) | Emphasized; a small overshoot only where the platform has springs | From the thing that was pressed | Success acknowledged once | Shaking a form as an error; abrupt cuts on destructive actions |
| 高級, 質感 (premium) | `short4` / `medium3` / `long2` (200 / 350 / 500ms) | Emphasized-decelerate with a long settle; no overshoot | Short; the main object opens from itself | The main object opening into its detail | Bounce, stagger chains, pulsing badges |
| 活潑, 年輕 (lively, young) | `short2` / `medium1` / `medium3` (100 / 250 / 350ms) | Emphasized; overshoot allowed on what the user triggered | Full, from the trigger | The completed task | Confetti on every action; idle wiggles |
| 簡單, 乾淨 (simple, clean) | `short2` / `short4` / `medium2` (100 / 200 / 300ms) | Standard | In place or short | None | Anything the user did not trigger |
| 科技感 (technical) | `short1` / `short3` / `medium1` (50 / 150 / 250ms) | Standard; linear only for progress | In place; values update where they stand | A live value changing, marked by a brief tone | Glow pulses, scan lines, typing effects |

The audience moves the dials, exactly as it moves density:

- **Older users, novices, anxious or high-stakes decisions:** the word's row as written or one step slower, never past the ceilings in Craft Rules, with less travel, and nothing moves by itself. A step is the next duration token, 50ms. A confirmation involving money or health is steady, never playful.
- **Experts and high-frequency use:** faster, as far as the 專業 row (100 / 200 / 300ms). A motion seen fifty times a day is nearly invisible, and nothing delays input.
- **Size of the change on screen:** the same component takes longer when it covers more of the screen. On a desktop window with a pointer, use one step shorter than on a phone.

The same word gives different motion for different audiences: 「沉穩」 for occasional gift shoppers is 200 / 300 / 450ms with short travel; for wholesale buyers reordering all day it is 100 / 200 / 300ms with changes in place. A motion whose only reason is the word ("a bounce because lively") still fails: add the audience, task, or evidence reason, or drop it.

## The Motion Plan

The plan is decision 8 of the direction, recorded in `DESIGN_DIRECTION.md` › Material Design 3 Token Plan › Motion:

- **Character:** the four dials, each with its reason.
- **Signature motion:** at most one, with where it plays, where it never plays, and its reason; or `none`. It passes the removal test: without it the product loses meaning or recognition, not ornament. A quiet product is allowed to have none.
- **Never animates:** what stays still by decision, for example prices, table rows on sort, the navigation bar.
- **Motion tokens in use,** with their values.
- **The motion table:** one row per kind of change the product has, with its job, what moves, its duration and easing tokens, what happens with reduce-motion on, and its confirmation. A change that is left without motion by decision is a row too: What moves reads `nothing`, followed by the reason, and its job reads `—`. A second element that moves the way an existing row says (a second bottom sheet) is named in that row, not given a row of its own.

Walk this list when filling the table, and keep only the changes this product has: press, hover, and focus feedback; toggles and selection; each overlay entering and leaving (dialog, sheet, menu, tooltip, snackbar); going forward and back, switching tabs; expanding and collapsing; list items added, removed, reordered; a value changing; loading and content arriving; a validation error; success.

In `discover`, every candidate direction states its character, and its demo on the comparison page plays it ([design-direction.md](design-direction.md) › Build the demo). The PM's choice confirms the character and the rows the demo showed; rows the page did not show stay `unconfirmed`. An older `DESIGN_DIRECTION.md` whose Motion table has three columns stays valid: add the character and the missing columns the next time motion is worked on, after asking the PM.

## Patterns

| Change | Do | Avoid |
| --- | --- | --- |
| Press, hover, focus | A state layer or tone change that starts within 100ms and finishes within the character's small-change duration; hover only on pointer devices; a text field shows focus with its outline or indicator line | Lift or scale on hover for something that neither drags nor elevates |
| Toggle, selection | The indicator moves or fills in a small-change duration | Cross-fading the whole control |
| Overlay: dialog, sheet, menu | Enters from its trigger or its edge, decelerating; leaves the way it came, faster, accelerating | One fade-and-scale from the center for everything; leaving as slowly as entering |
| Into a detail and back | The pressed item grows into the detail where the platform supports it; otherwise forward slides one way and back the other | The same direction for forward and back |
| Switching tabs, peers, or a whole screen | The old content fades out quickly and then the new fades in, so the two never show through each other; or both slide along the tab row | A plain cross-fade of two screens of text; sliding whole pages between unrelated destinations |
| Expand, collapse | Height and opacity change together, and the neighbors move in the same duration | Content popping in after the container resized |
| List add, remove, reorder | The item appears in its place while neighbors make room; a removed item closes up; reordered items travel to their new places | Re-rendering the whole list with a stagger |
| A value changing | A brief tone behind the value that fades; a figure counts only when the size of the change is the message and the direction says so | Rolling every number; a color-only flash |
| Loading | Nothing for a wait under about 300ms; then a skeleton that matches the layout; content replaces it without a layout jump; a determinate bar when the length is known | A spinner that flashes for an instant; shimmer everywhere |
| Field error | The message appears in place with a short fade, and focus goes to the field | Shaking the form |
| Success | The result is shown at once; one acknowledged moment when the direction records it | An overlay animation the user has to sit through |
| Stagger | Only for a group the user just opened: at most five items, 20–40ms apart, finished within 500ms | Staggering a page's sections on load or on scroll |
| Scroll-linked | Only when it explains the scroll: a header collapsing, reading progress | Parallax; reveal on scroll |

## Craft Rules

1. **Duration follows size and distance.** A control-sized change takes at most `short4` (200ms); part of the screen at most `medium4` (400ms); the whole screen at most `long2` (500ms). Only a signature moment and a determinate progress indicator run longer. These are ceilings, and the recorded character usually sits below them.
2. **Leaving is shorter than entering.** What leaves is finished with: give it two-thirds to three-quarters of the entering duration, and never more.
3. **Eased, not linear.** Entering uses a decelerate curve, leaving an accelerate curve, and moving from one place on screen to another the plain `standard` or `emphasized` curve. Linear is for progress, continuous rotation, and opacity-only fades.
4. **Transform and opacity.** Move and scale with `transform` and fade with `opacity` where the platform allows; animating layout properties is for expand and collapse, where the neighbors have to move.
5. **Name the properties.** Never `transition: all`.
6. **From the trigger.** A thing appears from what caused it and returns to it: a menu from its button, a sheet from its edge, a detail from its row. Set the origin accordingly.
7. **Interruptible.** Reversing midway reverses the motion from where it is. A state transition does this by nature; a keyframe sequence never blocks input while it plays.
8. **One focal motion at a time.** Supporting elements move with it or stay still. When one action causes two changes (a sheet closes while a row is added behind it), the change the user acted on is the focal one; the other moves with it in the same duration or changes at once, as the choreography dial says, and neither waits for the other.
9. **Same change, same motion.** Every dialog opens the same way. A difference means something.
10. **Tokens only.** Durations and easing curves come from motion tokens, never literals.

## Reduced Motion And Safety

- **Honor the platform setting:** `prefers-reduced-motion: reduce` on the web, Reduce Motion on iOS (`accessibilityReduceMotion`), Remove animations on Android (an animator duration scale of 0).
- **Reduce, do not remove.** Replace travel and scaling with a fade of at most `short4`, or with an immediate change. Feedback by tone or state layer stays, and every result still shows. A change the user must notice keeps a cue that does not move.
- **Never more than three flashes in one second** (WCAG 2.3.1).
- **Motion that starts by itself and lasts more than five seconds can be paused, stopped, or hidden** (WCAG 2.2.2).
- **Never delay input.** A control is usable as soon as it appears, and the effect of an action does not wait for an animation to end.
- **Large movement** across most of the screen, zooming, and parallax can make people unwell. Keep full-screen travel short and never tie background movement to scrolling.

## Building It

1. **Read the plan.** Without one (no direction, or an older document), give changes the motion the product already uses, read from its existing transitions and tokens. Do not invent a character; offer once to add one to the direction.
2. **List the changes** the requested screen or component makes, using the list under The Motion Plan. A finished screen has at least: feedback on every control that can be pressed; entering and leaving motion for every overlay; expand, collapse, and list changes that move their neighbors; loading that hands over to content without a jump; and the signature motion where the plan places it.
3. **Tokens.** Use the motion tokens of the Token Plan, or the mapped tokens of an existing system. A project without tokens gets them in the starter set ([md3-token-method.md](md3-token-method.md) › No Token System).
4. **Means, in this order:** CSS transitions for state changes; CSS keyframes or the Web Animations API for sequences; the animation utilities or library the project already has, in the project's own patterns; the platform's animation interfaces in a native app. Do not add an animation dependency without asking. When a recorded motion cannot be built with what exists, deliver the screen without it, name the motion and the reason, and ask.
5. **Presentation only.** Motion does not change what an event handler does or when data loads, does not hold back the effect of an action until an animation ends, and does not block input. A leaving motion that needs the element kept a moment longer is done in CSS (a delayed `visibility`, or `@starting-style` and `transition-behavior: allow-discrete` where the project's browser targets support them) or with the project's existing presence utility; otherwise the element leaves at once, and the reply says so.
6. **Components.** An interactive component defines the transition between its states (enabled, hover, focus, pressed, selected, disabled, loading), and an overlay defines both entering and leaving. Its states stay individually viewable in Storybook, and nothing plays by itself in a story at rest.
7. **Record.** A change the motion table does not list follows the character and is added to the table as `unconfirmed`. For `storybook-product-prototype`, the plan row decides each transition's `motion` field: `none`, `platform-default`, or `custom` with its `motionRef`. For `design-system-governance`, recorded motion is the product's direction; reuse the project's timing and curves to carry it out.

```css
.sheet {
  visibility: hidden;
  transform: translateY(100%);
  transition:
    transform var(--md-comp-sheet-exit-duration) var(--md-comp-sheet-exit-easing),
    visibility 0s var(--md-comp-sheet-exit-duration);
}
.sheet[data-open] {
  visibility: visible;
  transform: none;
  transition: transform var(--md-comp-sheet-enter-duration) var(--md-comp-sheet-enter-easing);
}
@media (prefers-reduced-motion: reduce) {
  .sheet,
  .sheet[data-open] {
    transform: none;
    transition: none;
  }
}
```

The leaving duration is its own, shorter token; the sheet keeps `visibility` until it has left; with reduce-motion the sheet appears and disappears at once and is still there to use. The `0s` on `visibility` is structure, not a motion value: it only keeps the sheet visible until the leaving duration has passed.

## Check The Motion

A still screenshot does not show motion. After making or changing motion in `build` or `fix`, check it at the deepest level the host allows, and say which level was reached. In `build` that goes into the reply's one Check sentence, together with the visual check ([build-rules.md](build-rules.md) › The Reply).

1. **Level 1: the host can run script in the page and take screenshots.**
   - Trigger the change, then read what is running: `document.getAnimations()` gives each transition's property (`transitionProperty`), duration and delay (`effect.getComputedTiming()`), and curve (`effect.getTiming().easing`). Compare them with the motion tokens' values. Trigger only after the page has rendered once (read a computed style of the element first): a state that is set before the first render plays no transition, and the check would wrongly report that nothing moves.
   - Look at three frames. Pause every running animation, seek them all to the same moment, and take a screenshot at the start, the middle, and the end: with `end` as the largest `effect.getComputedTiming().endTime`, `document.getAnimations().forEach(a => { a.pause(); a.currentTime = end / 2; })`. In the middle frame the element is on its way from its trigger, nothing is clipped, text is not stretched, and an old and a new screen do not show through each other.
   - Reverse it midway when the change can be reversed, and confirm it ends in the right state.
   - Turn reduce-motion on (the browser tool's media emulation) and trigger again: nothing travels or scales, and the result is there.
   - At rest, `document.getAnimations()` is empty apart from an indicator of waiting.
2. **Level 2: the host can operate the page and take screenshots.** Trigger the change, look at the resulting state, and repeat with reduce-motion on. Say that the frames in between were not seen.
3. **Level 3: nothing can be run.** Read the source for named properties, motion tokens, a leaving motion that matches the entering one, and reduce-motion handling. Say that the motion was not seen playing.

A host with only a command-line headless browser still reaches level 1. Copy the page to a scratch folder outside the project, add one script that triggers the change, reads `document.getAnimations()`, and writes what it found into the page, then read that back from the dumped page. In a dumped page the animation clock does not run by itself and an animation never finishes by waiting: seek it (`animation.currentTime`) or call `animation.finish()`, then read the state. Reduce-motion is a launch flag (`--force-prefers-reduced-motion` in Chromium). Feedback that shows only while a pointer is held or hovering (`:active`, `:hover`) cannot be held this way: read it from source and say so. One harness and one pass are enough; nothing from it stays in the project.

Then, as with the visual self-check ([visual-craft.md](visual-craft.md) › Look At The Result): correct the failed checks that lie inside the request in one pass, do not change what was asked for, put a failure outside the request into the director advice or the fix summary, and never block the requested change.

- 「動效已在瀏覽器裡觸發並逐格看過（開始、中間、結束），也開啟減少動態再看一次：MO5 把面板離場從 300ms 改成 200ms，其餘通過。」
- 「動效只看了開啟後的畫面與減少動態的結果，沒辦法看到播放過程。」
- 「這次沒辦法把專案跑起來，動效只從程式碼檢查（屬性、token、離場、減少動態），沒有看到實際播放。」

## The Motion Checklist

Each check gives **pass**, **fail**, or **not applicable**, written with its ID; a fail names the element or the change that fails. IDs are stable: new checks are appended, never renumbered. The prefix is MO so that these are not confused with the motion tells M1–M4 of `anti-ai-style`.

| ID | Check | Pass when |
| --- | --- | --- |
| MO1 | Has a job | Every motion on the screen does one of the five jobs. Nothing animates only because the screen opened or scrolled, and nothing loops except an indicator of waiting. |
| MO2 | Feedback | Every control that can be pressed starts a state change within 100ms of the press (it may take the character's small-change duration to finish), and on hover and focus where there is a pointer or a keyboard; the result of a core action is acknowledged. |
| MO3 | Continuity | Whatever opens, closes, expands, arrives, or leaves shows where it came from and where it went: it enters from its trigger or edge and leaves the way it came, forward and back move in opposite directions, and loading hands over to content without a layout jump. A change recorded in the motion table as moving `nothing` passes. |
| MO4 | Character | Durations, easing, and travel match the recorded motion character and motion table, and the same kind of change moves the same way everywhere. |
| MO5 | Duration and easing | A control-sized change takes at most 200ms, part of the screen at most 400ms, the whole screen at most 500ms (a signature moment and determinate progress excepted); leaving is not longer than entering; nothing that travels is linear. |
| MO6 | Tokens and properties | Durations and easing curves come from motion tokens or the mapped existing tokens; every transition names its properties; movement uses transform and opacity where the platform allows. |
| MO7 | Never in the way | No motion blocks input or delays the effect of an action; a reversible change can be reversed midway; one focal motion plays at a time; a stagger has at most five items and ends within 500ms. |
| MO8 | Reduced motion | With the platform's reduce-motion setting on, travel and scaling are replaced by a fade or an immediate change, and every result and every feedback still shows. |
| MO9 | Safe | Nothing flashes more than three times in one second, and motion that starts by itself and lasts over five seconds can be paused or stopped. |
| MO10 | Signature motion | The recorded signature motion plays where the plan places it, nowhere the plan excludes, and there is only one. |

MO4 and MO10 are not applicable when `DESIGN_DIRECTION.md` records no motion character or signature motion (an older document, a request done without a direction, or a signature recorded as `none`). Say so in one sentence and offer to add the motion plan; do not invent one in order to check it. At level 3, MO2, MO3, MO7, and MO9 are reported as not seen, not as passed.

## Motion Checks In Review

In `review`, run the checklist on the core-task paths of the running product, at the level the host allows.

- Each failure is one finding whose Basis names the check ID, for example `MO2 Feedback`. Its screenshot is the frame or the end state that shows the problem, with one sentence saying what the motion does, since the image cannot.
- **P1** when a core action gives no feedback (MO2), when motion blocks input or forces a wait on a core task (MO7), when reduce-motion is ignored (MO8), or when something flashes more than three times in a second (MO9). **P2** otherwise. A motion finding is never P0.
- Literal durations and easing curves in UI code are reported with the token findings ([md3-token-method.md](md3-token-method.md) › Review Checks).
- When an `anti-ai-style` tell (M1–M4) covers the same element, keep one finding and cite both.
- When the team has a designer and the finding has more than one defensible fix that shapes how the product moves, mark it as needing the designer's decision and give the options.
- When the product cannot be run, write under the report's Limits that motion was not seen playing, and list which checks were made from source.
