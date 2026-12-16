---
name: ryohaku-promo-video
description: "Edit a music-driven, voiceless promo film in the Japanese whitespace (余白 / 留白) ad style from real screen recordings of websites, web apps, or Storybook design systems: analyse the track's tempo and sections, film the sites with a scripted cursor, cut a time-driven HTML storyboard on the beat, and render it frame by frame to MP4 with the music. Off-white paper, components shot like catalogue products, a tilted device bleeding off the frame, wide-tracked English caps with one quiet Chinese line, thin spec numerals, tiny corner labels, fades to paper, a drop cut every two beats, an end card. Use it whenever someone wants a promo, launch, teaser, or showcase video, 宣傳影片, 形象影片, 產品影片, 剪接, 剪片 or Motion 影片 of a product, site, component library, or design system cut to music, or asks for 日系, 留白, 余白, 廣告感, CM 風格, or the same style as last time, even when the style is not named. Not for talking-head, narrated tutorial, or live-action edits."
---

# Ryohaku Promo Video

Make a 30–90 second promo film with no voice-over, carried by one music track and by real footage of the product: what the site or design system actually does, filmed in a headless browser, placed on generous off-white space, cut on the beat. The result should feel like a Japanese product commercial (calm paper, one subject at a time, precise type) that suddenly opens up at the drop.

The film is an HTML page in which every frame is a pure function of time `t`. A headless browser renders it frame by frame, and ffmpeg muxes the frames with the music. That makes every cut exact to the beat and every change re-renderable in minutes. The bundled template contains the engine, fourteen scene patterns, and a complete worked storyboard (`assets/template/scenes.js`, a 60-second film about two Storybook design systems).

## What To Ask For

Ask only for what is missing, in one message:

- **The sites** to feature, with URLs. For a Storybook, the root URL is enough: the story index lists everything.
- **The music file.** It must be a track the person may use, such as one they made, licensed, or generated. Do not download music from the web. The film's length is the track's length unless they say otherwise.
- **The message**: what a viewer should leave with, and what to leave out. When the person gives none, use the arc in [references/storyboard.md](references/storyboard.md): an idea, then polishing it, then composing a product, then the drop and the end card.
- **The copy language.** The default is English caps plus Traditional Chinese lines.
- **Reference ads** (optional). Take style cues from them only, such as palette, layout, pace, and type. Do not download, reuse, or imitate a brand's footage, logo, or name.
- **Where the deliverables go.** Default to a `promo-video/` folder in the person's project.

## Requirements

Node 18+, ffmpeg with ffprobe, Python 3 with numpy and Pillow, and a headless Chromium shell. `init.sh` checks all of them, installs `puppeteer-core` into the working folder, and prints the Chromium it found. Use the headless shell (`npx playwright install chromium-headless-shell`). Full Chrome in `headless: 'new'` has hung during screencasts.

## Workflow

Work in a scratch working folder, because frames take hundreds of MB. Run every script from that folder. `<skill>` is this skill's folder.

1. **Set up.** `bash <skill>/scripts/init.sh <work>` creates `video/` from the template, a `shots.mjs` to edit, and `clips/ stills/ music/ shots/ out/`.

2. **Read the music.** Run `python3 <skill>/scripts/analyze_music.py <track> --out music`. It prints tempo candidates, section boundaries, and loudness, and writes `music/beats.json` (bar start times), `spec.png`, and `wave.png`. Look at both pictures and check that the anchors sit where the energy changes. Re-run with `--anchors a,b,c,d` (and `--bpm` when it chose the half or double tempo) if they do not. You cannot hear the track, so say that the section points were found from the spectrum, not by ear. Details: [references/music.md](references/music.md).

3. **Study the sites.** Run `node <skill>/scripts/capture.mjs --index <storybook-url>` for every story id with its title. Open the promising stories, and for each one note what moves on its own, what reacts to a cursor or keyboard, what has rich Controls, and what is a whole page. Count real numbers (stories, components, tokens) so the spec numerals are true. Pick the most playful, characterful examples; they are the film. Skip anything generic.

4. **Storyboard before code.** Write a bar-by-bar table: bar range, section, pattern, clip, caps, Chinese line, and corner label. Each section of the music gets one idea, each scene one or two bars, and each scene one main motion. Share the table in a few lines and continue unless the person wants changes. Patterns and story arcs: [references/storyboard.md](references/storyboard.md). The look: [references/style.md](references/style.md).

5. **Film.** Describe the clips, stills, and box sets in `shots.mjs` (see the example in it), then run `node <skill>/scripts/capture.mjs shots.mjs`. Clips are short screencasts (3–10 s) with a logged cursor. Stills are clean component pictures with automatic crops. Box sets cut a composed page into its parts for the Assemble scene. Look at every poster (`clips/*.png`) and crop (`stills/crop-*.png`), and re-take failures with a name filter. Recipes for Controls, Docs sliders, keyboard play, and WebGL: [references/capture.md](references/capture.md).

6. **Measure and index.** `python3 <skill>/scripts/clip_info.py` writes each clip's page colour and component box. `node <skill>/scripts/build_manifest.mjs` writes `video/manifest.js` with frames, cursor events, bars, labels, and boxes. Re-run the manifest after every capture.

7. **Cut.** Rewrite `video/scenes.js` from the storyboard with the patterns, and time everything with `bar(i)` and `bt(i, beat)`, never with raw seconds. Put each featured system's palette into `:root` in `video/index.html`. Keep the worked example open as the reference for parameters.

8. **Preview and fix.** Run `node <skill>/scripts/render.mjs check`; it must report no page errors and no missing files. Then render `frames` at the middle of every scene and just before and after every cut, run `python3 <skill>/scripts/contact_sheet.py shots/preview`, and look at every frame against the QA list below. Fix, re-render those frames, and look again. Expect two or three rounds.

9. **Render.** Run `node <skill>/scripts/render.mjs video --music <track> --out out/<name>.mp4` (about 2 minutes per 60 s on Apple silicon). Verify with ffprobe (1920×1080, 30 fps, AAC, duration equal to the track) and loudness (`ffmpeg -i out.mp4 -af ebur128 -f null -`). Make `contact_sheet.py out/<name>.mp4` and `--around <cut times>` sheets and look at them. Details: [references/render-and-qa.md](references/render-and-qa.md).

10. **Deliver.** Copy into the deliverables folder the MP4, its contact sheet, and a `source/` folder (`video/` without `seq/`, `shots.mjs`, `music/beats.json`, and a README with the timeline table and the re-render commands). Report the length, size, loudness, and what was checked, and state plainly that you could not watch or listen to the film, only inspect its frames, spectrum, and measurements.

## The Style In Brief

The full rules, values, and reasons are in [references/style.md](references/style.md). These are the ones that make or break it:

- **Paper first.** Warm off-white (`--paper #f3f2ef`), never pure white. Most frames are more than half empty. A dark or saturated frame is an event: the product's own dark screen, or a drop colour card.
- **The component is the product.** Show it small and centred on its own page colour (from `clipinfo.json`), so the frame edge vanishes, like a catalogue photo. Never show a whole browser window. Use the Storybook UI itself only when it is the point (Controls, Docs).
- **One subject, one motion.** Per scene, one thing moves: the device arrives, then the caps reveal, then the line follows. Text never overlaps the subject.
- **Type does three jobs.** Wide-tracked English caps (Jost 500, 2–3 words a line) state the idea. One Chinese line (Noto Sans TC, letter-spaced, ending in ， or 。) says it quietly. Thin spec numerals (Jost 300, 250 px) carry a true number with a tiny mono caption.
- **Corners are quiet and true.** Chapter top-left (`01　IDEA　想法`), a disclaimer bottom-left, and the real story path bottom-right (`Components / Assets / VinylRecord — Playing`), all 15 px.
- **Ornament comes from the content.** Pale rings drawn from a record's groove or a stamp's outline, pixel steps from an 8-bit system. If removing an ornament loses nothing, remove it.
- **The music is the editor.** Cut on bar lines. Fade to paper over the last beat of each section. At the drop, cut every two beats between full-bleed close-ups and colour word cards. End on a calm card that holds until the music stops.

## QA Checklist

Look at preview frames for each item; these are the failures that actually happened:

- [ ] No text overlaps a device, a component, or another text, including the vertical titles inside captured pages.
- [ ] Rings, steps, and other ornaments pass behind or beside text, never through it, and sit where they mean something.
- [ ] No white-on-white: a white component on paper needs its clip colour, a shadowed device, or a darker paper.
- [ ] No frame edge shows. When zoomed in, the view stays inside the captured frame, so raise the zoom or move the centre if white borders appear.
- [ ] Close-ups are sharp. Film small viewports at dpr 2–3 if they will be zoomed past 1.5×.
- [ ] The cursor lands on what it clicks, and the clicks ripple at the right moment.
- [ ] Each clip's interesting moment falls inside its scene. Use `offset` to skip the clip's first seconds.
- [ ] Every number on screen is a real count, and every corner path is a real story.
- [ ] Section ends fade to paper and cut on the bar. The last frame matches the music's end, with no black or frozen tail.
- [ ] `render.mjs check` reports no page errors, no missing clips, and no missing files.

## Rules

- Use only footage of sites the person owns or may show, and music they may use. Reference ads give style cues only.
- Do not invent numbers, features, or quotes. Captions describe what the footage shows.
- Keep copy about what makes the featured work its own (its ideas, polish, and composition), not generic claims about AI or tools, unless the person asks.
- Do not show personal data in the footage. Type demo text into forms, not a real email address.
- Never claim to have watched or listened to the result.

## Resources

- [scripts/init.sh](scripts/init.sh): sets up a working folder.
- [scripts/analyze_music.py](scripts/analyze_music.py): tempo, beats, sections, bars, and loudness.
- [scripts/capture.mjs](scripts/capture.mjs) with [scripts/rec.mjs](scripts/rec.mjs): story index, clips, stills, box sets, and labels.
- [scripts/clip_info.py](scripts/clip_info.py): page colour and component box per clip.
- [scripts/build_manifest.mjs](scripts/build_manifest.mjs): `video/manifest.js`.
- [scripts/render.mjs](scripts/render.mjs): check, preview frames, and the final video, served from the working folder.
- [scripts/contact_sheet.py](scripts/contact_sheet.py): timed contact sheets for QA.
- [assets/template/](assets/template/): `index.html` (type, palette, CSS), `engine.js` (time, camera, cursor, fades), `patterns.js` (the scene patterns), and `scenes.js` (the worked 60-second storyboard).
- [assets/shots.example.mjs](assets/shots.example.mjs): capture recipes.
- References: [style.md](references/style.md), [storyboard.md](references/storyboard.md), [capture.md](references/capture.md), [music.md](references/music.md), [render-and-qa.md](references/render-and-qa.md).
