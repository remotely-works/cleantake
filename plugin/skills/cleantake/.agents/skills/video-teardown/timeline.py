import base64
import math
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory

from instruments import levels, motion
from teardown import probe, run


def _thumbnail(file, time, x, folder):
    image = folder / f'{x}.jpg'
    run('ffmpeg', '-nostdin', '-v', 'error', '-ss', str(time), '-i', Path(file).absolute(),
        '-frames:v', '1', '-vf', 'scale=320:180:force_original_aspect_ratio=decrease', '-q:v', '3', image)
    data = base64.b64encode(image.read_bytes()).decode('ascii')
    return f'<image x="{x}" y="72" width="148" height="84" href="data:image/jpeg;base64,{data}"/>'


def _track(samples, start, end, bottom, low, high, color):
    peaks = {}
    for time, value in samples:
        x = int(1200 * (time - start) / (end - start))
        if value is not None:
            peaks[x] = max(peaks.get(x, low), value)
    width = max(1, 120 / (end - start))
    bars = []
    for x, value in peaks.items():
        height = 88 * min(1, max(0, (value - low) / (high - low)))
        bars.append(f'M{144+x} {bottom}v-{height:.2f}h{min(width, 1200-x):.2f}V{bottom}Z')
    return f'<path fill="{color}" d="{"".join(bars)}"/>'


def timeline(file, output, start=0, end=None, cuts=()):
    """Write a self-contained SVG. Pass cut times in source seconds, not offsets into the selected range."""
    media = probe(file)
    stop = min(end, media['seconds']) if end is not None else media['seconds']
    if not 0 <= start < stop:
        raise ValueError('Choose a non-empty range inside the film.')
    movement = motion(file, start, stop)
    sound = levels(file, start, stop)
    peak = max(1, math.ceil(max((v for _, v in movement), default=0)))
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="1376" height="480" viewBox="0 0 1376 480">',
             '<rect width="100%" height="100%" fill="#12171e"/>',
             '<g font-family="sans-serif" font-size="15" fill="#e2e8ee">',
             f'<text x="24" y="39" font-size="21">{escape(Path(file).name)}</text>',
             '<text x="1344" y="39" text-anchor="end">100 ms samples  ·  vertical marks = cut candidates</text>',
             '<text x="24" y="120">Picture</text><text x="24" y="242">Luma Δ</text>',
             f'<text x="24" y="266">0 – {peak}</text><text x="24" y="368">RMS</text>',
             '<text x="24" y="392">−60 – 0 dBFS</text>']
    with TemporaryDirectory() as folder:
        for i in range(9):
            at, x = start + i * (stop - start) / 8, 144 + i * 150
            parts.append(f'<path d="M{x} 190V422" stroke="#344050"/><text x="{x}" y="450" text-anchor="middle">{at:.2f}s</text>')
            if i < 8:
                parts.append(_thumbnail(file, at, x, Path(folder)))
    if movement:
        parts.append(_track(movement, start, stop, 298, 0, peak, '#5edad1'))
    if sound:
        parts.append(_track(sound, start, stop, 422, -60, 0, '#ffb36b'))
    else:
        parts.append('<text x="160" y="380">No audio samples</text>')
    for at in cuts:
        if start <= at < stop:
            x = 144 + (at - start) * 1200 / (stop - start)
            parts.append(f'<path d="M{x:.2f} 168V422" stroke="#fb7895" stroke-dasharray="4 3"/>')
    parts.append('</g></svg>')
    with Path(output).open('x', encoding='utf-8') as target:
        target.write('\n'.join(parts))
    return Path(output)
