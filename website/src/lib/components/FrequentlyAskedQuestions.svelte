<section class="faq wrap" aria-labelledby="faq-heading">
  <div>
    <p class="overline">Questions</p>
    <h2 class="section-heading" id="faq-heading">Before you set it up.</h2>
  </div>
  <div class="questions">
    <details><summary>Is it open source? Can I contribute?</summary><p>Yes. The code is on GitHub under the MIT License. Issues and pull requests are welcome.</p></details>
    <details><summary>What does it cost?</summary><p>The code is free to use under the MIT License. To run it, you need your own Claude Code, Codex, or Pi account. ElevenLabs voices and music can cost extra. The local Kokoro voice is free, and so are videos with no voice.</p></details>
    <details><summary>What do I need on my computer?</summary><p>Git, Node 22+, npm, Python 3.12+, FFmpeg, and ffprobe. The setup prompt checks for these and asks before it installs anything. CleanTake is tested on macOS.</p></details>
    <details><summary>Will it make a video for every pull request automatically?</summary><p>No. You get a video when you ask your agent for one. A separate GitHub App that makes pull request videos automatically is in pilot.</p></details>
  </div>
</section>

<style>
  .faq { display: grid; grid-template-columns: 0.85fr 1.15fr; gap: 90px; padding-block: 83px; border-top: 1px solid var(--line); }
  details { padding: 22px 0; border-bottom: 1px solid var(--line); }
  details:first-child { padding-top: 7px; }
  summary { position: relative; padding-right: 34px; list-style: none; font-size: 16px; font-weight: 500; }
  summary::-webkit-details-marker { display: none; }
  summary::after { position: absolute; top: 0; right: 3px; content: '+'; color: var(--muted); font-size: 22px; line-height: 1.2; }
  details[open] summary::after { content: '−'; }
  p { max-width: 590px; margin: 17px 0 0; color: var(--muted); font-size: 14px; line-height: 1.85; }
  @supports (interpolate-size: allow-keywords) {
    details::details-content { block-size: 0; overflow: clip; interpolate-size: allow-keywords; transition: block-size 220ms ease, content-visibility 220ms allow-discrete; }
    details[open]::details-content { block-size: auto; }
    @media (prefers-reduced-motion: reduce) { details::details-content { transition: none; } }
  }
  @media (max-width: 900px) { .faq { gap: 40px; } }
  @media (max-width: 620px) { .faq { grid-template-columns: 1fr; gap: 28px; padding-block: 55px; } summary { font-size: 15px; } }
</style>
