<script lang="ts">
  import { repositoryUrl } from '#lib/installation.js';
  import LineIcon from './LineIcon.svelte';
  import RealEditorImage from './RealEditorImage.svelte';
  import SandBackdrop from './SandBackdrop.svelte';
</script>

<section class="hero wrap" aria-labelledby="hero-title">
  <div class="hero-intro">
    <p class="overline">For Claude Code, Codex, and Pi</p>
    <h1 id="hero-title">Explain your change on video, without recording it.</h1>
    <div class="hero-row">
      <div>
        <p class="lede">For engineers who use Claude Code, Codex, or Pi: ask your agent for a video, and CleanTake builds it from your project’s real code.</p>
        <div class="hero-actions">
          <a class="button button-primary" href="#start">Set up CleanTake</a>
          <a class="button button-secondary" href={repositoryUrl} target="_blank" rel="noopener noreferrer">View on GitHub<span class="sr-only"> (opens in a new tab)</span></a>
        </div>
      </div>
      <SandBackdrop />
    </div>
  </div>
  <figure>
    <div class="product-stage"><RealEditorImage priority /></div>
    <figcaption>
      <span>The real CleanTake editor.</span>
      <a href="/images/editor-selected-v1-1600.webp" target="_blank" rel="noopener noreferrer">View full size<span class="sr-only"> (opens in a new tab)</span></a>
    </figcaption>
  </figure>
  <div class="deliverables" aria-label="What you keep">
    <span><LineIcon name="video" />MP4 + matching thumbnail</span>
    <span><LineIcon name="file" />Editable project files</span>
    <span><LineIcon name="folder" />Saved outside your repository</span>
  </div>
</section>

<style>
  .hero { position: relative; isolation: isolate; padding: 76px 0 0; }
  .hero-intro, figure, .deliverables { position: relative; z-index: 1; }
  .hero-intro { margin: 0 0 44px; }
  .hero-row { display: grid; grid-template-columns: minmax(0, 650px) minmax(0, 1fr); align-items: center; gap: 48px; }
  h1 { max-width: 1000px; margin: 0; font: 600 clamp(44px, 5.2vw, 72px)/1.06 var(--display); letter-spacing: -0.02em; text-wrap: balance; }
  .lede { max-width: 650px; margin: 24px 0 0; color: var(--muted); font-size: 20px; line-height: 1.5; text-wrap: pretty; }
  .hero-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; }
  figure { margin: 0; }
  .product-stage { overflow: hidden; padding: 40px 40px 0; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
  .product-stage :global(img) { border-radius: 10px 10px 0 0; box-shadow: 0 12px 35px #0c0a081a; }
  figcaption { display: flex; justify-content: space-between; gap: 20px; padding: 15px 0; color: var(--muted); font-size: 12px; }
  figcaption a { text-decoration: underline; text-underline-offset: 3px; }
  .deliverables { display: flex; gap: 48px; margin-top: 16px; padding: 0 0 38px; border-bottom: 1px solid var(--line); font-size: 13px; }
  .deliverables span { display: flex; align-items: center; gap: 10px; }
  @media (max-width: 900px) { .hero-row { grid-template-columns: 1fr; gap: 24px; } .hero { padding-top: 58px; } .deliverables { gap: 28px; font-size: 12px; } .product-stage { padding: 28px 28px 0; } }
  @media (max-width: 620px) {
    .hero { padding-top: 46px; }
    h1 { font-size: 40px; line-height: 1.1; letter-spacing: -0.02em; }
    .hero-intro { margin-bottom: 32px; }
    .lede { margin-top: 21px; font-size: 18px; }
    .hero-actions { gap: 8px; margin-top: 25px; }
    .hero-actions .button { padding-inline: 15px; font-size: 13px; }
    .product-stage { padding: 16px 12px 0; border-radius: 9px; }
    .product-stage :global(img) { border-radius: 5px 5px 0 0; }
    figcaption { align-items: start; gap: 14px; font-size: 10px; }
    figcaption span { max-width: 210px; }
    figcaption a { flex-shrink: 0; }
    .deliverables { flex-direction: column; gap: 11px; margin-top: 14px; padding-bottom: 32px; }
  }
</style>
