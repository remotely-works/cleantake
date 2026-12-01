<section class="problem section" id="problem" aria-labelledby="problem-heading">
  <div class="wrap">
    <div class="intro">
      <p class="overline">The problem</p>
      <h2 class="section-heading" id="problem-heading">Your team is shipping faster than <span class="accent-text">people can keep up.</span></h2>
    </div>
    <div class="copy">
      <p class="lede">AI is accelerating how fast teams ship. But every change still arrives as more text: pull request descriptions, changelogs, release notes, and Slack posts. Customers and teammates are left to piece together what changed and why it matters.</p>
      <p class="punchline">Video makes a change clear at a glance.</p>
    </div>
  </div>
</section>

<style>
  .problem { background: var(--ink); color: var(--white); }
  .wrap { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 24px; align-items: start; }
  .intro { grid-column: 1 / span 5; display: flex; flex-direction: column; gap: 16px; }
  .intro .overline, .copy .lede { color: var(--on-dark-muted); }
  .copy { grid-column: 7 / span 6; display: flex; flex-direction: column; gap: 24px; padding-top: 32px; }
  .punchline { margin: 0; color: var(--white); font-size: 18px; font-weight: 500; line-height: 28px; letter-spacing: -0.015em; }
  @media (max-width: 991px) {
    .intro, .copy { grid-column: 1 / -1; padding-top: 0; }
    .copy { margin-top: 16px; }
  }
  @media (max-width: 640px) {
    .punchline { font-size: 16px; line-height: 24px; }
  }
</style>
