<section class="workflow wrap" id="how" aria-labelledby="workflow-heading">
  <div class="workflow-intro">
    <h2 class="section-heading" id="workflow-heading">How it works</h2>
    <p>You review the brief, storyboard, stills, and draft one by one. Or use <code>default-auto</code> and review only the finished draft. Ask for variants to compare four versions.</p>
    <dl class="options">
      <div><dt>Styles</dt><dd>Explainer, before and after, launch teaser, feature walkthrough, or a vertical social short.</dd></div>
      <div><dt>Length</dt><dd>30 seconds to 3 minutes, or any length you set.</dd></div>
      <div><dt>Look</dt><dd>Light, dark, mixed, or your product’s own colours.</dd></div>
      <div><dt>Voice</dt><dd>None, ElevenLabs, a free local voice (Kokoro), or your own recording. Music is optional and is added only with your approval.</dd></div>
    </dl>
  </div>
  <ol class="steps">
    <li><span class="step-number" aria-hidden="true">1</span><div><h3>Describe the video.</h3><p>Say who it is for, what it covers, and how long.</p></div></li>
    <li><span class="step-number" aria-hidden="true">2</span><div><h3>Shape the first cut.</h3><p>Approve each stage, or let it run to a draft.</p></div></li>
    <li><span class="step-number" aria-hidden="true">3</span><div><h3>Approve and export.</h3><p>Get an MP4, a matching thumbnail, and the project files.</p></div></li>
  </ol>
</section>

<style>
  .workflow { display: grid; grid-template-columns: 1fr 1fr; gap: 100px; padding-block: 88px; border-top: 1px solid var(--line); }
  .workflow-intro > p { max-width: 440px; margin: 25px 0 0; color: var(--muted); }
  code { padding: 1px 5px; border-radius: 4px; background: var(--surface); color: var(--ink); font: 0.9em ui-monospace, SFMono-Regular, Consolas, monospace; }
  .options { max-width: 440px; margin: 32px 0 0; }
  .options div { display: grid; grid-template-columns: 72px 1fr; gap: 16px; padding: 12px 0; border-top: 1px solid var(--line); font-size: 14px; }
  dt { font-weight: 500; }
  dd { margin: 0; color: var(--muted); line-height: 1.7; }
  .steps { list-style: none; margin: 0; padding: 0; }
  li { display: flex; gap: 21px; padding: 24px 0; border-bottom: 1px solid var(--line); }
  li:first-child { padding-top: 0; }
  li:last-child { padding-bottom: 0; border: 0; }
  .step-number { display: grid; place-items: center; flex-shrink: 0; width: 32px; height: 32px; border-radius: 6px; background: var(--accent); color: var(--ink); font-size: 13px; font-weight: 400; }
  h3 { margin: 1px 0 9px; font-size: 18px; font-weight: 500; letter-spacing: -0.02em; }
  li p { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.8; }
  @media (max-width: 900px) { .workflow { gap: 48px; } }
  @media (max-width: 620px) { .workflow { grid-template-columns: 1fr; gap: 32px; padding-block: 58px; } .workflow-intro > p, .options { max-width: 100%; } .workflow-intro > p { margin-top: 21px; } li { gap: 17px; } }
</style>
