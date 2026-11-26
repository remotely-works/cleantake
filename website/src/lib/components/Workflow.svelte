<section class="workflow wrap" id="how" aria-labelledby="workflow-heading">
  <div class="workflow-intro">
    <p class="overline">How it works</p>
    <h2 class="section-heading" id="workflow-heading">From a prompt to a finished cut.</h2>
    <p>You review the brief, storyboard, stills, and draft one by one. Or use <code>default-auto</code> and review only the finished draft. Ask for variants to compare four versions.</p>
  </div>
  <ol class="steps">
    <li><span class="step-number" aria-hidden="true">1</span><div><h3>Describe the video</h3><p>Say who it is for, what it covers, and how long.</p></div></li>
    <li><span class="step-number" aria-hidden="true">2</span><div><h3>Shape the first cut</h3><p>Approve each stage, or let it run to a draft.</p></div></li>
    <li><span class="step-number" aria-hidden="true">3</span><div><h3>Approve and export</h3><p>Get an MP4, a matching thumbnail, and the project files.</p></div></li>
  </ol>
</section>

<style>
  .workflow { display: grid; grid-template-columns: 1fr 1fr; gap: 100px; padding-block: 88px; border-top: 1px solid var(--line); }
  .workflow-intro > p:last-child { max-width: 440px; margin: 25px 0 0; color: var(--muted); }
  code { padding: 1px 5px; border-radius: 4px; background: var(--surface); color: var(--ink); font: 0.9em var(--mono); }
  .steps { list-style: none; margin: 0; padding: 0; }
  li { display: flex; gap: 21px; padding: 24px 0; border-bottom: 1px solid var(--line); }
  li:first-child { padding-top: 0; }
  li:last-child { padding-bottom: 0; border: 0; }
  .step-number { display: grid; place-items: center; flex-shrink: 0; width: 32px; height: 32px; border-radius: 6px; background: var(--accent); color: var(--ink); font: 400 13px/1 var(--mono); }
  h3 { margin: 1px 0 9px; font: 400 20px/1.3 var(--display); letter-spacing: -0.02em; }
  li p { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.8; }
  @media (max-width: 900px) { .workflow { gap: 48px; } }
  @media (max-width: 620px) { .workflow { grid-template-columns: 1fr; gap: 32px; padding-block: 58px; } .workflow-intro > p:last-child { max-width: 100%; margin-top: 21px; } li { gap: 17px; } }
</style>
