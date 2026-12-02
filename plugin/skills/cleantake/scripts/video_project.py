#!/usr/bin/env python3
"""Manage cleantake film projects on Nanoframes: source, sealed batches, reviews, and decisions."""
import argparse
import base64
from datetime import datetime, timezone
import hashlib
import html
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

from brand import adopt, brand_pack, prepare
import cloud
from thumbnail import capture, package_first_frame, verify_image

ROOT = Path(__file__).resolve().parent.parent
CANDIDATES = ('a', 'b', 'c', 'd')
CTA_KINDS = ('try', 'update', 'review', 'open', 'read', 'reply')
SOURCE_ROOTS = ('film.mjs', 'edit', 'scenes', 'page', 'candidates', 'styles',
                'assets', 'audio', 'media', 'storyboard', 'metadata', 'README.md')
PROJECT_GITIGNORE = (
    'out/\n'
    'audio/*/t*.wav\n'
    'audio/*/t*.words.json\n'
    '*.mp4\n'
    '*.mp4.record/\n'
    '*.mov\n'
    '*.webm\n'
    '.env\n'
    '.env.*\n'
    '.nanoframes/\n'
    '.clean-video/\n'
    'node_modules/\n'
)


def dependency(name):
    """Locate a pinned npm dependency by walking up from the skill root (or NANOFRAMES_DIR override)."""
    if name == 'nanoframes' and os.environ.get('NANOFRAMES_DIR'):
        override = Path(os.environ['NANOFRAMES_DIR']).resolve()
        if (override / 'cli.mjs').is_file():
            return override
    folder = ROOT
    while True:
        candidate = folder / 'node_modules' / name
        if (candidate / 'package.json').is_file():
            return candidate
        if folder.parent == folder:
            raise ValueError(f'missing {name}; run bash {ROOT}/scripts/setup.sh')
        folder = folder.parent


def engine():
    executable = dependency('nanoframes') / 'cli.mjs'
    if not executable.is_file():
        raise ValueError(f'run bash {ROOT}/scripts/setup.sh before using Nanoframes')
    return executable


def nf(*args):
    return ['node', str(engine()), *[str(x) for x in args]]


def load(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def save(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    staged = path.with_name(path.name + '.tmp')
    staged.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    staged.replace(path)


def digest(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def identity():
    return hashlib.sha256(os.urandom(16)).hexdigest()[:12]


def now():
    return datetime.now(timezone.utc).isoformat()


def filename_slug(value, limit):
    return re.sub(r'[^a-z0-9]+', '-', (value or '').lower()).strip('-')[:limit].strip('-')


def subject(repo):
    folder = Path(repo).resolve()
    git = lambda *args: subprocess.run(['git', '-C', str(folder), *args], capture_output=True, text=True)
    top = git('rev-parse', '--show-toplevel')
    root = Path(top.stdout.strip()).resolve() if top.returncode == 0 and top.stdout.strip() else folder
    remote = git('config', '--get', 'remote.origin.url')
    url = remote.stdout.strip() if remote.returncode == 0 else ''
    name = re.sub(r'\.git$', '', url.rstrip('/').split('/')[-1].split(':')[-1]) if url else root.name
    return {'name': name, 'path': str(root), 'remote': url or None}


def delivery_name(record, candidate):
    concept = record['candidates'][candidate]
    parts = [filename_slug(record.get('repo_name') or 'video', 40),
             filename_slug(record.get('video_type') or 'product', 24),
             filename_slug(concept.get('filename_title') or concept.get('title') or candidate, 60)]
    return '-'.join(p for p in parts if p) or candidate


def run(command, *, cwd=None, log=None):
    env = dict(os.environ, DO_NOT_TRACK='1')
    result = subprocess.run(command, cwd=cwd, env=env, capture_output=True, text=True)
    if log:
        Path(log).parent.mkdir(parents=True, exist_ok=True)
        Path(log).write_text(result.stdout, encoding='utf-8')
        if result.stderr:
            Path(log).with_suffix('.stderr.log').write_text(result.stderr, encoding='utf-8')
    if result.returncode != 0:
        detail = (result.stderr or result.stdout).strip()[-1000:]
        raise ValueError(f'command failed ({result.returncode}): {command[0]} {command[1] if len(command) > 1 else ""}\n{detail}')
    return result


def state(project):
    return load(project / 'project.json')


def batch(project, batch_id):
    folder = project / 'history/batches' / batch_id
    manifest = folder / 'batch.json'
    if not manifest.is_file():
        raise ValueError(f'batch {batch_id}: not found')
    return folder, load(manifest)


def read_object(project, record, relative):
    value = record['source_files'][relative]
    source = project / 'history/objects' / value[:2] / value
    if not source.is_file() or digest(source) != value:
        raise ValueError(f'batch {record["id"]}: object for {relative} is missing or changed')
    return source.read_bytes()


def media(path):
    result = subprocess.run(
        ['ffprobe', '-v', 'error', '-show_entries',
         'format=duration:stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames',
         '-of', 'json', str(path)],
        capture_output=True, text=True, check=True,
    )
    data = json.loads(result.stdout)
    video = next(s for s in data['streams'] if s['codec_type'] == 'video')
    audio = next((s for s in data['streams'] if s['codec_type'] == 'audio'), None)
    return {
        'duration': float(data['format']['duration']),
        'width': int(video['width']),
        'height': int(video['height']),
        'fps': video.get('r_frame_rate'),
        'frames': int(video['nb_frames']) if video.get('nb_frames') else None,
        'audio': bool(audio),
    }


def policy(value):
    return {'mode': 'auto', 'value': None} if value == 'auto' else {'mode': 'locked', 'value': value}


def candidate_plan_path(project, candidate):
    specific = project / f'candidates/{candidate}.json'
    if specific.is_file():
        return specific
    if candidate == 'a' and (project / 'edit/shot-plan.json').is_file():
        return project / 'edit/shot-plan.json'
    return None


def fps_number(fps_value):
    if isinstance(fps_value, list) and len(fps_value) == 2:
        return float(fps_value[0]) / float(fps_value[1])
    return float(fps_value or 30)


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
    active_cloud = cloud.session()
    org_cfg = cloud.cached_org_config() if active_cloud else None
    org_brand_dir = None
    if not a.brand and not a.brand_dir and org_cfg and (org_cfg.get('brand') or {}).get('dir'):
        candidate_dir = Path(org_cfg['brand']['dir'])
        if candidate_dir.is_dir():
            org_brand_dir = candidate_dir
    pack = a.brand_dir or (brand_pack(a.brand, project) if a.brand else org_brand_dir)
    if pack and not pack.is_dir():
        raise ValueError(f'select brand {pack}: no such pack; see assets/brands/ or pass --brand-dir')
    nf_root = dependency('nanoframes')
    with tempfile.TemporaryDirectory(prefix='cleantake-init-') as tmp:
        staged = Path(tmp)
        look = prepare(staged, pack=pack, theme=a.theme, font_dir=a.font_dir)
        if pack:
            adopt(pack, project.parent / 'templates')
        for name in ('edit', 'page', 'scenes', 'candidates', 'storyboard/captures',
                     'assets/screens', 'assets/sfx', 'assets/music', 'media/narration',
                     'media/product', 'audio', 'out/previews', 'out/scenes', 'out/final', 'thumbnails'):
            (staged / name).mkdir(parents=True, exist_ok=True)
        starter = ROOT / 'assets/starter'
        shutil.copy2(starter / 'film.mjs', staged / 'film.mjs')
        shutil.copy2(starter / 'edit/shot-plan.json', staged / 'edit/shot-plan.json')
        shutil.copy2(starter / 'page/styles.css', staged / 'page/styles.css')
        shutil.copy2(nf_root / 'kits/motion.js', staged / 'page/motion.js')
        for item in (starter / 'scenes').iterdir():
            shutil.copy2(item, staged / 'scenes' / item.name)
        if a.mode == 'variants':
            for candidate in CANDIDATES:
                shutil.copy2(starter / 'edit/shot-plan.json', staged / f'candidates/{candidate}.json')
        (staged / '.gitignore').write_text(PROJECT_GITIGNORE, encoding='utf-8')
        save(staged / 'metadata/casting.json', casting)
        save(staged / 'metadata/attribution.json', {'music': None, 'approval': None})
        save(staged / 'project.json', {
            'schema_version': 2, 'engine': 'nanoframes', 'id': identity(), 'name': project.name,
            'repo_name': a.repo_name or about['name'], 'subject': about, 'video_type': a.video_type,
            'brief': a.brief, 'constraints': constraints, 'brand': {'name': look['name'], 'theme': a.theme},
            'casting_policy': casting, 'output_mode': a.mode, 'batches': [], 'selection': None,
            **({'cloud_org': active_cloud['org']} if active_cloud and active_cloud.get('org') else {}),
        })
        (staged / 'README.md').write_text(
            f'# {project.name}\n\n{a.brief}\n\n'
            '## Music approval and attribution\n\nNo music selected. Ask before adding a track.\n'
            'When approved, score from Nanoframes `music/manifest.json` after watching Rough 1 and '
            'record approval in `metadata/attribution.json`.\n\n'
            '## Review history\n\n`history/` keeps every sealed batch and every recorded decision, including '
            'rejected alternatives. Renders in `out/` are rebuilt from a sealed batch.\n',
            encoding='utf-8',
        )
        shutil.copytree(staged, project)
    print(project)


def validate_plan(candidate, concept):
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
        if not candidate_plan_path(project, candidate):
            raise ValueError(f'{candidate}: missing edit/shot-plan.json or candidates/{candidate}.json')
        validate_plan(candidate, concept)
    if mode == 'variants' and len({c['approach'] for c in concepts.values()}) != 4:
        raise ValueError('each candidate needs a different approach, not only a different colour or voice')


def source_files(project, roots=SOURCE_ROOTS):
    files = []
    for name in roots:
        base = project / name
        if base.is_symlink():
            raise ValueError(f'archive {name}: copy the real asset directory, not a symlink')
        paths = [base] if base.is_file() else sorted(base.rglob('*')) if base.exists() else []
        for path in paths:
            relative = path.relative_to(project)
            if any(p.startswith('.env') or p in ('node_modules', '.git', '.nanoframes', '.clean-video') for p in relative.parts):
                continue
            if path.is_symlink():
                raise ValueError(f'archive {relative}: symlinks are not portable; copy the real asset into the project')
            if path.is_file():
                files.append(path)
    return files


def validate_scene(project, parent, scene_id, candidates=CANDIDATES):
    _, record = batch(project, parent['batch_id'])
    parent_key = f'candidates/{parent["candidate_id"]}.json'
    if parent_key not in record['source_files']:
        parent_key = 'edit/shot-plan.json'
    baseline = json.loads(read_object(project, record, parent_key).decode('utf-8'))
    allowed_paths = {'metadata/concepts.json', 'edit/shot-plan.json'} | {f'candidates/{c}.json' for c in candidates}
    base_scene = next((s for s in baseline.get('scenes', []) if s.get('id') == scene_id), None)
    if not base_scene:
        raise ValueError(f'scene {scene_id}: not found in parent shot plan')
    for key in ('src', 'motion'):
        if base_scene.get(key):
            allowed_paths.add(os.path.normpath(base_scene[key]))
    for candidate in candidates:
        plan_path = candidate_plan_path(project, candidate)
        current_plan = load(plan_path)
        if len(current_plan.get('scenes', [])) != len(baseline.get('scenes', [])):
            raise ValueError(f'{candidate}: scene count changed; request a full-video revision instead of --scope scene')
        for b_scene, c_scene in zip(baseline['scenes'], current_plan['scenes']):
            if b_scene.get('id') != scene_id:
                if b_scene != c_scene:
                    raise ValueError(f'{candidate}: scene {b_scene.get("id")} changed during scene-only revision of {scene_id}')
            else:
                if b_scene.get('duration') != c_scene.get('duration') or b_scene.get('at') != c_scene.get('at'):
                    raise ValueError(f'{candidate}: retiming {scene_id} shifts the film; request a full-video revision')
                for key in ('src', 'motion'):
                    if c_scene.get(key):
                        allowed_paths.add(os.path.normpath(c_scene[key]))
    for path, expected in record['source_files'].items():
        if path in allowed_paths:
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
        readme = (project / 'README.md').read_text(encoding='utf-8').split(marker)[0]
        (project / 'README.md').write_text(
            readme + marker + '\n' +
            f'{track["title"]} by {track["creator"]}. {track["url"]}. {track["license"]}. '
            f'Changes: {track.get("changes", "None recorded")}\n',
            encoding='utf-8',
        )
    save(project / 'metadata/concepts.json', concepts)
    batch_id = identity()
    folder = project / 'history/batches' / batch_id
    folder.mkdir(parents=True)
    hashes = store_objects(project, source_files(project))
    lock_path = ROOT / 'package-lock.json'
    versions = {
        'nanoframes': load(dependency('nanoframes') / 'package.json')['version'],
        'node': subprocess.check_output(['node', '--version'], text=True).strip(),
        'ffmpeg': subprocess.check_output(['ffmpeg', '-version'], text=True).splitlines()[0],
        'dependency_lock_sha256': digest(lock_path) if lock_path.is_file() else None,
    }
    record = {
        'schema_version': 2, 'engine': 'nanoframes', 'id': batch_id, 'created_at': now(), 'request': a.request,
        'picture_check': {'baseline_batch': a.picture_unchanged_from} if a.picture_unchanged_from else None,
        'repo_name': current['repo_name'], 'video_type': current.get('video_type', 'product'),
        'scope': {'kind': a.scope, 'scene_id': a.scene_id}, 'parent': parent, 'output_mode': mode,
        'constraints': current['constraints'], 'brand': current['brand'],
        'casting_policy': current['casting_policy'], 'music': attribution,
        'candidates': concepts, 'source_files': hashes,
        'source_sha256': manifest_digest(hashes), 'tool_versions': versions,
    }
    save(folder / 'batch.json', record)
    current['batches'].append(batch_id)
    save(project / 'project.json', current)
    print(batch_id)


def stage_entry(staged, candidate):
    """Promote candidate shot plan into staged/edit/shot-plan.json when a per-candidate plan exists."""
    specific = staged / f'candidates/{candidate}.json'
    if specific.is_file():
        (staged / 'edit').mkdir(parents=True, exist_ok=True)
        shutil.copyfile(specific, staged / 'edit/shot-plan.json')
    if not (staged / 'film.mjs').is_file():
        shutil.copyfile(ROOT / 'assets/starter/film.mjs', staged / 'film.mjs')


def check_findings(check):
    return list(check.get('diagnostics') or [])


def report_findings(candidate, check, path):
    rows = check_findings(check)
    save(path, rows)
    if rows:
        print(f'{candidate}: {len(rows)} check diagnostic(s) (saved to {path}):')
        for row in rows:
            print(f"  [{row.get('code')}] {row.get('path')}: {row.get('message')}")


def preview(a):
    """Check a working candidate and write pose boards (+ optional sampled motion frames) without sealing."""
    project = a.project.resolve()
    plan_path = candidate_plan_path(project, a.candidate)
    if not plan_path:
        raise ValueError(f'preview {a.candidate}: missing edit/shot-plan.json or candidates/{a.candidate}.json')
    folder = project / 'out/preview'
    frames_dir = folder / a.candidate
    if frames_dir.exists():
        shutil.rmtree(frames_dir)
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='cleantake-preview-') as tmp:
        staged = Path(tmp)
        for path in source_files(project):
            target = staged / path.relative_to(project)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, target)
        stage_entry(staged, a.candidate)
        check_log = folder / f'{a.candidate}-check.json'
        run(nf('check', staged / 'film.mjs', '--json'), log=check_log)
        check = load(check_log)
        if not check.get('ok'):
            raise ValueError(f'{a.candidate}: Nanoframes check did not pass; inspect {check_log}')
        report_findings(a.candidate, check, folder / f'{a.candidate}-findings.json')
        boards_dir = frames_dir / 'boards'
        run(nf('boards', staged / 'film.mjs', '--out', boards_dir), log=folder / f'{a.candidate}-boards.log')
        if a.frames or a.at:
            selectors = a.frames
            if not selectors and a.at:
                plan = load(staged / 'edit/shot-plan.json')
                rate = fps_number(plan.get('fps', 30))
                selectors = ','.join(str(max(0, round(float(t.strip()) * rate))) for t in a.at.split(',') if t.strip())
            sample_dir = frames_dir / 'sample'
            run(nf('sample', staged / 'film.mjs', '--frames', selectors, '--out', sample_dir),
                log=folder / f'{a.candidate}-sample.log')
    print(f'{a.candidate}: frames in {frames_dir}; nothing was sealed')


def store_objects(project, files):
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


def check_picture(project, record, candidate, video, folder):
    """Compare a technical revision's rendered pictures with its baseline batch using nanoframes compare."""
    baseline_id = record['picture_check']['baseline_batch']
    baseline_receipts = project / 'history/batches' / baseline_id / 'renders.json'
    receipt = (load(baseline_receipts) if baseline_receipts.is_file() else {}).get(candidate)
    baseline = project / receipt['path'] if receipt else None
    if not baseline or not baseline.is_file() or digest(baseline) != receipt['sha256']:
        raise ValueError(f'{candidate}: baseline render from batch {baseline_id} is missing or changed; '
                         'render that batch again before checking this revision')
    out = project / 'out/reviews' / record['id'] / candidate / 'picture'
    out.mkdir(parents=True, exist_ok=True)
    log = folder / f'{candidate}-picture.log'
    run(nf('compare', baseline, video, '--out', out), log=log)
    report_path = Path(log.read_text(encoding='utf-8').strip().splitlines()[-1])
    report = load(report_path)
    frames = [item for scene in report.get('scenes', []) for item in scene.get('frames', [])]
    passed = all(item.get('match', False) for item in frames) and not report.get('added') and not report.get('removed')
    print(f"{candidate}: picture {'unchanged' if passed else 'CHANGED'} against batch {baseline_id} (report: {report_path})")
    return {'baseline_batch': baseline_id, 'passed': passed, 'report': str(report_path.relative_to(project))}


def render(a):
    project = a.project.resolve()
    folder, record = batch(project, a.batch)
    receipt_file = folder / 'renders.json'
    receipts = load(receipt_file) if receipt_file.exists() else {}
    for candidate in record['candidates']:
        if candidate in receipts:
            if receipts[candidate]['quality'] != a.quality:
                raise ValueError('resume with the original quality; do not replace already presented outputs')
            path = project / receipts[candidate]['path']
            if not path.is_file() or digest(path) != receipts[candidate]['sha256']:
                raise ValueError(f'{candidate}: retained render changed; restore it, do not silently replace a presented alternative')
            continue
        output = project / 'out' / ('scenes' if record['scope']['kind'] == 'scene' else 'previews') / a.batch / f'{candidate}.mp4'
        output.parent.mkdir(parents=True, exist_ok=True)
        if output.exists():
            raise ValueError(f'{output}: render from a prior interrupted attempt exists; inspect it and move it aside before retry')
        if a.cloud:
            cloud_res = cloud.dispatch_render_cloud(
                project, record, candidate, quality=a.quality,
                scale=0.5 if a.quality == 'draft' else 1, output_path=output,
            )
            info = media(output)
            plan_key = f'candidates/{candidate}.json' if f'candidates/{candidate}.json' in record['source_files'] else 'edit/shot-plan.json'
            plan = json.loads(read_object(project, record, plan_key).decode('utf-8'))
            receipts[candidate] = {
                'path': str(output.relative_to(project)), 'sha256': digest(output),
                'created_at': now(), 'quality': a.quality, 'fps': plan.get('fps', a.fps),
                'authored_size': plan.get('size', [info['width'], info['height']]), 'media': info,
                'cloud': {'job_id': cloud_res['job_id'], 'review_url': cloud_res.get('review_url')},
            }
            save(receipt_file, receipts)
            print(f'{candidate}: {output} ({info["duration"]:.2f}s, {info["width"]}x{info["height"]}) [cloud]')
            if cloud_res.get('review_url'):
                print(f'cloud_review: {cloud_res["review_url"]}')
            continue
        with tempfile.TemporaryDirectory(prefix='cleantake-render-') as tmp:
            staged = Path(tmp)
            unpack(project, record, staged)
            stage_entry(staged, candidate)
            check_log = folder / f'{candidate}-check.json'
            run(nf('check', staged / 'film.mjs', '--json'), log=check_log)
            check = load(check_log)
            if not check.get('ok'):
                raise ValueError(f'{candidate}: Nanoframes check did not pass; inspect {check_log}')
            report_findings(candidate, check, folder / f'{candidate}-findings.json')
            sheets = project / 'out/reviews' / a.batch / candidate
            boards_dir = sheets / 'boards'
            if boards_dir.exists():
                shutil.rmtree(boards_dir)
            run(nf('boards', staged / 'film.mjs', '--out', boards_dir), log=folder / f'{candidate}-boards.log')
            if a.quality == 'draft':
                command = nf('rough', staged / 'film.mjs', '--out', output)
            else:
                command = nf('render', staged / 'film.mjs', '--scale', '1', '--out', output)
            run(command, log=folder / f'{candidate}-render.log')
            info = media(output)
            plan = load(staged / 'edit/shot-plan.json')
            receipts[candidate] = {
                'path': str(output.relative_to(project)), 'sha256': digest(output),
                'created_at': now(), 'quality': a.quality, 'fps': plan.get('fps', a.fps),
                'authored_size': plan.get('size', [info['width'], info['height']]), 'media': info,
            }
            save(receipt_file, receipts)
            print(f'{candidate}: {output} ({info["duration"]:.2f}s, {info["width"]}x{info["height"]})')
            review_parent = sheets / 'review'
            review_parent.mkdir(parents=True, exist_ok=True)
            review_log = folder / f'{candidate}-review.log'
            run(nf('review', output, '--film', staged / 'film.mjs', '--out', review_parent), log=review_log)
            report_line = review_log.read_text(encoding='utf-8').strip().splitlines()[-1]
            receipts[candidate]['review_report'] = str(Path(report_line).relative_to(project))
            print(f'{candidate}: boards in {boards_dir}; review report in {report_line}')
            if record.get('picture_check'):
                receipts[candidate]['picture_check'] = check_picture(project, record, candidate, output, folder)
            save(receipt_file, receipts)
    finish_review(project, record, receipts)


def thumbnail_entry_file(project, candidate):
    root = project / 'thumbnails' / candidate
    for name in ('index.html', 'cover.html'):
        if (root / name).is_file():
            return f'thumbnails/{candidate}/{name}'
    raise ValueError(f'compose {root}/index.html after watching the rendered film; see references/thumbnails.md')


def thumbnail_sources(project, candidate):
    entry = thumbnail_entry_file(project, candidate)
    return entry, store_objects(project, source_files(project, roots=(f'thumbnails/{candidate}',)))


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
            p = project / playback['path']
            if not p.is_file() or digest(p) != playback['sha256']:
                raise ValueError(f'{candidate}: packaged video missing or changed; restore the presented output')
    return thumbnails


def capture_thumbnail(project, record, item, output, info, authored_size=None):
    files = {p: h for p, h in record['source_files'].items() if not p.startswith('thumbnails/')}
    files.update(item['source_files'])
    snapshot = dict(record, source_files=files, source_sha256=manifest_digest(files))
    with tempfile.TemporaryDirectory(prefix='cleantake-thumbnail-') as tmp:
        staged = Path(tmp)
        unpack(project, snapshot, staged)
        plan_size = authored_size
        if not plan_size and (staged / 'edit/shot-plan.json').is_file():
            plan_size = load(staged / 'edit/shot-plan.json').get('size')
        if not plan_size:
            plan_size = [info['width'], info['height']]
        film_entry = staged / 'thumbnail-entry.mjs'
        film_entry.write_text(
            f'export default {{ size: {json.dumps(plan_size)}, fps: 30, '
            f'scenes: [{{ id: "cover", src: {json.dumps(item["entry"])}, duration: 1 }}], audio: [] }};\n',
            encoding='utf-8',
        )
        capture(engine(), staged, film_entry, output, (info['width'], info['height']), plan_size, run)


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
    entry, files = thumbnail_sources(project, a.candidate)
    item = {
        'entry': entry, 'source_files': files,
        'source_sha256': manifest_digest(files), 'video_sha256': video['sha256'],
        'reason': a.reason, 'evidence_at': a.at, 'actor_kind': 'ai', 'created_at': now(),
    }
    capture_thumbnail(project, record, item, output, video['media'], video.get('authored_size'))
    playback = output.with_suffix('.mp4')
    package_first_frame(movie, output, playback, run)
    item.update(
        path=str(output.relative_to(project)), sha256=digest(output),
        playback={'path': str(playback.relative_to(project)), 'sha256': digest(playback), 'first_frame': 'thumbnail'},
    )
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
        panels.append(
            f'<section><h2>{candidate.upper()}: {html.escape(concept["title"])}</h2>'
            f'<p>{html.escape(concept["approach"])}</p>'
            f'<video controls preload="metadata" poster="{html.escape(poster, quote=True)}" '
            f'src="{html.escape(path, quote=True)}"></video>'
            f'<p><a href="data:video/mp4;base64,{base64.b64encode((project / playback["path"]).read_bytes()).decode()}" '
            f'download="{html.escape(delivery_name(record, candidate), quote=True)}.mp4" '
            'style="display:inline-block;padding:12px 20px;border-radius:8px;background:#222;color:#fff;text-decoration:none;font-weight:600">'
            'Download video</a></p></section>'
        )
    destination = project / f'out/reviews/{record["id"]}.html'
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(
        '<!doctype html><html lang="en"><meta charset="UTF-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title>'
        '<style>body{margin:24px;font:16px system-ui;background:#fff;color:#222}main{display:grid;'
        'grid-template-columns:repeat(' + ('1' if single else '2') + ',minmax(0,1fr));gap:32px}video{width:100%}h2{font-size:22px}'
        'p{line-height:1.5}@media(max-width:720px){main{grid-template-columns:1fr}}</style><h1>' + title + '</h1><p>' + actions +
        ' Record your response with video_project.py decide.</p>'
        '<main>' + ''.join(panels) + '</main></html>',
        encoding='utf-8',
    )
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
    decision = {
        'schema_version': 1, 'id': identity(), 'created_at': now(), 'stage': a.stage,
        'actor': {'kind': a.actor_kind, 'id': a.reviewer}, 'kind': a.kind,
        'context': a.context, 'presented': presented, 'batch_id': a.batch,
        'candidate_id': a.candidate, 'ranking': ranking, 'parts': parts,
        'reason': a.reason, 'request': record['request'] if record else current['brief'],
        'constraints': record['constraints'] if record else current['constraints'],
    }
    event_file = project / 'history/decisions' / f'{decision["id"]}.json'
    if not a.batch:
        hashes = store_objects(project, source_files(project))
        decision['source_snapshot'] = {'files': hashes, 'sha256': manifest_digest(hashes)}
    save(event_file, decision)
    if a.kind == 'select':
        current['selection'] = {'batch_id': a.batch, 'candidate_id': a.candidate, 'decision_id': decision['id']}
        save(project / 'project.json', current)
    print(decision['id'])


def resolution_scale(authored_size, resolution, explicit_scale):
    if explicit_scale is not None:
        return explicit_scale
    if not resolution:
        return 1
    targets = {'landscape-4k': 3840, 'portrait-4k': 2160, 'square-4k': 2160}
    target_w = targets[resolution]
    scale = round(target_w / authored_size[0], 4)
    if scale < 0.25 or scale > 4:
        raise ValueError(f'final: cannot scale {authored_size[0]}px canvas to {resolution} (scale {scale} outside 0.25..4)')
    return scale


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
    audit_parent = output.parent / 'audit'
    output.parent.mkdir(parents=True, exist_ok=True)
    audit_report = None
    cloud_meta = None
    if a.cloud:
        plan_key = f'candidates/{candidate}.json' if f'candidates/{candidate}.json' in record['source_files'] else 'edit/shot-plan.json'
        plan = json.loads(read_object(project, record, plan_key).decode('utf-8'))
        authored_size = plan.get('size', [1920, 1080])
        scale = resolution_scale(authored_size, a.resolution, a.scale)
        cloud_res = cloud.dispatch_render_cloud(
            project, record, candidate, quality='delivery', scale=scale, resolution=a.resolution, output_path=rendered,
        )
        cloud_meta = {'job_id': cloud_res['job_id'], 'review_url': cloud_res.get('review_url'), 'audit': cloud_res.get('audit')}
    else:
        with tempfile.TemporaryDirectory(prefix='cleantake-final-') as tmp:
            staged = Path(tmp)
            unpack(project, record, staged)
            stage_entry(staged, candidate)
            plan = load(staged / 'edit/shot-plan.json')
            authored_size = plan.get('size', [1920, 1080])
            scale = resolution_scale(authored_size, a.resolution, a.scale)
            command = nf('render', staged / 'film.mjs', '--scale', str(scale), '--out', rendered)
            run(command, log=output.with_suffix('.log'))
            audit_parent.mkdir(parents=True, exist_ok=True)
            audit_log = output.with_suffix('.audit.log')
            run(nf('audit', rendered, '--film', staged / 'film.mjs', '--out', audit_parent), log=audit_log)
            audit_report = str(Path(audit_log.read_text(encoding='utf-8').strip().splitlines()[-1]).relative_to(project))
    info = media(rendered)
    image = output.with_suffix('.jpg')
    capture_thumbnail(project, record, item, image, info, authored_size)
    package_first_frame(rendered, image, output, run)
    delivered_thumbnail = dict(
        item, path=str(image.relative_to(project)), sha256=digest(image),
        video_sha256=digest(output), created_at=now(),
        playback={'path': str(output.relative_to(project)), 'sha256': digest(output), 'first_frame': 'thumbnail'},
    )
    save(output.with_suffix('.json'), {
        'schema_version': 2, 'engine': 'nanoframes', 'id': delivery_id, 'selection': selected,
        'source_sha256': record['source_sha256'], 'sha256': digest(output), 'media': info,
        'scale': scale, 'audit_report': audit_report,
        **({'cloud': cloud_meta} if cloud_meta else {}),
        'thumbnail': delivered_thumbnail, 'first_frame': 'thumbnail',
        'render': {'path': str(rendered.relative_to(project)), 'sha256': digest(rendered)},
        'created_at': now(), 'tool_versions': record['tool_versions'],
    })
    print(output)
    print(image)
    if cloud_meta and cloud_meta.get('review_url'):
        print(f'cloud_review: {cloud_meta["review_url"]}')


def editor_unavailable(origin, *, needs_candidate_plan=False):
    """Return why the clean_video editor cannot be used (see CONTRACT.md), or None when compatible."""
    try:
        with urllib.request.urlopen(origin + '/api/editor/capabilities', timeout=5) as response:
            capabilities = json.load(response)
            version = capabilities.get('apiVersion')
            eng = capabilities.get('engine')
    except (urllib.error.URLError, TimeoutError, ValueError):
        return 'clean_video is not running (start it with `npm run dev` from the cleantake repository to edit there)'
    if version != 2 or eng != 'nanoframes':
        return f'clean_video speaks editor API version {version} ({eng}), and this CleanTake needs version 2 (nanoframes)'
    if needs_candidate_plan and not capabilities.get('candidatePlan'):
        return 'this editor cannot open a candidate-specific shot plan; update the editor to edit this film'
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
    plan_key = f'candidates/{a.candidate}.json' if f'candidates/{a.candidate}.json' in files else 'edit/shot-plan.json'
    sealed_plan = read_object(project, record, plan_key).decode('utf-8')
    live_plan_path = project / 'edit/shot-plan.json'
    live_bytes = live_plan_path.read_bytes() if live_plan_path.is_file() else b''
    live_plan = live_bytes.decode('utf-8')
    live_hash = hashlib.sha256(live_bytes).hexdigest()
    dependencies_match = all(
        (project / path).is_file() and digest(project / path) == expected
        for path, expected in files.items() if path != 'edit/shot-plan.json'
    )
    managed_plan = (
        live_hash == files.get('edit/shot-plan.json') or
        any(live_plan == read_object(project, record, f'candidates/{c}.json').decode('utf-8')
            for c in record['candidates'] if f'candidates/{c}.json' in files)
    )
    if dependencies_match and managed_plan:
        registration['candidatePlan'] = {'plan': sealed_plan, 'previousHash': live_hash}
    if rendered and 'candidatePlan' in registration:
        movie = project / rendered['path']
        if not movie.is_file() or digest(movie) != rendered['sha256']:
            raise ValueError('The completed render has changed; restore it before opening it in clean_video')
        thumbnails = verified_thumbnails(project, record, receipts, required=False)
        registration['renderFile'] = thumbnails.get(a.candidate, {}).get('playback', {}).get('path', rendered['path'])
    if 'candidatePlan' in registration:
        reason = editor_unavailable(origin, needs_candidate_plan=live_plan != sealed_plan)
    else:
        reason = 'the working sources have changed since this candidate was sealed'
    if reason is None:
        payload = json.dumps(registration).encode()
        request = urllib.request.Request(origin + '/api/editor/projects', data=payload,
                                         headers={'Content-Type': 'application/json'})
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
    """Measure a reference film using nanoframes study and teardown into metadata/reference/<name>.json."""
    project = a.project.resolve()
    video = a.video.resolve()
    if not video.is_file():
        raise ValueError(f'{video}: reference video not found')
    name = filename_slug(a.name or video.stem, 60) or 'reference'
    run(nf('study', video, '--dir', project, '--id', name), cwd=project)
    run(nf('teardown', 'shots', '--dir', project, '--id', name), cwd=project)
    run(nf('teardown', 'audio', '--dir', project, '--id', name), cwd=project)
    ref_dir = project / 'references' / name
    study_data = load(ref_dir / 'study.json') if (ref_dir / 'study.json').is_file() else {}
    shots_data = load(ref_dir / 'shots.json') if (ref_dir / 'shots.json').is_file() else {}
    audio_data = load(ref_dir / 'audio.json') if (ref_dir / 'audio.json').is_file() else {}
    record = {
        'schema_version': 2, 'name': name, 'source': str(video), 'sha256': digest(video),
        'created_at': now(), 'study': study_data, 'shots': shots_data, 'audio': audio_data,
        'note': a.note or '',
    }
    destination = project / 'metadata/reference' / f'{name}.json'
    save(destination, record)
    print(json.dumps({'reference': str(destination.relative_to(project)), 'study_dir': str(ref_dir.relative_to(project))}, ensure_ascii=False))


def figcraft_bin():
    """Return the installed pinned figcraft-cli executable if available, else None."""
    env_bin = os.environ.get('FIGCRAFT_CLI')
    if env_bin:
        return env_bin if Path(env_bin).is_file() else None
    cache_home = Path(os.environ.get('NANOFRAMES_FIGCRAFT_HOME') or (Path.home() / '.cache/nanoframes/figcraft'))
    cached = cache_home / '0.19.0' / 'figcraft-cli'
    if cached.is_file():
        return str(cached)
    return shutil.which('figcraft-cli')


def storyboard_cmd(a):
    """Run storyboard push|pull|kit (local or --cloud) or direct figcraft-cli info|export|convert|render|run."""
    rest = list(a.rest)
    if a.action == 'push' and '--cloud' in rest:
        rest = [arg for arg in rest if arg != '--cloud']
        if not rest:
            raise ValueError('storyboard push --cloud requires <STORYBOARD_DIR>')
        app_dir = rest[0]
        local_rest = list(rest)
        no_fc = '--no-figcraft' in local_rest
        local_rest = [arg for arg in local_rest if arg != '--no-figcraft']
        if not no_fc and '--figcraft' not in local_rest and figcraft_bin():
            local_rest.append('--figcraft')
        local_res = subprocess.run(nf('storyboard', 'push', *local_rest), env=dict(os.environ, DO_NOT_TRACK='1'))
        if local_res.returncode != 0:
            sys.exit(local_res.returncode)
        rec = cloud.push_storyboard_cloud(app_dir)
        print(f'cloud_storyboard: {rec["url"]}')
        return
    if a.action == 'pull' and rest:
        source = rest[0]
        is_cloud = source.startswith(('http://', 'https://')) or Path(source).name == 'cloud.json'
        if is_cloud:
            if '--out' not in rest:
                raise ValueError('storyboard pull requires --out <ASSETS_DIR>')
            out_idx = rest.index('--out')
            if out_idx + 1 >= len(rest):
                raise ValueError('storyboard pull --out requires a directory')
            exported = cloud.pull_storyboard_cloud(source, rest[out_idx + 1])
            print(f'Pulled {len(exported)} cloud screen(s) into {rest[out_idx + 1]}')
            return
    if a.action in ('push', 'pull', 'kit'):
        no_fc = '--no-figcraft' in rest
        rest = [arg for arg in rest if arg != '--no-figcraft']
        if a.action == 'push' and not no_fc and '--figcraft' not in rest and figcraft_bin():
            rest.append('--figcraft')
        cmd = nf('storyboard', a.action, *rest)
    else:
        fc = figcraft_bin()
        if not fc:
            raise ValueError(f'storyboard {a.action}: figcraft-cli 0.19.0 is not installed; run bash {ROOT}/scripts/setup.sh')
        cmd = [fc, a.action, *rest]
    result = subprocess.run(cmd, env=dict(os.environ, DO_NOT_TRACK='1'))
    if result.returncode != 0:
        sys.exit(result.returncode)


def narrate_cmd(a):
    """Synthesize narration via CleanTake Cloud voice proxy (when logged in) or local Nanoframes narrate."""
    use_cloud = a.cloud or (not a.local and bool(cloud.session()) and not os.environ.get('ELEVENLABS_API_KEY'))
    if use_cloud:
        text = Path(a.lines).read_text(encoding='utf-8').strip()
        if not text:
            raise ValueError(f'narrate {a.lines}: input text is empty')
        res = cloud.narrate_cloud(
            text, a.out, words_out=a.words, voice=a.voice, stability=a.stability, model=a.model,
        )
        print(res['out'])
        return
    cmd = nf('narrate', a.lines, '--out', a.out, '--stability', a.stability, '--model', a.model)
    if a.voice:
        cmd += ['--voice', a.voice]
    if a.words:
        cmd += ['--words', a.words]
    if a.engine:
        cmd += ['--engine', a.engine]
    result = subprocess.run(cmd, env=dict(os.environ, DO_NOT_TRACK='1'))
    if result.returncode != 0:
        sys.exit(result.returncode)


def cloud_cmd(a):
    """Manage CleanTake Cloud authentication and organization config sync."""
    if a.cloud_action == 'login':
        token = sys.stdin.read().strip() if a.token_stdin else a.token
        res = cloud.login(api_url=a.api_url, token=token, open_browser=a.open)
        print(json.dumps(res, indent=2, ensure_ascii=False))
    elif a.cloud_action == 'logout':
        cloud.clear_session()
        print('Logged out of CleanTake Cloud.')
    elif a.cloud_action == 'sync':
        res = cloud.sync_org_config()
        print(json.dumps(res, indent=2, ensure_ascii=False))
    elif a.cloud_action == 'status':
        active = cloud.session()
        if not active:
            print(json.dumps({'logged_in': False}, indent=2))
            return
        safe = {k: v for k, v in active.items() if k != 'token'}
        print(json.dumps({'logged_in': True, **safe, 'org_config': cloud.cached_org_config()}, indent=2, ensure_ascii=False))


def sfx_cmd(a):
    """Forward sfx list|search|get commands to the pinned Nanoframes CLI."""
    cmd = nf('sfx', a.action, *a.rest)
    result = subprocess.run(cmd, env=dict(os.environ, DO_NOT_TRACK='1'))
    if result.returncode != 0:
        sys.exit(result.returncode)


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
    p = subs.add_parser('preview', help='check and render pose boards (+ optional motion samples) without sealing')
    p.add_argument('project', type=Path)
    p.add_argument('--candidate', choices=CANDIDATES, default='a')
    p.add_argument('--at', help='comma-separated seconds to sample with motion')
    p.add_argument('--frames', help='comma-separated Nanoframes frame selectors (e.g. opening:0,message:30)')
    p.set_defaults(function=preview)
    p = subs.add_parser('render')
    p.add_argument('project', type=Path)
    p.add_argument('--batch', required=True)
    p.add_argument('--quality', choices=('draft', 'looks'), default='draft')
    p.add_argument('--fps', type=int, default=30)
    p.add_argument('--cloud', action='store_true', help='dispatch render to CleanTake Cloud')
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
    p.add_argument('--scale', type=float, help='explicit render pixel scale (e.g. 2 for 1080p -> 4K)')
    p.add_argument('--resolution', choices=('landscape-4k', 'portrait-4k', 'square-4k'))
    p.add_argument('--cloud', action='store_true', help='dispatch final 4K render to CleanTake Cloud')
    p.set_defaults(function=final)
    p = subs.add_parser('studio')
    p.add_argument('project', type=Path)
    p.add_argument('--batch', required=True)
    p.add_argument('--candidate', choices=CANDIDATES, required=True)
    p.add_argument('--no-open', dest='open', action='store_false', help='register without opening the browser')
    p.set_defaults(function=studio)
    p = subs.add_parser('reference', help='measure a reference film with nanoframes study/teardown')
    p.add_argument('project', type=Path)
    p.add_argument('video', type=Path)
    p.add_argument('--name', help='short name for the reference; defaults to the file name')
    p.add_argument('--note', help='what the user wants from this reference, in their words')
    p.set_defaults(function=reference)
    p = subs.add_parser('storyboard', help='run storyboard push|pull|kit or direct figcraft-cli info|export|convert|render|run')
    p.add_argument('action', choices=('push', 'pull', 'kit', 'info', 'export', 'convert', 'render', 'run'))
    p.add_argument('rest', nargs=argparse.REMAINDER)
    p.set_defaults(function=storyboard_cmd)
    p = subs.add_parser('sfx', help='run nanoframes sfx list|search|get')
    p.add_argument('action', choices=('list', 'search', 'get'))
    p.add_argument('rest', nargs=argparse.REMAINDER)
    p.set_defaults(function=sfx_cmd)
    p = subs.add_parser('narrate', help='synthesize narration via CleanTake Cloud voice proxy or local Nanoframes')
    p.add_argument('lines', type=Path)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--words', type=Path)
    p.add_argument('--voice')
    p.add_argument('--stability', choices=('creative', 'natural', 'robust'), default='natural')
    p.add_argument('--model', default='eleven_v3')
    p.add_argument('--engine', choices=('elevenlabs', 'kokoro', 'say'))
    mode_group = p.add_mutually_exclusive_group()
    mode_group.add_argument('--cloud', action='store_true', help='force CleanTake Cloud voice proxy')
    mode_group.add_argument('--local', action='store_true', help='force local Nanoframes narrate')
    p.set_defaults(function=narrate_cmd)
    p = subs.add_parser('cloud', help='authenticate and sync org settings with CleanTake Cloud')
    csubs = p.add_subparsers(dest='cloud_action', required=True)
    cp = csubs.add_parser('login')
    cp.add_argument('--api-url', help='CleanTake Cloud API base URL')
    cp.add_argument('--token', help='direct org/session bearer token for headless/CI login')
    cp.add_argument('--token-stdin', action='store_true', help='read bearer token from stdin')
    cp.add_argument('--no-open', dest='open', action='store_false')
    cp.set_defaults(function=cloud_cmd)
    for sub in ('logout', 'status', 'sync'):
        sp = csubs.add_parser(sub)
        sp.set_defaults(function=cloud_cmd)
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
