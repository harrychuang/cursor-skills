# Style: Japanese Whitespace Advertising

The look comes from Japanese product commercials of the INFOBAR era: a calm paper ground, the product photographed like an object, precise type that states one idea at a time, and then a burst of colour when the music opens. Every rule below exists to keep the viewer's eye on one thing.

## Contents

- Palette
- Type
- Layout And The Overlay
- Compositions
- Signature Elements
- Motion
- Copy
- What Breaks The Style

## Palette

| Role | Value | Why |
| --- | --- | --- |
| Paper | `--paper #f3f2ef` | Warm off-white. Pure white looks like a blank browser and fights white components. |
| Stage paper | `--stage-paper #e8e5e0` | A second, warmer paper for still-life product shots, so a scene change reads even with no cut. |
| Ink | `--ink #161616` | Near-black for caps and numerals. Pure black is too hard on paper. |
| Mute | `--mute #8b8985`, `#77736d` | Captions, hex values, mono labels. |
| Clip colour | from `video/clipinfo.json` | Behind a product shot, use the clip's own page colour, so the captured frame's edge disappears. |
| System colours | each featured system's tokens | Drop word cards and token chips, taken from the systems themselves (add them to `:root`). |

Dark frames come from the product, such as a dark page or a console screen, and flip the overlay to white (`dark: true`). Do not invent a dark theme for the film.

## Type

| Face | Use | Settings |
| --- | --- | --- |
| Jost 500 | English caps: the idea | uppercase, `letter-spacing .05em` for stacked caps (96–110 px), `.24–.4em` for single title words (56–120 px), `line-height 1` |
| Jost 300 | Spec numerals | 250 px, `letter-spacing -.02em`, with a 13 px mono caption tracked `.3em` |
| Noto Sans TC 400 | One Chinese line | 28–34 px, `letter-spacing .16em`, ends in ， or 。 |
| IBM Plex Mono 400 | Corner labels, captions, key caps | 13–15 px, `letter-spacing .12–.16em` |

Caps are 1–4 words, at most 3 lines. A Chinese line is at most about 16 characters; two short lines are better than one long one. Text reveals with a mask slide-up (`showL`), line by line, never with a typewriter effect or letter scatter.

The fonts load from Google Fonts. For an offline render, self-host them and change the link in `index.html`.

## Layout And The Overlay

- The frame is 1920×1080. Text sits on a left margin of about 144 px (caps) or 154 px (lines). Single title words are centred.
- The overlay corners sit 64 px from the sides, 52 px from the top, and 48 px from the bottom, in 15 px mono:
  - top-left: the chapter, `01　IDEA　想法` (full-width spaces between parts)
  - bottom-left: a disclaimer such as `※ 畫面皆為實際 Storybook 畫面` (`CFG.disclaimer`)
  - bottom-right: the real story path, `80sjp-ds　Components / Assets / VinylRecord — Playing`, filled from `clips/labels.json`
  - top-right: free, used rarely (a counter such as `04 / 08` in the drop)
- The corners are the film's honesty: they tell the viewer this is real, which story it is, and where we are. Keep them small and steady.

## Compositions

Each pattern in `patterns.js` is one of these compositions:

1. **Catalogue shot.** One component, small, centred on its own colour, with one Chinese line below. It is quiet and lets the component's own motion carry the scene (`ProductShot`).
2. **Caps and a tilted device.** Stacked caps on the left, a device (a quiet bezel around the footage) tilted 8–14° and bleeding off the bottom-right. The diagonal gives energy without clutter (`CapsDevice`, `Pullback`).
3. **Spec sheet.** A thin numeral and a tiny caption on the left, the evidence on the right (chips, cards, specimens). This is the INFOBAR "x4 QUAD-CORE" frame (`Numeral`, `TokenSquares`).
4. **Close-up as texture.** So tight that pixels, grooves, or type become pattern. It is a breath between explanations (`Closeups`).
5. **Title word.** One wide-tracked word, a hairline, and one Chinese line. It opens a section (`TitleCard`).
6. **The product in use.** The page fills the frame, a cursor uses it, and the camera pushes slowly (`FullBleed`, `Split`).
7. **Pebble collage.** The most playful examples in soft egg shapes, arriving one by one. It is the "look how much it can do" beat (`Pebbles`).
8. **Assembly.** A page rebuilt from its parts flying in (`Assemble`).
9. **Drop.** Full-bleed close-ups alternating with colour word cards every two beats (`Drop`).
10. **End card.** Caps, then a closing line, URLs with colour dots, and devices settling to the right (`EndCard`).

## Signature Elements

Ornament must come from the featured content, so the film could not be about anything else:

- **Rings** come from a vinyl record's groove or a stamp's outline. They draw in pale (stroke 40–70 px, the system's colour at low strength) behind a numeral.
- **Pixel steps** come from an 8-bit system: a staircase of soft squares in a corner.
- **Pebble masks** come from the softness of the content. Use plain circles for round subjects.
- **The cursor** is a crisp black arrow with a white edge, with a ripple on click and key caps for keyboard play. It proves the footage is interactive.

Apply the removal test: if taking an element away loses no meaning, take it away. Do not use generic gradients, blobs, particles, glows, or lens flares.

## Motion

- **Easing.** Use `outExpo` for reveals, `outCubic` for arrivals, `inOutQuint` for a pull-back, and linear for slow camera drift. Do not use springs, bounce, or overshoot; the style is precise, not playful in its motion.
- **One motion at a time.** The device arrives first (about 1 s), the caps follow once it settles, and the line follows a beat later.
- **Camera.** Slow pushes of 4–8 % per scene. A pull-back is the one big camera move, saved for "from detail to whole".
- **Timing.** Everything is on the bar grid: scenes start on bars, and reveals land on beats (`bt(i, j)`). Sections end with a fade to paper over the last beat.
- **The drop** is the only fast part: a cut every two beats, colour cards on the strong beats, no text animation beyond one reveal.
- **The end** holds still long enough to read the URLs, then fades to paper with the music.

## Copy

- Caps state an action or an idea: `START WITH AN IDEA`, `TWEAK EVERY PROP`, `FROM PARTS TO PRODUCT`, `BUILD YOUR OWN SYSTEM`.
- The Chinese line is softer and concrete: `把喜歡的東西，變成設計語言。`, `改一個參數，立刻看見結果。`
- Numbers are true counts with a mono caption naming their source: `157` / `TOKENS · 80sjp-ds`.
- The film's arc speaks to what the person wants viewers to feel. For design systems, say why building your own is worth it: character, polish, composition, and Storybook as the workshop. Do not argue against AI or other tools unless asked.

## What Breaks The Style

- Busy frames: two subjects, text over footage, a full browser window.
- Pure white or pure black grounds, or a theme colour the content does not have.
- Decorative motion: wiggles, bounces, constant zooms, transitions that slide whole scenes around.
- Long copy, paragraphs, or more than one Chinese line at once.
- Cuts off the beat, or a section that ends without breathing (no fade to paper).
- Stock-looking ornaments that do not come from the content.
