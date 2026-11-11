# Call to action

Every film ends with one call to action: the single thing the viewer should do next, with the exact command
or URL to do it. It is the last beat of the film, so it gets the same care as the hook.

## Precedence

1. The user's explicit request.
2. A CTA set by the subject repository's own instructions (`AGENTS.md`, `CLAUDE.md`, or similar).
3. The default for the mode: **Try it**, below.

Record the choice in the brief and in each candidate's `cta`. An agent choice is tagged AI.

## Finding the target

The target is a real command or URL taken from the repository, never invented. Look in this order and cite
where you found it:

- the README's install, quick-start, or usage section;
- package manifests (`package.json` name and `bin`, `pyproject.toml`, `Cargo.toml`, plugin or marketplace
  manifests) and the registry they publish to;
- the homepage, docs, or deploy URL in the manifest, README, or repository settings;
- for a PR or change: the PR URL, the release, or the version that ships it.

If the subject is not published (no public URL, no registry package), say so in the brief and use the next
truthful action: run it locally with the real command, open the repository, or review the PR. Do not show
an install command that would fail.

## Kinds

| Kind | When | Example line |
|---|---|---|
| **Try it** | Default. New viewers, product explainers, launches | "Try it: `npx create-foo`" |
| **Update** | Existing users of a tool that shipped a change | "Update: `<the real update command>`" |
| **Review** | A PR or change shown to reviewers or a team | "Review PR #48" with its URL |
| **Open it** | A live site or internal tool the audience can reach | the URL on one line |
| **Read more** | A change that needs docs to adopt | the docs URL |
| **Reply** | An update that needs a decision or feedback | the question and where to answer |

One kind per film. Two asks halve both.

## Proposing it

- In `/cleantake`, ask a **Call to action** question in the same round as length and visual approach. Offer
  two or three kinds that fit the subject and audience, each with its real command or URL in the option text.
  Put the best fit first and mark it recommended. The tool's free-text row covers anything else.
- In `default-auto`, do not ask. Use **Try it** with the real way to try the product: the URL to open, the
  package to install, or the command to run, whichever the README leads with. For a change video, use the way
  to get that change (update, install the version, or open the PR) when one exists.
- On revision, keep the recorded CTA unless the user asks to change it.

## On screen

- The CTA is the end card: the subject's name, one line saying what to do, and the command or URL in a
  monospace line large enough to read at phone width.
- Hold it at least 2 s, still. The engine's motion reference treats the film's last line the same way.
- Narration says the action once in plain words; it does not read out a long URL or command character by
  character.
- The command or URL is copied exactly. Pass it to `check_copy.py` with `--allow` when it trips a tone rule.
- The end card belongs to the concept. It can reuse the thumbnail's title and visuals; it is not a logo bumper.

## Record

Each candidate in `metadata/concepts.json` carries:

```json
"cta": {
  "kind": "try",
  "line": "Try it in any repository",
  "target": "/plugin install cleantake --marketplace remotely-works/cleantake",
  "evidence": "README.md § Install"
}
```

`seal` rejects a candidate without `cta.kind`, `cta.line`, and `cta.evidence`. `target` may be empty only when
the brief explains why nothing can be installed or opened.
