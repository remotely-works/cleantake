import io
from itertools import accumulate, groupby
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
    save.add_argument('--title', help='film title; defaults to the parent title on revisions')
    save.add_argument('--command', help='rebuild instruction, stored as text only; defaults to the parent instruction')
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
    view = memoryview(data)
    offsets = [0, *boundaries, len(data)]
    parts = [view[i:min(i + PART, end)] for start, end in zip(offsets, offsets[1:])
             for i in range(start, end, PART)]
    return parts if len(parts) <= LIMIT // PART else split_parts(data)


def hydrate(cache, receipt, download):
    digest = receipt['sha256']
    transfer = receipt.pop('transfer', None)
    if not transfer:
        data = cache.get(digest)
        if data is None:
            data = download()
            if len(data) > LIMIT:
                raise ValueError('Project source exceeds 120 MiB')
            cache.put(data, digest)
        return data

    manifest = transfer['source']
    if not 1 <= len(manifest) <= LIMIT // PART:
        raise ValueError('Invalid source manifest')
    sizes = [item['size'] for item in manifest]
    if not all(type(size) is int and 0 < size <= PART for size in sizes):
        raise ValueError('Invalid source part size')
    offsets = list(accumulate(sizes, initial=0))
    parts = [cache.get(item['sha256'], item['size']) for item in manifest]
    blocks = []
    for missing, run in groupby(range(len(parts)), key=lambda i: parts[i] is None):
        if not missing:
            blocks.extend(parts[i] for i in run)
            continue
        indices = list(run)
        start, end = offsets[indices[0]], offsets[indices[-1] + 1]
        block = download() if end - start == offsets[-1] else download((start, end))
        if len(block) == offsets[-1]:
            blocks = [block]
            break
        if len(block) != end - start:
            raise ValueError('Incomplete Cloud source download')
        blocks.append(block)
    data = b''.join(blocks)
    if sha256(data) != digest:
        raise ValueError('Project source checksum mismatch')
    for i, part in enumerate(parts):
        if part is None:
            cache.put(memoryview(data)[offsets[i]:offsets[i + 1]], manifest[i]['sha256'])
    return data


def read_video(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > LIMIT:
        raise ValueError('Select a regular MP4 file of at most 120 MiB')
    video = path.read_bytes()
    if video[4:8] != b'ftyp':
        raise ValueError('Expected an MP4 export')
    probe = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                            'stream=codec_type', '-of', 'csv=p=0', str(path.resolve())], stdout=subprocess.PIPE)
    if probe.returncode or probe.stdout.strip() != b'video':
        raise ValueError('No video stream in the export')
    return video


def save(args, parent, send, cache):
    title = args.title or parent.get('title', '')
    command = args.command or parent.get('command', '')
    if not title.strip() or not command.strip():
        raise ValueError('Supply --title and --command for a new film, or use --parent to revise a cut')
    previous = parent.get('transfer') or {}
    upload_id = secrets.token_hex(16)
    uploaded = set()

    def upload(kind, data, parts):
        known = {part['sha256'] for part in previous.get(kind, [])}
        hashes = []
        for chunk in parts:
            digest = sha256(chunk)
            if digest not in known and digest not in uploaded:
                send('?part=' + digest, bytes(chunk), upload=upload_id)
                uploaded.add(digest)
            hashes.append(digest)
        return {'sha256': sha256(data), 'parts': hashes}

    video = read_video(args.video)
    source, boundaries = pack(args)
    pieces = split_parts(source, boundaries)
    payload = {'title': title, 'command': command, 'parent': args.parent,
               'source': upload('source', source, pieces), 'video': upload('video', video, split_parts(video))}
    result = json.loads(send('', payload, upload=upload_id))
    if not result.pop('transfer', None):
        pieces = [source]
    for piece in pieces:
        cache.put(piece)
    return result


def project(args, base, token, request):
    if not args.org.strip():
        raise ValueError('Specify the destination workspace')

    def send(query, payload=None, **options):
        return request(base + '/api/projects' + query, token, payload, org=args.org, **options)

    def get_cut(cut_id):
        if not re.fullmatch(r'cut_[0-9a-f]{20}', cut_id):
            raise ValueError('Use a cut id from the project editor')
        return json.loads(send('?id=' + cut_id))

    cache = BlobCache(base, args.org, 'project')
    if args.action == 'checkout':
        if args.folder.exists() or args.folder.is_symlink():
            raise ValueError('Choose a new folder for the restored cut')
        receipt = get_cut(args.id)

        def download(span=None):
            return send('?id=' + args.id + '&download=1', byte_range=span)

        unpack(args.folder, hydrate(cache, receipt, download))
    else:
        parent = get_cut(args.parent) if args.parent is not None else {}
        receipt = save(args, parent, send, cache)
        receipt['review'] = base + receipt['review']
    cache.prune()
    return receipt
