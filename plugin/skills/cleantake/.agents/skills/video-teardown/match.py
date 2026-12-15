import json
import math
import re
import sys
from pathlib import Path

from teardown import run


def timing(file):
    fields = 'stream=width,height,duration,avg_frame_rate:frame=best_effort_timestamp_time,duration_time'
    data = json.loads(run('ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_frames',
                          '-show_entries', fields, '-of', 'json', file))
    frames = data.get('frames', [])
    if not frames or any('best_effort_timestamp_time' not in f for f in frames):
        raise ValueError(f'{file}: expected video frames with presentation timestamps.')
    video = data['streams'][0]
    times = [float(f['best_effort_timestamp_time']) for f in frames]
    duration = video.get('duration')
    if duration is None and 'duration_time' in frames[-1]:
        duration = times[-1] - times[0] + float(frames[-1]['duration_time'])
    if duration is None:
        raise ValueError(f'{file}: unknown end of last frame.')
    print(f"{file.name}: {video['width']}x{video['height']} · {video['avg_frame_rate']} fps · "
          f'{len(times)} frames · {float(duration):.6f}s')
    return (video['width'], video['height']), times, float(duration)


def aligned_times(reference, draft):
    size, times, duration = timing(reference)
    other, actual, length = timing(draft)
    if size != other or len(times) != len(actual):
        raise ValueError('Match picture dimensions and frame count before comparing pixels.')
    for i, (a, b) in enumerate(zip(times, actual)):
        if abs(a - b) > .0000011:
            raise ValueError(f'Frame {i}: expected PTS {a:.6f}s, got {b:.6f}s. Check the timeline.')
    if abs(duration - length) > .0000011:
        raise ValueError(f'Match the final hold: picture duration differs by {length-duration:+.6f}s.')
    return times


def picture_errors(reference, draft):
    """Return (source PTS in seconds, RGB RMSE) for each aligned frame, using FFmpeg's rounded MSE."""
    times = aligned_times(reference, draft)
    filters = ('[0:v:0]format=gbrp[a];[1:v:0]format=gbrp[b];'
               '[a][b]psnr=stats_file=-:stats_version=2:shortest=1')
    log = run('ffmpeg', '-nostdin', '-v', 'error', '-xerror', '-i', reference, '-i', draft,
              '-filter_complex', filters, '-an', '-f', 'null', '-')
    errors = [math.sqrt(float(x)) for x in re.findall(r'mse_avg:(\S+)', log)]
    if len(errors) != len(times):
        raise ValueError(f'FFmpeg compared {len(errors)} of {len(times)} frames. Check timestamps.')
    return list(zip(times, errors))


def report(frames):
    print('Picture only · RGB RMSE (0–255) · zero-based frames')
    peaks = []
    for i, (at, error) in sorted(enumerate(frames), key=lambda pair: -pair[1][1]):
        if not error or len(peaks) == 5:
            break
        if all(abs(at - peak) >= .5 for peak in peaks):
            print(f'frame {i} · {at:.6f}s · {error:.2f}')
            peaks.append(at)
    if not peaks:
        print('No differences above measurement precision.')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('python3 match.py REFERENCE.mp4 DRAFT.mp4')
    try:
        report(picture_errors(*(Path(arg).absolute() for arg in sys.argv[1:])))
    except (OSError, ValueError) as error:
        sys.exit(str(error))
