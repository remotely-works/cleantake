#!/usr/bin/env python3
"""Use team branding, narration and private film projects."""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request
import webbrowser
from zipfile import BadZipFile

sys.dont_write_bytecode = True
import projects
from blob_cache import BlobCache, cache_root, sha256, write_file

CONFIG = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "cleantake"
CREDENTIALS = CONFIG / "credentials.json"
DEFAULT_URL = "https://cleantake-cloud.vercel.app"
BRANDS = Path(__file__).resolve().parents[1] / "assets" / "brands"


class DirectRequest(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def read_config(path):
    return json.loads(path.read_text()) if path.is_file() else {}


def request(url, token=None, payload=None, *, org=None, upload=None, byte_range=None, manifest=False):
    target = urlsplit(url)
    if target.scheme != "https" and not (target.scheme == "http" and target.hostname in {"localhost", "127.0.0.1", "::1"}):
        raise ValueError("Cloud connections require HTTPS or a local test server")
    headers = {"User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0"}
    if manifest:
        headers['X-Cleantake-Assets'] = 'manifest'
    if byte_range is not None:
        start, end = byte_range
        headers['Range'] = f'bytes={start}-{end - 1}'
    if org:
        headers["X-Cleantake-Org"] = org
    if upload:
        headers["X-Cleantake-Upload"] = upload
    if token:
        headers["Authorization"] = "Bearer " + token
    data = None
    if isinstance(payload, bytes):
        data = payload
        headers["Content-Type"] = "application/octet-stream"
    elif payload is not None:
        data = json.dumps(payload).encode()
        headers["Content-Type"] = "application/json"
    with build_opener(DirectRequest()).open(Request(url, data=data, headers=headers), timeout=180) as response:
        if byte_range is not None and response.status == 206:
            if not response.headers.get('Content-Range', '').startswith(f'bytes {start}-{end - 1}/'):
                raise ValueError('Unexpected Cloud download range')
            return response.read(end - start + 1)
        return response.read()


def login(base, open_browser):
    device = json.loads(request(base + "/v1/auth/device", payload={"client": "cleantake"}))
    url = device.get("verification_uri_complete") or device["verification_uri"]
    print(f"Open {url} and approve code {device['user_code']}", flush=True)
    if open_browser:
        webbrowser.open(url)
    deadline = time.monotonic() + device.get("expires_in", 600)
    while time.monotonic() < deadline:
        reply = json.loads(request(base + "/v1/auth/token", payload={"device_code": device["device_code"]}))
        if reply.get("access_token"):
            write_file(CREDENTIALS, json.dumps({"api_url": base, "token": reply["access_token"],
                       "org": reply.get("org"), "expires_at": reply.get("expires_at")}).encode())
            print("Signed in to", reply.get("org") or "CleanTake")
            return
        if reply.get("status") != "pending":
            raise ValueError("Device login " + str(reply.get("status")))
        time.sleep(device.get("interval", 2))
    raise ValueError("Device login expired")


def current_repository():
    try:
        remote = subprocess.run(['git', 'remote', 'get-url', 'origin'], capture_output=True, text=True, timeout=5)
    except (OSError, subprocess.TimeoutExpired):
        return ''
    url = remote.stdout.strip()
    if url.startswith('git@github.com:'):
        path = url.split(':', 1)[1]
    else:
        try:
            parsed = urlsplit(url)
        except ValueError:
            return ''
        if parsed.scheme not in {'https', 'ssh'} or parsed.hostname != 'github.com':
            return ''
        path = parsed.path.lstrip('/')
    name = path.rstrip('/').removesuffix('.git')
    return name if re.fullmatch(r'[\w-]+/[\w.-]+', name, re.ASCII) else ''


def brand(base, token, repository, folder, org):
    if not token:
        if org:
            raise ValueError('Sign in with cloud.py login to load the requested workspace brand')
        if repository.startswith("remotely-works/"):
            pack = "cleantake" if repository == "remotely-works/cleantake" else "remotely"
            return {"name": pack, "directory": str(BRANDS / pack)}
        return {"name": None}
    endpoint = base + '/v1/org/config?' + urlencode({'repo': repository})
    config = json.loads(request(endpoint, token, org=org, manifest=cache_root().is_dir()))
    cache = BlobCache(base, config.get('org') or org or repository, 'brand')
    cached = {}
    for item in (config.get('brand') or {}).get('files', []):
        if 'content_base64' not in item and 'url' not in item:
            digest = item['sha256']
            cached[digest] = cache.get(digest)
            if cached[digest] is None:
                config = json.loads(request(endpoint, token, org=org or config.get('org')))
                break
    kit = config.get('brand') or {}
    assets = []
    for item in kit.pop("files", []):
        target = (folder / item["path"]).resolve()
        if folder not in target.parents:
            raise ValueError("Brand asset is outside the output directory")
        digest = item.get('sha256')
        content = cached.get(digest)
        if digest and 'url' in item and 'content_base64' not in item:
            content = cache.get(digest)
        if content is None:
            if 'content_base64' in item:
                content = base64.b64decode(item['content_base64'], validate=True)
            else:
                url = urljoin(base + '/', item['url'])
                same_origin = urlsplit(url)[:2] == urlsplit(base)[:2]
                content = request(url, token if same_origin else None)
            if digest and sha256(content) != digest:
                raise ValueError('Brand asset failed verification: ' + item['path'])
            if digest:
                cache.put(content)
        assets.append((target, content))
    cache.prune()
    for target, content in assets:
        write_file(target, content)
    return {**kit, "org": config.get("org"), "repo": config.get("repo"), "policy": config.get("policy"),
            "directory": str(folder) if assets else None, "defaults": config.get("defaults"),
            "voice": config.get("voice"), "cta": config.get("cta")}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    sign_in = commands.add_parser("login", help="sign in with your team account")
    sign_in.add_argument("--api-url")
    sign_in.add_argument("--no-open", action="store_true")
    commands.add_parser("logout")
    kit = commands.add_parser("brand", help="read the effective brand and save its assets")
    kit.add_argument("--repo", help="OWNER/REPO; defaults to the current GitHub origin")
    kit.add_argument("--org", help="require the signed-in workspace to match this slug")
    kit.add_argument("--out", type=Path, required=True)
    voice = commands.add_parser("narrate", help="write a WAV using the team voice account")
    voice.add_argument("text", type=Path)
    voice.add_argument("output", type=Path)
    voice.add_argument("--voice")
    voice.add_argument("--words", type=Path)
    projects.commands(commands)
    args = parser.parse_args()
    saved = read_config(CREDENTIALS)
    saved_base = saved.get("api_url") or (read_config(CONFIG / "config.json").get("cloud") or {}).get("api_url")
    base = (getattr(args, "api_url", None) or os.getenv("CLEANTAKE_API_URL") or saved_base or DEFAULT_URL).rstrip("/")
    token = os.getenv("CLEANTAKE_TOKEN") or (saved.get("token") if base == saved_base else None)
    if args.action == "login":
        login(base, not args.no_open)
    elif args.action == "logout":
        if saved.get("token") and saved_base:
            try:
                request(saved_base + "/v1/auth/logout", saved["token"], {})
            except HTTPError as error:
                if error.code != 401:
                    raise
        CREDENTIALS.unlink(missing_ok=True)
    elif args.action in {"save", "checkout"}:
        if not token:
            parser.error("Sign in with cloud.py login to access private projects")
        print(json.dumps(projects.project(args, base, token, request), indent=2))
    elif args.action == "brand":
        repo = current_repository() if args.repo is None else args.repo
        print(json.dumps(brand(base, token, repo, args.out.resolve(), args.org), indent=2))
    else:
        if not token:
            parser.error("Sign in with cloud.py login to use team narration")
        payload = {"text": args.text.read_text(encoding="utf-8")}
        if args.voice:
            payload["voice"] = args.voice
        result = json.loads(request(base + "/v1/voice/narrate", token, payload))
        audio = base64.b64decode(result["audio_base64"], validate=True)
        if audio[:4] != b"RIFF" or audio[8:12] != b"WAVE":
            raise ValueError("The voice provider returned an invalid WAV")
        write_file(args.output, audio)
        if args.words:
            write_file(args.words, json.dumps({"words": result["words"]}).encode())


if __name__ == "__main__":
    try:
        main()
    except HTTPError as error:
        if error.code == 409:
            sys.exit("A newer cut exists. Open the latest version before saving.")
        sys.exit(str(error))
    except (OSError, ValueError, KeyError, URLError, BadZipFile) as error:
        sys.exit(str(error))
