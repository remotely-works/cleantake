import hashlib
import json
import subprocess
import sys
from pathlib import Path

from measure import parse_loudness, parse_scene_scores, parse_silences, shots_from_scores


USAGE = 'python3 teardown.py FILM NEW_DIRECTORY [START_SECONDS END_SECONDS]'


def run(program, *args, stderr=False):
    result = subprocess.run([program, *args], capture_output=True, encoding='utf-8', errors='replace')
    if result.returncode:
        raise ValueError(f'{program}: {result.stderr.strip()[-800:]}')
    return result.stderr if stderr else result.stdout


def probe(file):
    entries = 'stream=codec_type,width,height,avg_frame_rate,duration:format=duration'
    data = json.loads(run('ffprobe', '-v', 'error', '-of', 'json', '-show_entries', entries, file))
    streams = data['streams']
    video = next((s for s in streams if s['codec_type'] == 'video'), None)
    if not video:
        raise ValueError('Expected a local film with a finite picture duration.')
    seconds = float(video.get('duration', data['format'].get('duration', 0)))
    if not 0 < seconds < float('inf'):
        raise ValueError('Expected a local film with a finite picture duration.')
    return {'seconds': seconds, 'width': video['width'], 'height': video['height'],
            'fps': video['avg_frame_rate'], 'audio': any(s['codec_type'] == 'audio' for s in streams)}


def shots(file, seconds):
    filters = "scale=320:-2,select='gte(scene,0)',metadata=print:file=-"
    log = run('ffmpeg', '-nostdin', '-v', 'error', '-i', file, '-an', '-vf', filters, '-f', 'null', '-')
    scores = parse_scene_scores(log)
    if not scores:
        raise ValueError('No video frames scored. Check the FFmpeg scene filter.')
    return shots_from_scores(scores, seconds)


def audio(file, folder, seconds):
    filters = 'silencedetect=noise=-35dB:d=0.25,volumedetect,ebur128=peak=true'
    log = run('ffmpeg', '-nostdin', '-hide_banner', '-nostats', '-i', file, '-vn', '-af', filters,
              '-ar', '16000', '-ac', '1', folder / 'audio.wav', stderr=True)
    return {**parse_loudness(log), 'silences': parse_silences(log, seconds)}


def sheets(file, folder, start, end, rate):
    filters = (f'fps={rate}:round=up,scale=360:202:force_original_aspect_ratio=decrease,'
               'pad=360:202:(ow-iw)/2:(oh-ih)/2,tile=4x6:padding=3')
    run('ffmpeg', '-nostdin', '-v', 'error', '-ss', str(start), '-t', str(end - start), '-i', file,
        '-an', '-vf', filters, '-fps_mode', 'passthrough', '-q:v', '2', folder / 'sheet-%03d.jpg')
    return {'start': start, 'end': end, 'secondsPerTile': 1 / rate, 'columns': 4, 'rows': 6,
            'order': 'left to right, then down'}


def compact_numbers(value):
    """Keep whole numbers in the original measured.json format, without a decimal suffix."""
    if isinstance(value, dict):
        return {key: compact_numbers(item) for key, item in value.items()}
    if isinstance(value, list):
        return [compact_numbers(item) for item in value]
    return int(value) if isinstance(value, float) and value.is_integer() else value


def sha256(file):
    digest = hashlib.sha256()
    with file.open('rb') as source:
        while chunk := source.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def study(args):
    if len(args) not in (2, 4) or not all(args):
        raise ValueError(USAGE)
    file, folder = (Path(arg).absolute() for arg in args[:2])
    media = probe(file)
    seconds = media['seconds']
    start, end = map(float, args[2:]) if len(args) == 4 else (0, seconds)
    end = min(end, seconds)
    if not 0 <= start < end:
        raise ValueError(f'Choose a range within 0–{compact_numbers(seconds)}s.')
    folder.mkdir()
    sheet = sheets(file, folder, start, end, 4 if len(args) == 4 else 0.5)
    info = {'media': media, 'sheet': sheet}
    if len(args) == 2:
        info['sha256'] = sha256(file)
        info['sceneCandidates'] = shots(file, seconds)
        if media['audio']:
            info['audio'] = audio(file, folder, seconds)
    report = json.dumps(compact_numbers(info), indent=2, allow_nan=False)
    (folder / 'measured.json').write_text(report + '\n', encoding='utf-8')
    print(f"{folder}: {compact_numbers(start)}–{compact_numbers(end)}s · {sheet['secondsPerTile']:g}s/tile · 4×6 per sheet")


if __name__ == '__main__':
    try:
        study(sys.argv[1:])
    except (OSError, ValueError) as error:
        sys.exit(str(error))
