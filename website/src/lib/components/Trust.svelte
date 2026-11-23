<section class="trust wrap" id="trust" aria-labelledby="trust-heading">
  <h2 class="section-heading" id="trust-heading">Your project<br />stays yours.</h2>
  <ul>
    <li>CleanTake reads your project. It never commits, pushes, or uploads your work.</li>
    <li>Videos are saved outside your repository.</li>
    <li>Nothing is exported until you approve it.</li>
    <li>You keep the editable project files for the next revision.</li>
  </ul>
</section>

<style>
  .trust { display: grid; grid-template-columns: 0.85fr 1.15fr; gap: 90px; padding-block: 88px; border-top: 1px solid var(--line); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; gap: 14px; padding: 18px 0; border-bottom: 1px solid var(--line); line-height: 1.6; }
  li:first-child { padding-top: 6px; }
  li:last-child { border: 0; }
  li::before { flex-shrink: 0; width: 12px; height: 12px; margin-top: 6px; border: 3px solid var(--accent); border-radius: 3px; background: var(--ink); content: ''; }
  @media (max-width: 900px) { .trust { gap: 40px; } }
  @media (max-width: 620px) { .trust { grid-template-columns: 1fr; gap: 28px; padding-block: 56px; } li { font-size: 15px; } }
</style>
