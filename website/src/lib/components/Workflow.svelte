<section class="workflow section" id="how" aria-labelledby="workflow-heading">
  <div class="wrap">
    <div class="intro">
      <p class="overline">How it works</p>
      <h2 class="section-heading" id="workflow-heading">From real product code to finished video.</h2>

    </div>
    <ol class="steps">
      <li>
        <span class="step-number" aria-hidden="true">1</span>
        <div>
          <h3 class="title-3">Describe the video</h3>
          <p class="body-2">Tell CleanTake who the video is for, what it should cover, and how long it should be.</p>
        </div>
      </li>
      <li>
        <span class="step-number" aria-hidden="true">2</span>
        <div>
          <h3 class="title-3">CleanTake finds what to show</h3>
          <p class="body-2">It reads the repository, working-tree changes, documentation, and real entry points. When the feature needs to be seen, it can run the product and capture real screens and commands—without recording your desktop.</p>
        </div>
      </li>
      <li>
        <span class="step-number" aria-hidden="true">3</span>
        <div>
          <h3 class="title-3">Shape the first cut</h3>
          <p class="body-2">Name a brand, bring footage or ask for your team’s narrator. The agent chooses how to put the film together.</p>
        </div>
      </li>
      <li>
        <span class="step-number" aria-hidden="true">4</span>
        <div>
          <h3 class="title-3">Watch the film</h3>
          <p class="body-2">Watch the MP4 and ask for an edit. You keep the source files.</p>
        </div>
      </li>
    </ol>
  </div>
</section>

<style>
  .workflow { background: var(--ink); color: var(--white); }
  .wrap { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 24px; align-items: start; }
  .intro { grid-column: 1 / span 5; display: flex; flex-direction: column; gap: 16px; }
  .intro .overline, .steps .body-2 { color: var(--on-dark-muted); }
  .steps { grid-column: 7 / span 6; display: flex; flex-direction: column; gap: 24px; margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: flex-start; gap: 24px; padding: 32px; border-radius: 32px; background: var(--ink-soft); }
  li > div { display: flex; flex-direction: column; gap: 8px; }
  .step-number { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 32px; height: 32px; border-radius: 50%; background: var(--white); color: var(--ink); font: 400 14px/16px var(--mono); }
  @media (max-width: 991px) { .intro, .steps { grid-column: 1 / -1; } .steps { margin-top: 32px; } }
  @media (max-width: 640px) { li { gap: 16px; padding: 24px; border-radius: 24px; } }
</style>
