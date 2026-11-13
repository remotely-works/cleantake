<section class="workflow wrap" id="how" aria-labelledby="workflow-heading">
  <div class="workflow-intro">
    <h2 class="section-heading" id="workflow-heading">From a request<br />to a video you can use.</h2>
    <p>Start in your agent. Finish in the editor. You keep the project when you’re done.</p>
  </div>
  <ol class="steps">
    <li><span class="step-number" aria-hidden="true">1</span><div><h3>Describe the video.</h3><p>Say who it’s for, what to explain, and how long it should be. CleanTake reads your project to ground the script in what’s there.</p></div></li>
    <li><span class="step-number" aria-hidden="true">2</span><div><h3>Shape the first cut.</h3><p>Review one draft, or ask for alternatives. Select what you want to change in the editor. Your agent can revise the same project.</p></div></li>
    <li><span class="step-number" aria-hidden="true">3</span><div><h3>Approve and export.</h3><p>Get an MP4 and a matching thumbnail. Keep the editable sources for the next revision. The skill never commits, pushes, or uploads your work.</p></div></li>
  </ol>
</section>

<style>
  .workflow { display: grid; grid-template-columns: 1fr 1fr; gap: 100px; padding-block: 88px; border-top: 1px solid var(--line); }
  .workflow-intro > p { max-width: 350px; margin: 25px 0 0; color: var(--muted); }
  .steps { list-style: none; margin: 0; padding: 0; }
  li { display: flex; gap: 21px; padding: 24px 0; border-bottom: 1px solid var(--line); }
  li:first-child { padding-top: 0; }
  li:last-child { padding-bottom: 0; border: 0; }
  .step-number { display: grid; place-items: center; flex-shrink: 0; width: 32px; height: 32px; border-radius: 6px; background: var(--accent); color: var(--ink); font-size: 13px; font-weight: 400; }
  h3 { margin: 1px 0 9px; font-size: 18px; font-weight: 500; letter-spacing: -0.02em; }
  li p { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.8; }
  @media (max-width: 900px) { .workflow { gap: 48px; } }
  @media (max-width: 620px) { .workflow { grid-template-columns: 1fr; gap: 32px; padding-block: 58px; } .workflow-intro > p { max-width: 100%; margin-top: 21px; } li { gap: 17px; } }
</style>
