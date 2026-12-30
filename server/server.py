"""Serve one team's brand and optional narration on the loopback interface."""

import argparse
import base64
import hashlib
import hmac
import http.client
import io
import json
import os
import re
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


def load_config(path):
    doc = json.loads(path.read_text(encoding="utf-8"))
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}", doc["org"]):
        raise ValueError("Set org to a lower-case organization slug")
    brand = doc["brand"]
    files = []
    total = 0
    for name in brand.get("files", []):
        if not re.fullmatch(r"[A-Za-z0-9_-]+\.(?:css|json|svg|png|jpg|webp|woff2|ttf)", name):
            raise ValueError("Use plain filenames in the brand files list")
        asset = path.parent / name
        if asset.is_symlink() or asset.resolve() == path.resolve() or not asset.is_file():
            raise ValueError(f"Invalid brand asset: {name}")
        total += asset.stat().st_size
        if total > 8 * 1024 * 1024:
            raise ValueError("Keep brand assets under 8 MiB total")
        data = asset.read_bytes()
        files.append({"path": name, "sha256": hashlib.sha256(data).hexdigest(),
                      "content_base64": base64.b64encode(data).decode()})
    return {"org": doc["org"], "brand": {"name": brand["name"], "tokens": brand.get("tokens", {}), "files": files},
            "cta": doc.get("cta"), "defaults": doc.get("defaults"), "policy": doc.get("policy")}


def narrate(text, voice, key):
    connection = http.client.HTTPSConnection("api.elevenlabs.io", timeout=90)
    try:
        connection.request("POST", f"/v1/text-to-speech/{voice}/with-timestamps?output_format=pcm_24000",
                           json.dumps({"text": text, "model_id": "eleven_multilingual_v2"}),
                           {"xi-api-key": key, "Content-Type": "application/json"})
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError("Narration failed")
        result = json.loads(response.read(32 * 1024 * 1024))
    finally:
        connection.close()
    pcm = base64.b64decode(result["audio_base64"], validate=True)
    if not pcm or len(pcm) % 2:
        raise ValueError("Invalid narration audio")
    audio = io.BytesIO()
    with wave.open(audio, "wb") as wav:
        wav.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        wav.writeframes(pcm)
    timing = result.get("normalized_alignment") or result.get("alignment")
    words = []
    if timing:
        for match in re.finditer(r"\S+", "".join(timing["characters"])):
            words.append({"word": match.group(), "start": timing["character_start_times_seconds"][match.start()],
                          "end": timing["character_end_times_seconds"][match.end() - 1]})
    return {"audio_base64": base64.b64encode(audio.getvalue()).decode(), "words": words}


class Handler(BaseHTTPRequestHandler):
    timeout = 15

    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def authorized(self):
        supplied = self.headers.get("Authorization", "").encode()
        if not hmac.compare_digest(supplied, self.server.authorization):
            self.reply(401, {"error": "Team token required"})
            return False
        org = self.server.config["org"]
        if self.headers.get("X-Cleantake-Org", org) != org:
            self.reply(403, {"error": "Wrong organization"})
            return False
        return True

    def do_GET(self):
        if not self.authorized():
            return
        if urlsplit(self.path).path != "/v1/org/config":
            return self.reply(404, {"error": "Not found"})
        self.reply(200, self.server.config)

    def do_POST(self):
        if not self.authorized():
            return
        if self.path != "/v1/voice/narrate":
            return self.reply(404, {"error": "Not found"})
        if not self.server.voice:
            return self.reply(503, {"error": "Narration is disabled"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 32768 or self.headers.get_content_type() != "application/json":
                raise ValueError
            data = json.loads(self.rfile.read(length))
            text = data["text"]
            if not isinstance(text, str) or not text.strip() or len(text) > 2500 or data.get("voice", self.server.voice) != self.server.voice:
                raise ValueError
        except (ValueError, KeyError, TypeError, RecursionError):
            return self.reply(400, {"error": "Send up to 2500 characters using the configured voice"})
        try:
            result = narrate(text, self.server.voice, self.server.key)
        except (OSError, http.client.HTTPException, ValueError, KeyError, IndexError, TypeError):
            return self.reply(502, {"error": "Narration provider failed"})
        self.reply(200, result)

    def log_request(self, code="-", size="-"):
        self.log_message("%s %s", self.command, code)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()
    token = os.getenv("CLEANTAKE_TOKEN", "")
    if not re.fullmatch(r"[!-~]{32,}", token):
        parser.error("Set CLEANTAKE_TOKEN to at least 32 random printable characters without spaces")
    voice = os.getenv("ELEVENLABS_VOICE_ID")
    key = os.getenv("ELEVENLABS_API_KEY")
    if bool(voice) != bool(key) or (voice and not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", voice)):
        parser.error("Set both ELEVENLABS_VOICE_ID and ELEVENLABS_API_KEY or neither")
    config = load_config(args.config)
    if voice:
        config["voice"] = {"default": voice}
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.authorization = f"Bearer {token}".encode()
        server.config = config
        server.key = key
        server.voice = voice
        print(f"CleanTake listening on http://127.0.0.1:{server.server_port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
