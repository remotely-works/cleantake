import math
import re
from statistics import median


def rounded(value):
    """Match the original JS measurements: ties round toward positive infinity."""
    scaled = value * 1000
    whole = math.floor(scaled)
    return (whole + (scaled - whole >= 0.5)) / 1000


def parse_scene_scores(text):
    scores = []
    time = None
    for line in text.splitlines():
        if match := re.search(r'pts_time:([\d.]+)', line):
            time = float(match[1])
        elif time is not None and (match := re.search(r'lavfi\.scene_score=([\d.]+)', line)):
            scores.append({'time': time, 'score': float(match[1])})
    return scores


def strongest(scores, limit):
    picked = []
    for item in sorted(scores, key=lambda s: -s['score']):
        if all(abs(other['time'] - item['time']) >= 0.5 for other in picked):
            picked.append(item)
            if len(picked) == limit:
                break
    return sorted(picked, key=lambda s: s['time'])


def candidates(scores):
    return [{'time': rounded(s['time']), 'score': rounded(s['score'])} for s in scores]


def interval(start, end):
    return {'start': rounded(start), 'end': rounded(end), 'seconds': rounded(end - start)}


def shots_from_scores(scores, seconds, threshold=0.3, min_shot=0.25):
    """Collapse closely spaced scene changes into the strongest cut before rounding times."""
    cuts = []
    for item in scores:
        time = item['time']
        if item['score'] < threshold or time < min_shot or seconds - time < min_shot:
            continue
        if cuts and time - cuts[-1]['time'] < min_shot:
            if item['score'] > cuts[-1]['score']:
                cuts[-1] = item
        else:
            cuts.append(item)
    edges = [0, *(cut['time'] for cut in cuts), seconds]
    shots = [interval(start, end) for start, end in zip(edges, edges[1:])]
    near = (s for s in scores if 0.02 <= s['score'] < threshold)
    return {
        'threshold': threshold,
        'cuts': candidates(cuts),
        'shots': shots,
        'meanShotSeconds': rounded(seconds / len(shots)),
        'medianShotSeconds': rounded(median(shot['seconds'] for shot in shots)),
        'near': candidates(strongest(near, 10)),
    }


def parse_silences(text, seconds, minimum=0.25):
    """Treat an open silence at the end of the log as lasting to the end of the film."""
    gaps = []
    start = None
    for line in text.splitlines():
        if match := re.search(r'silence_start: (-?[\d.]+)', line):
            start = max(0, float(match[1]))
        if start is not None and (match := re.search(r'silence_end: ([\d.]+)', line)):
            gaps.append((start, float(match[1])))
            start = None
    if start is not None and seconds > start:
        gaps.append((start, seconds))
    return [interval(a, b) for a, b in gaps if b - a >= minimum - 1e-6]


def parse_loudness(text):
    def last(pattern):
        matches = re.findall(pattern, text)
        return float(matches[-1]) if matches and matches[-1] != '-inf' else None

    return {
        'lufs': last(r'I:\s+(-?[\d.]+) LUFS'),
        'truePeak': last(r'Peak:\s+(-?[\d.]+|-inf) dBFS'),
        'meanDb': last(r'mean_volume: (-?[\d.]+|-inf) dB'),
        'maxDb': last(r'max_volume: (-?[\d.]+|-inf) dB'),
    }
