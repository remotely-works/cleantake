import hashlib
import io
import json
from pathlib import Path
import re
import secrets
import stat
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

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
    archive = io.BytesIO()
    size = 0
    with ZipFile(archive, 'w', compression=ZIP_DEFLATED) as out:
        for name in dict.fromkeys(args.file):
            path = root / checked_name(name)
            if path.resolve(strict=True) != path or not path.is_file() or path == args.video.resolve():
                raise ValueError('Select regular source files, not links, directories or the export: ' + name)
            size += path.stat().st_size
            if size > LIMIT:
                raise ValueError('Selected sources exceed 120 MiB')
            out.write(path, name)
    return archive.getvalue()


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


def project(args, base, token, request):
    if not args.org.strip():
        raise ValueError('Specify the destination workspace')
    endpoint = base + '/api/projects'
    upload_id = secrets.token_hex(16) if args.action == 'save' else None

    def send(url, payload=None):
        return request(url, token, payload, org=args.org, upload=upload_id)

    if args.action == 'checkout':
        if not re.fullmatch(r'cut_[0-9a-f]{20}', args.id):
            raise ValueError('Use a cut id from the project editor')
        url = endpoint + '?id=' + args.id
        receipt = json.loads(send(url))
        data = send(url + '&download=1')
        if hashlib.sha256(data).hexdigest() != receipt['sha256']:
            raise ValueError('Project source checksum mismatch')
        unpack(args.folder, data)
        return receipt

    def upload(data):
        if not 0 < len(data) <= LIMIT:
            raise ValueError('Files must be nonempty and at most 120 MiB')
        hashes = []
        for i in range(0, len(data), PART):
            chunk = data[i:i+PART]
            digest = hashlib.sha256(chunk).hexdigest()
            send(endpoint + '?part=' + digest, chunk)
            hashes.append(digest)
        return {'sha256': hashlib.sha256(data).hexdigest(), 'parts': hashes}

    if args.video.is_symlink() or not args.video.is_file() or args.video.stat().st_size > LIMIT:
        raise ValueError('Select a regular MP4 file of at most 120 MiB')
    video = args.video.read_bytes()
    if video[4:8] != b'ftyp':
        raise ValueError('Expected an MP4 export')
    probe = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                            'stream=codec_type', '-of', 'csv=p=0', str(args.video.resolve())], stdout=subprocess.PIPE)
    if probe.returncode or probe.stdout.strip() != b'video':
        raise ValueError('No video stream in the export')
    source = pack(args)
    result = json.loads(send(endpoint, {'title': args.title, 'command': args.command,
                        'parent': args.parent, 'source': upload(source), 'video': upload(video)}))
    result['review'] = base + result['review']
    return result
