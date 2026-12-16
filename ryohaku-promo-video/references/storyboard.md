# Storyboard: Arc, Patterns, Timing

Write the storyboard as a table before touching `scenes.js`. It is the cheapest place to fix the film: a wrong scene costs a line here and twenty minutes of preview rounds later.

## Contents

- The Arc
- Fitting The Arc To The Music
- The Storyboard Table
- Timing Helpers
- Pattern Catalogue
- Choosing Footage For Each Beat
- Worked Example

## The Arc

The default arc, for a product, site, or design system:

| Section | Role | Feels like | Typical patterns |
| --- | --- | --- | --- |
| Intro (before the first downbeat) | One quiet line while the music fades in | A breath | Intro |
| 1 · IDEA | Where the character comes from: a component, a personality, the source of its colours or pixels | Curious, calm | ProductShot, CapsDevice, Numeral (chips), TokenSquares, Closeups |
| 2 · POLISH | How it gets refined: isolate, tweak Controls live, read the Docs, see every state | Precise, satisfying | TitleCard, Numeral (cards / specimens), CapsDevice with camera keys, Pullback, FullBleed |
| 3 · COMPOSE | Parts become a product: pages, flows, the product in use | Growing, warm | Assemble, CapsDevice, FullBleed, Split, Pebbles |
| Drop | Everything at once, on the beat | Release | Drop |
| End | One sentence and where to find it | Resolved | EndCard |

Other arcs work as long as each section has one idea. For a launch: problem → the product → what it does → drop → call to action. For a portfolio: who → craft → range → drop → contact.

## Fitting The Arc To The Music

- One section of the music (from `beats.json` sections) holds one section of the arc. If the track has more sections than ideas, give a long section two halves rather than adding a weak idea.
- Most scenes last one bar, a few two. At about 130 BPM a bar is about 1.8 s: long enough for one caption, too short for two.
- Put the drop where the music's energy peaks, usually the last section. Leave the final 2–4 bars for the end card.
- The intro covers the time before the first downbeat. Keep it to one line on paper.

## The Storyboard Table

| Bars | Section | Pattern | Footage | Caps | Chinese line | Corner path |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | IDEA | ProductShot | jp-vinyl (centre 966,542, z .6) | | 一顆元件， | VinylRecord — Playing |
| 2–3 | IDEA | CapsDevice | jp-welcome in a tilted device | START / WITH / AN IDEA | 把喜歡的東西，變成設計語言。 | Welcome — Overview |

Check the table before filming:

- Every row has one subject and one motion.
- No two neighbouring rows use the same pattern with the same layout, so alternate left-heavy, centred, and full-bleed.
- Every caps line is 1–4 words, and every Chinese line is short.
- Every number is a real count.
- Every featured system appears in every section, unless the story is about one of them.

## Timing Helpers

`engine.js` gives the scenes musical time:

- `bar(i)` is the start of bar `i` (from `music/beats.json`).
- `bt(i, j)` is beat `j` of bar `i`; `j` may be fractional or exceed the bar (`bt(3, 5)` = bar 4, beat 1).
- `beatLen(t)` is the beat length at time `t`.
- `FADE(a, b, cut)` fades to paper over `[a, b]` and holds until `cut`. End each section with `FADE(bt(last, 3.3), bar(next) - .03, bar(next))`.
- `CFG.endFade = [a, b]` is the final fade to paper; the audio fade is done by `render.mjs --afade`.

Every pattern takes `from` and `to` (seconds, written with the helpers), plus `chapter` (top-left), `path` (bottom-right, defaults to the clip's label), `disc` (bottom-left, defaults to `CFG.disclaimer`), and `dark` (white overlay text).

## Pattern Catalogue

Coordinates `cx, cy` are the subject's centre inside the 1920-wide captured frame; `video/clipinfo.json` gives each clip's `bbox` and page colour. `z` is the camera zoom on that frame. `offset` is the time (s) into the clip at which the scene starts.

| Pattern | Use for | Key parameters |
| --- | --- | --- |
| `Intro` | The first line before the downbeat | `text, top=505, size=34` |
| `ProductShot` | One component as a catalogue photo | `clip` or `still` (+ `stillW`), `cx, cy, zoom=.6, zoomTo, oy=-50, caption, captionAt, captionTop=860, bg` (defaults to the clip's colour), `turn` (still) |
| `CapsDevice` | Stacked caps plus a tilted device bleeding off | `caps[], capsAt, size=148, top, left, sub (string or lines), subAt, subTop`, `dev: { clip, w=1180, h=664, x=1650, y=780, rot=-14, enter: 'slide'|'swing', from:[x,y], drift=10, offset, cam:[cx,cy,z0,z1] or keys:[{t,cx,cy,z}], cursor, csize, light }` |
| `Numeral` | A true number and its evidence | `num, cap, kicker, left, top, text[], textTop, textAt, rings:[[cx,cy,r,stroke,color]], steps:color`, `content: { type:'chips', items:[[name,hex]] }` or `{ type:'cards', items:[[clip,cx,cy,z,label,offset]], cols }` or `{ type:'specimens', items:[[still,label]], cols }`, plus `every, start` (in beats) |
| `TokenSquares` | Colour tokens as big swatches plus a spacing scale | `title, items:[[name,hex]], scale:[px], scaleLabel, x, top, size=220, gap, pixel=true, bg='#fff'` |
| `Closeups` | Extreme close-ups cut in sequence | `shots:[{ clip|still, fw, cx, cy, cy2, z, z2, oy, bg, offset, path, dark }], text, textAt, textLeft, textTop` |
| `TitleCard` | One word opens a section | `word, sub, small, size=124, spacing=.34, bg` |
| `Pullback` | From inside a detail out to the device | `clip, offset, at, close:{cx,cy,z}, open:{cx,cy,z}, caps[], capsAt, text, textAt, dev:{w,h,x,y,scale=2.25}, cursor, csize, bg='#fff'` |
| `FullBleed` | The product in use, filling the frame | `clip, offset, cx, cy, z0=1, z1=1.08, ease, cursor, csize, light, keys (key caps), title, titleTop, text, textTop, ink, dark` |
| `Split` | Two or three live panels side by side | `panels:[{ clip, x, y, w, h, cx, cy, z, z2, offset, cursor, csize, light, at, path }], text, textAt, textTop` |
| `Assemble` | A page rebuilt from its parts | `image` (box-set still), `boxes` (from `M.boxes[name]`, ordered: big panels first), `panels=2, scale=.56, cy=520, pageBg, title, text, clip` |
| `Pebbles` | A collage of the most playful examples | `items:[{ clip, cx, cy, z, x, y, w, h, offset, round }], every=.4` (beats), `bg` |
| `Drop` | A cut every two beats | `fromBar, bars=4, every=2, shots:[{ clip, cx, cy, z, offset, dark, path } or { word, sub, bg, fg, size }]` |
| `EndCard` | Caps, then the closing line, URLs, and devices | `from, to, swapAt, caps[], capsSub, closing (lines), small, urls:[[text,color]], devices:[{ clip, w, h, offset, from:[x,y], to:[x,y], end:[dx,dy], rot, delay, endScale }]` |

To make a new pattern, copy the closest one in `patterns.js`. Build the DOM once at load, and write `s.update = t => {…}` as a pure function of `t`: no state carried between frames, no `Date`, no CSS transitions or animations. Frames render out of order during previews.

## Choosing Footage For Each Beat

- **Character:** components that move on their own (a spinning record, an animated mascot, a visualiser), shown small and centred.
- **Source:** where the look comes from (tokens, pixel rules, type specimens), shown as chips, swatches, or close-ups.
- **Polish:** the Storybook UI itself: Controls changing a prop live, a Docs page slider, the list of stories, the states side by side.
- **Composition:** whole pages and flows with a cursor using them: a player, a clock, a form, a game-like welcome screen.
- **The drop:** the twelve most striking frames of everything, as full-bleed close-ups, plus verb cards in each system's colours (ISOLATE, TWEAK, DOCUMENT, TEST, COMPOSE, POLISH, SHARE, PLAY).

## Worked Example

`assets/template/scenes.js` is the complete 60 s film (133 BPM, four 8-bar sections) for two Storybook design systems:

| Seconds | Section | Content |
| --- | --- | --- |
| 0–1.6 | Intro | 一個想法， |
| 1.6–16.2 | 01 IDEA 想法 | 一顆元件 (VinylRecord) → 一種個性 (HarryAnimation) → START WITH AN IDEA → 157 TOKENS → 8-bit pixel rules → vertical headline and logo close-ups → RetroStampBadge |
| 16.2–30.7 | 02 POLISH 打磨 | STORYBOOK, a workshop for components → 97 STORIES → Controls switching tone live → Docs slider with pull-back → 7 STATES → PocketConsole colours |
| 30.7–44.9 | 03 COMPOSE 組裝 | MusicPlayer assembled from its parts → the page playing → WeatherClock → welcome screen played with the keyboard → form and dialog side by side → pebble collage → FROM PARTS TO PRODUCT |
| 44.9–52.1 | Drop | A cut every two beats: close-ups alternating with eight verb cards |
| 52.1–60 | End | BUILD YOUR OWN SYSTEM → 用 Storybook，打造你的元件庫。 with both URLs |
