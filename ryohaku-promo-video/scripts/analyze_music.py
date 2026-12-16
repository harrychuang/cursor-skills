#!/usr/bin/env python3
"""Find the beat grid and the sections of a music track, so every cut can land on a bar line.

usage:
  python3 analyze_music.py MUSIC --out music/                       # analyse, suggest section anchors
  python3 analyze_music.py MUSIC --out music/ --anchors 1.59,16.21,30.72,44.93 [--bpm 133]

Writes  music/beats.json  {bpm, beatsPerBar, anchors, bars, sections, duration, dpBeats}
        music/spec.png, music/wave.png  (look at them: drops, breaks and silences are easy to see)
Needs ffmpeg and numpy. Bars between two anchors are spaced evenly, so a section always starts exactly
on its anchor even when the track's tempo drifts a little (AI-generated tracks often do).
"""
import argparse, json, subprocess, sys
import numpy as np

SR, HOP, WIN = 22050, 256, 1024


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-map', '0:a:0', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def flux_env(x):
    n = 1 + (len(x) - WIN) // HOP
    idx = np.arange(WIN)[None, :] + HOP * np.arange(n)[:, None]
    S = np.log1p(100 * np.abs(np.fft.rfft(x[idx] * np.hanning(WIN), axis=1)))
    d = np.maximum(0, np.diff(S, axis=0))
    freqs = np.fft.rfftfreq(WIN, 1 / SR)
    full = np.concatenate([[0], d.sum(axis=1)])
    low = np.concatenate([[0], d[:, freqs < 150].sum(axis=1)])
    return full, low


def ac_tempo(env, fr, lo, hi):
    e = env - env.mean()
    ac = np.correlate(e, e, 'full')[len(e) - 1:]
    lags = np.arange(1, len(ac) - 1)
    bpm = 60 * fr / lags
    m = (bpm > lo) & (bpm < hi)
    L = lags[m]
    best = L[np.argmax(ac[L])]
    a, b, c = ac[best - 1], ac[best], ac[best + 1]
    p = 0.5 * (a - c) / (a - 2 * b + c) if (a - 2 * b + c) != 0 else 0
    return 60 * fr / (best + p), ac


def candidates(ac, fr, lo=60, hi=200, k=4):
    lags = np.arange(2, len(ac) - 1)
    bpm = 60 * fr / lags
    m = (bpm > lo) & (bpm < hi)
    L = lags[m]
    peaks = [l for l in L if ac[l] > ac[l - 1] and ac[l] >= ac[l + 1]]
    peaks.sort(key=lambda l: -ac[l])
    out = []
    for l in peaks:
        b = 60 * fr / l
        if all(abs(b - o) > 2 for o in out):
            out.append(round(b, 1))
        if len(out) >= k:
            break
    return out


def dp_beats(env, fr, bpm, tight=100):
    env = env / (env.std() + 1e-9)
    w = int(fr)
    env = env - np.convolve(env, np.ones(w) / w, 'same')
    period = 60 / bpm * fr
    N = len(env)
    score = np.zeros(N)
    back = -np.ones(N, int)
    offs = np.arange(int(round(-2 * period)), int(round(-period / 2)) + 1)
    txw = -tight * np.log(-offs / period) ** 2
    for i in range(N):
        j = i + offs
        m = j >= 0
        if m.any():
            cand = txw[m] + score[j[m]]
            k = int(np.argmax(cand))
            score[i] = env[i] + cand[k]
            back[i] = j[m][k]
        else:
            score[i] = env[i]
    tail = int(period * 2)
    i = int(np.argmax(score[-tail:])) + N - tail
    beats = []
    while i >= 0:
        beats.append(i)
        i = back[i]
    return np.array(beats[::-1]) / fr


def section_candidates(x, dur):
    """Times where the energy dips sharply (a break or a pre-drop gap) or jumps (a drop)."""
    h = SR // 100
    rms = np.array([np.sqrt(np.mean(x[i:i + h] ** 2)) for i in range(0, len(x) - h, h)])
    db = 20 * np.log10(rms + 1e-6)
    out = []
    # dips: a 100 ms frame ≥ 9 dB under the surrounding 2 s median, followed by a recovery
    for i in range(100, len(db) - 100):
        ctx = np.median(db[i - 100:i + 100])
        if db[i] < ctx - 9 and db[i] == db[i - 20:i + 20].min():
            out.append(('dip', i / 100))
    # jumps: mean level of the next 3 s vs the previous 3 s
    sec = [np.mean(db[k:k + 100]) for k in range(0, len(db) - 100, 100)]
    for k in range(3, len(sec) - 3):
        jump = np.mean(sec[k:k + 3]) - np.mean(sec[k - 3:k])
        if jump > 2.5:
            out.append(('jump', float(k)))
    # merge close candidates
    out.sort(key=lambda c: c[1])
    merged = []
    for kind, t in out:
        if merged and t - merged[-1][1] < 1.5:
            if kind == 'dip':
                merged[-1] = (kind, t)
            continue
        merged.append((kind, t))
    return merged, db


def to_anchor(kind, t, beats, low, fr):
    """A dip is a gap on (or just before) the downbeat: use the tracked beat at the gap when there is one,
    otherwise the first kick (low-band onset) right after it. A jump snaps to the nearest tracked beat."""
    near = beats[np.argmin(np.abs(beats - t))]
    if kind == 'jump' or abs(near - t) <= 0.15:
        return float(near)
    a, b = int(t * fr), int((t + 0.35) * fr)
    return (a + int(np.argmax(low[a:b]))) / fr


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('music')
    ap.add_argument('--out', default='music')
    ap.add_argument('--bpm', type=float)
    ap.add_argument('--anchors', help='comma-separated section start times in seconds (first = first downbeat)')
    ap.add_argument('--beats-per-bar', type=int, default=4)
    a = ap.parse_args()

    import os
    os.makedirs(a.out, exist_ok=True)
    x = decode(a.music)
    dur = len(x) / SR
    full, low = flux_env(x)
    fr = SR / HOP
    t_full, ac = ac_tempo(full, fr, 70, 190)
    cands = [float(c) for c in candidates(ac, fr)]
    # a pumping drop shows the real pulse clearly: autocorrelate the loudness envelope too
    h = SR // 200
    env200 = np.array([np.sqrt(np.mean(x[i:i + h] ** 2)) for i in range(0, len(x) - h, h)])
    t_pump, _ = ac_tempo(env200, 200, 70, 190)
    bpm = a.bpm or t_pump
    print(f'duration {dur:.2f}s')
    print(f'tempo candidates (onset autocorrelation): {cands}; loudness pulse: {t_pump:.2f}; using {bpm:.2f} BPM')
    print('  (half/double/3:2 relatives of the true tempo often show up; pass --bpm to override)')

    beats = dp_beats(full, fr, bpm)
    ioi = np.diff(beats)
    print(f'tracked {len(beats)} beats, mean interval {ioi.mean():.4f}s (±{ioi.std():.4f}) → {60 / ioi.mean():.2f} BPM')

    cand, db = section_candidates(x, dur)
    snapped = [(k, round(t, 2), round(to_anchor(k, t, beats, low, fr), 3)) for k, t in cand]
    print('section candidates (kind, at, suggested anchor):', snapped)
    print('level per second (dB):', ' '.join(f'{np.mean(db[i * 100:(i + 1) * 100]):.0f}' for i in range(int(dur))))

    bpb = a.beats_per_bar
    nominal = bpb * 60 / bpm
    if a.anchors:
        anchors = [float(v) for v in a.anchors.split(',')]
    else:
        # section starts: every dip (gaps are reliable), plus jumps that sit a whole number of bars after the last start
        starts = []
        for kind, _, t in snapped:
            if starts and t - starts[-1] < 2 * nominal:
                continue
            if kind == 'dip' or (starts and abs((t - starts[-1]) / nominal - round((t - starts[-1]) / nominal)) < 0.15):
                starts.append(t)
        music_on = next((float(b) for b in beats if full[int(b * fr)] > np.percentile(full, 75)), float(beats[0]))
        if starts:
            n = int((starts[0] - music_on) / nominal + 0.25)
            first = starts[0] - n * nominal
            first = float(beats[np.argmin(np.abs(beats - first))])
            anchors = [round(first, 3)] + [round(t, 3) for t in starts if t - first > 1.5 * nominal]
        else:
            anchors = [round(music_on, 3)]
        print('auto anchors (check them against spec.png; pass --anchors to override):', anchors)

    bars, sections = [], []
    for k, s in enumerate(anchors):
        sections.append({'start': round(s, 3), 'bar': len(bars)})
        if k + 1 < len(anchors):
            e = anchors[k + 1]
            n = max(1, round((e - s) / nominal))
            bars += [s + i * (e - s) / n for i in range(n)]
        else:
            inside = beats[(beats >= s - 0.05)]
            p = float(np.median(np.diff(inside))) * bpb if len(inside) > 4 else nominal
            t = s
            while t < dur + p:
                bars.append(t)
                t += p
    for sec in sections:
        n_next = next((s2['bar'] for s2 in sections if s2['bar'] > sec['bar']), len(bars))
        print(f"section at {sec['start']:7.3f}s → bars {sec['bar']}–{n_next - 1} ({n_next - sec['bar']} bars, {(bars[min(n_next, len(bars) - 1)] - bars[sec['bar']]) / max(1, n_next - sec['bar']):.3f}s each)")

    out = {'bpm': round(float(bpm), 3), 'beatsPerBar': bpb, 'anchors': anchors, 'duration': round(dur, 3),
           'bars': [round(float(b), 4) for b in bars], 'sections': sections, 'dpBeats': [round(float(b), 3) for b in beats]}
    json.dump(out, open(os.path.join(a.out, 'beats.json'), 'w'))
    for name, filt in [('spec.png', 'showspectrumpic=s=1800x500:legend=1:scale=log'), ('wave.png', 'showwavespic=s=1800x300:split_channels=0')]:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.music, '-filter_complex', f'[0:a:0]{filt}[v]', '-map', '[v]', '-frames:v', '1', os.path.join(a.out, name)], check=False)
    loud = subprocess.run(['ffmpeg', '-hide_banner', '-i', a.music, '-map', '0:a:0', '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    il = [l.strip() for l in loud.splitlines() if l.strip().startswith('I:')]
    print('integrated loudness:', il[-1] if il else 'n/a')
    print(f"wrote {os.path.join(a.out, 'beats.json')} with {len(bars)} bars")


if __name__ == '__main__':
    sys.exit(main())
