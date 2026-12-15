# CleanTake

Ask the CleanTake plugin for a video in Claude Code. It inspects the product, applies your team’s brand and renders a first cut with Nanoframes. Keep editing in Claude or open the CleanTake editor for team feedback. No web setup is required for a local film. Connected repositories can also generate a film automatically when a PR opens.

## Install

In Claude Code with access to this private repository:

```text
/plugin marketplace add remotely-works/cleantake
/plugin install cleantake@cleantake
```

Restart Claude Code, open the product repository and enter:

```text
/cleantake:cleantake Make a 30-second walkthrough of this change.
```

The exporter needs FFmpeg and ffprobe. Use Node.js 22+ for browser capture and update checks, and Python 3 for Cloud and film analysis. For Codex, run `codex plugin marketplace add remotely-works/cleantake` then `codex plugin add cleantake@cleantake`. For Pi, run `pi install git:github.com/remotely-works/cleantake`. Both require private repository access.

## Updates

| Client | Make a film | Request an update | Activate |
| --- | --- | --- | --- |
| Claude Code | `/cleantake:cleantake` | `/cleantake:cleantake update` | Restart Claude Code |
| Codex | `$cleantake:cleantake` | `$cleantake:cleantake update` | Start a new session |
| Pi | `/skill:cleantake` | `/cleantake-update` | Reloads Pi |

Claude Code and Codex handle the exact `update` request through the skill with normal permission prompts. Pi runs its own package command. In Codex, review the CleanTake startup hook in `/hooks` before enabling it.

Starting with 0.14.0, startup checks [the latest published version](https://cleantake.dev/version.json) in the background about once a day. The request sends no project, account or installed version. A later startup can show a cached notice with a [changelog](https://cleantake.dev/changelog) link. CleanTake never installs updates on startup. Set `CLEANTAKE_NO_UPDATE_CHECK=1` to opt out. Agents can read [all release notes](https://cleantake.dev/changelog.json); a null date means upcoming.

Older installs need one manual update first. For Git marketplaces, run `claude plugin marketplace update cleantake && claude plugin update cleantake@cleantake` or `codex plugin marketplace upgrade cleantake && codex plugin add cleantake@cleantake`. For Pi Git packages, run `pi update git:github.com/remotely-works/cleantake`.

For development, use `claude --plugin-dir ./plugin` or run `npm run build:plugins` and install a standalone package from `dist/claude`, `dist/codex` or `dist/pi`. Local paths do not fetch new code. Update the original checkout and rebuild any exports first. Refresh Claude as above, reinstall with `codex plugin add cleantake@cleantake` for a directory marketplace, or use Pi’s `/reload`. A copied Pi snapshot must be replaced or switched to the Git package first.

### Nanoframes setup

CleanTake uses the complete Nanoframes Git tree at [one pinned commit](plugin/nanoframes.lock). Upstream has no root npm manifest. `npm ci` in this repository installs it, or run `node plugin/nanoframes.mjs` to install just Nanoframes and print its path. To upgrade, change only that commit and rebuild the packages and renderer image.

For a marketplace install, run `node "$SKILL/../../nanoframes.mjs"` once with `SKILL` set to the installed skill directory. The skill also runs setup on first use. Use Node 22.18+, npm, tar and Git. Standalone builds include the full source archive instead of fetching it from GitHub. Both paths install browser tools from the upstream npm lockfile. Local renders and catalog searches then work offline from `${XDG_CACHE_HOME:-$HOME/.cache}/cleantake/nanoframes/<commit>`. Browser renders require Chrome. Encoding and inspection require FFmpeg and ffprobe.

## Start with a brief

Describe the result you want the viewer to see. You do not need a project, a script or footage. For example: “Show a teammate how to pin feedback to the exact frame. Keep it under 15 seconds.” The agent checks the export and gives you a playable video before asking for feedback.

The [skill](plugin/skills/cleantake/SKILL.md) leaves the creative process to the agent. Its [optional tools](plugin/skills/cleantake/tools.md) can inspect a frame or interval, compare cuts, measure motion and sound, or estimate narration cost locally. There is no required layout, shot list or quality score.

## After the first cut

- **Stay in Claude Code.** Say “Shorten the intro and hold the final frame for another second.” Claude revises the same local film. Nothing needs to be uploaded.
- **Open the editor.** Say “Open this in the CleanTake editor.” Confirm the workspace and which files to share. Claude returns a private link. Pin notes to frames, compare versions or restore an earlier cut. Use **Copy edit command for Claude** to bring the exact cut and its feedback into a new Claude Code session, even on another machine.

The workspace lists shared videos. **Explore** also lets you copy a reference moment into a Claude Code request. Codex and Pi can still use the same skill and sources.

## Brand and narration

Start CleanTake in the product repo. The film uses the brand your team keeps in CleanTake Cloud for that repository: colors, fonts, sign-off, positioning, writing voice, copy rules, call to action and narrator. The Cloud service merges repository overrides over the organization brand. The featured product’s own site or app supplies what the team brand leaves out, such as marks and layout, and the whole look when there is no team brand. To choose another brand, name a bundled pack (Remotely, Hindsight or Notion) or give a brand folder in the brief. Ask for the voice in the same brief. A local first cut needs no sign-in. Team services use device sign-in; the company ElevenLabs key stays on the server.

From the product repository, with `SKILL` set to the absolute path of the installed skill:

```sh
python3 "$SKILL/scripts/cloud.py" login
python3 "$SKILL/scripts/cloud.py" brand --out /path/to/film/brand
python3 "$SKILL/scripts/cloud.py" narrate lines.txt voice.wav --words words.json
```

`brand` reads the owner and repository name from the current GitHub `origin`. It sends only that name as the repository selector, not the remote URL. Use `--repo OWNER/REPO` to override it or `--org WORKSPACE` to require a specific signed-in workspace. Without a recognized origin the signed-in client requests the organization defaults.

A self-hosted team can pass `login --api-url URL`. `CLEANTAKE_API_URL` and `CLEANTAKE_TOKEN` also work in CI. The client can read sessions saved by the previous version. Use `cloud.py logout` to revoke the saved session. Films and their editable source go in your configured films folder, usually `~/Cleantake-projects`.

## Hand a film to a teammate

When you want team feedback, ask the agent to save the approved sources and export privately. No new editor, timeline or project format is required. From the skill directory, a creator can also save a version directly:

```sh
python3 scripts/cloud.py save ./film ./film/out.mp4 --org my-team --title 'First cut' \
  --command 'From the film directory, run python3 render.py with FFmpeg on PATH' \
  --file render.py --file voice.wav --file logo.svg
```

List every approved source and dependency relative to the film directory. Never include secrets. The MP4, total source files and source ZIP each have a 120 MiB limit. Save returns a private review URL and a cut ID. Reviewers can leave notes and pin points on frames. Creators can compare cuts, restore an older cut as a new version, or copy an edit request for their agent.

For a manual checkout on another machine, sign in and run `python3 scripts/cloud.py checkout CUT_ID NEW_FOLDER --org my-team` with the ID from **Copy edit command for Claude**. The command checks the ZIP, restores the files and prints the rebuild instructions and open feedback. Inspect files and commands before running them. Verify the export, then [save the revision](plugin/skills/cleantake/sharing.md#edit-a-shared-cut) with `--parent CUT_ID` and the full approved file list. Omit `--title` and `--command` to keep the parent’s values. The review URL follows the latest version. A PR film or a standalone MP4 without saved sources is reviewable, not an editable checkout.

Nanoframes always renders local paths. For a shared film, use the checkout folder and save explicitly. CleanTake checks access and version metadata online each time. It reuses verified sources and brand assets in `${XDG_CACHE_HOME:-~/.cache}/cleantake/blobs-v1` (2 GiB, least recently used first). Set `CLEANTAKE_CACHE_DIR` to an absolute path to change the cache location. Deleting its `blobs-v1` directory does not affect checkouts or saved cuts. The cache contains private data; clear it before handing over a machine.

For references, set `NF=$(node "$SKILL/../../nanoframes.mjs")` and run `node "$NF/launch.mjs" study linear diffs`. Use `node "$NF/launch.mjs" recipe product-demo/linear-31e1ee33` for timing, source and verified download instructions. Use the technique, not the footage.

## Project

- [Skill](plugin/skills/cleantake/) · [Nanoframes upstream](https://github.com/jcllobet/nanoframes) · [shared local and hosted PR exporter pin](plugin/nanoframes.lock) (`npm run check:nanoframes -- /path/to/nanoframes` verifies the installation)
- [Hosted cleantake](ee/cloud/README.md) · [Hosted PR videos](github-app/README.md)
- [Website](website/README.md) · [Film comparison](website/static/compare/index.html)
- [Previous editor and project CLI](https://github.com/remotely-works/cleantake/tree/87d984b3204cd0b146824ac9a568a58ed5c0c1ae). To edit a sealed project, use a separate checkout at that revision and its setup instructions. Installing the new skill does not migrate any films.

The plugin is MIT licensed. Bundled fonts and brand materials retain their own licences. Hosted Cloud code uses the [Enterprise Edition licence](ee/LICENSE).
