import io
import json
from pathlib import Path
import re
import secrets
import stat
import subprocess
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

from blob_cache import BlobCache, sha256

PART = 3 * 1024 * 1024
LIMIT = 40 * PART


def commands(parser):
    save = parser.add_parser('save', help='save a private film version from explicitly selected source files')
    save.add_argument('folder', type=Path)
    save.add_argument('video', type=Path)
    save.add_argument('--title', required=True)
    save.add_argument('--command', required=True, help='rebuild instruction, stored as text only')
    save.add_argument('--file', action='append', required=True, help='one source file relative to the folder; repeat for each asset')
    save.add_argument('--parent', help='latest cut id when revising an existing project')
    checkout = parser.add_parser('checkout', help='restore private project sources to a new folder and print feedback')
    checkout.add_argument('id')
    checkout.add_argument('folder', type=Path)
    for action in (save, checkout):
        action.add_argument('--org', required=True, help='expected workspace slug, as shown in the review URL')


def checked_name(name):
    if not name or '\\' in name or ':' in name or any(not part or part.startswith('.') for part in name.split('/')):
        raise ValueError('Use relative, non-hidden source paths: ' + name)
    if Path(name).suffix.lower() in {'.key', '.pem', '.p12', '.pfx'} or Path(name).name.lower() in {'credentials.json', 'id_rsa', 'id_ed25519'}:
        raise ValueError('Do not share private credentials')
    return name


def pack(args):
    root = args.folder.resolve(strict=True)
    files = []
    size = 0
    for name in dict.fromkeys(args.file):
        path = root / checked_name(name)
        if path.resolve(strict=True) != path or not path.is_file() or path == args.video.resolve():
            raise ValueError('Select regular source files, not links, directories or the export: ' + name)
        length = path.stat().st_size
        size += length
        if size > LIMIT:
            raise ValueError('Selected sources exceed 120 MiB')
        files.append((length < 64 * 1024, name, path))
    archive = io.BytesIO()
    boundaries = []
    with ZipFile(archive, 'w') as out:
        for small, name, path in sorted(files):
            out.writestr(ZipInfo(name), path.read_bytes(), compress_type=ZIP_DEFLATED)
            if not small:
                boundaries.append(archive.tell())
    return archive.getvalue(), boundaries


def unpack(folder, data):
    folder = folder.absolute()
    if folder.exists() or folder.is_symlink():
        raise ValueError('Choose a new folder for the restored cut')
    folder.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder.parent) as tmp, ZipFile(io.BytesIO(data)) as archive:
        if not archive.infolist() or sum(f.file_size for f in archive.infolist()) > LIMIT:
            raise ValueError('Invalid source archive size')
        for info in archive.infolist():
            if stat.S_ISLNK(info.external_attr >> 16):
                raise ValueError('Source links are not supported')
            path = Path(tmp) / checked_name(info.filename)
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open('xb') as file:
                file.write(archive.read(info))
        Path(tmp).rename(folder)


def split_parts(data, boundaries=()):
    """Keep large ZIP members on independent part boundaries unless that exceeds the Cloud part limit."""
    if not 0 < len(data) <= LIMIT:
        raise ValueError('Files must be nonempty and at most 120 MiB')
    offsets = [0, *boundaries, len(data)]
    parts = [memoryview(data)[i:min(i + PART, end)] for start, end in zip(offsets, offsets[1:])
             for i in range(start, end, PART)]
    if len(parts) > LIMIT // PART:
        return split_parts(data)
    return parts


def hydrate(cache, receipt, download):
    digest = receipt['sha256']
    transfer = receipt.pop('transfer', None)
    if not transfer:
        data = cache.get(digest)
        if data is None:
            data = download()
            if len(data) > LIMIT or sha256(data) != digest:
                raise ValueError('Project source checksum mismatch')
            cache.put(data)
        return data

    manifest = transfer['source']
    if not 1 <= len(manifest) <= LIMIT // PART:
        raise ValueError('Invalid source manifest')
    offsets = [0]
    parts = []
    for item in manifest:
        length = item['size']
        if not isinstance(length, int) or not 0 < length <= PART:
            raise ValueError('Invalid source part size')
        offsets.append(offsets[-1] + length)
        parts.append(cache.get(item['sha256'], length))

    missing = [i for i, part in enumerate(parts) if part is None]
    i = 0
    while i < len(parts):
        if parts[i] is not None:
            i += 1
            continue
        j = i + 1
        while j < len(parts) and parts[j] is None:
            j += 1
        start, end = offsets[i], offsets[j]
        block = download() if end - start == offsets[-1] else download((start, end))
        if len(block) == offsets[-1]:
            i, j, start = 0, len(parts), 0
        elif len(block) != end - start:
            raise ValueError('Incomplete Cloud source download')
        while i < j:
            piece = memoryview(block)[offsets[i] - start:offsets[i + 1] - start]
            if sha256(piece) != manifest[i]['sha256']:
                raise ValueError('Project source part checksum mismatch')
            parts[i] = piece
            i += 1
    data = b''.join(parts)
    if sha256(data) != digest:
        raise ValueError('Project source checksum mismatch')
    for i in missing:
        cache.put(parts[i])
    return data


def project(args, base, token, request):
    if not args.org.strip():
        raise ValueError('Specify the destination workspace')
    endpoint = base + '/api/projects'
    upload_id = secrets.token_hex(16) if args.action == 'save' else None

    cache = BlobCache(base, args.org, 'project')

    def send(url, payload=None, **options):
        return request(url, token, payload, org=args.org, upload=upload_id, **options)

    cut_id = args.id if args.action == 'checkout' else args.parent
    previous = {}
    if cut_id is not None:
        if not re.fullmatch(r'cut_[0-9a-f]{20}', cut_id):
            raise ValueError('Use a cut id from the project editor')
        url = endpoint + '?id=' + cut_id
        receipt = json.loads(send(url))
        if args.action == 'checkout':
            if args.folder.exists() or args.folder.is_symlink():
                raise ValueError('Choose a new folder for the restored cut')

            def download(span=None):
                return send(url + '&download=1', byte_range=span)

            data = hydrate(cache, receipt, download)
            cache.prune()
            unpack(args.folder, data)
            return receipt
        previous = receipt.get('transfer') or {}

    uploaded = set()

    def upload(kind, data, parts):
        known = {part['sha256'] for part in previous.get(kind, [])}
        hashes = []
        for chunk in parts:
            digest = sha256(chunk)
            if digest not in known and digest not in uploaded:
                send(endpoint + '?part=' + digest, bytes(chunk))
                uploaded.add(digest)
            hashes.append(digest)
        return {'sha256': sha256(data), 'parts': hashes}

    if args.video.is_symlink() or not args.video.is_file() or args.video.stat().st_size > LIMIT:
        raise ValueError('Select a regular MP4 file of at most 120 MiB')
    video = args.video.read_bytes()
    if video[4:8] != b'ftyp':
        raise ValueError('Expected an MP4 export')
    probe = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                            'stream=codec_type', '-of', 'csv=p=0', str(args.video.resolve())], stdout=subprocess.PIPE)
    if probe.returncode or probe.stdout.strip() != b'video':
        raise ValueError('No video stream in the export')
    source, boundaries = pack(args)
    pieces = split_parts(source, boundaries)
    result = json.loads(send(endpoint, {'title': args.title, 'command': args.command,
                        'parent': args.parent, 'source': upload('source', source, pieces),
                        'video': upload('video', video, split_parts(video))}))
    if result.pop('transfer', None):
        for piece in pieces:
            cache.put(piece)
    else:
        cache.put(source)
    cache.prune()
    result['review'] = base + result['review']
    return result
