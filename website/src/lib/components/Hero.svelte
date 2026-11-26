<script lang="ts">
  import { repositoryUrl } from '#lib/installation.js';
  import LineIcon from './LineIcon.svelte';
  import RealEditorImage from './RealEditorImage.svelte';
  import SandBackdrop from './SandBackdrop.svelte';
</script>

<section class="hero" aria-labelledby="hero-title">
  <div class="wrap">
    <span class="chip"><i></i>For Claude Code, Codex, and Pi</span>
    <h1 class="display" id="hero-title">Explain your change on video, <span class="mark">without recording it.</span></h1>
    <div class="hero-row">
      <div class="hero-copy">
        <p class="lede">For engineers who use Claude Code, Codex, or Pi: ask your agent for a video, and CleanTake builds it from your project’s real code.</p>
        <div class="actions">
          <a class="button button-lg button-primary" href="#start">Set up CleanTake</a>
          <a class="button button-lg button-light" href={repositoryUrl} target="_blank" rel="noopener noreferrer">View on GitHub<span class="sr-only"> (opens in a new tab)</span></a>
        </div>
        <ul class="deliverables" aria-label="What you keep">
          <li><LineIcon name="video" />MP4 + matching thumbnail</li>
          <li><LineIcon name="file" />Editable project files</li>
          <li><LineIcon name="folder" />Saved outside your repository</li>
        </ul>
      </div>
      <SandBackdrop />
    </div>
    <div class="product-frame"><RealEditorImage priority /></div>
  </div>
</section>

<style>
  .hero { padding: 176px 0 120px; background: var(--surface); }
  .hero .wrap { display: flex; flex-direction: column; align-items: flex-start; gap: 24px; }
  h1 { max-width: 1000px; }
  .hero-row { display: grid; grid-template-columns: minmax(0, 640px) minmax(0, 1fr); align-items: center; gap: 48px; width: 100%; }
  .hero-copy { display: flex; flex-direction: column; gap: 24px; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; padding-top: 8px; }
  .deliverables { display: flex; flex-wrap: wrap; gap: 8px 24px; margin: 0; padding: 0; list-style: none; font-size: 14px; line-height: 20px; font-weight: 500; }
  .deliverables li { display: inline-flex; align-items: center; gap: 8px; }
  .deliverables :global(.line-icon) { width: 20px; height: 20px; }
  .product-frame { width: 100%; margin-top: 40px; padding: 48px 48px 0; overflow: hidden; border-radius: 32px; background: var(--frame); }
  .product-frame :global(img) { border-radius: 16px 16px 0 0; box-shadow: 0 8px 24px rgb(43 42 65 / 0.12); }
  @media (max-width: 991px) { .hero { padding: 152px 0 96px; } .hero-row { grid-template-columns: 1fr; gap: 16px; } .product-frame { padding: 32px 32px 0; } }
  @media (max-width: 640px) {
    .hero { padding: 120px 0 80px; }
    .product-frame { margin-top: 24px; padding: 16px 16px 0; border-radius: 24px; }
    .product-frame :global(img) { border-radius: 8px 8px 0 0; }
    .actions .button { flex: 1 1 auto; }
  }
</style>
