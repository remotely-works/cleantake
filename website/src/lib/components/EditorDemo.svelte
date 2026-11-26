<script lang="ts">
  import RealEditorImage from './RealEditorImage.svelte';
  let view = $state<'selected' | 'feedback'>('selected');
</script>

<section class="editor-section wrap" id="editor" aria-labelledby="editor-heading">
  <div class="editor-story">
    <p class="overline">The editor</p>
    <h2 class="section-heading" id="editor-heading">Select what you mean.<br />Say what to change.</h2>
    <p class="section-copy">Select a title, a scene, or a time range. Then ask Clippy for a change, adjust the timing yourself, or leave a note on the exact frame.</p>
    <div class="editor-controls" role="group" aria-label="Explore real editor screenshots">
      <button class:active={view === 'selected'} aria-pressed={view === 'selected'} onclick={() => view = 'selected'}>Ask for an edit</button>
      <button class:active={view === 'feedback'} aria-pressed={view === 'feedback'} onclick={() => view = 'feedback'}>Leave a note</button>
    </div>
    <div class="editor-detail"><h3>Change your mind.</h3><p>Compare versions and go back to any earlier cut.</p><p class="clippy-note">Clippy works with Claude Code and Codex.</p></div>
  </div>
  <figure>
    <div class="editor-frame">
      {#key view}<div class="frame-content"><RealEditorImage {view} detail /></div>{/key}
    </div>
    <figcaption>
      <p role="status">{view === 'selected'
        ? 'An actual editor close-up. The selected title is attached to an example request, ready to send.'
        : 'An actual timestamped comment. Notes stay attached to the moment you mean.'}</p>
      <a href={`/images/editor-${view}-v1-1600.webp`} target="_blank" rel="noopener noreferrer">View full editor<span class="sr-only"> (opens in a new tab)</span></a>
    </figcaption>
  </figure>
</section>

<style>
  .editor-section { display: grid; grid-template-columns: 0.9fr 1.1fr; align-items: center; gap: 80px; padding-block: 96px; }
  h2 { font-size: clamp(32px, 3.5vw, 44px); }
  .section-copy { max-width: 430px; margin: 23px 0 24px; line-height: 1.8; }
  .editor-controls { display: inline-flex; gap: 4px; padding: 4px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); }
  .editor-controls button { min-height: 44px; padding: 10px 17px; border: 0; border-radius: 5px; background: transparent; color: var(--muted); font-size: 13px; transition: background 180ms, color 180ms; }
  .editor-controls button.active { background: var(--accent); color: var(--ink); }
  figure { min-width: 0; margin: 0; }
  .editor-frame { overflow: hidden; aspect-ratio: 555/330; border: 1px solid var(--line); border-radius: 12px; background: #111; box-shadow: 0 16px 35px -28px #0c0a0840; }
  .frame-content { animation: frame-in 260ms ease-out; }
  figcaption { padding-top: 17px; color: var(--muted); font-size: 12px; }
  figcaption p { min-height: 40px; margin: 0 0 9px; }
  figcaption a { text-decoration: underline; text-underline-offset: 3px; }
  .editor-detail { margin-top: 27px; }
  h3 { margin: 0 0 7px; font-size: 16px; font-weight: 500; letter-spacing: -0.01em; }
  .editor-detail p { max-width: 420px; margin: 0; color: var(--muted); font-size: 13px; }
  .editor-detail .clippy-note { margin-top: 12px; font-size: 12px; }
  @keyframes frame-in { from { opacity: 0.6; } to { opacity: 1; } }
  @media (max-width: 1000px) { .editor-section { gap: 35px; } h2 { font-size: 36px; } .section-copy { font-size: 15px; } }
  @media (max-width: 620px) {
    .editor-section { grid-template-columns: 1fr; gap: 29px; padding-block: 56px; }
    h2 { font-size: 32px; }
    .section-copy { max-width: 100%; margin: 20px 0; font-size: 15px; }
    .editor-detail { margin-top: 23px; }
    .editor-frame { border-radius: 10px; }
    figcaption { padding-top: 13px; font-size: 11px; }
    figcaption p { min-height: 37px; }
  }
</style>
