from contextlib import suppress
import hashlib
import os
from pathlib import Path
import re
import stat
import tempfile


MAX_BYTES = 2 * 1024**3
DIGEST = re.compile(r'[0-9a-f]{64}')


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def cache_root():
    base = Path(os.environ.get('XDG_CACHE_HOME') or Path.home() / '.cache')
    root = Path(os.environ.get('CLEANTAKE_CACHE_DIR') or base / 'cleantake')
    if not root.is_absolute():
        raise ValueError('Use an absolute CleanTake cache directory')
    return root / 'blobs-v1'


def write_file(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    staged = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    try:
        with staged:
            staged.write(data)
        os.replace(staged.name, path)
    finally:
        Path(staged.name).unlink(missing_ok=True)


class BlobCache:
    def __init__(self, base, org, kind):
        self.root = cache_root()
        self.scope = self.root / sha256(f'{base}\0{org}\0{kind}'.encode())
        self.changed = False

    def get(self, digest, size=None):
        if not isinstance(digest, str) or not DIGEST.fullmatch(digest):
            raise ValueError('Invalid Cloud SHA-256 digest')
        path = self.scope / digest
        with suppress(OSError):
            info = path.lstat()
            if not stat.S_ISREG(info.st_mode) or (size is not None and info.st_size != size):
                return None
            data = path.read_bytes()
            if sha256(data) == digest:
                os.utime(path, follow_symlinks=False)
                return data
        return None

    def put(self, data, expected=None):
        """Verify incoming Cloud bytes. Local saves only need to seed missing entries."""
        digest = sha256(data)
        if expected is not None and digest != expected:
            raise ValueError('Cloud asset checksum mismatch')
        path = self.scope / digest
        with suppress(OSError):
            if len(data) > MAX_BYTES or (expected is None and path.is_file()):
                return
            self.root.mkdir(mode=0o700, parents=True, exist_ok=True)
            self.scope.mkdir(mode=0o700, exist_ok=True)
            write_file(path, data)
            self.changed = True

    def prune(self):
        if not self.changed:
            return
        entries = []
        total = 0
        with suppress(OSError):
            for scope in self.root.iterdir():
                if not DIGEST.fullmatch(scope.name) or scope.is_symlink() or not scope.is_dir():
                    continue
                for path in scope.iterdir():
                    info = path.lstat()
                    if DIGEST.fullmatch(path.name) and stat.S_ISREG(info.st_mode):
                        total += info.st_size
                        entries.append((info.st_mtime_ns, path, info.st_size))
            if total > MAX_BYTES:
                for _, path, size in sorted(entries):
                    path.unlink(missing_ok=True)
                    total -= size
                    if total <= MAX_BYTES:
                        break
