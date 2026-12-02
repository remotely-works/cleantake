#!/usr/bin/env python3
"""Thin CleanTake Cloud provider client (stdlib only).

All operations are strict no-ops when logged out so open-source local CleanTake works 100% offline.
Credentials live in `${XDG_CONFIG_HOME:-~/.config}/cleantake/credentials.json` (mode 0600) and are
never printed or copied into film projects.
"""
import base64
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import stat
import time
import urllib.error
import urllib.request

DEFAULT_CLOUD_URL = 'https://api.cleantake.dev'


def config_dir():
    base = os.environ.get('XDG_CONFIG_HOME') or str(Path.home() / '.config')
    return Path(base) / 'cleantake'


def config_path():
    return config_dir() / 'config.json'


def credentials_path():
    return config_dir() / 'credentials.json'


def org_config_path():
    return config_dir() / 'org-config.json'


def _read_json(path, fallback=None):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except FileNotFoundError:
        return fallback


def _write_json(path, value, *, mode=None):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    staged = path.with_name(path.name + '.tmp')
    staged.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    if mode is not None:
        os.chmod(staged, mode)
    staged.replace(path)
    if mode is not None:
        os.chmod(path, mode)


def _sha256_bytes(data):
    return hashlib.sha256(data).hexdigest()


def _safe_rel(base, relative):
    rel = Path(relative)
    if rel.is_absolute() or '..' in rel.parts or any(p.startswith('.') for p in rel.parts):
        raise ValueError(f'unsafe relative path from cloud response: {relative}')
    target = (Path(base) / rel).resolve()
    root = Path(base).resolve()
    if root != target and root not in target.parents:
        raise ValueError(f'path escapes destination root: {relative}')
    return target


def session():
    """Return active cloud session dict `{api_url, token, org, user, expires_at}` or None if logged out."""
    env_token = os.environ.get('CLEANTAKE_TOKEN', '').strip()
    cfg = _read_json(config_path(), {}) or {}
    cloud = cfg.get('cloud') or {}
    api_url = (os.environ.get('CLEANTAKE_API_URL') or cloud.get('api_url') or '').rstrip('/')
    if env_token:
        return {
            'api_url': api_url or DEFAULT_CLOUD_URL,
            'token': env_token,
            'org': os.environ.get('CLEANTAKE_ORG') or cloud.get('org') or 'env',
            'user': cloud.get('user'),
            'source': 'env',
        }
    creds = _read_json(credentials_path())
    if not creds or not creds.get('token') or not api_url:
        return None
    expires_at = creds.get('expires_at')
    if expires_at:
        try:
            exp = datetime.fromisoformat(expires_at.replace('Z', '+00:00'))
            if exp <= datetime.now(timezone.utc):
                return None
        except ValueError:
            pass
    return {
        'api_url': api_url,
        'token': creds['token'],
        'org': cloud.get('org'),
        'user': cloud.get('user'),
        'expires_at': expires_at,
        'source': 'saved',
    }


def require_session():
    active = session()
    if not active:
        raise ValueError('not logged into CleanTake Cloud; run `video_project.py cloud login` or pass --local')
    return active


def api_request(api_url, endpoint, *, method='GET', payload=None, token=None, timeout=60):
    url = endpoint if endpoint.startswith(('http://', 'https://')) else api_url.rstrip('/') + endpoint
    headers = {'Accept': 'application/json', 'User-Agent': 'cleantake-cli/1'}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode('utf-8')
        headers['Content-Type'] = 'application/json'
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            ctype = resp.headers.get('Content-Type', '')
            if 'application/json' in ctype:
                return json.loads(raw.decode('utf-8'))
            return raw
    except urllib.error.HTTPError as exc:
        body = exc.read().decode('utf-8', errors='replace')[:400]
        try:
            detail = json.loads(body).get('error') or body
        except ValueError:
            detail = body
        raise ValueError(f'CleanTake Cloud {method} {endpoint} failed ({exc.code}): {detail}') from None
    except urllib.error.URLError as exc:
        raise ValueError(f'CleanTake Cloud unreachable at {url}: {exc.reason}') from None


def save_session(api_url, token, *, org=None, user=None, expires_at=None):
    cfg = _read_json(config_path(), {}) or {}
    cfg['cloud'] = {
        'api_url': api_url.rstrip('/'),
        'org': org,
        'user': user,
        'logged_in_at': datetime.now(timezone.utc).isoformat(),
    }
    _write_json(config_path(), cfg)
    _write_json(
        credentials_path(),
        {'token': token, 'expires_at': expires_at},
        mode=stat.S_IRUSR | stat.S_IWUSR,
    )


def clear_session():
    active = session()
    if active and active.get('source') == 'saved':
        try:
            api_request(active['api_url'], '/v1/auth/logout', method='POST', token=active['token'], timeout=10)
        except ValueError:
            pass
    if credentials_path().exists():
        credentials_path().unlink()
    if org_config_path().exists():
        org_config_path().unlink()
    cfg = _read_json(config_path(), {}) or {}
    if 'cloud' in cfg:
        del cfg['cloud']
        _write_json(config_path(), cfg)


def projects_root():
    if os.environ.get('CLEANTAKE_PROJECTS'):
        return Path(os.environ['CLEANTAKE_PROJECTS']).expanduser().resolve()
    saved = (_read_json(config_path(), {}) or {}).get('projects')
    if saved:
        return Path(saved).expanduser().resolve()
    return (Path.home() / 'Cleantake-projects').resolve()


def sync_org_config(active=None):
    """Fetch `/v1/org/config`, cache non-secret defaults, and download verified org brand kit files."""
    active = active or require_session()
    org_cfg = api_request(active['api_url'], '/v1/org/config', token=active['token'])
    if not isinstance(org_cfg, dict):
        raise ValueError('CleanTake Cloud /v1/org/config returned invalid JSON object')
    org_slug = org_cfg.get('org') or active.get('org') or 'org'
    brand = org_cfg.get('brand') or {}
    synced_brand_dir = None
    if brand.get('name') and isinstance(brand.get('files'), list):
        brand_root = projects_root() / '_org' / 'templates' / str(brand['name'])
        brand_root.mkdir(parents=True, exist_ok=True)
        for item in brand['files']:
            dest = _safe_rel(brand_root, item['path'])
            if item.get('content_base64') is not None:
                raw = base64.b64decode(item['content_base64'])
            elif item.get('url'):
                raw = api_request(active['api_url'], item['url'], token=active['token'])
                if not isinstance(raw, (bytes, bytearray)):
                    raw = json.dumps(raw).encode('utf-8')
            else:
                continue
            expected_sha = item.get('sha256')
            if expected_sha and _sha256_bytes(raw) != expected_sha:
                raise ValueError(f'brand asset {item["path"]} failed sha256 verification')
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(raw)
        synced_brand_dir = str(brand_root)

    cached = {
        'org': org_slug,
        'api_url': active['api_url'],
        'synced_at': datetime.now(timezone.utc).isoformat(),
        'defaults': org_cfg.get('defaults') or {},
        'voice': org_cfg.get('voice') or {},
        'cta': org_cfg.get('cta') or {},
        'brand': {'name': brand.get('name'), 'dir': synced_brand_dir} if brand.get('name') else None,
        'policy': org_cfg.get('policy') or {},
    }
    _write_json(org_config_path(), cached)

    cfg = _read_json(config_path(), {}) or {}
    if 'cloud' in cfg:
        cfg['cloud']['org'] = org_slug
        _write_json(config_path(), cfg)
    return cached


def cached_org_config():
    return _read_json(org_config_path())


def login(*, api_url=None, token=None, open_browser=True, poll_timeout=300):
    base = (api_url or os.environ.get('CLEANTAKE_API_URL') or DEFAULT_CLOUD_URL).rstrip('/')
    if token:
        save_session(base, token.strip())
        org_cfg = sync_org_config(session())
        return {'api_url': base, 'org': org_cfg['org'], 'brand': org_cfg.get('brand')}

    device = api_request(base, '/v1/auth/device', method='POST', payload={'client': 'cleantake-cli'})
    device_code = device['device_code']
    user_code = device['user_code']
    verify_url = device.get('verification_uri_complete') or device['verification_uri']
    interval = max(0.05, float(device.get('interval', 2)))
    print(f'Open {verify_url} and enter code: {user_code}')
    if open_browser:
        import webbrowser
        webbrowser.open(verify_url)

    deadline = time.monotonic() + poll_timeout
    while time.monotonic() < deadline:
        resp = api_request(base, '/v1/auth/token', method='POST', payload={'device_code': device_code})
        status = resp.get('status')
        if resp.get('access_token'):
            save_session(
                base,
                resp['access_token'],
                org=resp.get('org'),
                user=resp.get('user'),
                expires_at=resp.get('expires_at'),
            )
            org_cfg = sync_org_config(session())
            return {'api_url': base, 'org': org_cfg['org'], 'user': resp.get('user'), 'brand': org_cfg.get('brand')}
        if status == 'denied':
            raise ValueError('login denied by user')
        if status == 'expired':
            raise ValueError('login code expired; run cloud login again')
        time.sleep(interval)
    raise ValueError('login timed out waiting for browser approval')


def narrate_cloud(text, out_wav, *, words_out=None, voice=None, stability='natural', model='eleven_v3'):
    active = require_session()
    org_cfg = cached_org_config() or {}
    chosen_voice = voice or (org_cfg.get('voice') or {}).get('default') or 'sarah'
    resp = api_request(
        active['api_url'],
        '/v1/voice/narrate',
        method='POST',
        token=active['token'],
        payload={'text': text, 'voice': chosen_voice, 'stability': stability, 'model': model},
        timeout=180,
    )
    if not isinstance(resp, dict) or not resp.get('audio_base64'):
        raise ValueError('CleanTake Cloud /v1/voice/narrate did not return audio_base64')
    raw_wav = base64.b64decode(resp['audio_base64'])
    out_wav = Path(out_wav)
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    out_wav.write_bytes(raw_wav)
    if words_out and resp.get('words') is not None:
        _write_json(words_out, {'words': resp['words']})
    return {'out': str(out_wav), 'words': str(words_out) if words_out else None, 'voice': resp.get('voice', chosen_voice)}


def push_storyboard_cloud(storyboard_dir):
    active = require_session()
    root = Path(storyboard_dir).resolve()
    manifest_path = root / 'screens.json'
    if not manifest_path.is_file():
        raise ValueError(f'missing {manifest_path}')
    manifest = _read_json(manifest_path)
    captures = []
    for screen in manifest.get('screens') or []:
        sid = screen['id']
        cap_file = None
        for ext in ('.png', '.svg', '.jpg', '.jpeg', '.webp'):
            candidate = root / 'captures' / f'{sid}{ext}'
            if candidate.is_file():
                cap_file = candidate
                break
        if not cap_file:
            raise ValueError(f'missing capture for screen {sid} under {root / "captures"}')
        anchors_file = root / 'captures' / f'{sid}.anchors.json'
        anchors = _read_json(anchors_file) if anchors_file.is_file() else screen.get('anchors')
        captures.append({
            'id': sid,
            'filename': cap_file.name,
            'content_base64': base64.b64encode(cap_file.read_bytes()).decode('ascii'),
            'sha256': _sha256_bytes(cap_file.read_bytes()),
            **({'anchors': anchors} if anchors else {}),
        })
    resp = api_request(
        active['api_url'],
        '/v1/storyboards',
        method='POST',
        token=active['token'],
        payload={'manifest': manifest, 'captures': captures},
        timeout=180,
    )
    record = {
        'id': resp['id'],
        'url': resp['url'],
        'pull_url': resp.get('pull_url') or f"{active['api_url']}/v1/storyboards/{resp['id']}/pull",
        'pushed_at': datetime.now(timezone.utc).isoformat(),
    }
    _write_json(root / 'cloud.json', record)
    return record


def pull_storyboard_cloud(source, out_dir):
    active = require_session()
    source_str = str(source)
    if source_str.startswith(('http://', 'https://')):
        pull_url = source_str if source_str.rstrip('/').endswith('/pull') else source_str.rstrip('/') + '/pull'
    else:
        cloud_meta = _read_json(source_str)
        if not cloud_meta or not cloud_meta.get('pull_url'):
            raise ValueError(f'invalid cloud storyboard metadata: {source_str}')
        pull_url = cloud_meta['pull_url']
    resp = api_request(active['api_url'], pull_url, token=active['token'], timeout=180)
    out_root = Path(out_dir).resolve()
    out_root.mkdir(parents=True, exist_ok=True)
    selected = set(resp['selectedIds']) if isinstance(resp.get('selectedIds'), list) else None
    exported = []
    for item in resp.get('screens') or []:
        if selected is not None and item['id'] not in selected:
            continue
        dest = _safe_rel(out_root, item['file'])
        raw = base64.b64decode(item['content_base64'])
        if item.get('sha256') and _sha256_bytes(raw) != item['sha256']:
            raise ValueError(f'screen {item["id"]} failed sha256 verification')
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(raw)
        exported.append({
            'id': item['id'],
            'title': item.get('title', item['id']),
            'flow': item.get('flow', ''),
            'file': item['file'],
            **({'anchors': item['anchors']} if item.get('anchors') else {}),
        })
    _write_json(out_root / 'storyboard.json', {
        'engine': 'cleantake-cloud',
        'source': pull_url,
        'selectedIds': [s['id'] for s in exported],
        'screens': exported,
    })
    return exported


def dispatch_render_cloud(project, record, candidate, *, quality='draft', scale=1, resolution=None, output_path, poll_timeout=900):
    """Upload a sealed batch's content-addressed source files to Cloud render, poll, and download the verified MP4."""
    active = require_session()
    objects_dir = Path(project) / 'history/objects'
    files = {}
    for relative, sha in record['source_files'].items():
        obj = objects_dir / sha[:2] / sha
        if not obj.is_file():
            raise ValueError(f'missing sealed object for {relative}')
        files[relative] = {
            'sha256': sha,
            'content_base64': base64.b64encode(obj.read_bytes()).decode('ascii'),
        }
    job = api_request(
        active['api_url'],
        '/v1/renders',
        method='POST',
        token=active['token'],
        payload={
            'batch_id': record['id'],
            'source_sha256': record['source_sha256'],
            'candidate': candidate,
            'quality': quality,
            'scale': scale,
            'resolution': resolution,
            'files': files,
        },
        timeout=180,
    )
    job_id = job['id']
    status_url = job.get('status_url') or f"{active['api_url']}/v1/renders/{job_id}"
    interval = max(0.05, float(job.get('poll_interval', 2)))
    deadline = time.monotonic() + poll_timeout
    while time.monotonic() < deadline:
        state = api_request(active['api_url'], status_url, token=active['token'], timeout=60)
        if state.get('status') == 'completed':
            output_path = Path(output_path)
            output_path.parent.mkdir(parents=True, exist_ok=True)
            if state.get('video_base64'):
                raw = base64.b64decode(state['video_base64'])
            elif state.get('download_url'):
                raw = api_request(active['api_url'], state['download_url'], token=active['token'], timeout=300)
            else:
                raise ValueError('CleanTake Cloud render completed without video_base64 or download_url')
            if state.get('sha256') and _sha256_bytes(raw) != state['sha256']:
                raise ValueError('downloaded cloud render failed sha256 verification')
            output_path.write_bytes(raw)
            return {
                'job_id': job_id,
                'path': str(output_path),
                'sha256': _sha256_bytes(raw),
                'review_url': state.get('review_url'),
                'audit': state.get('audit'),
            }
        if state.get('status') == 'failed':
            raise ValueError(f"CleanTake Cloud render failed: {state.get('error') or 'unknown error'}")
        time.sleep(interval)
    raise ValueError(f'CleanTake Cloud render {job_id} timed out')
