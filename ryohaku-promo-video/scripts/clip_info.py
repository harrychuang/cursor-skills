#!/usr/bin/env python3
"""ryohaku-promo-video · clip info

For every clip in video/seq/, measure its page colour (median of the four corners) and the box the component
occupies (union of pixels that differ from that colour, over three sample frames), in the 1920-wide frame
coordinates the scenes use. A product shot puts the clip's own colour behind it, so the frame edge disappears,
and frames the camera on the box.

    python3 clip_info.py            # from the working folder; writes video/clipinfo.json
    python3 clip_info.py jp- h-anim # only these name prefixes (merged into the existing file)
"""
import json, os, subprocess, sys

import numpy as np

try:
    from PIL import Image
except ImportError:  # ffmpeg fallback
    Image = None

SEQ, OUT = 'video/seq', 'video/clipinfo.json'
SMALL = 480  # analysis width; boxes are scaled back to 1920


def load(path):
    if Image:
        im = Image.open(path).convert('RGB')
        w, h = im.size
        return np.asarray(im.resize((SMALL, round(h * SMALL / w)))).astype(int)
    probe = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
                            '-of', 'csv=p=0', path], capture_output=True, text=True).stdout.strip().split(',')
    w, h = int(probe[0]), int(probe[1])
    sh = round(h * SMALL / w)
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-vf', f'scale={SMALL}:{sh}', '-f', 'rawvideo',
                          '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(sh, SMALL, 3).astype(int)


def measure(d):
    files = sorted(f for f in os.listdir(d) if f.endswith('.jpg'))
    if not files:
        return None
    k = 1920 / SMALL
    res = []
    for frac in (0.15, 0.5, 0.85):
        a = load(os.path.join(d, files[min(len(files) - 1, int(len(files) * frac))]))
        c = np.concatenate([a[:4, :4].reshape(-1, 3), a[:4, -4:].reshape(-1, 3), a[-4:, :4].reshape(-1, 3), a[-4:, -4:].reshape(-1, 3)])
        bg = np.median(c, axis=0)
        ys, xs = np.where(np.abs(a - bg).sum(axis=2) > 40)
        bb = [int(xs.min() * k), int(ys.min() * k), int((xs.max() + 1) * k), int((ys.max() + 1) * k)] if len(xs) else None
        res.append((bg, bb, a.shape[0] * k))
    bbs = [r[1] for r in res if r[1]]
    box = [min(b[0] for b in bbs), min(b[1] for b in bbs), max(b[2] for b in bbs), max(b[3] for b in bbs)] if bbs else None
    bg = res[1][0]
    return {'bg': '#%02x%02x%02x' % tuple(int(v) for v in bg), 'bbox': box, 'h': int(round(res[1][2])),
            'frames': len(files)}


def main():
    if not os.path.isdir(SEQ):
        sys.exit(f'no {SEQ}/ here: run capture.mjs first (from the working folder)')
    want = sys.argv[1:]
    out = json.load(open(OUT)) if os.path.exists(OUT) else {}
    for name in sorted(os.listdir(SEQ)):
        d = os.path.join(SEQ, name)
        if not os.path.isdir(d) or (want and not any(name.startswith(w) for w in want)):
            continue
        info = measure(d)
        if info:
            out[name] = info
            cx = cy = None
            if info['bbox']:
                b = info['bbox']
                cx, cy = (b[0] + b[2]) // 2, (b[1] + b[3]) // 2
            print(f"{name:24s} bg {info['bg']}  frame 1920×{info['h']}  bbox {info['bbox']}  centre {cx},{cy}  {info['frames']} frames")
    json.dump(out, open(OUT, 'w'), indent=1)
    print(f'wrote {OUT} ({len(out)} clips)')


if __name__ == '__main__':
    main()
