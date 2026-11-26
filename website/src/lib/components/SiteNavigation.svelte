<script lang="ts">
  import Brand from './Brand.svelte';
</script>

<nav class="nav wrap" aria-label="Main navigation">
  <div class="brand-line"><Brand /><span class="byline">by Remotely</span></div>
  <div class="nav-links">
    <a class="nav-link" href="#how">How it works</a>
    <a class="nav-link" href="#editor">The editor</a>
    <a class="nav-cta" href="#start"><span>Set up<span class="cta-name">{' CleanTake'}</span></span></a>
  </div>
</nav>

<style>
  .nav { display: flex; align-items: center; justify-content: space-between; gap: 24px; min-height: 72px; }
  .brand-line { display: flex; align-items: baseline; gap: 10px; }
  .byline { color: var(--muted); font-size: 13px; white-space: nowrap; }
  .nav-links { display: flex; align-items: center; gap: 30px; font-size: 14px; }
  .nav-link { color: var(--ink); text-underline-offset: 5px; }
  .nav-link:hover { text-decoration: underline; }
  .nav-cta { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 10px 18px; border-radius: 6px; background: var(--ink); color: white; font-size: 13px; font-weight: 500; transition: background 180ms, color 180ms; }
  .nav-cta:hover { background: var(--accent); color: var(--ink); }
  @media (max-width: 700px) { .nav { min-height: 70px; gap: 16px; } .nav-links { gap: 16px; } .nav-link { display: none; } .nav-cta { padding-inline: 15px; white-space: nowrap; } .cta-name { display: none; } }
</style>
