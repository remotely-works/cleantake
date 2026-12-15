import argparse
import itertools
from pathlib import Path
import subprocess


def read_sprite(source):
    with source.open('rb') as image:
        if image.read(8) != b'\x89PNG\r\n\x1a\n':
            raise ValueError('Expected a local PNG sprite')
    options = ['-protocol_whitelist', 'file', '-f', 'png_pipe']
    size = subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
        'stream=width,height', '-of', 'csv=p=0', *options, str(source),
    ], text=True).strip()
    width, height = map(int, size.split(','))
    if not (0 < width <= 512 and 0 < height <= 512):
        raise ValueError(f'{size}: crop to a single sprite at its native grid, at most 512×512')
    pixels = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-nostdin', '-noautorotate', *options, '-i', str(source),
        '-frames:v', '1', '-pix_fmt', 'rgba', '-f', 'rawvideo', '-',
    ])
    if len(pixels) != width * height * 4:
        raise ValueError('Could not decode a complete frame')
    return width, height, pixels


def pixel_paths(width, height, pixels):
    paths = {}
    for y in range(height):
        row = pixels[y * width * 4:(y + 1) * width * 4]
        x = 0
        for color, run in itertools.groupby(row[i:i + 4] for i in range(0, len(row), 4)):
            length = sum(1 for _ in run)
            if color[3]:
                paths.setdefault(color, []).append(f'M{x} {y}h{length}v1h-{length}z')
            x += length
    if not paths:
        raise ValueError('No visible pixels in the first frame')
    return paths


def convert(source, output):
    width, height, pixels = read_sprite(source.resolve())
    paths = pixel_paths(width, height, pixels)
    with output.open('x', encoding='utf-8') as svg:
        print(f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
              f'viewBox="0 0 {width} {height}" shape-rendering="crispEdges">', file=svg)
        for color, runs in paths.items():
            print(f'  <path id="ink-{color.hex()}" fill="#{color[:3].hex()}" '
                  f'fill-opacity="{color[3] / 255:.6f}" d="{"".join(runs)}"/>', file=svg)
        print('</svg>', file=svg)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Convert a local PNG sprite to editable SVG color paths.')
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    try:
        convert(args.source, args.output)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.error(str(error))
