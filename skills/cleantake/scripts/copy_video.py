#!/usr/bin/env python3
"""Copy a video file to the macOS clipboard for pasting into another app."""

import argparse
from pathlib import Path
import subprocess
import sys


def main():
    """Copy the supplied file and return a process exit code."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('video', type=Path)
    args = parser.parse_args()
    video = args.video.expanduser().resolve()
    if not video.is_file():
        parser.error(f'Video does not exist: {video}')
    if sys.platform != 'darwin':
        parser.error('File clipboard copying is supported on macOS only.')
    script = """ObjC.import('AppKit');
ObjC.import('Foundation');
function run(argv) {
    const file = $.NSURL.fileURLWithPath(argv[0]);
    const clipboard = $.NSPasteboard.generalPasteboard;
    clipboard.clearContents;
    if (!clipboard.writeObjects($.NSArray.arrayWithObject(file))) {
        throw new Error('The clipboard rejected the video file.');
    }
    const copied = clipboard.stringForType('public.file-url');
    if (!copied || ObjC.unwrap(copied) !== ObjC.unwrap(file.absoluteString)) {
        throw new Error('The clipboard does not contain the video file URL.');
    }
}"""
    result = subprocess.run(
        ['osascript', '-l', 'JavaScript', '-e', script, str(video)],
        capture_output=True, text=True,
    )
    if result.returncode:
        print(f'Could not copy the video: {result.stderr.strip()}', file=sys.stderr)
        return result.returncode
    print('Video copied to your clipboard.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
