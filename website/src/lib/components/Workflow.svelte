<section class="workflow section" id="how" aria-labelledby="workflow-heading">
  <div class="wrap">
    <div class="intro">
      <p class="overline">How it works</p>
      <h2 class="section-heading" id="workflow-heading">From a prompt to a finished cut.</h2>
      <p class="lede">You review the brief, storyboard, stills, and draft one by one. Or use <code>default-auto</code> and review only the finished draft. Ask for variants to compare four versions.</p>
    </div>
    <ol class="steps">
      <li><span class="step-number" aria-hidden="true">1</span><div><h3 class="title-3">Describe the video</h3><p class="body-2">Say who it is for, what it covers, and how long.</p></div></li>
      <li><span class="step-number" aria-hidden="true">2</span><div><h3 class="title-3">Shape the first cut</h3><p class="body-2">Approve each stage, or let it run to a draft.</p></div></li>
      <li><span class="step-number" aria-hidden="true">3</span><div><h3 class="title-3">Approve and export</h3><p class="body-2">Get an MP4, a matching thumbnail, and the project files.</p></div></li>
    </ol>
  </div>
</section>

<style>
  .workflow { background: var(--ink); color: var(--white); }
  .wrap { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 24px; align-items: start; }
  .intro { grid-column: 1 / span 5; display: flex; flex-direction: column; gap: 16px; }
  .intro .overline, .intro .lede, .steps .body-2 { color: var(--on-dark-muted); }
  code { padding: 1px 6px; border-radius: 6px; background: var(--ink-soft); color: var(--white); font: 0.9em var(--mono); }
  .steps { grid-column: 7 / span 6; display: flex; flex-direction: column; gap: 24px; margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: flex-start; gap: 24px; padding: 32px; border-radius: 32px; background: var(--ink-soft); }
  li > div { display: flex; flex-direction: column; gap: 8px; }
  .step-number { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 32px; height: 32px; border-radius: 50%; background: var(--white); color: var(--ink); font: 400 14px/16px var(--mono); }
  @media (max-width: 991px) { .intro, .steps { grid-column: 1 / -1; } .steps { margin-top: 32px; } }
  @media (max-width: 640px) { li { gap: 16px; padding: 24px; border-radius: 24px; } }
</style>
