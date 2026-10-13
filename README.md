<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.png">
    <img src="assets/logo-light.png" alt="cleantake" width="360">
  </picture>
</p>

<p align="center">
  Clean, Notion-style videos about your project, made by Claude Code from the project itself.
</p>

<p align="center">
  <img src="assets/examples/light.gif" alt="A light-theme cleantake film" width="720">
</p>

## What it does

Open a project in Claude Code and run `/cleantake`. It reads the repo, asks four questions, and builds a
short film that shows someone why they'd want to use it.

| Question | Options |
|---|---|
| Theme | Light · Dark · Your product's colours |
| Type | Explainer · Launch teaser · Feature walkthrough · Social short (9:16) |
| Pace | Checkpoints (you approve each step) · Autopilot |
| Voice | None · ElevenLabs v4 · Kokoro (free, local) · Your own recording |

The look stays the same every time: Inter, lots of white space, hairlines, one accent colour and soft motion.
What changes from film to film is the idea.

## Examples

These are the starter composition, rendered by the real pipeline. Every film starts from this base.

<table>
  <tr>
    <td width="68%"><img src="assets/examples/dark.gif" alt="Dark theme, 16:9"></td>
    <td width="32%"><img src="assets/examples/vertical.gif" alt="Light theme, 9:16"></td>
  </tr>
  <tr>
    <td align="center"><sub>Dark · 16:9</sub></td>
    <td align="center"><sub>Light · 9:16 social short</sub></td>
  </tr>
</table>

Ways to start one:

```
/cleantake
/cleantake dark explainer
/cleantake light teaser autopilot no voice
/cleantake vertical short with elevenlabs, in Spanish
make a 60 second video that explains this project to a new teammate
```

Anything you say up front skips that question.

## How a film gets made

| Step | You see | You can change |
|---|---|---|
| 1. Brief and concepts | what the film says, and three different ideas for the picture | the key points, which idea |
| 2. Storyboard | the beats, the on-screen words, the script, voice samples | any line, the voice |
| 3. Stills | one frame per beat | layout, emphasis, pacing |
| 4. Draft | a 1080p video with sound | anything |
| 5. Final | a 4K60 video | |

In autopilot it goes straight to the draft, and still asks before the long 4K render.

Everything happens in `.cleantake/` inside your project. That folder is excluded locally, so it never shows up
in `git status`, and nothing is ever committed.

## No hype

Every on-screen word and every line of narration goes through a checker before anything is rendered:

```
$ python3 scripts/check_copy.py copy.json
FAIL  copy.json#0   hype 'introducing'   “Introducing Acme 🚀”
FAIL  copy.json#0   emoji                “Introducing Acme 🚀”
FAIL  copy.json#1   hype 'unlock'        “Unlock your workflow!”
FAIL  copy.json#1   exclamation mark     “Unlock your workflow!”
copy: FAIL — 4 fail, 0 warn
```

"Sync your notes in 2 seconds" passes. It covers English and Spanish.

## Install

The repo is private to the Remotely org, so you need access to `remotely-works/cleantake` and a signed-in
`gh` (or git credentials).

```bash
git clone https://github.com/remotely-works/cleantake.git ~/.claude/skills/cleantake
```

Needs `python3`, `git`, `ffmpeg` and `node` (`brew install ffmpeg node`). The first run sets up the rest in
`~/.cache/cleantake` (a few minutes, one time).

For ElevenLabs, set your own key in your shell. The skill never asks for it and never stores it.

```bash
export ELEVENLABS_API_KEY=...
```

## What's inside

| Path | What |
|---|---|
| `SKILL.md` | the flow: questions, brief, checkpoints, render |
| `references/style.md` | the house style: colours, type, layout, motion, words, sound |
| `references/video-types.md` | length, frame and story shape for each type |
| `references/voice.md` | the four voice options |
| `looks/` | light and dark looks |
| `templates/notion.html` | the starter composition |
| `scripts/` | setup, ElevenLabs narration, the copy checker |

## Credits

The engine is [onetake](https://github.com/feitangyuan/onetake) by Patrick: the protocol, motion library,
renderer, sound palette and the check that rejects slideshow-style cuts. cleantake fetches it at a pinned commit
and doesn't include its code. onetake is licensed PolyForm Noncommercial 1.0.0, so films made with it are for
noncommercial use.

cleantake's own files are MIT.
