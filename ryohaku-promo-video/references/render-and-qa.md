# Render And QA

You cannot watch or hear the film. The QA loop replaces watching with looking at many still frames chosen where things go wrong (mid-scene, and either side of every cut) and with measurements of the file.

## The Preview Loop

1. `node <skill>/scripts/render.mjs check` loads the page, prints `ready` (fonts loaded, number of scenes, bars, end time), and lists page errors and missing files. Fix every one: a missing clip name is a typo in `scenes.js` or a clip that failed to capture.
2. Choose times: the middle of every scene, 0.2 s before and 0.1 s after every cut, the moment each caption finishes revealing, and a few frames inside the drop. For a 60 s film, 40–60 frames.
3. `node <skill>/scripts/render.mjs frames 2.5,4.4,…` writes `shots/preview/f_<t>.jpg` (`--dir` to change it).
4. `python3 <skill>/scripts/contact_sheet.py shots/preview` builds one sheet. Look at it, then open single frames where something looks wrong.
5. Fix in `scenes.js`, re-render only the affected frames, and look again.

## What To Look For

Go through the checklist in SKILL.md frame by frame. Common causes and fixes:

| Problem | Fix |
| --- | --- |
| Caps run into the device | Shrink or move the device (`dev.w/h/x/y`), lower `size`, or move the caps up. |
| A vertical title inside the footage collides with the caption | Move the caption to the other side (`textLeft`, `textTop`) or crop the footage differently. |
| An ornament crosses text | Move the ring centre or the steps to a corner where they relate to the subject. |
| A white component disappears into paper | Use its clip colour as the background, put it in a device, or use `--stage-paper`. |
| White borders at the frame edge | The camera sees beyond the captured frame. Raise `z` or move `cx/cy` towards the centre. |
| A soft close-up | Re-capture at a smaller viewport and higher dpr, or use a high-dpr still. |
| A dull moment in a clip | Change `offset` to where the clip moves, or re-take the clip with earlier actions. |
| Text appears late or early against the music | Time it with `bt(i, j)`; captions land on beats, not on arbitrary seconds. |
| A cut lands on a held fade | Check the `FADE` end equals the next scene's `from` (`bar(next) - .03`, `bar(next)`). |

## The Final Render

```bash
node <skill>/scripts/render.mjs video --music track.mp3 --out out/film.mp4 [--from 0] [--to 60] [--afade 1]
```

It renders every frame at 30 fps and pipes JPEGs into ffmpeg: x264 high profile, CRF 17, preset slow, yuv420p, faststart, AAC 256k. A 60 s film takes about 2 minutes on Apple silicon. Render a range (`--from 44 --to 52`) to check a section with sound.

## Measurements

```bash
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames -show_entries format=duration,bit_rate out/film.mp4
ffmpeg -nostats -i out/film.mp4 -af ebur128=peak=true -f null - 2>&1 | tail -12
python3 <skill>/scripts/contact_sheet.py out/film.mp4                         # every 2 s
python3 <skill>/scripts/contact_sheet.py out/film.mp4 --around 16.21,30.72,44.93  # across each section cut
```

Expect h264 1920×1080, 30/1 fps, AAC, a duration equal to the track (to within one frame), and loudness close to the source track. Look at both sheets: the every-2-seconds sheet for pacing and variety, and the cut sheet for fades to paper and clean cuts.

## Delivery

Copy to the deliverables folder:

```
promo-video/
  <film-name>.mp4
  contact-sheet.jpg
  source/
    README.md          the timeline table, the commands to re-render, the music analysis (BPM, section times)
    shots.mjs
    music/beats.json
    video/             index.html, engine.js, patterns.js, scenes.js, manifest.js, clipinfo.json (not seq/)
```

Frames (`video/seq/`) and clips are large and can be recreated with `capture.mjs`, so leave them in the scratch folder unless the person asks for them.

In the report, give the file path, length, size, and loudness, list what was checked (frames, sheets, measurements), name the section times found in the music, and say plainly that you could not watch or listen to the film.
