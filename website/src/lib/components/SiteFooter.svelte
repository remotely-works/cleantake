<script lang="ts">
  import { repositoryUrl } from '#lib/installation.js';
  import Brand from './Brand.svelte';
</script>

<footer class="footer">
  <div class="wrap">
    <div class="footer-brand"><Brand compact /><p>MIT License · A <a href="https://remotely.works" target="_blank" rel="noopener noreferrer">Remotely<span class="sr-only"> (opens in a new tab)</span></a> product</p></div>
    <div class="footer-links"><a href="#start">Set up CleanTake</a><a href={repositoryUrl} target="_blank" rel="noopener noreferrer">GitHub</a></div>
  </div>
</footer>

<style>
  .footer { padding: 64px 0; background: var(--ink); color: white; }
  .footer > .wrap { display: flex; align-items: center; justify-content: space-between; gap: 30px; }
  .footer-brand p { margin: 10px 0 0; color: #b9b8af; font-size: 13px; }
  .footer-brand p a { text-decoration: underline; text-underline-offset: 3px; }
  .footer-brand p a:hover { color: white; }
  .footer-links { display: flex; gap: 27px; color: #d4d3ca; font-size: 13px; }
  .footer-links a:hover { color: var(--accent); }
  .footer-links a:focus-visible, .footer-brand :global(a:focus-visible) { outline-color: var(--accent); }
  @media (max-width: 620px) { .footer { padding-block: 40px; } .footer > .wrap { align-items: start; flex-direction: column; gap: 23px; } .footer-links { flex-wrap: wrap; gap: 22px; } }
</style>
