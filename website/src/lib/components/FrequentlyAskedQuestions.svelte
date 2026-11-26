<script lang="ts">
  const questions = [
    { q: 'Is it open source? Can I contribute?', a: 'Yes. The code is on GitHub under the MIT License. Issues and pull requests are welcome.' },
    { q: 'What does it cost?', a: 'The code is free to use under the MIT License. To run it, you need your own Claude Code, Codex, or Pi account. ElevenLabs voices and music can cost extra. The local Kokoro voice is free, and so are videos with no voice.' },
    { q: 'What do I need on my computer?', a: 'Git, Node 22+, npm, Python 3.12+, FFmpeg, and ffprobe. The setup prompt checks for these and asks before it installs anything. CleanTake is tested on macOS.' },
    { q: 'Will it make a video for every pull request automatically?', a: 'No. You get a video when you ask your agent for one. A separate GitHub App that makes pull request videos automatically is in pilot.' }
  ];
</script>

<section class="faq section" aria-labelledby="faq-heading">
  <div class="wrap">
    <div class="heading">
      <p class="overline">Questions</p>
      <h2 class="section-heading" id="faq-heading">Before you set it up.</h2>
    </div>
    <div class="questions">
      {#each questions as item}
        <details>
          <summary><span class="title-3">{item.q}</span>
            <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="currentColor" /><path d="M16 10v12M10 16h12" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </summary>
          <p class="body-2">{item.a}</p>
        </details>
      {/each}
    </div>
  </div>
</section>

<style>
  .faq { background: var(--white); }
  .wrap { display: flex; flex-direction: column; align-items: center; gap: 56px; }
  .heading { align-items: center; text-align: center; }
  .questions { display: flex; flex-direction: column; gap: 24px; width: 100%; max-width: 832px; }
  details { padding: 32px; border-radius: 32px; background: var(--surface); }
  summary { display: flex; align-items: center; justify-content: space-between; gap: 24px; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  svg { flex: none; width: 32px; height: 32px; color: var(--ink); transition: transform 300ms ease-out, opacity 200ms; }
  summary:hover svg { opacity: 0.8; }
  details[open] svg { transform: rotate(45deg); }
  p { max-width: 640px; margin-top: 16px; }
  @supports (interpolate-size: allow-keywords) {
    details::details-content { block-size: 0; overflow: clip; opacity: 0; interpolate-size: allow-keywords; transition: block-size 300ms ease-out, opacity 300ms ease-out, content-visibility 300ms allow-discrete; }
    details[open]::details-content { block-size: auto; opacity: 1; }
  }
  @media (max-width: 640px) { .wrap { gap: 40px; } details { padding: 24px; border-radius: 24px; } }
</style>
