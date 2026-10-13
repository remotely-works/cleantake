# cleantake

A Claude Code skill that makes a clean, Notion-style video about the project you're in, the kind you can show
someone to convince them to use it.

It asks four questions, reads your project, and builds the film from the real product:

1. **Light, dark, or your product's colours**
2. **Type**: explainer · launch teaser · feature walkthrough · social short (9:16)
3. **Pace**: checkpoints (you approve each step) or autopilot
4. **Voice**: none · ElevenLabs v4 · Kokoro (free, local) · your own recording

The style stays the same every time: Inter, lots of white space, hairlines, one accent colour, soft motion, no
hype words. A copy checker fails "Introducing…", "unlock", "next level", exclamation marks and emoji before
anything gets rendered.

It never commits. Everything lives in `.cleantake/` inside your project, and that folder is excluded locally so
it doesn't show up in `git status`.

## Install

The repo is private to the Remotely org, so you need access to `remotely-works/cleantake` and a signed-in
`gh` (or git credentials) first.

```bash
git clone https://github.com/remotely-works/cleantake.git ~/.claude/skills/cleantake
```

Then, inside any project in Claude Code:

```
/cleantake
```

or just say *"make a video for this project"*. You can answer the questions up front:
`/cleantake dark explainer autopilot elevenlabs in Spanish`.

The first run fetches the engine and installs its Python packages and Chromium into `~/.cache/cleantake`
(a few minutes, one time).

**Requires** `python3`, `git`, `ffmpeg` and `node` (`brew install ffmpeg node`).
**ElevenLabs** needs your own key in your shell: `export ELEVENLABS_API_KEY=…`. The skill never asks for it and
never stores it.

## How it works

| step | you see | you can change |
|---|---|---|
| Brief + 3 concepts | what the film says, three different ideas for the picture | the key points, the concept |
| Storyboard | the beats, the on-screen words, the narration, voice auditions | anything in the script, the voice |
| Stills | one frame per beat | layout, emphasis, pacing |
| Draft | a 1080p video with sound | notes on anything |
| Final | a 4K60 video | — |

In autopilot it goes straight to the draft and still asks before the long 4K render.

## Credits

The engine is [onetake](https://github.com/feitangyuan/onetake) by Patrick: the protocol, motion library,
renderer, sound palette and the oracle that rejects slideshow-style cuts. cleantake fetches it at a pinned commit
and doesn't include any of its code. onetake is licensed under PolyForm Noncommercial 1.0.0, so videos made with
it are for noncommercial use.

cleantake's own files (the skill, style, looks, scripts) are MIT.
