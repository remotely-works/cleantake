<section class="use-cases" id="why" aria-labelledby="use-cases-heading">
  <div class="wrap">
    <div class="section-head">
      <div>
        <p class="overline">What to make</p>
        <h2 class="section-heading" id="use-cases-heading">Explaining a change takes longer than making it.</h2>
      </div>
      <p>Reviewers read the diff without the context behind it. Teammates miss what shipped. A clean demo means a screen recorder, retakes, and an editor nobody on the team knows.</p>
    </div>
    <div class="outcomes">
      <article>
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="4" y="7" width="32" height="24" rx="4" /><path d="m17 14 9 5-9 6V14ZM14 36h12M20 31v5" /></svg>
        <h3>Pull request walkthrough</h3>
        <p>Show reviewers why the change exists before they read the diff.</p>
      </article>
      <article>
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M10 5h20a2 2 0 0 1 2 2v28H8V7a2 2 0 0 1 2-2ZM13 13h14M13 20h8M13 27h14" /><path d="m25 18 4 4 7-8" /></svg>
        <h3>Team changelog</h3>
        <p>Give teammates a short video of what shipped.</p>
      </article>
      <article>
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="9" y="3" width="22" height="34" rx="4" /><path d="m17 13 10 6-10 6V13ZM17 32h6" /></svg>
        <h3>Release demo</h3>
        <p>Walk users through a new feature, step by step.</p>
      </article>
    </div>
  </div>
</section>

<style>
  .use-cases { padding: 88px 0; background: var(--white); }
  .section-head { display: grid; grid-template-columns: 1.15fr 0.85fr; align-items: end; gap: 72px; }
  .section-head > p { max-width: 440px; margin: 0 0 4px; color: var(--muted); line-height: 1.8; }
  .outcomes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; margin-top: 48px; }
  article { padding: 32px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
  svg { width: 28px; height: 28px; margin-bottom: 24px; color: var(--ink); }
  h3 { margin: 0 0 15px; font: 400 26px/1.2 var(--display); letter-spacing: -0.02em; }
  article p { max-width: 470px; margin: 0; color: var(--muted); font-size: 16px; line-height: 1.65; }
  article:last-child { grid-column: 1 / -1; display: grid; grid-template-columns: 40px 0.8fr 1.2fr; align-items: center; gap: 24px; }
  article:last-child svg, article:last-child h3 { margin: 0; }
  @media (max-width: 900px) { article { padding: 26px; } .section-head { gap: 36px; } }
  @media (max-width: 620px) {
    .use-cases { padding: 56px 0; }
    .section-head { grid-template-columns: 1fr; gap: 20px; }
    .section-head > p { font-size: 15px; }
    .outcomes { grid-template-columns: 1fr; gap: 16px; margin-top: 31px; }
    article, article:last-child { display: block; padding: 24px; }
    h3 { font-size: 23px; }
    article p { font-size: 15px; }
    svg, article:last-child svg { margin-bottom: 18px; }
    article:last-child h3 { margin-bottom: 15px; }
  }
</style>
