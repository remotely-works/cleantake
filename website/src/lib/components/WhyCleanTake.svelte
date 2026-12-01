<script lang="ts">
  const reasons = [
    {
      title: 'No recording. No retakes.',
      text: 'CleanTake builds the video without recording your screen, so there is no delivery to rehearse or footage to redo.'
    },
    {
      title: 'Built from the real product',
      text: 'CleanTake reads the project instead of asking someone to recreate every screen and interaction by hand.'
    },
    {
      title: 'Narration and music included',
      text: 'Add a local or ElevenLabs voice, then bring the video together with music. The polish that usually takes another set of tools is part of the same workflow.'
    },
    {
      title: 'Control without starting over',
      text: 'Review every stage or go straight to a draft. Ask for variants, revise individual scenes, and return to an earlier version.'
    },
    {
      title: 'No accidental screen-capture clutter',
      text: 'Open tabs, desktop notifications, and customer records are not captured from a live screen recording.'
    }
  ] as const;
</script>

<section class="why-cleantake section" aria-labelledby="why-cleantake-heading">
  <div class="wrap">
    <div class="grid">
      <div class="intro">
        <p class="overline">Why CleanTake</p>
        <h2 class="why-heading" id="why-cleantake-heading">Polished video, <span class="accent-text">without the production.</span></h2>
      </div>
      {#each reasons as item}
        <article class="card">
          <span class="dot" aria-hidden="true"></span>
          <h3 class="title-3">{item.title}</h3>
          <p class="body-2">{item.text}</p>
        </article>
      {/each}
    </div>
  </div>
</section>

<style>
  .why-cleantake { background: var(--ink); color: var(--white); }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
  .intro { display: flex; flex-direction: column; gap: 16px; padding: 8px 8px 24px 0; }
  .intro .overline, .card .body-2 { color: var(--on-dark-muted); }
  .why-heading { margin: 0; font: 600 44px/48px var(--display); letter-spacing: -0.02em; color: var(--white); text-wrap: balance; }
  .card { display: flex; flex-direction: column; gap: 12px; padding: 32px; border-radius: 32px; background: var(--ink-soft); }
  .card h3 { padding-top: 12px; }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--accent); }
  @media (max-width: 1024px) {
    .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .intro { grid-column: 1 / -1; padding: 0 0 8px; }
  }
  @media (max-width: 640px) {
    .grid { grid-template-columns: 1fr; }
    .why-heading { font-size: 32px; line-height: 36px; }
    .card { padding: 24px; border-radius: 24px; }
  }
</style>
