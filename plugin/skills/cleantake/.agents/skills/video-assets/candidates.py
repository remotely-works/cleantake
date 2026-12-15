import argparse
from pathlib import Path
import subprocess


def preview(source):
    with source.open('rb') as image:
        header = image.read(12)
    if header.startswith(b'\x89PNG\r\n\x1a\n'):
        fmt = 'png_pipe'
    elif header.startswith(b'\xff\xd8\xff'):
        fmt = 'jpeg_pipe'
    elif header.startswith((b'GIF87a', b'GIF89a')):
        fmt = 'gif'
    elif header[:4] == b'RIFF' and header[8:] == b'WEBP':
        fmt = 'webp_pipe'
    else:
        raise ValueError(f'{source}: expected PNG, JPEG, GIF or WebP')
    return subprocess.check_output([
        'ffmpeg', '-v', 'error', '-nostdin', '-protocol_whitelist', 'file',
        '-f', fmt, '-i', str(source.resolve()), '-frames:v', '1', '-vf',
        'scale=256:256:force_original_aspect_ratio=decrease,format=rgba,'
        'pad=256:256:(ow-iw)/2:(oh-ih)/2:color=black@0,setsar=1',
        '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'
    ])


def sheet(sources, output):
    """Write a new PNG in input order. Show only the first frame of each local image."""
    count = len(sources)
    if not 1 <= count <= 10:
        raise ValueError('Compare 1–10 images at a time')
    columns = min(5, (count + 1) // 2 if count > 4 else count)
    rows = (count + columns - 1) // columns
    pixels = b''.join(preview(path) for path in sources)
    if len(pixels) != count * 256 * 256 * 4:
        raise ValueError('Could not decode a complete frame for each image')
    png = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-f', 'rawvideo', '-pixel_format', 'rgba',
        '-video_size', '256x256', '-i', '-', '-filter_complex',
        'color=0x9ca5ae:s=256x256[bg];[bg][0:v]overlay=shortest=1:format=rgb,'
        f'tile={columns}x{rows}:nb_frames={count}:padding=4:color=0x242629',
        '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-'
    ], input=pixels)
    if not png:
        raise ValueError('No sheet rendered')
    with output.open('xb') as file:
        file.write(png)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Compare local artwork side by side, in argument order.')
    parser.add_argument('output', type=Path)
    parser.add_argument('images', type=Path, nargs='+')
    args = parser.parse_args()
    try:
        sheet(args.images, args.output)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.error(str(error))
