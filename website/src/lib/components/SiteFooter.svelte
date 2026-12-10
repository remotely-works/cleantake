<script lang="ts">
  import Brand from './Brand.svelte';
</script>

<footer class="footer">
  <div class="wrap">
    <Brand footer />
    <a href="/compare/index.html">Compare the cuts</a>
    <p>MIT License · A <a href="https://www.remotely.works" target="_blank" rel="noopener noreferrer">Remotely<span class="sr-only"> (opens in a new tab)</span></a> product</p>
  </div>
</footer>

<style>
  .footer { background: var(--ink); color: var(--white); }
  .wrap { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 24px; padding-block: 56px; }
  p { margin: 0; color: rgb(255 255 255 / 0.6); font-size: 14px; line-height: 20px; }
  a { color: var(--white); text-decoration: underline; text-decoration-color: rgb(255 255 255 / 0.4); text-underline-offset: 0.15em; }
  a:hover { opacity: 0.8; }
  .footer :global(:focus-visible) { outline-color: var(--white); }
</style>
