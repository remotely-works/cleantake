# CleanTake

Make and revise product videos from your repository in Claude Code, Codex or Pi. CleanTake reads the product, plans shots and renders with [Nanoframes](https://github.com/jcllobet/nanoframes). A local film needs no CleanTake account, server or API key. Your coding assistant’s own terms and data settings still apply.

## Install

Install Git, Node.js 22.18 or newer, npm, Python 3, FFmpeg (including ffprobe), and Chrome for browser capture. Choose one client:

**Claude Code**

```sh
claude plugin marketplace add remotely-works/cleantake
claude plugin install cleantake@cleantake
```

**Codex**

```sh
codex plugin marketplace add remotely-works/cleantake
codex plugin add cleantake@cleantake
```

**Pi**

```sh
pi install git:github.com/remotely-works/cleantake
```

Restart your client. Open the product repository and try:

```text
/cleantake:cleantake Make a 30-second walkthrough of this change without narration. Keep the film local.
```

In Codex, start with `$cleantake`. In Pi, use `/skill:cleantake`. The first run downloads the [pinned Nanoframes revision](plugin/nanoframes.lock) and its browser tools. Keep editable sources and exports outside the product repository.

## Choose where to work

- **Local:** Use your own screenshots, brand files and assets. Inspect exports with the [local tools](plugin/skills/cleantake/tools.md).
- **Self-hosted:** Run the [MIT team server](server/README.md) for shared brand assets and optional narration with your own ElevenLabs account. No database or hosted subscription is required.
- **CleanTake Cloud:** The optional [hosted service](https://app.cleantake.dev) adds organization sign-in, shared projects, frame comments, version history and GitHub automation. Its implementation is separate. Read the [sharing guide](plugin/skills/cleantake/sharing.md) before uploading any project files.

Local rendering does not upload your film to CleanTake. Hosted features send the requested data to the selected service. The update checker reads `https://cleantake.dev/version.json` about once a day without sending project data. Set `CLEANTAKE_NO_UPDATE_CHECK=1` to disable it.

## Updating

See [client-specific update commands](plugin/skills/cleantake/update.md). If you installed from the previous repository history, use a fresh clone or reinstall from the Git source instead of merging unrelated histories. Keep any local edits separately.

## Development

```sh
npm ci
npm run build:plugins
npm run check:plugins
npm run test:standalone
npm run test:cloud
```

The standalone check makes a 24-frame film. The Cloud client check uses a local fixture, not a paid provider. The builds in `dist/claude`, `dist/codex` and `dist/pi` include a Nanoframes source archive, not `node_modules`. For a local Claude Code session use `claude --plugin-dir ./plugin`.

See the [skill](plugin/skills/cleantake/SKILL.md), [design system](docs/design-system.md) and [contributor instructions](AGENTS.md).

## License

The plugin and single-team server are [MIT licensed](LICENSE). Third-party software, fonts and product marks retain their own rights. The included Inter and Geist Mono fonts have their [own license files](plugin/skills/cleantake/assets/fonts). The CleanTake name and marks identify the product; the software license does not grant trademark rights.
