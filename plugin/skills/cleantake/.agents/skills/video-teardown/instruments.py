import math
import re
from pathlib import Path

from teardown import probe, run


def _clip(file, start, end=None):
    path = Path(file).absolute()
    media = probe(path)
    duration = media['seconds']
    stop = duration if end is None else min(end, duration)
    if not 0 <= start < stop:
        raise ValueError(f'Choose a range within 0–{duration:g}s.')
    return ['-ss', str(start), '-t', str(stop - start), '-i', path], stop, media


def _crop(region, media):
    if region is None:
        return ''
    x, y, width, height = region
    if not all(isinstance(n, int) for n in region) or min(x, y) < 0 or min(width, height) < 1:
        raise ValueError('Expected (x, y, width, height) in pixels.')
    if x + width > media['width'] or y + height > media['height']:
        raise ValueError('Region extends beyond the source image.')
    return f'crop={width}:{height}:{x}:{y}:exact=1,'


def _image(inputs, filters, output):
    target = Path(output).absolute()
    if target.exists():
        raise FileExistsError(target)
    run('ffmpeg', '-nostdin', '-n', '-v', 'error', *inputs, '-an', '-filter_complex', filters,
        '-frames:v', '1', '-update', '1', target)
    if not target.is_file():
        raise ValueError('No frame at this time. Try an earlier timestamp.')
    return target


def frame(file, at, output, region=None):
    """Save one native-resolution still. Optional region is (x, y, width, height) in pixels."""
    inputs, _, media = _clip(file, at)
    return _image(inputs, f'[0:v]{_crop(region, media)}null', output)


def strip(file, start, end, output, fps=4, region=None, columns=4, width=360):
    """Tile a short interval in reading order. Reduce the interval or rate for more than 240 tiles."""
    if not 0 < fps <= 240 or not 1 <= columns <= 24 or not 1 <= width <= 1920:
        raise ValueError('Use 0 < fps <= 240, 1–24 columns and 1–1920 pixels per tile.')
    inputs, stop, media = _clip(file, start, end)
    count = math.ceil((stop - start) * fps - 1e-9)
    if not 1 <= count <= 240:
        raise ValueError('Choose a range and rate that produce 1–240 tiles.')
    columns = min(columns, count)
    layout = f'{columns}x{math.ceil(count / columns)}'
    filters = f'[0:v]{_crop(region, media)}fps={fps}:round=up,scale={width}:-2,tile={layout}:padding=2'
    return _image(inputs, filters, output)


def compare(left, right, output, height=540):
    """Place two (file, seconds) stills side by side, preserving aspect ratios."""
    if not isinstance(height, int) or height < 1:
        raise ValueError('Height must be a positive pixel count.')
    inputs = _clip(*left)[0] + _clip(*right)[0]
    pair = ''.join(f'[{i}:v]trim=end_frame=1,setpts=PTS-STARTPTS,scale=-2:{height}[v{i}];' for i in range(2))
    return _image(inputs, pair + '[v0][v1]hstack', output)


def _series(log, key, start, stop):
    points = []
    for line in log.splitlines():
        if line.startswith('frame:'):
            time = float(re.search(r'pts_time:(\S+)', line)[1])
        elif line.startswith(key + '='):
            value = float(line.split('=', 1)[1])
            at = round(start + time, 6)
            if at < stop:
                points.append((at, round(value, 5) if math.isfinite(value) else None))
    return points


def motion(file, start=0, end=None, fps=10, region=None):
    """Return (seconds, mean absolute luma change) at 160px wide. Cuts and flashes count too."""
    if not 0 < fps <= 240:
        raise ValueError('Use 0 < fps <= 240.')
    key = 'lavfi.signalstats.YDIF'
    inputs, stop, media = _clip(file, start, end)
    filters = (f'{_crop(region, media)}fps={fps}:round=up,scale=160:-2,format=yuv420p,'
               f'signalstats,metadata=print:key={key}:file=-')
    log = run('ffmpeg', '-nostdin', '-v', 'error', *inputs, '-an', '-vf', filters, '-f', 'null', '-')
    return _series(log, key, start, stop)


def levels(file, start=0, end=None, window=0.1):
    """Return (window start in seconds, RMS dBFS). Digital silence is None; no audio returns []."""
    if not 0.001 <= window <= 60:
        raise ValueError('Choose a window between 0.001 and 60 seconds.')
    inputs, stop, media = _clip(file, start, end)
    if not media['audio']:
        return []
    key = 'lavfi.astats.Overall.RMS_level'
    filters = (f'aresample=48000,asetnsamples=n={round(48000 * window)}:p=0,'
               'astats=metadata=1:reset=1:measure_perchannel=none:measure_overall=RMS_level,'
               f'ametadata=print:key={key}:file=-')
    log = run('ffmpeg', '-nostdin', '-v', 'error', *inputs, '-vn', '-af', filters, '-f', 'null', '-')
    return _series(log, key, start, stop)
