<script lang="ts">
  const questions = [
    {
      q: 'What is CleanTake?',
      a: 'CleanTake turns a software project into a launch video, product walkthrough, or changelog without requiring someone to record their screen.',
      open: true
    },
    {
      q: 'Who is it for?',
      a: 'Software teams that ship often, particularly PMs and product engineers responsible for explaining new features. CleanTake currently runs through Claude Code, Codex, or Pi.',
      open: false
    },
    {
      q: 'Does CleanTake upload the project?',
      a: 'The skill works with local files. Managed narration sends the script to CleanTake Cloud and ElevenLabs. The GitHub App reads pull requests in repositories where it is enabled.',
      open: false
    },
    {
      q: 'What does it cost?',
      a: 'The local plugin is MIT licensed. Your coding agent and any team narration are billed through their respective accounts.',
      open: false
    },
    {
      q: 'Do I have to use narration?',
      a: 'You can request a silent film, provide a recording, or use your team’s ElevenLabs voice.',
      open: false
    },
    {
      q: 'Is music added automatically?',
      a: 'Tell the agent if you want a particular track, a score, or a silent film.',
      open: false
    },
    {
      q: 'Can CleanTake make a video for every pull request automatically?',
      a: 'The CleanTake GitHub App can make videos for enabled repositories. A maintainer can also request one in a PR.',
      open: false
    },
    {
      q: 'What does CleanTake produce?',
      a: 'A playable film and its editable source. Ask for a thumbnail if you want one.',
      open: false
    },
    {
      q: 'What computer setup does it require?',
      a: 'The supplied exporter uses Bash, FFmpeg and ffprobe. Team sign-in and narration use Python 3. The frame producer depends on what you ask the agent to make.',
      open: false
    }
  ] as const;
</script>

<section class="faq section" id="faq" aria-labelledby="faq-heading">
  <div class="wrap">
    <div class="intro">
      <p class="overline">FAQ</p>
      <h2 class="section-heading" id="faq-heading">Frequently asked questions</h2>
    </div>
    <div class="questions">
      {#each questions as item}
        <details open={item.open}>
          <summary>
            <span class="question">{item.q}</span>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
          </summary>
          <p class="lede">{item.a}</p>
        </details>
      {/each}
    </div>
  </div>
</section>

<style>
  .faq { background: var(--white); }
  .wrap { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 24px; align-items: start; }
  .intro { grid-column: 1 / span 4; display: flex; flex-direction: column; gap: 16px; }
  .questions { grid-column: 6 / span 7; display: flex; flex-direction: column; border-top: 1px solid var(--line); }
  details { border-bottom: 1px solid var(--line); }
  summary { display: flex; align-items: center; justify-content: space-between; gap: 24px; min-height: 72px; padding: 16px 0; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  .question { font: 500 24px/32px var(--display); letter-spacing: -0.02em; color: var(--ink); }
  svg { flex: none; width: 20px; height: 20px; color: var(--ink); transition: transform 200ms ease-out, opacity 200ms; }
  summary:hover svg { opacity: 0.65; }
  details[open] svg { transform: rotate(45deg); }
  p { padding: 0 48px 24px 0; }
  @supports (interpolate-size: allow-keywords) {
    details::details-content { block-size: 0; overflow: clip; opacity: 0; interpolate-size: allow-keywords; transition: block-size 300ms ease-out, opacity 300ms ease-out, content-visibility 300ms allow-discrete; }
    details[open]::details-content { block-size: auto; opacity: 1; }
  }
  @media (max-width: 991px) {
    .intro, .questions { grid-column: 1 / -1; }
    .questions { margin-top: 24px; }
  }
  @media (max-width: 640px) {
    summary { min-height: 60px; }
    .question { font-size: 20px; line-height: 28px; }
    p { padding: 0 0 20px; }
  }
</style>
