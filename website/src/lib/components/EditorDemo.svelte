<script lang="ts">
  import RealEditorImage from './RealEditorImage.svelte';
  let view = $state<'selected' | 'feedback'>('selected');
</script>

<section class="editor-section section" id="editor" aria-labelledby="editor-heading">
  <div class="wrap">
    <figure>
      <div class="editor-frame">
        {#key view}<div class="frame-content"><RealEditorImage {view} detail /></div>{/key}
      </div>
      <figcaption>
        <p role="status">{view === 'selected'
          ? 'An actual editor close-up. The selected title is attached to an example request, ready to send.'
          : 'An actual timestamped comment. Notes stay attached to the moment you mean.'}</p>
        <a class="text-link" href={`/images/editor-${view}-v1-1600.webp`} target="_blank" rel="noopener noreferrer">View full editor<span class="sr-only"> (opens in a new tab)</span></a>
      </figcaption>
    </figure>
    <div class="editor-story">
      <p class="overline">The editor</p>
      <h2 class="section-heading" id="editor-heading">Select what you mean. <span class="mark">Say what to change.</span></h2>
      <p class="lede">Select a title, a scene, or a time range. Then ask Clippy for a change, adjust the timing yourself, or leave a note on the exact frame.</p>
      <div class="editor-controls" role="group" aria-label="Explore real editor screenshots">
        <button class:active={view === 'selected'} aria-pressed={view === 'selected'} onclick={() => view = 'selected'}><i></i>Ask for an edit</button>
        <button class:active={view === 'feedback'} aria-pressed={view === 'feedback'} onclick={() => view = 'feedback'}><i></i>Leave a note</button>
      </div>
      <p class="body-2"><b>Change your mind.</b> Compare versions and go back to any earlier cut. Clippy works with Claude Code and Codex.</p>
    </div>
  </div>
</section>

<style>
  .editor-section { background: var(--white); }
  .wrap { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 24px; align-items: center; }
  figure { grid-column: 1 / span 6; min-width: 0; margin: 0; }
  .editor-frame { padding: 48px 40px; border-radius: 32px; background: var(--surface); }
  .editor-frame :global(img) { border-radius: 16px; box-shadow: 0 8px 24px rgb(43 42 65 / 0.12); }
  .frame-content { animation: frame-in 260ms ease-out; }
  figcaption { display: flex; justify-content: space-between; gap: 16px; padding-top: 16px; color: var(--muted); font-size: 14px; line-height: 20px; }
  figcaption p { margin: 0; }
  figcaption a { flex: none; }
  .editor-story { grid-column: 8 / span 5; display: flex; flex-direction: column; gap: 16px; }
  .editor-controls { display: flex; flex-wrap: wrap; gap: 8px; padding-top: 8px; }
  .editor-controls button { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border: 0; border-radius: 999px; background: var(--surface); color: var(--ink); font-size: 14px; font-weight: 500; transition: opacity 200ms; }
  .editor-controls button:hover { opacity: 0.8; }
  .editor-controls button i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
  .editor-controls button.active { background: var(--ink); color: var(--white); }
  .editor-controls button.active i { background: var(--white); }
  .body-2 { padding-top: 8px; }
  b { color: var(--ink); font-weight: 500; }
  @keyframes frame-in { from { opacity: 0.6; } to { opacity: 1; } }
  @media (max-width: 991px) { figure, .editor-story { grid-column: 1 / -1; } .editor-story { order: 2; } figure { order: 1; } }
  @media (max-width: 640px) { .editor-frame { padding: 16px; border-radius: 24px; } .editor-frame :global(img) { border-radius: 8px; } figcaption { flex-direction: column; } }
</style>
