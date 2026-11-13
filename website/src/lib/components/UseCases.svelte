<section class="use-cases" id="why" aria-labelledby="use-cases-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 class="section-heading" id="use-cases-heading">Give people<br />something to watch.</h2>
      <p>For the work that’s easier to explain when you can show it. Make the video for your audience, whether you’re building the product or helping people use it.</p>
    </div>
    <div class="outcomes">
      <article>
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="4" y="7" width="32" height="24" rx="4" /><path d="m17 14 9 5-9 6V14ZM14 36h12M20 31v5" /></svg>
        <h3>Show how it works.</h3>
        <p>Give customers a walkthrough they can follow. Explain a feature, answer a common question, or help someone get started.</p>
      </article>
      <article>
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M10 5h20a2 2 0 0 1 2 2v28H8V7a2 2 0 0 1 2-2ZM13 13h14M13 20h8M13 27h14" /><path d="m25 18 4 4 7-8" /></svg>
        <h3>Make the release clear.</h3>
        <p>Show what changed and why it matters. Turn a release into a short video for your team, users, or next product update.</p>
      </article>
      <article>
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="9" y="3" width="22" height="34" rx="4" /><path d="m17 13 10 6-10 6V13ZM17 32h6" /></svg>
        <h3>Put a launch in motion.</h3>
        <p>Make an explainer, teaser, or vertical short. Choose the length and creative direction. Add narration if the video needs it.</p>
      </article>
    </div>
  </div>
</section>

<style>
  .use-cases { padding: 30px 0 88px; background: var(--white); }
  .section-head { display: grid; grid-template-columns: 1.15fr 0.85fr; align-items: end; gap: 72px; }
  .section-head p { max-width: 400px; margin: 0 0 4px; color: var(--muted); line-height: 1.8; }
  .outcomes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; margin-top: 44px; }
  article { padding: 32px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
  svg { width: 28px; height: 28px; margin-bottom: 24px; color: var(--ink); }
  h3 { margin: 0 0 15px; font-size: 26px; font-weight: 400; line-height: 1.15; letter-spacing: -0.025em; }
  article p { max-width: 470px; margin: 0; color: var(--muted); font-size: 16px; line-height: 1.65; }
  article:last-child { grid-column: 1 / -1; display: grid; grid-template-columns: 40px 0.8fr 1.2fr; align-items: center; gap: 24px; }
  article:last-child svg, article:last-child h3 { margin: 0; }
  @media (max-width: 900px) { .section-head { gap: 36px; } article { padding: 26px; } }
  @media (max-width: 620px) {
    .use-cases { padding: 56px 0; }
    .section-head { grid-template-columns: 1fr; gap: 20px; }
    .section-head p { max-width: 100%; font-size: 15px; }
    .outcomes { grid-template-columns: 1fr; gap: 16px; margin-top: 31px; }
    article, article:last-child { display: block; padding: 24px; }
    h3 { font-size: 23px; }
    article p { font-size: 15px; }
    svg, article:last-child svg { margin-bottom: 18px; }
    article:last-child h3 { margin-bottom: 15px; }
  }
</style>
