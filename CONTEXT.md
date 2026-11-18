# Cleantake

Cleantake makes evidence-based films about a subject and keeps the alternatives and decisions that shape them.

## Language

**CleanTake skill**: The shared video-making workflow, scripts, references, and assets distributed through native Claude Code and Codex plugins and a Pi package.

**CleanTake setup skill**: The shared installation and repair workflow that gets the requested agent and local editor ready without making a film.

**Subject**: The product a film explains.

**Candidate**: One complete playable alternative within a batch.

**Batch**: A frozen set of candidates for one request.

**Selection**: The recorded decision naming the parent of the next revision.

**Thumbnail**: A still composed from a completed candidate's strongest payoff, proof, or reveal to invite playback.
_Avoid_: Opening scene, first frame

**Thumbnail brand**: The visual reference that gives a thumbnail its type, palette, spacing, and recognisable cues independently of the film's overall treatment.

**Opening**: The first three seconds of a film, showing its title and a quick index of its actual content.

**Time-left bar**: A thin, number-free indicator of remaining video time pinned to the absolute bottom edge.

**Cleantake GitHub App**: The installable pull request integration, separate from the video-making plugin.

**Operator runner**: An optional Mac service that leases PR video jobs like the hosted renderer; it is not installed now.

**Hosted renderer**: The Cloudflare Container that renders queued PR video jobs and uploads them to private R2.

**PR video job**: A request for one draft film and thumbnail about a particular pull request head.

**Manual trigger**: A human writer's PR conversation comment mentioning `@cleantake` to request a film of the current head.

## Relationships

- The native Claude Code plugin, Codex plugin, and Pi package contain the same **CleanTake skill** and **CleanTake setup skill**; packaging does not define a separate video workflow.
- The **CleanTake setup skill** reuses the **CleanTake skill**'s runtime bootstrap and includes editor setup.
- The clean_video editor uses the **CleanTake skill**'s contract and project sources; the skill does not require the editor.
- The **Cleantake GitHub App** queues a **PR video job** when an eligible pull request opens.
- Each **Manual trigger** creates at most one **PR video job**, even if its webhook is delivered again.
- Each **PR video job** names one pull request head and one production profile.
- Each **Manual trigger** has one bot response that changes from working to a video link or failure.
- The **Operator runner** produces or reuses one **Candidate** in a **Batch** and one **Thumbnail** for a **PR video job**.
- The **Cleantake GitHub App** publishes a time-limited viewing link to the produced **Candidate** and **Thumbnail**.
- Each **Batch** contains one **Candidate** by default; four **Candidates** require an explicit variants request.
- Each rendered **Candidate** needs one **Thumbnail** before presentation and selection.
- A **Thumbnail** belongs to a specific rendered **Candidate** and has its own frozen sources.
- A **Thumbnail** is composed after the film and replaces the first encoded frame in its packaged video.
- First-frame packaging preserves the original render, frame count, duration, and audio timing.
- Final delivery includes the selected film and its matching **Thumbnail**.
- The **Opening** shares the **Thumbnail**'s title, visual assets, and brand direction.
- The **Opening** and **Time-left bar** use the film's authored timeline, not a post-render hold.
- The **Time-left bar** spans the full film and shrinks smoothly from full to empty without a visible readout.
- An explicit **Thumbnail brand** wins; automatic matching prefers Hindsight over the Remotely organization and otherwise uses generic.
- Notion is an explicit **Thumbnail brand** choice, not a generic fallback.
