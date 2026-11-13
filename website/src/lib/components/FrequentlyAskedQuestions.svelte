<section class="faq wrap" aria-labelledby="faq-heading">
  <h2 class="section-heading" id="faq-heading">Before you<br />get started.</h2>
  <div class="questions">
    <details><summary>Can I keep using my coding agent?</summary><p>Yes. Run CleanTake in Claude Code, Codex, or Pi. The skill reads your repository for context and saves video projects outside it. Setup includes the local editor for visual edits and feedback.</p></details>
    <details><summary>Will it post a video on every PR automatically?</summary><p>Not with this setup. The local skill makes videos when you ask and never commits, pushes, or uploads them. PR-triggered videos use a separate GitHub App prototype, currently limited to an allowlisted pilot.</p></details>
    <details><summary>What do I need on my computer?</summary><p>A signed-in Claude Code, Codex, or Pi installation, plus Git, Node 22+, npm, Python 3.12+, FFmpeg, and ffprobe. The setup prompt asks your agent to check these and get your permission before installing missing tools. This release is tested on macOS. Repository access is required while CleanTake is private.</p></details>
    <details><summary>Does this website run the editor?</summary><p>No. The editor opens in your browser but runs locally on your computer. The setup prompt installs both the skill and editor. You can still use the skill on its own; Clippy inside the editor currently uses Codex or Claude Code.</p></details>
    <details><summary>Do narration and music cost extra?</summary><p>They’re optional. Some choices use paid services, in addition to your existing agent account. The first-video example avoids paid narration and music.</p></details>
  </div>
</section>

<style>
  .faq { display: grid; grid-template-columns: 0.85fr 1.15fr; gap: 90px; padding-block: 83px; }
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
