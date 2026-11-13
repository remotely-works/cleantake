<script lang="ts">
  let { view = 'selected', priority = false, detail = false }: { view?: 'selected' | 'feedback'; priority?: boolean; detail?: boolean } = $props();
  const base = $derived(`/images/editor-${view}${detail ? '-detail' : ''}-v1`);
  const alt = $derived(view === 'selected'
    ? detail
      ? 'Clippy in the real editor, with the selected title attached and an example request: Make the title shorter. Keep the same design.'
      : 'The real CleanTake editor: a selected title in the video, scene and audio tracks, and an example edit request in Clippy.'
    : 'The real CleanTake editor with a timestamped comment on the opening scene: Give the opening a little more breathing room.');
</script>

<img
  src={`${base}-1200.webp`}
  srcset={`${base}-720.webp 720w, ${base}-1200.webp 1200w, ${base}-1600.webp 1600w`}
  sizes={detail ? '(max-width: 620px) calc(100vw - 36px), (max-width: 1280px) 50vw, 650px' : '(max-width: 620px) calc(100vw - 36px), (max-width: 1280px) calc(100vw - 80px), 1200px'}
  width={detail ? 555 : 1600}
  height={detail ? 330 : 1000}
  {alt}
  loading={priority ? 'eager' : 'lazy'}
  fetchpriority={priority ? 'high' : 'auto'}
  decoding="async"
/>

<style>
  img { display: block; width: 100%; height: auto; background: #111; }
</style>
