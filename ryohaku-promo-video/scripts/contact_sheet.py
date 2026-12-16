#!/usr/bin/env python3
"""ryohaku-promo-video · contact sheets for QA

The agent cannot watch the video. Look at these instead: one frame every N seconds with its time stamped,
and a strip of frames around each cut, so composition, overlaps and transitions can be checked by eye.

    python3 contact_sheet.py out/video.mp4                     # every 2 s → out/video-sheet.jpg
    python3 contact_sheet.py out/video.mp4 --every 1 --cols 8
    python3 contact_sheet.py out/video.mp4 --around 16.21,30.72 # 6 frames across each cut → out/video-cuts.jpg
    python3 contact_sheet.py shots/preview                       # a folder of preview jpgs → shots/preview-sheet.jpg
"""
import argparse, glob, os, subprocess, tempfile

from PIL import Image, ImageDraw, ImageFont


def font(size):
    for f in ('/System/Library/Fonts/Menlo.ttc', '/System/Library/Fonts/Supplemental/Courier New.ttf',
              '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def grab(video, times, w, tmp):
    out = []
    for i, t in enumerate(times):
        p = os.path.join(tmp, f'{i:04d}.jpg')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f'{t:.3f}', '-i', video, '-frames:v', '1',
                        '-vf', f'scale={w}:-2', '-q:v', '3', p], check=True)
        if os.path.exists(p):
            out.append((f'{t:5.2f}s', p))
    return out


def sheet(items, cols, w, path):
    ims = [(lab, Image.open(p).convert('RGB')) for lab, p in items]
    if not ims:
        raise SystemExit('no frames')
    ims = [(lab, im if im.width == w else im.resize((w, round(im.height * w / im.width)))) for lab, im in ims]
    h = ims[0][1].height
    rows = (len(ims) + cols - 1) // cols
    pad = 6
    S = Image.new('RGB', (cols * (w + pad) + pad, rows * (h + pad) + pad), (40, 40, 40))
    d = ImageDraw.Draw(S)
    f = font(max(12, w // 22))
    for i, (lab, im) in enumerate(ims):
        x, y = pad + (i % cols) * (w + pad), pad + (i // cols) * (h + pad)
        S.paste(im, (x, y))
        tw = d.textlength(lab, font=f)
        d.rectangle([x, y, x + tw + 10, y + f.size + 8], fill=(0, 0, 0))
        d.text((x + 5, y + 3), lab, fill=(255, 220, 80), font=f)
    S.save(path, quality=88)
    print(f'{path}  ({len(ims)} frames, {S.width}×{S.height})')


def duration(video):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video],
                       capture_output=True, text=True)
    return float(r.stdout.strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src', help='a video, or a folder of jpgs (preview frames)')
    ap.add_argument('--every', type=float, default=2.0)
    ap.add_argument('--cols', type=int, default=6)
    ap.add_argument('--width', type=int, default=400)
    ap.add_argument('--around', help='comma-separated cut times: 6 frames from 0.6 s before to 0.4 s after each')
    ap.add_argument('--out')
    a = ap.parse_args()
    base = a.src.rstrip('/')
    if os.path.isdir(base):
        files = sorted(glob.glob(os.path.join(base, '*.jpg')) + glob.glob(os.path.join(base, '*.png')))
        sheet([(os.path.splitext(os.path.basename(p))[0], p) for p in files], a.cols, a.width, a.out or base + '-sheet.jpg')
        return
    stem = os.path.splitext(base)[0]
    with tempfile.TemporaryDirectory() as tmp:
        if a.around:
            times = []
            for c in (float(x) for x in a.around.split(',')):
                times += [max(0, c + o) for o in (-0.6, -0.4, -0.2, -0.03, 0.1, 0.4)]
            sheet(grab(a.src, times, a.width, tmp), 6, a.width, a.out or stem + '-cuts.jpg')
        else:
            dur = duration(a.src)
            times = [i * a.every for i in range(int(dur / a.every) + 1) if i * a.every < dur - 0.05]
            sheet(grab(a.src, times, a.width, tmp), a.cols, a.width, a.out or stem + '-sheet.jpg')


if __name__ == '__main__':
    main()
