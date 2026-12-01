<script lang="ts">
  import RealEditorImage from './RealEditorImage.svelte';
  let view = $state<'selected' | 'feedback'>('selected');
</script>

<section class="editor-section section" id="editor" aria-labelledby="editor-heading">
  <div class="wrap">
    <figure>
      <div class="editor-frame">
        {#key view}<div class="frame-content"><RealEditorImage {view} /></div>{/key}
      </div>
      <figcaption class="sr-only" role="status">
        {view === 'selected'
          ? 'An actual editor view. The selected title is attached to an example request, ready to send.'
          : 'An actual editor view with a timestamped comment attached to the opening scene.'}
      </figcaption>
    </figure>
    <div class="editor-story">
      <p class="overline">The editor</p>
      <h2 class="section-heading" id="editor-heading">Let CleanTake make the cut. <span class="mark">Fine-tune it if you want.</span></h2>
      <p class="lede">Use default-auto to go straight from your request to a finished draft. If you want more control, open the editor and get as specific as you like.</p>
      <p class="body-2">Select a title, scene, layer, transcript line, or time range. Ask Clippy for a change, adjust the timing yourself, or leave a note directly on a frame.</p>
      <div class="editor-controls" role="group" aria-label="Explore real editor screenshots">
        <button type="button" class:active={view === 'selected'} aria-pressed={view === 'selected'} onclick={() => view = 'selected'}><i></i>Ask for an edit</button>
        <button type="button" class:active={view === 'feedback'} aria-pressed={view === 'feedback'} onclick={() => view = 'feedback'}><i></i>Leave a note</button>
      </div>
      <p class="body-2 version-copy"><b>Every version stays within reach.</b> Compare cuts, restore an earlier version, and keep refining without losing previous work.</p>
      <p class="note">Clippy works with Claude Code and Codex.</p>
      <div class="editor-cta">
        <a class="button button-primary" href={`/images/editor-${view}-v1-1600.webp`} target="_blank" rel="noopener noreferrer">Explore the editor<span class="sr-only"> (opens full-size screenshot in a new tab)</span></a>
      </div>
    </div>
  </div>
</section>

<style>
  .editor-section { background: var(--white); }
  .wrap { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 24px; align-items: center; }
  figure { grid-column: 1 / span 6; min-width: 0; margin: 0; }
  .editor-frame { padding: 48px 40px; border-radius: 32px; background: var(--surface); }
  .editor-frame :global(img) { border-radius: 16px; box-shadow: 0 12px 32px rgb(12 10 8 / 0.14); }
  .frame-content { animation: frame-in 260ms ease-out; }
  .editor-story { grid-column: 8 / span 5; display: flex; flex-direction: column; gap: 16px; }
  .editor-controls { display: flex; flex-wrap: wrap; gap: 8px; padding-top: 4px; }
  .editor-controls button { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border: 1px solid transparent; border-radius: 999px; background: var(--surface); color: var(--ink); font-size: 14px; font-weight: 500; transition: opacity 200ms, border-color 200ms; }
  .editor-controls button:hover { opacity: 0.8; }
  .editor-controls button i { width: 8px; height: 8px; border-radius: 50%; background: var(--ink); }
  .editor-controls button.active { border-color: var(--line); }
  .editor-controls button.active i { background: var(--accent-strong); }
  .version-copy { padding-top: 4px; }
  b { color: var(--ink); font-weight: 600; }
  .note { margin: 0; color: var(--muted); font-size: 14px; line-height: 20px; }
  .editor-cta { padding-top: 8px; }
  @keyframes frame-in { from { opacity: 0.6; } to { opacity: 1; } }
  @media (max-width: 991px) { figure, .editor-story { grid-column: 1 / -1; } .editor-story { order: 2; } figure { order: 1; } }
  @media (max-width: 640px) { .editor-frame { padding: 16px; border-radius: 24px; } .editor-frame :global(img) { border-radius: 8px; } }
</style>
