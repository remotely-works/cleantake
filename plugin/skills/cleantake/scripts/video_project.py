#!/usr/bin/env python3
"""Create one/four-candidate video projects and retain sources, renders, and decisions."""
import argparse
import base64
from datetime import datetime, timezone
import hashlib
import html
from html.parser import HTMLParser
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import uuid

from brand import ROOT, adopt, brand_pack, prepare, dependency
from thumbnail import capture, package_first_frame, verify_image

CANDIDATES = ('a', 'b', 'c', 'd')
SOURCE_ROOTS = ('index.html', 'candidates', 'compositions', 'styles', 'assets', 'audio', 'captions',
                'media', 'metadata', 'README.md', 'hyperframes.json')

# Written into every project. Keeps what cost money or a human decision; drops what re-renders.
# Renders come back from a sealed batch; WAVs come back from the provider MP3 in audio/*/raw/;
# fonts and GSAP come back from the package. None of those belong in version control.
PROJECT_GITIGNORE = """\
# cleantake keeps source, decisions, and anything that cost money or a human choice.
# Everything below is regenerated, so it stays out of version control.
out/
node_modules/
assets/fonts/
assets/vendor/

# Derived 48 kHz WAVs. The paid provider audio in audio/*/raw/ is tracked, and
# `tts_elevenlabs.py rebuild` remakes these from it, so only the raw files need to survive.
audio/**/*.wav
!audio/**/raw/**
"""


def load(path):
    return json.loads(path.read_text())


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + '.tmp')
    tmp.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n')
    tmp.replace(path)


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def identity():
    return datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S') + '-' + uuid.uuid4().hex[:8]


def now():
    return datetime.now(timezone.utc).isoformat()


def filename_slug(value, limit):
    slug = re.sub(r'[\W_]+', '-', value.casefold()).strip('-')
    return slug.encode('utf-8')[:limit].decode('utf-8', errors='ignore').rstrip('-')


def subject(repo):
    """Describe the subject repository a film is about: its top-level path, origin remote, and name."""
    top = subprocess.run(['git', '-C', str(repo), 'rev-parse', '--show-toplevel'], capture_output=True, text=True)
    path = Path(top.stdout.strip()) if top.returncode == 0 else repo.resolve()
    remote = subprocess.run(['git', '-C', str(path), 'remote', 'get-url', 'origin'], capture_output=True, text=True)
    url = remote.stdout.strip() if remote.returncode == 0 else None
    name = url.rstrip('/').rsplit('/', 1)[-1].rsplit(':', 1)[-1].removesuffix('.git') if url else path.name
    return {'path': str(path), 'remote': url, 'name': name}


def delivery_name(record, candidate):
    concept = record['candidates'][candidate]
    repository = filename_slug(record.get('repo_name', ''), 50) or 'video'
    kind = filename_slug(record.get('video_type', 'product'), 30) or 'product'
    title = filename_slug(concept.get('filename_title') or concept['title'], 140) or 'video'
    variant = f'-{candidate}' if len(record['candidates']) > 1 else ''
    return f'{repository}-{kind}-{title}{variant}'


def engine():
    executable = dependency('hyperframes') / 'bin/hyperframes.mjs'
    if not executable.is_file():
        raise ValueError('run bash scripts/setup.sh before using Hyperframes')
    return str(executable)


def run(command, *, cwd=None, log=None):
    # Keep production source and preference records local. Do not report project data.
    env = dict(os.environ, DO_NOT_TRACK='1')
    if log:
        with log.open('w') as output, log.with_suffix('.stderr.log').open('w') as errors:
            result = subprocess.run(command, cwd=cwd, env=env, stdout=output, stderr=errors)
        if result.returncode:
            raise ValueError(f'{command[0]} {command[1]} failed ({result.returncode}); inspect {log} and {log.with_suffix('.stderr.log')} and fix before retry')
    else:
        subprocess.run(command, cwd=cwd, env=env, check=True)


def state(project):
    return load(project / 'project.json')


def batch(project, batch_id):
    folder = project / 'history/batches' / batch_id
    record = load(folder / 'batch.json')
    if manifest_digest(record['source_files']) != record['source_sha256']:
        raise ValueError(f'batch {batch_id}: source manifest changed; restore the original batch.json')
    return folder, record


def read_object(project, record, relative):
    value = record['source_files'].get(relative)
    if not value:
        raise ValueError(f'batch {record["id"]}: {relative} is not in this batch')
    source = project / 'history/objects' / value[:2] / value
    if not source.is_file():
        raise ValueError(f'restore {relative}: object {value[:12]} is missing from history/objects')
    return source.read_bytes()


def media(path):
    result = subprocess.run(['ffprobe', '-v', 'error', '-show_format', '-show_streams',
                             '-of', 'json', str(path)], capture_output=True, text=True, check=True)
    info = json.loads(result.stdout)
    video = next((s for s in info['streams'] if s['codec_type'] == 'video'), None)
    if not video or float(info['format']['duration']) <= 0:
        raise ValueError(f'verify {path}: no playable video; fix and render again')
    return {'duration': float(info['format']['duration']), 'width': video['width'],
            'height': video['height'], 'fps': video['avg_frame_rate'],
            'audio_streams': sum(s['codec_type'] == 'audio' for s in info['streams'])}


def policy(value):
    return {'mode': 'auto', 'value': None} if value == 'auto' else {'mode': 'locked', 'value': value}


def init(a):
    project = a.project.resolve()
    if project.exists():
        raise ValueError(f'init {project}: directory exists; use a new video slug')
    count = policy(a.speaker_count)
    if count['mode'] == 'locked':
        count['value'] = int(count['value'])
        if count['value'] < 1:
            raise ValueError('speaker count must be auto or a positive integer; use voice=none for silence')
    voices = load(a.voices) if a.voices else None
    if voices is not None and (not isinstance(voices, dict) or not voices or
                               not all(isinstance(v, str) and v for v in voices.values())):
        raise ValueError('locked voices must be a nonempty object mapping roles to voice names or IDs')
    casting = {'speaker_count': count, 'direction': policy(a.voice_direction),
               'voices': {'mode': 'locked' if voices else 'auto', 'value': voices}}
    constraints = load(a.constraints) if a.constraints else {}
    if not isinstance(constraints, dict):
        raise ValueError('constraints must be a JSON object of user-locked choices')
    about = subject(a.repo)
    pack = a.brand_dir or (brand_pack(a.brand, project) if a.brand else None)
    if pack and not pack.is_dir():
        raise ValueError(f'select brand {pack}: no such pack; see assets/brands/ or pass --brand-dir')
    # Validate brand and font inputs before making the project visible.
    with tempfile.TemporaryDirectory(prefix='cleantake-init-') as tmp:
        staged = Path(tmp)
        look = prepare(staged, pack=pack, theme=a.theme, font_dir=a.font_dir)
        if pack:
            pack = adopt(pack, project.parent / 'templates')
        for name in ('candidates', 'compositions/shared', 'media/product', 'media/proof',
                     'audio', 'captions', 'assets/vendor', 'out/previews', 'out/scenes', 'out/final', 'out/words'):
            (staged / name).mkdir(parents=True, exist_ok=True)
        shutil.copy2(dependency('gsap') / 'dist/gsap.min.js', staged / 'assets/vendor/gsap.min.js')
        (staged / '.gitignore').write_text(PROJECT_GITIGNORE)
        template = (ROOT / 'assets/starter/candidate.html').read_text()
        for scene in (ROOT / 'assets/starter/compositions').iterdir():
            shutil.copy2(scene, staged / 'compositions' / scene.name)
        for candidate in (CANDIDATES if a.mode == 'variants' else ('a',)):
            (staged / f'candidates/{candidate}.html').write_text(template.replace('__CANDIDATE__', candidate))
        (staged / 'index.html').write_text(template.replace('__CANDIDATE__', 'main').replace('../', ''))
        save(staged / 'metadata/casting.json', casting)
        save(staged / 'metadata/attribution.json', {'music': None, 'approval': None})
        save(staged / 'hyperframes.json', {'name': project.name})
        save(staged / 'project.json', {'schema_version': 1, 'id': identity(), 'name': project.name,
             'repo_name': a.repo_name or about['name'], 'subject': about, 'video_type': a.video_type,
             'brief': a.brief, 'constraints': constraints, 'brand': {'name': look['name'], 'theme': a.theme},
             'casting_policy': casting, 'output_mode': a.mode, 'batches': [], 'selection': None})
        (staged / 'README.md').write_text(f'# {project.name}\n\n{a.brief}\n\n'
            '## Music approval and attribution\n\nNo music selected. Ask before adding a track.\n'
            'If the user explicitly requests the default: Stargazer by Alien_I_Trust, '
            'https://freesound.org/people/Alien_I_Trust/sounds/785736/, currently verified as CC0 1.0. '
            'Credit any edits. Record actual approval in metadata/attribution.json.\n\n'
            '## Review history\n\n`history/` keeps every sealed batch and every recorded decision, including '
            'rejected alternatives. Those are small and are tracked. Renders in `out/` and the derived WAVs '
            'are regenerated from a sealed batch and the provider audio in `audio/*/raw/`, so `.gitignore` '
            'keeps them out of the repository. Never delete a decision or an authored source.\n')
        shutil.copytree(staged, project)
    print(project)


def validate_concepts(project, concepts, casting, *, mode='lucky', parent=None):
    expected = set(CANDIDATES) if mode == 'variants' else {parent['candidate_id'] if parent else 'a'}
    if set(concepts) != expected:
        raise ValueError(f'{mode} mode requires exactly {", ".join(sorted(expected))}; one candidate is the default; request --mode variants for four')
    for candidate, concept in concepts.items():
        for field in ('title', 'approach', 'honest_read'):
            if not concept.get(field):
                raise ValueError(f'{candidate}: missing {field}; describe its real creative difference and pacing review')
        cast = concept.get('casting', {})
        speakers = cast.get('speakers', {})
        if casting['speaker_count']['mode'] == 'locked' and len(speakers) != casting['speaker_count']['value']:
            raise ValueError(f'{candidate}: speaker count violates the user lock')
        if casting['direction']['mode'] == 'locked' and cast.get('direction') != casting['direction']['value']:
            raise ValueError(f'{candidate}: voice direction violates the user lock')
        for role, voice in (casting['voices']['value'] or {}).items():
            if speakers.get(role) != voice:
                raise ValueError(f'{candidate}: voice for {role} violates the user lock')
        if not (project / f'candidates/{candidate}.html').is_file():
            raise ValueError(f'{candidate}: missing authored HTML')
        validate_plan(candidate, concept)
        report_blocks(project, candidate, concept['pack'])
        if not (project / f'candidates/{candidate}.motion.json').is_file():
            print(f'{candidate}: no candidates/{candidate}.motion.json; check cannot assert this film\'s motion intent (references/engine.md)')
    if mode == 'variants' and len({c['approach'] for c in concepts.values()}) != 4:
        raise ValueError('each candidate needs a different approach, not only a different colour or voice')


CTA_KINDS = ('try', 'update', 'review', 'open', 'read', 'reply')


def report_blocks(project, candidate, pack):
    """Warn about installed catalog blocks that are suppressed or outside the candidate's pack."""
    used, record = installed_blocks(project)
    allowed = set(packs().get(pack, []))
    for name in used:
        if name in record['suppressed']:
            print(f'{candidate}: {name} is suppressed ({record["reasons"][record["suppressed"][name]]}); keep it only if the user asked for it')
        elif pack != 'custom' and name not in allowed:
            print(f'{candidate}: {name} is outside the {pack} pack; pick from `catalog --pack {pack}` or record why')


def packs():
    """Read each pack's allowed catalog items from references/packs.md, the single source for packs."""
    found, current = {}, None
    for line in (ROOT / 'references/packs.md').read_text().splitlines():
        heading = re.match(r'^### `([a-z-]+)`', line)
        if heading:
            current = found.setdefault(heading.group(1), [])
        elif line.startswith('## '):
            current = None
        elif current is not None and line.startswith('- ') and not line.startswith('- Motion:'):
            current += re.findall(r'`([a-z0-9-]+)`', line)
    return found


def installed_blocks(project):
    """Return the catalog items installed in a project's compositions, by file name."""
    record = load(ROOT / 'references/catalog.json')
    known = ({n for v in record['categories'].values() for n in v['keep']} | set(record['suppressed']) |
             set(record.get('portrait_counterparts', {}).values()))
    files = list((project / 'compositions').glob('*.html')) + list((project / 'compositions/components').glob('*.html'))
    return sorted({path.stem for path in files if path.stem in known}), record


def validate_plan(candidate, concept):
    """Require the shot plan and call to action that references/motion-vocabulary.md and cta.md define."""
    shots = concept.get('shots')
    if not isinstance(shots, list) or not shots or not all(isinstance(shot, str) and shot.strip() for shot in shots):
        raise ValueError(f'{candidate}: missing shots; list one shot per scene from references/motion-vocabulary.md')
    cta = concept.get('cta')
    if not isinstance(cta, dict):
        raise ValueError(f'{candidate}: missing cta; every film ends with one call to action (references/cta.md)')
    if cta.get('kind') not in CTA_KINDS:
        raise ValueError(f'{candidate}: cta.kind must be one of {", ".join(CTA_KINDS)}')
    for field in ('line', 'evidence'):
        if not str(cta.get(field) or '').strip():
            raise ValueError(f'{candidate}: missing cta.{field}; say what to do and where the command or URL came from')
    names = packs()
    if concept.get('pack') not in (*names, 'custom'):
        raise ValueError(f'{candidate}: pack must be one of {", ".join(names)} or custom (references/packs.md)')


def source_files(project, roots=SOURCE_ROOTS):
    files = []
    for name in roots:
        base = project / name
        if base.is_symlink():
            raise ValueError(f'archive {name}: copy the real asset directory, not a symlink')
        paths = [base] if base.is_file() else sorted(base.rglob('*')) if base.exists() else []
        for path in paths:
            relative = path.relative_to(project)
            if any(p.startswith('.env') or p in ('node_modules', '.git', '.hyperframes') for p in relative.parts):
                continue
            if path.is_symlink():
                raise ValueError(f'archive {relative}: symlinks are not portable; copy the real asset into the project')
            if path.is_file():
                files.append(path)
    return files


def scene_source(source, scene_id):
    class Slots(HTMLParser):
        def __init__(self):
            super().__init__()
            self.tags = []

        def handle_starttag(self, tag, attrs):
            values = dict(attrs)
            if values.get('data-composition-id') == scene_id and values.get('data-composition-src'):
                self.tags.append((self.get_starttag_text(), values['data-composition-src']))
    slots = Slots()
    slots.feed(source)
    if len(slots.tags) != 1:
        raise ValueError(f'scene {scene_id}: need exactly one nested host with data-composition-src')
    tag, path = slots.tags[0]
    normalized = re.sub(r'(data-composition-src=)([\"\'])(.*?)\2', r'\1\2SCENE_SOURCE\2', tag)
    return source.replace(tag, normalized, 1), path


def validate_scene(project, parent, scene_id, candidates=CANDIDATES):
    folder, record = batch(project, parent['batch_id'])
    original = read_object(project, record, f'candidates/{parent["candidate_id"]}.html').decode()
    baseline, _ = scene_source(original, scene_id)
    prefix = f'compositions/alternatives/{scene_id}/'
    for candidate in candidates:
        source, relative = scene_source((project / f'candidates/{candidate}.html').read_text(), scene_id)
        path = os.path.normpath(str(Path('candidates') / relative))
        if source != baseline:
            raise ValueError(f'{candidate}: changes outside {scene_id}; copy the selected parent entry and change only the scene source')
        if not path.startswith(prefix) or not (project / path).is_file():
            raise ValueError(f'{candidate}: put the replacement under {prefix} and reference its local HTML')
    for path, expected in record['source_files'].items():
        if path in {f'candidates/{c}.html' for c in candidates} or path.startswith(prefix) or path == 'metadata/concepts.json':
            continue
        current = project / path
        if not current.is_file() or digest(current) != expected:
            raise ValueError(f'scene {scene_id}: unrelated asset {path} changed; restore it or request a full-video revision')


def seal(a):
    project = a.project.resolve()
    current = state(project)
    concepts = load(a.concepts)
    parent = current['selection']
    mode = a.mode or ('lucky' if parent else current.get('output_mode', 'lucky'))
    validate_concepts(project, concepts, current['casting_policy'], mode=mode, parent=parent)
    if a.scope == 'scene' and not a.scene_id:
        raise ValueError('scene batch requires --scene-id and a selected parent revision')
    if a.scope == 'scene' and not parent:
        raise ValueError('scene batch requires a selected parent; record the actual human selection first')
    if parent:
        batch(project, parent['batch_id'])
    if a.scope == 'scene':
        validate_scene(project, parent, a.scene_id, concepts)
    if a.picture_unchanged_from:
        batch(project, a.picture_unchanged_from)
    attribution = load(project / 'metadata/attribution.json')
    if attribution.get('music'):
        approval = attribution.get('approval') or {}
        decision_id = approval.get('decision_id')
        approval_path = project / 'history/decisions' / f'{decision_id}.json'
        if not decision_id or not approval_path.is_file():
            raise ValueError('music needs an actual human approval decision; ask and record it before sealing')
        approved = load(approval_path)
        track = attribution['music']
        chosen = (approved.get('presented') or {}).get('track', {})
        if (approved['actor']['kind'] != 'human' or approved['kind'] != 'approve' or
                approved['context'] != 'music' or
                any(chosen.get(k) != track.get(k) for k in ('title', 'creator', 'url', 'license'))):
            raise ValueError('music approval does not match this track; record the actual human approval with --context music and --presented containing track')
        if not all(track.get(key) for key in ('title', 'creator', 'url', 'license')):
            raise ValueError('music attribution needs title, creator, url, and license')
        marker = '\n## Selected music\n'
        readme = (project / 'README.md').read_text().split(marker)[0]
        (project / 'README.md').write_text(readme + marker + '\n' +
            f'{track["title"]} by {track["creator"]}. {track["url"]}. {track["license"]}. '
            f'Changes: {track.get("changes", "None recorded")}\n')
    save(project / 'metadata/concepts.json', concepts)
    batch_id = identity()
    folder = project / 'history/batches' / batch_id
    folder.mkdir(parents=True)
    hashes = store_objects(project, source_files(project))
    versions = {'hyperframes': load(dependency('hyperframes') / 'package.json')['version'],
                'gsap': load(dependency('gsap') / 'package.json')['version'],
                'node': subprocess.check_output(['node', '--version'], text=True).strip(),
                'ffmpeg': subprocess.check_output(['ffmpeg', '-version'], text=True).splitlines()[0],
                'dependency_lock_sha256': digest(ROOT / 'package-lock.json')}
    record = {'schema_version': 1, 'id': batch_id, 'created_at': now(), 'request': a.request,
              'picture_check': {'baseline_batch': a.picture_unchanged_from} if a.picture_unchanged_from else None,
              'repo_name': current['repo_name'],
              'video_type': current.get('video_type', 'product'),
              'scope': {'kind': a.scope, 'scene_id': a.scene_id}, 'parent': parent, 'output_mode': mode,
              'constraints': current['constraints'], 'brand': current['brand'],
              'casting_policy': current['casting_policy'], 'music': attribution,
              'candidates': concepts, 'source_files': hashes,
              'source_sha256': manifest_digest(hashes), 'tool_versions': versions}
    save(folder / 'batch.json', record)
    current['batches'].append(batch_id)
    save(project / 'project.json', current)
    print(batch_id)


def as_index(source, entry):
    # Rebase HTML asset attributes when staging an entry as index.html for check and render.
    # Keep scripts and CSS in local files; arbitrary dynamic JS URLs cannot be rebased.
    def replace(match):
        key, quote, value = match.groups()
        if not value or value.startswith(('/', '#', 'data:', 'http:', 'https:')):
            return match.group(0)
        target = os.path.normpath(str(Path(entry).parent / value))
        return f'{key}={quote}{target}{quote}'
    return re.sub(r'(\b(?:src|href|data-composition-src))=([\"\'])(.*?)\2', replace, source)


def stage_entry(staged, candidate):
    """Stage a candidate as the engine's root `index.html`, carrying its `.motion.json` assertions along."""
    entry = f'candidates/{candidate}.html'
    (staged / 'index.html').write_text(as_index((staged / entry).read_text(), entry))
    motion = staged / f'candidates/{candidate}.motion.json'
    if motion.is_file():
        shutil.copyfile(motion, staged / 'index.motion.json')


def preview(a):
    """Check and snapshot a candidate's working source, staged exactly as `render` stages it, without sealing.

    Frames go to out/preview/<candidate>/: the review set by default, or only the `--at` times.
    """
    project = a.project.resolve()
    if not (project / f'candidates/{a.candidate}.html').is_file():
        raise ValueError(f'preview {a.candidate}: candidates/{a.candidate}.html does not exist')
    folder = project / 'out/preview'
    frames = folder / a.candidate
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='cleantake-preview-') as tmp:
        staged = Path(tmp)
        for path in source_files(project):
            target = staged / path.relative_to(project)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, target)
        stage_entry(staged, a.candidate)
        check_log = folder / f'{a.candidate}-check.json'
        run([engine(), 'check', str(staged), '--json'], log=check_log)
        check = load(check_log)
        if not check.get('ok') or check.get('browserSkipped'):
            raise ValueError(f'{a.candidate}: browser check did not pass; inspect {check_log}')
        report_findings(a.candidate, check, folder / f'{a.candidate}-findings.json')
        command = [engine(), 'snapshot', str(staged), '--json', '--output', str(frames)]
        command += ['--at', a.at, '--no-end'] if a.at else ['--review']
        run(command, log=folder / f'{a.candidate}-snapshot.json')
    print(f'{a.candidate}: frames in {frames}; nothing was sealed')


def fit(a):
    """Set an installed catalog block's own length to its host slot.

    Blocks declare their length on the root (and components also on their metadata and inner clip), and
    stop drawing when it ends, whatever the host's `data-duration` says. Every attribute that repeats the
    root's length is rewritten.
    """
    text = a.block.read_text()
    root = re.search(r'<[^>]*\bid="root"[^>]*>', text)
    declared = re.search(r'data-duration="([\d.]+)"', root.group(0)) if root else None
    if not declared:
        raise ValueError(f'fit {a.block}: no root data-duration; is this an installed catalog block?')
    old, new = declared.group(1), f'{a.duration:g}'
    text, count = re.subn(rf'(data-(?:composition-)?duration=")({re.escape(old)})(")', rf'\g<1>{new}\g<3>', text)
    a.block.write_text(text)
    print(f'{a.block}: {old}s -> {new}s in {count} attribute(s)')
    if a.duration < float(old):
        print(f'{a.block}: shorter than its own {old}s; animation after {new}s is cut, so check the frames')


def store_objects(project, files):
    """Freeze every source file into a content-addressed store shared by all batches.

    A batch is then a manifest of hashes, not a copy of the project. Narration and captured
    media are identical across revisions, so they are stored once instead of once per batch.
    """
    objects = project / 'history/objects'
    hashes = {}
    for path in files:
        value = digest(path)
        hashes[str(path.relative_to(project))] = value
        target = objects / value[:2] / value
        if target.is_file():
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        staged = target.with_name(target.name + '.tmp')
        shutil.copyfile(path, staged)
        staged.replace(target)
    return hashes


def manifest_digest(hashes):
    return hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest()


def unpack(project, record, target):
    """Rebuild a sealed batch's exact source tree from its manifest and the object store."""
    if manifest_digest(record['source_files']) != record['source_sha256']:
        raise ValueError(f"batch {record['id']}: manifest does not match its recorded digest; the record was altered")
    objects = project / 'history/objects'
    for relative, value in record['source_files'].items():
        source = objects / value[:2] / value
        if not source.is_file():
            raise ValueError(f'restore {relative}: object {value[:12]} is missing from history/objects')
        destination = Path(target) / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)


def render(a):
    project = a.project.resolve()
    folder, record = batch(project, a.batch)
    receipt_file = folder / 'renders.json'
    receipts = load(receipt_file) if receipt_file.exists() else {}
    for candidate in record['candidates']:
        if candidate in receipts:
            if receipts[candidate]['quality'] != a.quality or receipts[candidate]['fps'] != a.fps:
                raise ValueError('resume with the original quality and fps; do not replace already presented outputs')
            path = project / receipts[candidate]['path']
            if not path.is_file() or digest(path) != receipts[candidate]['sha256']:
                raise ValueError(f'{candidate}: retained render changed; restore it, do not silently replace a presented alternative')
            continue
        output = project / 'out' / ('scenes' if record['scope']['kind'] == 'scene' else 'previews') / a.batch / f'{candidate}.mp4'
        output.parent.mkdir(parents=True, exist_ok=True)
        if output.exists():
            raise ValueError(f'{output}: render from a prior interrupted attempt exists; inspect it and move it aside before retry')
        with tempfile.TemporaryDirectory(prefix='cleantake-render-') as tmp:
            staged = Path(tmp)
            unpack(project, record, staged)
            stage_entry(staged, candidate)
            check_log = folder / f'{candidate}-check.json'
            run([engine(), 'check', str(staged), '--json'], log=check_log)
            check = load(check_log)
            if not check.get('ok') or check.get('browserSkipped'):
                raise ValueError(f'{candidate}: browser check did not pass; inspect {check_log}')
            report_findings(candidate, check, folder / f'{candidate}-findings.json')
            command = [engine(), 'render', str(staged),
                       '--quality', a.quality, '--fps', str(a.fps), '--workers', '1',
                       '--output', str(output), '--strict']
            run(command, log=folder / f'{candidate}-render.log')
            info = media(output)
            receipts[candidate] = {'path': str(output.relative_to(project)), 'sha256': digest(output),
                                   'created_at': now(), 'quality': a.quality, 'fps': a.fps, 'media': info}
            save(receipt_file, receipts)
            print(f'{candidate}: {output} ({info["duration"]:.2f}s, {info["width"]}x{info["height"]})')
            sheets = project / 'out/reviews' / a.batch / candidate
            run([engine(), 'snapshot', str(staged), '--review', '--json', '--output', str(sheets)],
                log=folder / f'{candidate}-snapshot.json')
            print(f'{candidate}: review sheets in {sheets}; read them with $DOCS/hyperframes/references/review.md from setup.sh')
            receipts[candidate]['pacing'] = report_pacing(project, candidate, output, staged, folder)
            if record.get('picture_check'):
                receipts[candidate]['picture_check'] = check_picture(project, record, candidate, output, staged, folder)
            save(receipt_file, receipts)
    finish_review(project, record, receipts)


PACING_MEDIAN_SECONDS = 4.0
PACING_LONGEST_SECONDS = 8.0
END_CARD_SECONDS = 4.0
PICTURE_THRESHOLDS = {'mean': 0.995, 'p05': 0.98, 'cell': 0.95}


def measure(video, kind, cwd, log, extra=()):
    """Run one `hyperframes measure` analysis on a video file and return its JSON result."""
    run([engine(), 'measure', kind, str(video), '--json', *extra], cwd=cwd, log=log)
    return json.loads(log.read_text())


def film_numbers(video, cwd, folder, prefix, *, full):
    """Measure pacing (and, when full, shots and look) of a rendered or reference video."""
    events = measure(video, 'events', cwd, folder / f'{prefix}-events.json')
    end = events['end'] - END_CARD_SECONDS
    holds = [e['seconds'] for e in events['events'] if e['type'] == 'hold' and e['t'] < end]
    numbers = {'duration': events['end'] - events['start'],
               'hold_median': round(sorted(holds)[len(holds) // 2], 2) if holds else 0,
               'hold_longest': round(max(holds), 2) if holds else 0, 'holds': len(holds)}
    if full:
        cuts = measure(video, 'cuts', cwd, folder / f'{prefix}-cuts.json')
        shots = sorted(shot['seconds'] for shot in cuts['shots'])
        look = measure(video, 'look', cwd, folder / f'{prefix}-look.json')
        numbers.update({'shots': len(shots), 'shot_median': round(shots[len(shots) // 2], 2) if shots else 0,
                        'cuts_per_minute': round(len(cuts['cuts']) * 60 / max(numbers['duration'], 1), 1),
                        'look': {key: look[key] for key in ('luma', 'contrast', 'saturation', 'bw_share', 'warmth')}})
    return numbers


def report_pacing(project, candidate, video, cwd, folder):
    """Measure how long the rendered picture stays still and compare it with any recorded reference films."""
    references = sorted((project / 'metadata/reference').glob('*.json'))
    numbers = film_numbers(video, cwd, folder, f'{candidate}-pacing', full=bool(references))
    save(folder / f'{candidate}-pacing.json', numbers)
    slow = numbers['hold_median'] > PACING_MEDIAN_SECONDS or numbers['hold_longest'] > PACING_LONGEST_SECONDS
    verdict = 'reads as a slideshow; add beats the eye can see, or say why the holds are deliberate' if slow else 'ok'
    print(f"{candidate}: pacing {verdict} (still stretches: median {numbers['hold_median']}s, longest "
          f"{numbers['hold_longest']}s; targets {PACING_MEDIAN_SECONDS}s and {PACING_LONGEST_SECONDS}s, end card excluded)")
    for path in references:
        reference = load(path)['numbers']
        print(f"  reference {path.stem}: median {reference['hold_median']}s, longest {reference['hold_longest']}s, "
              f"shot median {reference.get('shot_median')}s vs film {numbers.get('shot_median')}s, "
              f"cuts/min {reference.get('cuts_per_minute')} vs {numbers.get('cuts_per_minute')}")
    return {'slow': slow, **{key: numbers[key] for key in ('hold_median', 'hold_longest')}}


def check_picture(project, record, candidate, video, cwd, folder):
    """Compare a technical revision's picture with its baseline render; sound may differ, the picture may not."""
    baseline_id = record['picture_check']['baseline_batch']
    baseline_receipts = project / 'history/batches' / baseline_id / 'renders.json'
    receipt = (load(baseline_receipts) if baseline_receipts.is_file() else {}).get(candidate)
    baseline = project / receipt['path'] if receipt else None
    if not baseline or not baseline.is_file() or digest(baseline) != receipt['sha256']:
        raise ValueError(f'{candidate}: baseline render from batch {baseline_id} is missing or changed; '
                         f'render that batch again before checking this revision')
    out = project / 'out/reviews' / record['id'] / candidate / 'picture'
    log = folder / f'{candidate}-picture.json'
    command = [engine(), 'diff', str(baseline), str(video), '--json', '--out', str(out),
               '--min-mean', str(PICTURE_THRESHOLDS['mean']), '--min-p05', str(PICTURE_THRESHOLDS['p05']),
               '--min-cell', str(PICTURE_THRESHOLDS['cell'])]
    result = subprocess.run(command, cwd=cwd, env=dict(os.environ, DO_NOT_TRACK='1'), capture_output=True, text=True)
    log.write_text(result.stdout)
    diff = json.loads(result.stdout)
    ssim = diff['ssim']
    passed = (ssim['mean'] >= PICTURE_THRESHOLDS['mean'] and ssim['p05'] >= PICTURE_THRESHOLDS['p05'] and
              ssim['cell_p05'] >= PICTURE_THRESHOLDS['cell'] and diff['duration']['pass'] and
              diff['cuts']['pass'] and diff['missing_content']['pass'])
    worst = ', '.join(f"{row['t']}s" for row in diff.get('worst', [])[:4]) or 'none'
    print(f"{candidate}: picture {'unchanged' if passed else 'CHANGED'} against batch {baseline_id} "
          f"(SSIM mean {ssim['mean']}, p05 {ssim['p05']}; worst moments {worst}; sheets in {out})")
    return {'baseline_batch': baseline_id, 'passed': passed, 'ssim': ssim, 'worst': worst}


def check_findings(check):
    """Return every warning and error from a `hyperframes check --json` result as flat rows."""
    rows = []
    for section, value in check.items():
        if not isinstance(value, dict):
            continue
        for item in value.get('findings') or []:
            if item.get('severity') in ('warning', 'error'):
                rows.append({'section': section, 'code': item.get('code'), 'severity': item.get('severity'),
                             'source': item.get('sourceFile'), 'time': item.get('time'),
                             'message': item.get('message')})
    return rows


def report_findings(candidate, check, path):
    """Save the check's craft findings and print one line each, so warnings are seen before review."""
    rows = check_findings(check)
    save(path, rows)
    if not rows:
        print(f'{candidate}: check passed with no warnings')
        return
    print(f'{candidate}: check passed with {len(rows)} warning(s); fix each or keep it on purpose and say why ({path})')
    for row in rows:
        where = ' '.join(str(part) for part in (row['source'], f"@{row['time']}s" if row['time'] is not None else None) if part)
        print(f"  [{row['code']}] {where}: {(row['message'] or '')[:160]}")


def thumbnail_sources(project, candidate):
    root = project / 'thumbnails' / candidate
    if not (root / 'index.html').is_file():
        raise ValueError(f'compose {root}/index.html after watching the rendered film; see references/thumbnails.md')
    return store_objects(project, source_files(project, roots=(f'thumbnails/{candidate}',)))


def verified_thumbnails(project, record, receipts, *, required=True):
    path = project / 'history/batches' / record['id'] / 'thumbnails.json'
    thumbnails = load(path) if path.exists() else {}
    for candidate, video in receipts.items():
        item = thumbnails.get(candidate)
        if not item:
            if required:
                raise ValueError(f'{candidate}: thumbnail missing; complete the post-render thumbnail pass first')
            continue
        if item['video_sha256'] != video['sha256'] or manifest_digest(item['source_files']) != item['source_sha256']:
            raise ValueError(f'{candidate}: thumbnail provenance changed; restore its original receipt')
        image = project / item['path']
        if not image.is_file() or digest(image) != item['sha256']:
            raise ValueError(f'{candidate}: thumbnail missing or changed; restore it, do not replace a presented image')
        for value in item['source_files'].values():
            source = project / 'history/objects' / value[:2] / value
            if not source.is_file() or digest(source) != value:
                raise ValueError(f'{candidate}: thumbnail source {value[:12]} missing or changed; restore it')
        verify_image(image, (video['media']['width'], video['media']['height']))
        playback = item.get('playback')
        if playback:
            path = project / playback['path']
            if not path.is_file() or digest(path) != playback['sha256']:
                raise ValueError(f'{candidate}: packaged video missing or changed; restore the presented output')
    return thumbnails


def capture_thumbnail(project, record, item, output, info):
    files = {p: h for p, h in record['source_files'].items() if not p.startswith('thumbnails/')}
    files.update(item['source_files'])
    snapshot = dict(record, source_files=files, source_sha256=manifest_digest(files))
    with tempfile.TemporaryDirectory(prefix='cleantake-thumbnail-') as tmp:
        staged = Path(tmp)
        unpack(project, snapshot, staged)
        entry = item['entry']
        (staged / 'index.html').write_text(as_index((staged / entry).read_text(), entry))
        capture(engine(), staged, output, (info['width'], info['height']), run)


def thumbnail(a):
    project = a.project.resolve()
    folder, record = batch(project, a.batch)
    receipts = load(folder / 'renders.json')
    if a.candidate not in record['candidates'] or a.candidate not in receipts:
        raise ValueError('render this batch candidate before composing its thumbnail')
    video = receipts[a.candidate]
    movie = project / video['path']
    if not movie.is_file() or digest(movie) != video['sha256']:
        raise ValueError('thumbnail: rendered film missing or changed; restore it first')
    if not a.reason.strip() or any(not math.isfinite(t) or t < 0 or t >= video['media']['duration'] for t in a.at):
        raise ValueError('thumbnail needs a payoff reason and evidence timestamps within the rendered film')
    thumbnails = verified_thumbnails(project, record, receipts, required=False)
    if a.candidate not in thumbnails:
        create_thumbnail(a, project, record, video, thumbnails)
    finish_review(project, record, receipts)


def create_thumbnail(a, project, record, video, thumbnails):
    movie = project / video['path']
    output = movie.with_name(delivery_name(record, a.candidate) + '.jpg')
    if output.exists():
        raise ValueError(f'{output}: unrecorded thumbnail exists; inspect and move it aside before retry')
    files = thumbnail_sources(project, a.candidate)
    item = {'entry': f'thumbnails/{a.candidate}/index.html', 'source_files': files,
            'source_sha256': manifest_digest(files), 'video_sha256': video['sha256'],
            'reason': a.reason, 'evidence_at': a.at, 'actor_kind': 'ai', 'created_at': now()}
    capture_thumbnail(project, record, item, output, video['media'])
    playback = output.with_suffix('.mp4')
    package_first_frame(movie, output, playback, run)
    item.update(path=str(output.relative_to(project)), sha256=digest(output),
                playback={'path': str(playback.relative_to(project)), 'sha256': digest(playback),
                          'first_frame': 'thumbnail'})
    thumbnails[a.candidate] = item
    save(project / 'history/batches' / record['id'] / 'thumbnails.json', thumbnails)
    print(f'video: {playback}')
    print(f'thumbnail: {output}')


def finish_review(project, record, receipts):
    changed = sorted(c for c, r in receipts.items() if not (r.get('picture_check') or {}).get('passed', True))
    if changed:
        raise ValueError(f'{", ".join(changed)}: this batch was sealed as a technical revision with the picture unchanged, '
                         'but the picture changed. Inspect the picture sheets, fix the source, and seal again; '
                         'seal without --picture-unchanged-from if the visual change is intended.')
    thumbnails = verified_thumbnails(project, record, receipts, required=False)
    pending = set(record['candidates']) - set(thumbnails)
    if pending:
        print(f'Thumbnail pass required for {", ".join(sorted(pending))}: watch the completed films, '
              'compose thumbnails/<candidate>/index.html, then run video_project.py thumbnail. '
              'Review and selection wait for every thumbnail. See references/thumbnails.md.')
        return
    review(project, record, receipts)


def review(project, record, receipts):
    thumbnails = verified_thumbnails(project, record, receipts)
    single = len(record['candidates']) == 1
    title = 'One video to review' if single else 'Four creative alternatives'
    actions = ('Approve, revise, reject, or request four variants.' if single else
               'Select, rank, combine parts, reject all, or request a new batch.')
    panels = []
    for candidate in record['candidates']:
        concept = record['candidates'][candidate]
        playback = thumbnails[candidate].get('playback', receipts[candidate])
        path = '../' + playback['path'].removeprefix('out/')
        poster = '../' + thumbnails[candidate]['path'].removeprefix('out/')
        panels.append(f'<section><h2>{candidate.upper()}: {html.escape(concept["title"])}</h2>'
                      f'<p>{html.escape(concept["approach"])}</p>'
                      f'<video controls preload="metadata" poster="{html.escape(poster, quote=True)}" '
                      f'src="{html.escape(path, quote=True)}"></video>'
                      f'<p><a href="data:video/mp4;base64,{base64.b64encode((project / playback["path"]).read_bytes()).decode()}" download="{html.escape(delivery_name(record, candidate), quote=True)}.mp4" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#222;color:#fff;text-decoration:none;font-weight:600">Download video</a></p></section>')
    destination = project / f'out/reviews/{record["id"]}.html'
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text('<!doctype html><html lang="en"><meta charset="UTF-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title>'
        '<style>body{margin:24px;font:16px system-ui;background:#fff;color:#222}main{display:grid;'
        'grid-template-columns:repeat(' + ('1' if single else '2') + ',minmax(0,1fr));gap:32px}video{width:100%}h2{font-size:22px}'
        'p{line-height:1.5}@media(max-width:720px){main{grid-template-columns:1fr}}</style><h1>' + title + '</h1><p>' + actions +
        ' Record your response with video_project.py decide.</p>'
        '<main>' + ''.join(panels) + '</main></html>')
    print(f'review: {destination}')


def decide(a):
    project = a.project.resolve()
    current = state(project)
    if a.kind in ('select', 'rank', 'combine', 'reject_all', 'reroll') and not a.batch:
        raise ValueError(f'{a.kind} requires --batch')
    if a.kind == 'select' and not a.candidate:
        raise ValueError('select requires --candidate')
    ranking = a.ranking.split(',') if a.ranking else None
    if a.kind == 'rank' and (not ranking or len(ranking) < 2 or len(set(ranking)) != len(ranking)
                             or not set(ranking) <= set(CANDIDATES)):
        raise ValueError('rank requires --ranking a,b,... with at least two distinct candidates')
    parts = load(a.parts) if a.parts else None
    if a.kind == 'combine' and not parts:
        raise ValueError('combine requires --parts with scene -> {batch_id, candidate_id} records')
    presented = load(a.presented) if a.presented else None
    if not a.batch and not presented:
        raise ValueError('earlier-stage decisions require --presented with the exact options and artifact hashes')
    record, receipts = None, None
    if a.batch:
        folder, record = batch(project, a.batch)
        if not (folder / 'renders.json').is_file():
            raise ValueError('render every candidate in this batch before recording a decision')
        receipts = load(folder / 'renders.json')
        if set(receipts) != set(record['candidates']):
            raise ValueError('present every playable candidate in this batch before recording a decision')
        if a.candidate and a.candidate not in record['candidates']:
            raise ValueError(f'{a.candidate}: candidate is not in the presented batch')
        if ranking and not set(ranking) <= set(record['candidates']):
            raise ValueError('ranking contains candidates that were not presented in this batch')
        for candidate, receipt in receipts.items():
            path = project / receipt['path']
            if not path.is_file() or digest(path) != receipt['sha256']:
                raise ValueError(f'{candidate}: presented video missing or changed; restore before recording preference')
        thumbnails = verified_thumbnails(project, record, receipts)
        presented = {'batch_id': a.batch, 'source_sha256': record['source_sha256'],
                     'renders': receipts, 'thumbnails': thumbnails}
    if a.kind == 'combine' and (not isinstance(parts, dict) or not all(isinstance(p, dict) for p in parts.values())):
        raise ValueError('parts must map scene names to batch_id and candidate_id objects')
    if parts:
        for scene, part in parts.items():
            parent_folder, _ = batch(project, part['batch_id'])
            alternatives = load(parent_folder / 'renders.json')
            if part['candidate_id'] not in alternatives:
                raise ValueError(f'combine {scene}: candidate was not rendered')
            retained = alternatives[part['candidate_id']]
            path = project / retained['path']
            if not path.is_file() or digest(path) != retained['sha256']:
                raise ValueError(f'combine {scene}: retained output changed; restore it before recording the combination')
    decision = {'schema_version': 1, 'id': identity(), 'created_at': now(), 'stage': a.stage,
                'actor': {'kind': a.actor_kind, 'id': a.reviewer}, 'kind': a.kind,
                'context': a.context, 'presented': presented, 'batch_id': a.batch,
                'candidate_id': a.candidate, 'ranking': ranking, 'parts': parts,
                'reason': a.reason, 'request': record['request'] if record else current['brief'],
                'constraints': record['constraints'] if record else current['constraints']}
    event_file = project / 'history/decisions' / f'{decision["id"]}.json'
    if not a.batch:
        # An earlier-stage decision still pins exactly what the human saw, but through the
        # shared object store rather than another full copy of the project.
        hashes = store_objects(project, source_files(project))
        decision['source_snapshot'] = {'files': hashes, 'sha256': manifest_digest(hashes)}
    save(event_file, decision)
    if a.kind == 'select':
        current['selection'] = {'batch_id': a.batch, 'candidate_id': a.candidate, 'decision_id': decision['id']}
        save(project / 'project.json', current)
    print(decision['id'])


def final(a):
    project = a.project.resolve()
    selected = state(project)['selection']
    if not selected:
        raise ValueError('final: no selection; record the human choice first')
    folder, record = batch(project, selected['batch_id'])
    candidate = selected['candidate_id']
    receipts = load(folder / 'renders.json')
    thumbnails = verified_thumbnails(project, record, receipts)
    item = thumbnails[candidate]
    decision = load(project / 'history/decisions' / f'{selected["decision_id"]}.json')
    approved = decision['presented'].get('thumbnails', {}).get(candidate)
    if item != approved:
        raise ValueError('final: thumbnail differs from the selection; review both outputs and record select again')
    delivery_id = identity()
    output = project / f'out/final/{delivery_id}/{delivery_name(record, candidate)}.mp4'
    rendered = output.with_name(output.stem + '.render.mp4')
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='cleantake-final-') as tmp:
        staged = Path(tmp)
        unpack(project, record, staged)
        stage_entry(staged, candidate)
        command = [engine(), 'render', str(staged),
                   '--quality', 'delivery', '--fps', str(a.fps), '--workers', '1',
                   '--output', str(rendered), '--strict']
        if a.resolution:
            command += ['--resolution', a.resolution]
        run(command, log=output.with_suffix('.log'))
    info = media(rendered)
    image = output.with_suffix('.jpg')
    capture_thumbnail(project, record, item, image, info)
    package_first_frame(rendered, image, output, run)
    delivered_thumbnail = dict(item, path=str(image.relative_to(project)), sha256=digest(image),
                               video_sha256=digest(output), created_at=now(),
                               playback={'path': str(output.relative_to(project)), 'sha256': digest(output),
                                         'first_frame': 'thumbnail'})
    save(output.with_suffix('.json'), {'schema_version': 1, 'id': delivery_id, 'selection': selected,
         'source_sha256': record['source_sha256'], 'sha256': digest(output), 'media': info,
         'thumbnail': delivered_thumbnail, 'first_frame': 'thumbnail',
         'render': {'path': str(rendered.relative_to(project)), 'sha256': digest(rendered)},
         'created_at': now(), 'tool_versions': record['tool_versions']})
    print(output)
    print(image)


def editor_unavailable(origin, *, needs_candidate_entry=False):
    """Return why the clean_video editor cannot be used (see CONTRACT.md), or None when it speaks API version 1."""
    try:
        with urllib.request.urlopen(origin + '/api/editor/capabilities', timeout=5) as response:
            capabilities = json.load(response)
            version = capabilities.get('apiVersion')
    except (urllib.error.URLError, TimeoutError, ValueError):
        return 'clean_video is not running (start it with `npm run dev` from the cleantake repository to edit there)'
    if version != 1:
        return f'clean_video speaks editor API version {version}, and this CleanTake needs version 1'
    if needs_candidate_entry and not capabilities.get('candidateEntry'):
        return 'this editor cannot open a candidate-specific timeline; update the editor to edit this film'
    return None


def studio(a):
    """Open a sealed candidate in clean_video when it is running, otherwise its review page or rendered MP4."""
    origin = os.environ.get('CLEAN_VIDEO_URL', 'http://127.0.0.1:5292')
    project = a.project.resolve()
    registration = {'directory': str(project), 'name': a.project.name}
    folder, record = batch(project, a.batch)
    if a.candidate not in record['candidates']:
        raise ValueError(f'{a.candidate}: candidate is not in this batch')
    receipts = load(folder / 'renders.json') if (folder / 'renders.json').exists() else {}
    rendered = receipts.get(a.candidate)
    files = record['source_files']
    entry = f'candidates/{a.candidate}.html'

    def sealed_entry(relative):
        return as_index(read_object(project, record, relative).decode('utf-8'), relative)

    timeline = sealed_entry(entry)
    live_bytes = (project / 'index.html').read_bytes()
    live_entry = live_bytes.decode('utf-8')
    live_hash = hashlib.sha256(live_bytes).hexdigest()
    dependencies_match = all((project / path).is_file() and digest(project / path) == expected
                             for path, expected in files.items() if path != 'index.html')
    managed_entry = (live_hash == files['index.html'] or
                     any(live_entry == sealed_entry(f'candidates/{c}.html') for c in record['candidates']))
    if dependencies_match and managed_entry:
        registration['candidateEntry'] = {'html': timeline, 'previousHash': live_hash}
    if rendered and 'candidateEntry' in registration:
        movie = project / rendered['path']
        if not movie.is_file() or digest(movie) != rendered['sha256']:
            raise ValueError('The completed render has changed; restore it before opening it in clean_video')
        thumbnails = verified_thumbnails(project, record, receipts, required=False)
        registration['renderFile'] = thumbnails.get(a.candidate, {}).get('playback', {}).get('path', rendered['path'])
    if 'candidateEntry' in registration:
        reason = editor_unavailable(origin, needs_candidate_entry=live_entry != timeline)
    else:
        reason = 'the working sources have changed since this candidate was sealed'
    if reason is None:
        payload = json.dumps(registration).encode()
        request = urllib.request.Request(origin + '/api/editor/projects', data=payload, headers={'Content-Type': 'application/json'})
        with urllib.request.urlopen(request, timeout=90) as response:
            url = origin + '/projects/' + json.load(response)['id']
        label = 'clean_video'
    else:
        page = project / f'out/reviews/{a.batch}.html'
        movie = project / rendered['path'] if rendered else None
        if not page.is_file() and not (movie and movie.is_file()):
            raise ValueError(f'{reason} and batch {a.batch} has no render yet; run render first')
        url = (page if page.is_file() else movie).as_uri()
        label = 'review' if page.is_file() else 'video'
        print(f"{reason}; showing the {'review page' if page.is_file() else 'rendered video'} instead.")
    if a.open:
        import webbrowser
        webbrowser.open(url)
    print(f'{label}: {url}')


def reference(a):
    """Measure a reference film into numbers (shots, pacing, look, chosen moves) the brief can target."""
    project = a.project.resolve()
    video = a.video.resolve()
    if not video.is_file():
        raise ValueError(f'{video}: reference video not found')
    name = filename_slug(a.name or video.stem, 60) or 'reference'
    folder = project / 'out/reference' / name
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='cleantake-reference-') as tmp:
        probe = measure(video, 'probe', tmp, folder / 'probe.json')
        numbers = film_numbers(video, tmp, folder, 'film', full=True)
        moves = []
        for index, spec in enumerate(a.move or []):
            start, end, x, y, w, h = spec.split(',')
            curve = measure(video, 'curve', tmp, folder / f'move-{index + 1}.json',
                            ('--start', start, '--end', end, '--roi', f'{x},{y},{w},{h}'))
            moves.append({'window': [float(start), float(end)], 'roi': [int(x), int(y), int(w), int(h)],
                          'result': {k: v for k, v in curve.items() if k not in ('_meta', 'video')}})
    record = {'schema_version': 1, 'name': name, 'source': str(video), 'sha256': digest(video), 'created_at': now(),
              'frame': {key: probe.get(key) for key in ('width', 'height', 'fps', 'duration', 'audio')},
              'numbers': numbers, 'moves': moves, 'note': a.note or ''}
    destination = project / 'metadata/reference' / f'{name}.json'
    save(destination, record)
    print(json.dumps({'reference': str(destination.relative_to(project)), **record['frame'], **numbers}, ensure_ascii=False))


def catalog(a):
    """Search the engine catalog through cleantake's curated list: kept items by category, suppressed ones hidden."""
    record = load(ROOT / 'references/catalog.json')
    command = [engine(), 'catalog', '--json'] + (['--query', a.query] if a.query else [])
    found = subprocess.run(command, env=dict(os.environ, DO_NOT_TRACK='1'), capture_output=True, text=True, check=True)
    data = json.loads(found.stdout)
    entries = {item['name']: item for item in (data if isinstance(data, list) else data.get('results', []))}
    categories = {c: v for c, v in record['categories'].items() if not a.category or c == a.category}
    if a.pack:
        members = packs().get(a.pack)
        if members is None:
            raise ValueError(f'{a.pack}: unknown pack; choose from {", ".join(packs())}')
        categories = {c: dict(v, keep=[n for n in v['keep'] if n in members]) for c, v in categories.items()}
    if a.category and not categories:
        raise ValueError(f'{a.category}: unknown category; choose from {", ".join(record["categories"])}')
    portrait = record.get('portrait_counterparts', {})
    reviewed = {n for v in record['categories'].values() for n in v['keep']} | set(record['suppressed']) | set(portrait.values())
    home = {}
    for key, value in categories.items():
        for name in value['keep'] + ([portrait[n] for n in value['keep'] if n in portrait] if a.portrait else []):
            home[name] = (key, value['label'])
    order = list(entries) if a.query else list(home)
    rows = [{'category': home[n][0], 'label': home[n][1], **entries[n]} for n in order if n in home and n in entries]
    if a.all:
        rows += [{'category': 'suppressed', 'label': f'Suppressed: {record["reasons"][reason]}', **entries[name]}
                 for name, reason in record['suppressed'].items() if name in entries]
    unreviewed = sorted(set(entries) - reviewed)
    if a.json:
        print(json.dumps({'items': rows, 'unreviewed': unreviewed}, indent=2, ensure_ascii=False))
        return
    label = None
    for row in rows:
        if a.query:
            print(f"  {row['name']:<28} [{row['label']}] {row['description'][:100]}")
            continue
        if row['label'] != label:
            label = row['label']
            print(f'\n{label}')
        print(f"  {row['name']:<28} {row['description'][:110]}")
    if unreviewed:
        print(f'\nNot yet reviewed (engine newer than references/catalog.json): {", ".join(unreviewed)}')


def open_gallery(a):
    """Build the packs gallery from references/catalog.json and references/packs.md, then open it."""
    from gallery import gallery
    gallery(a)


def preferences(a):
    project = a.project.resolve()
    rows = [load(p) for p in sorted((project / 'history/decisions').glob('*.json'))]
    for row in rows:
        if row['actor']['kind'] != 'human':
            continue
        if row['batch_id']:
            _, record = batch(project, row['batch_id'])
            row['batch'] = record
        print(json.dumps(row, ensure_ascii=False))


def main():
    sys.stdout.reconfigure(line_buffering=True)
    ap = argparse.ArgumentParser(description=__doc__)
    subs = ap.add_subparsers(dest='command', required=True)
    p = subs.add_parser('init')
    p.add_argument('project', type=Path)
    p.add_argument('--brief', required=True)
    p.add_argument('--repo', type=Path, default=Path.cwd(), help='the subject repository; defaults to the current folder')
    p.add_argument('--repo-name', help='subject repository name; otherwise read from its Git remote')
    p.add_argument('--video-type', default='product', help='filename category, such as pr-diff, product, walkthrough, or tutorial')
    p.add_argument('--brand', help='a pack name under assets/brands/; omit for the default look')
    p.add_argument('--brand-dir', type=Path, help='a brand pack outside the package')
    p.add_argument('--theme', choices=('light', 'dark'), default='light')
    p.add_argument('--font-dir', type=Path)
    p.add_argument('--constraints', type=Path)
    p.add_argument('--speaker-count', default='auto')
    p.add_argument('--voice-direction', default='auto')
    p.add_argument('--voices', type=Path, help='locked role -> voice names/IDs')
    p.add_argument('--mode', choices=('variants', 'lucky'), default='lucky', help='one video by default; four variants only on explicit request')
    p.set_defaults(function=init)
    p = subs.add_parser('seal')
    p.add_argument('project', type=Path)
    p.add_argument('--request', required=True)
    p.add_argument('--concepts', type=Path, required=True)
    p.add_argument('--scope', choices=('video', 'scene'), default='video')
    p.add_argument('--scene-id')
    p.add_argument('--mode', choices=('variants', 'lucky'), help='override output count; request variants explicitly for four candidates')
    p.add_argument('--picture-unchanged-from', metavar='BATCH',
                   help='a technical revision (sound, metadata, packaging) whose picture must match this batch\'s render')
    p.set_defaults(function=seal)
    p = subs.add_parser('preview', help='check and snapshot a working candidate as render stages it, without sealing')
    p.add_argument('project', type=Path)
    p.add_argument('--candidate', choices=CANDIDATES, default='a')
    p.add_argument('--at', help='comma-separated seconds; omit for the review set (scene starts, middles, seams, phone)')
    p.set_defaults(function=preview)
    p = subs.add_parser('fit', help="set an installed catalog block's own length to its host slot")
    p.add_argument('block', type=Path)
    p.add_argument('--duration', type=float, required=True, help="the host's data-duration in seconds")
    p.set_defaults(function=fit)
    p = subs.add_parser('render')
    p.add_argument('project', type=Path)
    p.add_argument('--batch', required=True)
    p.add_argument('--quality', choices=('draft', 'looks'), default='draft')
    p.add_argument('--fps', type=int, default=30)
    p.set_defaults(function=render)
    p = subs.add_parser('thumbnail', help='compose a thumbnail after rendering, then complete the review page')
    p.add_argument('project', type=Path)
    p.add_argument('--batch', required=True)
    p.add_argument('--candidate', choices=CANDIDATES, required=True)
    p.add_argument('--reason', required=True, help='the completed film payoff this image teases')
    p.add_argument('--at', type=float, nargs='+', required=True, help='evidence timestamps in the rendered film')
    p.set_defaults(function=thumbnail)
    p = subs.add_parser('decide')
    p.add_argument('project', type=Path)
    p.add_argument('--stage', choices=('brief', 'concept', 'casting', 'storyboard', 'stills', 'draft', 'final'), required=True)
    p.add_argument('--actor-kind', choices=('human', 'ai', 'test'), required=True)
    p.add_argument('--reviewer', required=True, help='stable reviewer identifier; no credentials')
    p.add_argument('--kind', choices=('approve', 'revise', 'select', 'rank', 'combine', 'reject_all', 'reroll'), required=True)
    p.add_argument('--batch')
    p.add_argument('--candidate', choices=CANDIDATES)
    p.add_argument('--ranking')
    p.add_argument('--parts', type=Path)
    p.add_argument('--presented', type=Path, help='exact earlier-stage alternatives and source/artifact hashes')
    p.add_argument('--reason', required=True)
    p.add_argument('--context', default='')
    p.set_defaults(function=decide)
    p = subs.add_parser('final')
    p.add_argument('project', type=Path)
    p.add_argument('--fps', type=int, default=30)
    p.add_argument('--resolution', choices=('landscape-4k', 'portrait-4k', 'square-4k'))
    p.set_defaults(function=final)
    p = subs.add_parser('studio')
    p.add_argument('project', type=Path)
    p.add_argument('--batch', required=True)
    p.add_argument('--candidate', choices=CANDIDATES, required=True)
    p.add_argument('--no-open', dest='open', action='store_false', help='register without opening the browser')
    p.set_defaults(function=studio)
    p = subs.add_parser('reference', help='measure a reference film into numbers for the brief')
    p.add_argument('project', type=Path)
    p.add_argument('video', type=Path)
    p.add_argument('--name', help='short name for the reference; defaults to the file name')
    p.add_argument('--move', action='append', metavar='START,END,X,Y,W,H',
                   help='measure one move\'s timing and closest GSAP ease inside this window and region; repeatable')
    p.add_argument('--note', help='what the user wants from this reference, in their words')
    p.set_defaults(function=reference)
    p = subs.add_parser('catalog', help='search the curated Hyperframes catalog')
    p.add_argument('--query', help='words to search for, as `hyperframes catalog --query`')
    p.add_argument('--category', help='one category from references/catalog.json')
    p.add_argument('--pack', help='only the items of one pack from references/packs.md')
    p.add_argument('--portrait', action='store_true', help='include portrait counterparts of kept items for 9:16 films')
    p.add_argument('--all', action='store_true', help='also list suppressed items, only when the user asks for one')
    p.add_argument('--json', action='store_true')
    p.set_defaults(function=catalog)
    p = subs.add_parser('gallery', help='render every kept catalog item and open the packs gallery in the browser')
    p.add_argument('--refresh', action='store_true', help='re-render previews that are already cached')
    p.add_argument('--no-open', dest='open', action='store_false', help='write the page without opening a browser')
    p.set_defaults(function=open_gallery)
    p = subs.add_parser('preferences')
    p.add_argument('project', type=Path)
    p.set_defaults(function=preferences)
    p = subs.add_parser('status')
    p.add_argument('project', type=Path)
    p.set_defaults(function=lambda a: print(json.dumps(state(a.project.resolve()), indent=2)))
    a = ap.parse_args()
    try:
        a.function(a)
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as e:
        ap.error(f'{a.command} {getattr(a, "project", "")}: {e}')


if __name__ == '__main__':
    main()
