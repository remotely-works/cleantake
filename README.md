# CleanTake

Make a branded video in Claude Code, Codex or Pi. CleanTake supplies the brand files, the Nanoframes exporter and helpers, three example films and optional ElevenLabs narration billed to the team. The agent chooses how to make the film.

## Install

In Claude Code with access to this private repository:

```text
/plugin marketplace add remotely-works/cleantake
/plugin install cleantake@cleantake
```

Restart Claude Code and enter:

```text
/cleantake:cleantake Make a 30-second walkthrough of this change.
```

FFmpeg and ffprobe are needed for the bundled exporter. Only the Cloud client needs Python 3. From a checkout you can load the plugin directly with `claude --plugin-dir ./plugin`. For a standalone native package, run `npm run build:plugins`. Codex users add `dist/codex` as a marketplace, install `cleantake@cleantake` and invoke `$cleantake:cleantake`. Pi users run `pi install /absolute/path/to/dist/pi` and invoke `/skill:cleantake`.

## Brand and narration

Start CleanTake in the product repo. The film uses the brand your team keeps in CleanTake Cloud for that repository: colors, fonts, sign-off, positioning, writing voice, copy rules, call to action and narrator. The Cloud service merges repository overrides over the organization brand. The featured product’s own site or app supplies what the team brand leaves out, such as marks and layout, and the whole look when there is no team brand. To choose another brand, name a bundled pack (Remotely, Hindsight or Notion) or give a brand folder in the brief. Ask for the voice in the same brief. On first use the agent opens device sign-in; the company ElevenLabs key stays on the server.

From the installed skill directory:

```sh
python3 scripts/cloud.py login
python3 scripts/cloud.py brand --repo remotely-works/cleantake --out /path/to/film/brand
python3 scripts/cloud.py narrate lines.txt voice.wav --words words.json
```

A self-hosted team can pass `login --api-url URL`. `CLEANTAKE_API_URL` and `CLEANTAKE_TOKEN` also work in CI. The client can read sessions saved by the previous version. Use `cloud.py logout` to revoke the saved session. Films and their editable source go in your configured films folder, usually `~/Cleantake-projects`.

## Project

- [Skill and exporter](plugin/skills/cleantake/) · [Nanoframes upstream](https://github.com/jcllobet/nanoframes) · [shared local and hosted PR exporter pin](nanoframes.lock) (`npm run check:nanoframes -- /path/to/nanoframes` verifies the copy)
- [Hosted cleantake](ee/cloud/README.md) · [Hosted PR videos](github-app/README.md)
- [Website](website/README.md) · [Film comparison](website/static/compare/index.html)
- [Previous editor and project CLI](https://github.com/remotely-works/cleantake/tree/87d984b3204cd0b146824ac9a568a58ed5c0c1ae). To edit a sealed project, use a separate checkout at that revision and its setup instructions. Installing the new skill does not migrate any films.

The plugin is MIT licensed. Bundled fonts and brand materials retain their own licences. Hosted Cloud code uses the [Enterprise Edition licence](ee/LICENSE).
