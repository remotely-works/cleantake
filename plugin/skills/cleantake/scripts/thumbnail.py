import json
from pathlib import Path
import shutil
import subprocess
import tempfile


def image_size(path):
    result = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
                             '-show_entries', 'stream=width,height', '-of', 'json', str(path)],
                            capture_output=True, text=True, check=True)
    streams = json.loads(result.stdout)['streams']
    if len(streams) != 1:
        raise ValueError(f'verify thumbnail {path}: expected one image; regenerate it')
    return streams[0]['width'], streams[0]['height']


def verify_image(path, dimensions):
    if not path.is_file() or image_size(path) != dimensions:
        raise ValueError(f'verify thumbnail {path}: missing image or wrong dimensions; restore it')
    result = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-frames:v', '1',
                             '-vf', 'scale=64:64,format=gray', '-f', 'rawvideo', '-'],
                            capture_output=True, check=True)
    pixels = result.stdout
    if len(pixels) != 4096 or max(pixels) - min(pixels) < 8:
        raise ValueError(f'verify thumbnail {path}: image is blank or nearly uniform; compose a useful thumbnail')


def checked_still(engine, film_entry, output, scale, run):
    check_log = output.with_suffix('.thumbnail-check.json')
    run(['node', str(engine), 'check', str(film_entry), '--json'], log=check_log)
    check = json.loads(check_log.read_text())
    if not check.get('ok'):
        raise ValueError(f'thumbnail check did not pass; inspect {check_log}')
    raw_png = film_entry.parent / '.thumbnail-frame.png'
    command = ['node', str(engine), 'still', str(film_entry), '--frame', '0', '--out', str(raw_png)]
    if scale and scale != 1:
        command += ['--scale', str(scale)]
    run(command, log=output.with_suffix('.thumbnail-still.log'))
    if not raw_png.is_file():
        raise ValueError('capture thumbnail: expected one PNG frame; inspect the still log')
    return raw_png


def capture(engine, staged, film_entry, output, dimensions, authored_size, run):
    scale = max(0.25, min(4, round(dimensions[0] / authored_size[0], 4))) if authored_size else 1
    image = checked_still(engine, film_entry, output, scale, run)
    width, height = image_size(image)
    if width * dimensions[1] != height * dimensions[0]:
        raise ValueError('thumbnail aspect ratio differs from the film; match its authored canvas')
    staged_image = staged / 'thumbnail.jpg'
    run(['ffmpeg', '-v', 'error', '-i', str(image), '-frames:v', '1',
         '-vf', f'scale={dimensions[0]}:{dimensions[1]}', '-q:v', '2', str(staged_image)],
        log=output.with_suffix('.thumbnail-encode.log'))
    verify_image(staged_image, dimensions)
    temporary = output.with_suffix('.jpg.tmp')
    shutil.copyfile(staged_image, temporary)
    temporary.replace(output)


def video_clock(path):
    result = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
                             '-show_entries', 'stream=width,height,nb_frames,avg_frame_rate,start_time,duration',
                             '-of', 'json', str(path)], capture_output=True, text=True, check=True)
    return json.loads(result.stdout)['streams'][0]


def audio_packets(path):
    result = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_packets',
                             '-show_entries', 'packet=stream_index,pts_time,duration_time,data_hash',
                             '-show_data_hash', 'sha256', '-of', 'json', str(path)],
                            capture_output=True, text=True, check=True)
    return json.loads(result.stdout)['packets']


def first_frame_pixels(path):
    result = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-frames:v', '1',
                             '-vf', 'scale=64:64,format=rgb24', '-f', 'rawvideo', '-'],
                            capture_output=True, check=True)
    if len(result.stdout) != 64 * 64 * 3:
        raise ValueError(f'verify first frame of {path}: cannot decode a full image')
    return result.stdout


def verify_first_frame(source, image, output):
    if video_clock(source) != video_clock(output) or audio_packets(source) != audio_packets(output):
        raise ValueError(f'verify {output}: first-frame packaging changed video timing or audio; keep the source render')
    expected, actual = first_frame_pixels(image), first_frame_pixels(output)
    error = sum(abs(a - b) for a, b in zip(expected, actual)) / len(expected)
    if error > 6:
        raise ValueError(f'verify {output}: first frame does not match the thumbnail (pixel error {error:.2f})')


def package_first_frame(source, image, output, run):
    if output.exists():
        raise ValueError(f'package {output}: output exists; inspect and move it aside before retry')
    with tempfile.TemporaryDirectory(prefix='.cleantake-cover-', dir=output.parent) as tmp:
        staged = Path(tmp) / 'video.mp4'
        run(['ffmpeg', '-v', 'error', '-i', str(source), '-i', str(image), '-filter_complex',
             "[0:v][1:v]overlay=enable='eq(n,0)':eof_action=repeat:format=auto[v]",
             '-map', '[v]', '-map', '0:a?', '-map_metadata', '0', '-c:v', 'libx264',
             '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'copy',
             '-fps_mode', 'passthrough', '-movflags', '+faststart', str(staged)],
            log=output.with_suffix('.first-frame.log'))
        verify_first_frame(source, image, staged)
        staged.replace(output)
