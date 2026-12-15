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
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as staged:
        try:
            staged.write(data)
            staged.close()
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
        try:
            info = path.lstat()
            if not stat.S_ISREG(info.st_mode) or (size is not None and info.st_size != size):
                return None
            data = path.read_bytes()
            if sha256(data) == digest:
                os.utime(path, follow_symlinks=False)
                return data
        except OSError:
            pass
        return None

    def put(self, data):
        if len(data) > MAX_BYTES:
            return
        path = self.scope / sha256(data)
        try:
            self.root.mkdir(mode=0o700, parents=True, exist_ok=True)
            self.scope.mkdir(mode=0o700, exist_ok=True)
            write_file(path, data)
            self.changed = True
        except OSError:
            pass

    def prune(self):
        if not self.changed:
            return
        entries = []
        total = 0
        try:
            for scope in self.root.iterdir():
                if not DIGEST.fullmatch(scope.name) or scope.is_symlink() or not scope.is_dir():
                    continue
                for path in scope.iterdir():
                    if not DIGEST.fullmatch(path.name):
                        continue
                    info = path.lstat()
                    if stat.S_ISREG(info.st_mode):
                        total += info.st_size
                        entries.append((info.st_mtime_ns, path, info.st_size))
            for _, path, size in sorted(entries):
                if total <= MAX_BYTES:
                    break
                path.unlink(missing_ok=True)
                total -= size
        except OSError:
            pass
