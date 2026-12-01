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
      a: 'No. CleanTake reads the project locally. It does not commit, push, or upload the work.',
      open: false
    },
    {
      q: 'What does it cost?',
      a: 'CleanTake is free and open source under the MIT License. You need an account for the coding agent you use. ElevenLabs voices and music may cost extra; the local Kokoro voice and no-voice videos are free.',
      open: false
    },
    {
      q: 'Do I have to use narration?',
      a: 'No. Choose no voice, the free local Kokoro voice, ElevenLabs, or a recording of your own.',
      open: false
    },
    {
      q: 'Is music added automatically?',
      a: 'No. Music is optional and is only added with approval.',
      open: false
    },
    {
      q: 'Can CleanTake make a video for every pull request automatically?',
      a: 'Not yet. CleanTake creates a video when someone asks their agent to make one. A separate GitHub App for automatic pull-request videos is in pilot.',
      open: false
    },
    {
      q: 'What does CleanTake produce?',
      a: 'An MP4, a matching thumbnail, and the editable project files.',
      open: false
    },
    {
      q: 'What computer setup does it require?',
      a: 'Git, Node 22+, npm, Python 3.12+, FFmpeg, and ffprobe. The setup prompt checks these requirements and asks before installing anything. CleanTake is currently tested on macOS.',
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
