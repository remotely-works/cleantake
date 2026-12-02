---
name: cleantake-setup
description: "Set up, check, repair, or update CleanTake and its local editor for Claude Code, Codex, or Pi. Use for CleanTake installation or setup problems, not for making or editing videos."
license: MIT
---

# Set up CleanTake

Get the video skill **and the local editor** ready. Reuse what works; fix only what is missing.
Preserve existing films, settings, and uncommitted work. Update working installations only when asked.

## 1. Find or install CleanTake

Use the agent the user named, or the current agent. Inspect its native plugins/packages and reuse the
existing installation, source checkout, and films folder. If needed, clone
<https://github.com/remotely-works/cleantake> into a permanent folder outside the subject repository.
Read the source README's **Build the native packages** and target-agent sections for install/update
commands, not its setup-skill entry. Use the existing Git login; stop and report denied access.

## 2. Prepare the runtime

Locate the **installed** video skill's `SKILL.md`; its directory is `CORE`.
When bundled beside this setup skill, it is at `../cleantake/` relative to this file.
Run `bash "$CORE/scripts/setup.sh"` and use its reported paths. Do not duplicate its dependency checks.
Keep the reported films folder unless the user requests another with `--projects`.
Ask before installing missing system tools. If a command fails, fix the reported cause and retry;
do not claim readiness from an incomplete run.

## 3. Set up the editor

Follow `clean_video_editor/README.md` in the source checkout to install and start the editor.
Reuse a compatible running editor; if another service owns port 5292, report the conflict, not stop it.
Use `CLEAN_VIDEO_AGENT=claude` for Claude Code or `CLEAN_VIDEO_AGENT=codex` for Codex.
In Pi, use an existing signed-in Claude Code or Codex for Clippy; report if neither is available.
Do not install another agent or start a login flow without asking.

## 4. Verify and report

- Run `node "$NF" --help`, `"$PY" -c 'import numpy, soundfile'`, and (when `FIGCRAFT` is printed) `"$FIGCRAFT" --version` using the bootstrap's paths.
- Open <http://127.0.0.1:5292/projects> and run `node "$CORE/scripts/clean-video.mjs" capabilities`.
- Report the installed skill, films folder, editor URL and stop command, Clippy status, and any restart
  still needed. A working page does not prove that Clippy is signed in.

Stop after setup. Do not make a film, use paid media, publish files, or configure the separate GitHub App.
