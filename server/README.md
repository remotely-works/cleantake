# Run your own CleanTake server

This Python 3.10+ standard-library server serves one organization. It has no database, user accounts, browser login, project storage, editor, billing or GitHub integration. It reads a brand file at startup. Narration is off unless you configure a provider.

## Start locally

From the repository root in a POSIX shell:

```sh
export CLEANTAKE_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
export CLEANTAKE_API_URL=http://127.0.0.1:8787
python3 server/server.py server/example/brand.json &
server_pid=$!
python3 plugin/skills/cleantake/scripts/cloud.py brand --org example-studio --repo example/product --out /tmp/cleantake-brand
```

The CLI prints the brand settings and writes `brand.css` to the output directory. Stop the server with `kill "$server_pid"`. To return to the hosted client, unset both variables. Do not run `cloud.py login` against this server: the team token is the credential.

## Customize the brand

Copy [example/](example/) outside this checkout. Change `org`, `brand.name`, the tokens and CTA. Use one lowercase organization slug. List each asset by filename in `brand.files`. Only listed files beside the JSON are served. Use CSS, JSON, SVG, PNG, JPG, WebP, WOFF2 or TTF files. The total limit is 8 MiB. Never put secrets in brand files. Only share assets your team can distribute.

Restart with `python3 server/server.py /path/to/brand.json --port 8787`. All repositories receive the same brand. `GET /v1/org/config` requires `Authorization: Bearer <team token>`. A mismatched `X-Cleantake-Org` returns 403.

## Optional narration

Set `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` **only on the server** and restart it. Use a voice you have permission to use. `POST /v1/voice/narrate` sends up to 2,500 characters per request to ElevenLabs. The provider may retain the text and charges the server operator. Anyone with the team token can use that allowance. Set a spending limit with your provider before enabling it.

```sh
python3 plugin/skills/cleantake/scripts/cloud.py narrate lines.txt voice.wav --words words.json
```

The server uses the configured voice, generates a 24 kHz mono WAV, and returns word times when the provider supplies alignment. It does not store the text or audio.

## Share with a trusted team

Bind only to loopback. For a remote server, use an SSH tunnel (`ssh -N -L 8787:127.0.0.1:8787 user@server`) or place an HTTPS reverse proxy in front with request limits, timeouts and rate limits. Do not expose the Python development server directly to the internet. Keep credentials and request bodies out of logs. Set `CLEANTAKE_API_URL` to the tunnel URL above or your HTTPS origin and inject the shared `CLEANTAKE_TOKEN` through a secret manager. Rotate it by restarting the server with a new token and updating every client. Unset both variables when switching providers.
