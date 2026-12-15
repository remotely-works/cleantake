"""Inspect local films and estimate managed narration without contacting Cloud."""
import argparse
import json
import math
from pathlib import Path
import subprocess
import sys


def preview(args):
    if args.at is not None:
        return frame(args.film, args.at, args.output)
    if args.range:
        return strip(args.film, *args.range, args.output, fps=args.fps)
    if args.output.exists() or args.output.is_symlink():
        raise FileExistsError(args.output)
    return run(engine / 'sheet', args.film.absolute(), args.output.absolute()).strip()


def low_motion(file, threshold):
    if not math.isfinite(threshold) or threshold < 0:
        raise ValueError('Use a finite nonnegative luma threshold.')
    samples = motion(file, fps=10)
    start = longest = None
    for (previous, _), (at, delta) in zip(samples, samples[1:]):
        if delta is None or delta > threshold:
            start = None
            continue
        if start is None:
            start = previous
        if not longest or at - start > longest['seconds']:
            longest = interval(start, at)
    return {'samplesPerSecond': 10, 'maxMeanLumaChange': threshold, 'longestSampledInterval': longest}


def measure(args):
    media = probe(args.film)
    result = {'media': media, 'lowMotion': low_motion(args.film, args.threshold)}
    if media['audio']:
        log = run('ffmpeg', '-nostdin', '-hide_banner', '-nostats', '-i', args.film, '-map', '0:a:0',
                  '-af', 'silencedetect=noise=-35dB:d=0.25,volumedetect,ebur128=peak=true',
                  '-f', 'null', '-', stderr=True)
        silences = parse_silences(log, media['seconds'])
        result['audio'] = {**parse_loudness(log), 'longestSilence': max(silences, key=lambda s: s['seconds'], default=None)}
    if args.words:
        words = len(args.words.read_text(encoding='utf-8').split())
        result['wordsPerMinute'] = round(words * 60 / media['seconds'], 1)
    return result


def estimate(path):
    text = path.read_text(encoding='utf-8').strip()
    characters = len(text.encode('utf-16-le')) // 2
    if not 1 <= characters <= 8000:
        raise ValueError('Managed narration accepts 1–8000 characters per request.')
    return {'characters': characters, 'estimatedVoiceCostCentsUSD': math.ceil(characters / 1000 * 20)}


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    view = commands.add_parser('preview', help='contact sheet, single frame or interval in seconds')
    view.add_argument('film', type=Path)
    view.add_argument('output', type=Path)
    selection = view.add_mutually_exclusive_group()
    selection.add_argument('--at', type=float)
    selection.add_argument('--range', nargs=2, type=float, metavar=('START', 'END'))
    view.add_argument('--fps', type=float, default=4, help='tiles per second for --range')
    pair = commands.add_parser('compare', help='two frames side by side, in seconds')
    pair.add_argument('left', type=Path)
    pair.add_argument('right', type=Path)
    pair.add_argument('output', type=Path)
    pair.add_argument('--at', type=float, required=True)
    pair.add_argument('--right-at', type=float, help='defaults to the same time as the left film')
    stats = commands.add_parser('measure', help='picture and sound measurements as JSON')
    stats.add_argument('film', type=Path)
    stats.add_argument('--threshold', type=float, default=0.5, help='mean luma change at 10 Hz (default 0.5)')
    stats.add_argument('--words', type=Path, help='plain text narration for average words per minute')
    commands.add_parser('estimate', help='offline estimate for one narration request').add_argument('text', type=Path)
    return parser.parse_args()


if __name__ == '__main__':
    args = arguments()
    try:
        if args.action != 'estimate':
            installer = Path(__file__).resolve().parents[3] / 'nanoframes.mjs'
            engine = Path(subprocess.check_output(['node', installer], text=True).strip())
            sys.dont_write_bytecode = True
            sys.path.insert(0, str(engine / '.agents/skills/video-teardown'))
            from instruments import compare, frame, motion, strip
            from measure import interval, parse_loudness, parse_silences
            from teardown import probe, run
        if args.action == 'preview':
            print(preview(args))
        elif args.action == 'compare':
            right = args.at if args.right_at is None else args.right_at
            print(compare((args.left, args.at), (args.right, right), args.output))
        else:
            print(json.dumps(measure(args) if args.action == 'measure' else estimate(args.text), indent=2))
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
