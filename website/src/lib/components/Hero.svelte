<script lang="ts">
  import { repositoryUrl } from '#lib/installation.js';
  import HeroOutcome from './HeroOutcome.svelte';
  import LineIcon from './LineIcon.svelte';
</script>

<section class="hero" aria-labelledby="hero-title">
  <div class="wrap">
    <span class="chip"><i></i>For software teams using Claude Code, Codex, or Pi</span>
    <h1 class="display" id="hero-title">Don’t just announce your new feature. <span class="mark">Show it in a video.</span></h1>
    <p class="lede">Turn what your team built into a polished launch video using your project’s real code, complete with narration and music. No recording, retakes, or editing from scratch.</p>
    <div class="actions">
      <a class="button button-lg button-primary" href="#start">Set up CleanTake</a>
      <a class="button button-lg button-light" href={repositoryUrl} target="_blank" rel="noopener noreferrer">View on GitHub<span class="sr-only"> (opens in a new tab)</span></a>
    </div>
    <ul class="deliverables" aria-label="What you keep">
      <li><LineIcon name="check" size={16} />MP4 + matching thumbnail</li>
      <li><LineIcon name="check" size={16} />Editable project files</li>
      <li><LineIcon name="check" size={16} />Saved outside your repository</li>
    </ul>
    <HeroOutcome />
  </div>
</section>

<style>
  .hero { padding: 176px 0 96px; background: var(--surface); }
  .hero .wrap { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 24px; }
  h1 { max-width: 1000px; }
  .lede { max-width: 640px; }
  .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; padding-top: 8px; }
  .deliverables { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 24px; margin: 0; padding: 0; list-style: none; font-size: 14px; line-height: 20px; font-weight: 500; }
  .deliverables li { display: inline-flex; align-items: center; gap: 8px; }
  @media (max-width: 991px) { .hero { padding: 152px 0 88px; } }
  @media (max-width: 640px) {
    .hero { padding: 120px 0 72px; }
    .actions { width: 100%; }
    .actions .button { flex: 1 1 auto; }
  }
</style>
