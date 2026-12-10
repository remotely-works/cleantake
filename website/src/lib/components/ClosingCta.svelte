<script lang="ts">
  import { repositoryUrl } from '#lib/installation.js';
</script>

<section class="closing-cta" aria-labelledby="closing-cta-heading">
  <div class="wrap">
    <h2 class="section-heading" id="closing-cta-heading">Show what you shipped in your next launch.</h2>
    <p class="lede">Set up CleanTake in the coding agent you already use. Then turn the next feature your team ships into a video people can understand.</p>
    <div class="actions">
      <a class="button button-lg button-primary" href="#start">Set up CleanTake</a>
      <a class="button button-lg button-light" href={repositoryUrl} target="_blank" rel="noopener noreferrer">View source on GitHub<span class="sr-only"> (opens in a new tab)</span></a>
    </div>
    <p class="license">Free and open source under the MIT License.</p>
  </div>
</section>

<style>
  .closing-cta { padding-block: 80px; background: var(--accent); color: var(--ink); }
  .wrap { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 24px; }
  h2 { max-width: 820px; }
  .lede { max-width: 620px; color: var(--ink); }
  .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; padding-top: 8px; }
  .license { margin: 0; color: rgb(12 10 8 / 0.72); font-size: 14px; font-weight: 500; line-height: 20px; }
  @media (max-width: 640px) {
    .closing-cta { padding-block: 64px; }
    .actions { width: 100%; }
    .actions .button { flex: 1 1 auto; }
  }
</style>
