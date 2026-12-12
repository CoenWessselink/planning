"""Render the real CWS demo film and poster from retained, auditable source clips.

Requires Python + Pillow, FFmpeg and the NumPy/SciPy score generator next to this
file. The manifest in website/product-video.json also drives website chapters,
transcripts and duration metadata. No interface elements or actions are invented.
"""
from __future__ import annotations

import argparse
import json
import math
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
WIDTH, HEIGHT, FPS = 1600, 900, 30
BOX = (36, 178, 1564, 818)
SIZE = (BOX[2] - BOX[0], BOX[3] - BOX[1])
RATIO = SIZE[0] / SIZE[1]
NAVY = '#0b1d2e'
WHITE = '#f6f9ff'
BLUE = '#86b9ff'
MINT = '#75e1cb'
FONT_DIR = Path('/usr/share/fonts/truetype/dejavu')


def font(size, bold=False):
    return ImageFont.truetype(str(FONT_DIR / ('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')), size)


def run(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def ease(value):
    value = max(0, min(1, value))
    return value * value * (3 - 2 * value)


def view(frame, crop):
    x, y, width = crop
    height = width / RATIO
    x = max(0, min(WIDTH - width, x))
    y = max(0, min(HEIGHT - height, y))
    return frame.crop((round(x), round(y), round(x + width), round(y + height))).resize(SIZE, Image.Resampling.LANCZOS)


def blend_crop(a, b, amount):
    return tuple(x + (y - x) * ease(amount) for x, y in zip(a, b))


def camera(t):
    # Editorial crops enlarge actual product pixels, never redraw the interface.
    if t < 3:
        return blend_crop((640, 305, 960), (640, 320, 960), t / 3)
    if t < 7:
        # Retain the full real project dialog and project selector.
        return (112, 145, 1376)
    if t < 9.3:
        return (0, 110, 1600)
    if t < 13:
        # Zoom to the real dragged bar and its dependency lines.
        return blend_crop((175, 270, 1410), (640, 320, 960), (t - 9.3) / 1.3)
    if t < 15.2:
        # The real Planning > Herbereken planning menu must remain visible.
        return (0, 150, 1600)
    if t < 18:
        return blend_crop((175, 270, 1410), (640, 320, 960), (t - 15.2) / .55)
    if t < 22.8:
        return (0, 135, 1600)
    return blend_crop((0, 135, 1600), (10, 218, 1120), (t - 22.8) / .6)


def overlay(manifest, scene_index):
    canvas = Image.new('RGBA', (WIDTH, HEIGHT), NAVY)
    d = ImageDraw.Draw(canvas)
    scene = manifest['scenes'][scene_index]
    d.text((44, 18), 'CWS PLANNING', font=font(21, True), fill=BLUE)
    d.text((44, 51), scene['title'], font=font(58, True), fill=WHITE)
    d.text((46, 126), scene['subtitle'], font=font(27), fill='#c1d1e4')
    d.text((1418, 24), f'{scene_index + 1:02d} / 06', font=font(24, True), fill=BLUE)
    d.rounded_rectangle((34, 176, 1566, 820), radius=19, fill='#4b627b')
    d.text((44, 844), 'Demo · fictieve projectgegevens', font=font(22), fill='#bdcbdc')
    labels = ['Planning', 'Projecten', 'Taken', 'Herberekenen', 'Capaciteit', 'Demo']
    for i, label in enumerate(labels):
        x = 660 + i * 151
        d.text((x, 847), label, font=font(18, i == scene_index), fill=MINT if i == scene_index else '#768fa9')
        if i == scene_index:
            d.rounded_rectangle((x, 878, x + 116, 881), radius=1, fill=MINT)
    return canvas


def cover(image, size):
    factor = max(size[0] / image.width, size[1] / image.height)
    out = image.resize((round(image.width * factor), round(image.height * factor)), Image.Resampling.LANCZOS)
    left, top = (out.width - size[0]) // 2, (out.height - size[1]) // 2
    return out.crop((left, top, left + size[0], top + size[1]))


def outro(t, manifest):
    # Genuine, previously sourced photography only, with an editorial call to action.
    photo = Image.open(ROOT / 'assets/website/photos/planning-drawings.webp').convert('RGB')
    photo = cover(photo, (WIDTH, HEIGHT))
    base = photo.convert('RGBA')
    shade = Image.new('RGBA', (WIDTH, HEIGHT), (5, 17, 29, 0))
    d = ImageDraw.Draw(shade)
    for x in range(WIDTH):
        alpha = int(240 - 110 * (x / WIDTH) ** 2)
        d.line((x, 0, x, HEIGHT), fill=(5, 17, 29, alpha))
    base.alpha_composite(shade)
    d = ImageDraw.Draw(base)
    d.rounded_rectangle((62, 62, 170, 170), radius=24, fill='#176be8')
    d.text((78, 83), 'CWS', font=font(30, True), fill='white')
    d.rectangle((78, 129, 126, 134), fill=MINT)
    d.rectangle((103, 143, 151, 148), fill=MINT)
    d.text((197, 83), 'Planning.', font=font(52, True), fill=WHITE)
    d.text((64, 273), manifest['scenes'][-1]['title'], font=font(94, True), fill=WHITE)
    d.text((67, 410), 'Ontdek de planning', font=font(48), fill='#d9e7f8')
    d.text((67, 479), 'voor uw branche.', font=font(48), fill='#d9e7f8')
    d.rounded_rectangle((65, 621, 736, 721), radius=18, fill='#176be8')
    d.text((100, 643), 'Probeer CWS Planning', font=font(36, True), fill=WHITE)
    d.text((68, 789), 'Projecten  /  Taken  /  Capaciteit', font=font(25), fill='#c1d1e4')
    return base


def read_frame(pipe, size):
    parts, remaining = [], size
    while remaining:
        chunk = pipe.read(remaining)
        if not chunk:
            break
        parts.append(chunk)
        remaining -= len(chunk)
    return b''.join(parts) if remaining == 0 else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sources', type=Path, default=ROOT / 'website/video-source')
    parser.add_argument('--work-dir', type=Path)
    parser.add_argument('--output', type=Path, default=ROOT / 'assets/website/product-demo.mp4')
    parser.add_argument('--poster', type=Path, default=ROOT / 'assets/website/product-demo-poster.webp')
    args = parser.parse_args()
    work = args.work_dir or Path(tempfile.mkdtemp(prefix='cws-video-'))
    work.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((ROOT / 'website/product-video.json').read_text())
    assert manifest['duration'] == 30
    raw_audio = work / 'score-original.wav'
    run(['python3', str(Path(__file__).with_name('create-video-score.py')), '--output', str(raw_audio)])
    # Leave additional pre-encode headroom: AAC reconstruction can overshoot
    # the PCM true peak. Verify the delivered AAC against -1.5 dBTP afterwards.
    loudness = run(['ffmpeg', '-hide_banner', '-i', str(raw_audio), '-af',
                    'loudnorm=I=-14:TP=-3:LRA=7:print_format=json', '-f', 'null', '-'],
                   capture_output=True, text=True)
    measured, _ = json.JSONDecoder().raw_decode(loudness.stderr[loudness.stderr.rfind('{'):])
    (work / 'loudness-first-pass.json').write_text(json.dumps(measured, indent=2) + '\n')
    audio_filter = ('loudnorm=I=-14:TP=-3:LRA=7:'
                    f'measured_I={measured["input_i"]}:measured_TP={measured["input_tp"]}:'
                    f'measured_LRA={measured["input_lra"]}:measured_thresh={measured["input_thresh"]}:'
                    f'offset={measured["target_offset"]}:linear=true:print_format=json')
    encoder_log = (work / 'encode.log').open('w')
    encoder = subprocess.Popen(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'info',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{WIDTH}x{HEIGHT}', '-r', str(FPS), '-i', '-',
        '-i', str(raw_audio), '-map', '0:v:0', '-map', '1:a:0', '-af', audio_filter,
        '-c:v', 'libx264', '-preset', 'fast', '-crf', '19', '-profile:v', 'high', '-level:v', '4.1',
        '-pix_fmt', 'yuv420p', '-threads', '4', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
        '-t', '30', '-movflags', '+faststart', str(args.output)], stdin=subprocess.PIPE, stderr=encoder_log)
    overlays = [overlay(manifest, i) for i in range(5)]
    mask = Image.new('L', SIZE, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, SIZE[0] - 1, SIZE[1] - 1), radius=17, fill=255)
    # Each tuple is a genuine source clip, source in/out, and output duration.
    # Project navigation is accelerated (1.3x). After the real recalculation,
    # briefly hold its result while the editorial camera closes in. Exclude the
    # later day-view switch because it moves the tasks outside the viewport.
    edits = [
        ('gantt-recalculate.webm', 2.7, 5.7, 3.0),
        ('projects.webm', 1.35, 6.55, 4.0),
        ('projects.webm', 5.4, 7.7, 2.3),
        ('gantt-recalculate.webm', 2.6, 6.3, 3.7),
        ('gantt-recalculate.webm', 6.3, 8.5, 2.2),
        ('gantt-recalculate.webm', 8.5, 8.55, 2.8),
        ('capacity.webm', 1.7, 8.7, 7.0),
    ]
    frame_index = 0
    poster_saved = False
    try:
        for clip, start, end, duration in edits:
            count = round(duration * FPS)
            decoder = subprocess.Popen(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-ss', str(start),
                '-i', str(args.sources / clip), '-vf', f'setpts=(PTS-STARTPTS)*{duration / (end - start)},fps={FPS}',
                '-frames:v', str(count), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
            for _ in range(count):
                data = read_frame(decoder.stdout, WIDTH * HEIGHT * 3)
                if data is None:
                    raise RuntimeError(f'Unexpected end of source {clip}')
                t = frame_index / FPS
                scene = next(i for i, value in enumerate(manifest['scenes']) if value['start'] <= t < value['end'])
                source = Image.frombytes('RGB', (WIDTH, HEIGHT), data)
                canvas = overlays[scene].copy()
                canvas.paste(view(source, camera(t)), BOX[:2], mask)
                d = ImageDraw.Draw(canvas)
                d.rectangle((0, 893, round(WIDTH * t / 30), 899), fill=MINT)
                if not poster_saved and frame_index == 32:
                    poster = canvas.copy()
                    pd = ImageDraw.Draw(poster)
                    pd.rounded_rectangle((70, 740, 418, 800), radius=13, fill='#176be8')
                    pd.polygon([(93, 757), (93, 783), (116, 770)], fill=WHITE)
                    pd.text((131, 752), 'Bekijk · 30 sec', font=font(27, True), fill=WHITE)
                    poster.convert('RGB').save(args.poster, quality=91, method=6)
                    poster_saved = True
                encoder.stdin.write(canvas.convert('RGB').tobytes())
                frame_index += 1
            decoder.stdout.close()
            if decoder.wait() != 0:
                raise RuntimeError(f'Decoder failed for {clip}')
            print(f'Rendered {frame_index / FPS:.1f} / 30 seconds', flush=True)
        endcard = outro(25, manifest)
        for _ in range(5 * FPS):
            t = frame_index / FPS
            canvas = endcard.copy()
            ImageDraw.Draw(canvas).rectangle((0, 893, round(WIDTH * (t + 1/FPS) / 30), 899), fill=MINT)
            encoder.stdin.write(canvas.convert('RGB').tobytes())
            frame_index += 1
    finally:
        encoder.stdin.close()
        returncode = encoder.wait()
        encoder_log.close()
    if returncode or frame_index != 900:
        raise RuntimeError(f'Encoding failed: exit {returncode}, {frame_index} frames')
    print(json.dumps({'video': str(args.output), 'poster': str(args.poster), 'frames': frame_index,
                      'duration': 30, 'workDir': str(work)}, indent=2))


if __name__ == '__main__':
    main()
