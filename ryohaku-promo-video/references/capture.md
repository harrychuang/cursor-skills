# Capture: Filming Sites And Storybooks

Everything on screen is real footage of the featured sites, filmed by a headless Chromium driven from `shots.mjs`. Good footage makes the edit easy: short, sharp, with the interesting moment early and a cursor that moves with purpose.

## Contents

- How Recording Works
- shots.mjs
- Choosing Viewport And Density
- Recipes
- Stills And Crops
- Box Sets For Assemble
- Labels
- Troubleshooting

## How Recording Works

`rec.mjs` opens the URL, waits `settle` ms (default 3500) for fonts, images, and WebGL, then records with the Chrome DevTools screencast for `dur` seconds while `actions` run. The screencast only sends a frame when the page changes, so each frame is held until the next one arrives, and the result is resampled to 30 fps. It writes:

- `clips/<name>.mp4` (the clip) and `clips/<name>.png` (a poster at the end)
- `clips/<name>.json`: the cursor log `{ w, h, dpr, events: [{ t, type: move|click|down|up|key, x, y, k }] }` in CSS pixels, with `t` in seconds since recording began
- `video/seq/<name>/0001.jpg…`: frames scaled to 1920 wide, which the page plays back by time

The page draws its own cursor from the log, which keeps it crisp at any zoom and lets the film show clicks and keys.

## shots.mjs

`shots.mjs` default-exports a function that receives `{ iframe, manager, sleep }` and returns `{ clips, stills, boxes }`:

- `iframe(host, id)` gives the story alone (`/iframe.html?id=…&viewMode=story`): use it for components and pages.
- `manager(host, id, 'story'|'docs')` gives the full Storybook UI (`/?path=/story/…`): use it for Controls, Docs, and the sidebar.
- Clip fields: `name, url, w, h, dpr=1, dur, settle, label, prep(page), actions(page, m)`.
- The cursor helper `m`: `m.at(sec)` waits until that time in the recording; `m.move(page, x, y, ms)`, `m.click(page, x, y, ms)`, `m.clickSel(page, sel, ms, frame)`, `m.hoverSel(page, sel, ms, frame)`, `m.drag(page, x0, y0, [[x, y]…], ms)`, `m.key(page, 'ArrowRight')`, and `m.type(page, text, delayMs)`. Every call is logged.
- Name clips by system and subject (`jp-vinyl`, `h-welcome`) and Storybook-UI clips with `m-` (`m-jp-vinyl`).

Run `node <skill>/scripts/capture.mjs shots.mjs`. To re-take only some clips, use `--clips jp-` or a name prefix.

## Choosing Viewport And Density

The frames are 1920 wide whatever the viewport, so the viewport decides how big the component is and the dpr decides how sharp a close-up stays:

| Footage | Viewport | dpr | Why |
| --- | --- | --- | --- |
| A small component to show small, or to zoom into | 960×540 | 2 | 2× zoom stays sharp |
| A tiny component for extreme close-ups | 640×360 | 3 | 3× zoom stays sharp |
| A medium component or dialog | 1280×720 | 1.5 | |
| A whole page or the Storybook UI | 1920×1080 | 1 | Shown at about 1:1 |
| A tall component (a mascot, a phone) | 1280×1080 | 1.5 | Frames become 1920×1620 |

## Recipes

**A component that animates by itself.** No actions; `dur` 5–6.

**Controls changing live (manager view).** The Controls panel lives in the manager page, outside the iframe. Use selectors like `#control-<argName>`. For a select, click it with `m.clickSel`, then `page.select`. For a number field, click it, triple-click to select, `m.type`, then press Tab. For a boolean, click its label (`closest('label')`).

**A Docs page slider.** Docs controls render inside the preview iframe: get the frame with `page.frames().find(f => f.url().includes('iframe.html'))`, read the element's box from that frame (the boxes are already in page coordinates), and drag along a path of `[x, y]` points built from the control's value range.

**Clicking through stories in the sidebar.** `m.clickSel(page, '#<story-id>')` on manager pages; the sidebar items carry the story id as their element id.

**Keyboard play.** Call `m.key(page, 'ArrowDown')` on a schedule with `m.at`. The film shows key caps when the scene uses `keys: true`.

**Typing into a form.** Click the field, then `m.type`. Type demo text, never a real person's email address.

**WebGL and canvas.** The launch flags enable the GPU path. Give `settle` 4000–5000 ms. If a canvas stays blank, try `--use-angle=swiftshader` in `launch()`.

**Timing inside a clip.** Start the motion at about 0.6–1 s and keep it busy to the end. The scene's `offset` picks the window. Leave 0.5 s of stillness at the end so a scene can hold.

## Stills And Crops

Still fields: `name, url, w=1280, h=720, dpr=2, full, crop (default true), settle, label`. The script writes `stills/<name>.png`, plus `stills/crop-<name>.png` cut to the union of the visible elements in the story root. Layout wrappers at least 90 % of the viewport wide are ignored, so the crop hugs the component. Check every crop by eye; a crop that includes a page background needs a smaller viewport or `crop: false` and a manual cut.

Use stills for specimen grids (every variant of a badge), close-ups that need more resolution than a clip (`dpr` 3), and full-page token sheets (`full: true`).

## Box Sets For Assemble

Box-set fields: `name, url, prefix, dpr=2, settle`. The script screenshots the page at 1920×1080 at the given dpr and records every element whose class starts with `prefix` (a BEM block such as `music-player__`) as `{ c, x, y, w, h, depth }`. In `scenes.js`, pick and order the parts: big panels first, then details, then repeated rows. See the `Assemble` call in the worked example.

## Labels

Each capture's real story path goes into `clips/labels.json`, read from the Storybook's `index.json` as `Title / Path — Story name`. Set `label` on an entry to override it, for example to add the system's name (`80sjp-ds　Components / …`) or `· Controls` for a manager-view clip. For non-Storybook sites, write the label yourself (the page name or URL path).

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `no frames` | The page never painted after recording began. Raise `settle`, or add a tiny scroll or hover in `actions`. |
| A clip shows a loading state | Raise `settle`. For lazy images, scroll them into view in `prep`. |
| The cursor misses its target in the film | The selector matched a different element, or the layout moved after `settle`. Read the box at the moment of the click, not earlier. |
| Choppy captured fps (`… fps captured` < 20) | The page is heavy. Use a smaller viewport with a higher dpr, or close other work. Static stretches are fine; they are held frames. |
| A crop is the whole viewport | The component is inside a full-size coloured wrapper. Use a smaller viewport or `crop: false`. |
| `No headless Chromium found` | `npx playwright install chromium-headless-shell`, or set `CHROME_PATH`. |
