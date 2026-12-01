<script lang="ts" module>
  const paths = {
    check: 'M5 12.5 9.5 17 19 7.5',
    video: 'M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5ZM10 9.5l4.5 2.5-4.5 2.5z',
    file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4',
    folder: 'M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v6.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z',
    approve: 'M12 3 19 6v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4',
    styles: 'M4 8.5A2 2 0 0 1 6 6.5h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9ZM7 4h10',
    length: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 9v4l2.5 1.5M10 2.5h4',
    brand: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
    look: 'M12 21a9 9 0 1 1 9-9c0 2.5-2 3.5-3.5 3.5H15a1.5 1.5 0 0 0-1 2.6A1.7 1.7 0 0 1 12 21ZM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01',
    voice: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21'
  };
  export type LineIconName = keyof typeof paths;
</script>

<script lang="ts">
  let { name, size = 22 }: { name: LineIconName; size?: number } = $props();
</script>

<svg class="line-icon" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d={paths[name]} />
  {#if name === 'brand'}
    <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none" />
  {/if}
</svg>

<style>
  .line-icon { flex-shrink: 0; color: currentColor; }
</style>
