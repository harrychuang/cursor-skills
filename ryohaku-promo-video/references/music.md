# Music: Tempo, Sections, Bars

The track is the editor: every cut lands on a bar line, and every section of the film is a section of the music. The analysis turns the audio into a list of bar start times. Nobody in the loop can listen, so the result is checked by looking at pictures and numbers.

## What analyze_music.py Does

```bash
python3 <skill>/scripts/analyze_music.py track.mp3 --out music [--bpm 133.2] [--anchors 1.59,16.208,30.72,44.925] [--beats-per-bar 4]
```

1. Decodes the audio with ffmpeg (mono, 22.05 kHz) and computes spectral flux (onsets) and low-band flux (kick drums).
2. Estimates tempo two ways: autocorrelation of the onset curve, and of the loudness pulse (the 200 Hz envelope). Half, double, and 3:2 relatives often appear among the candidates; the loudness pulse usually picks the felt tempo.
3. Tracks beats with dynamic programming (Ellis), which prefers strong onsets spaced about one beat apart.
4. Finds section candidates: **dips** (loudness falls well below its surroundings, the gap before a new section) and **jumps** (energy steps up). Each is turned into a suggested anchor: the tracked beat at a dip, or the first kick after it.
5. Picks anchors automatically when none are given: every dip, plus jumps a whole number of bars after the previous section start, plus the first downbeat counted back from the first section in whole bars.
6. Divides each span between anchors into whole bars of equal length. The last section continues at its own pace past the end of the track, so `bar(i)` exists for every scene.
7. Prints integrated loudness (EBU R128).

It writes `music/beats.json` (`bpm, beatsPerBar, anchors, duration, bars[], sections[{start, bar}], dpBeats[]`), `music/spec.png` (spectrogram), and `music/wave.png` (waveform).

## Checking The Result

Look at `spec.png` and `wave.png`:

- Section starts show as vertical changes: a gap, then a wall of energy (a drop), or new bands appearing.
- The printed bar lengths per section should be equal within a few percent. A section whose bar length is far off means an anchor is wrong, or the section is not a whole number of bars.
- The first anchor should be the first strong downbeat, not a pickup. If the music starts with a soft intro, the intro scene covers the time before it.

When something is off, pass the anchors yourself (`--anchors`), using the suggested anchor times printed for each candidate. Pass `--bpm` when the chosen tempo is half or double the felt one. For 3/4 or 6/8, pass `--beats-per-bar 3` or `6`.

Say in the report that the sections were found from the spectrum and the beat tracker, not by listening, and name the times so the person can check them by ear.

## Mapping Music To Story

- Count bars per section, then fit the arc (see storyboard.md): usually 8 bars for each of the first three sections, then the drop and the end in the last.
- A section with a breakdown in its middle (a dip without a full new section) is a good place for a TitleCard or a pull-back.
- The loudest section is the drop. If the track has no clear drop, use its densest 4 bars.
- Leave the end card on the last 2–4 bars, and let the final fade finish with the music.

## Ending And Loudness

- `render.mjs video` stops at the end of the music (or `--to`) and fades the audio out over the last `--afade` seconds (default 1). A track that ends hard can use `--afade 0`.
- Delivered films should sit around -14 to -16 LUFS integrated with peaks below -1 dBFS. The renderer does not change loudness. If the track is far off, tell the person rather than processing their music.
