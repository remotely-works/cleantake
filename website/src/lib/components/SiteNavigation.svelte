<script lang="ts">
  import { onMount } from 'svelte';
  import Brand from './Brand.svelte';

  const cloudUrl = 'https://app.cleantake.dev';

  let hidden = $state(false);
  let menuOpen = $state(false);

  onMount(() => {
    let lastY = window.scrollY;
    function onScroll() {
      const y = window.scrollY;
      if (!menuOpen) hidden = y > 96 && y > lastY;
      lastY = y;
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  });

  function closeMenu() { menuOpen = false; }
</script>

<header class="masthead" class:hidden>
  <nav class="wrap" aria-label="Main navigation">
    <div class="pill">
      <Brand />
      <div class="links">
        <a href="/#how">How it works</a>
        <a href="/changelog">Changelog</a>
      </div>
      <div class="actions">
        <a class="button button-light on-white cta" href={cloudUrl}>Log in to Cloud</a>
        <a class="button button-primary cta" href="/#start">Set up CleanTake</a>
      </div>
      <button class="menu" type="button" aria-expanded={menuOpen} aria-controls="nav-sheet" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onclick={() => menuOpen = !menuOpen}>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
          {#if menuOpen}<path d="m5 5 10 10M15 5 5 15" />{:else}<path d="M3.5 7h13M3.5 13h13" />{/if}
        </svg>
      </button>
    </div>
    {#if menuOpen}
      <div class="sheet" id="nav-sheet">
        <a href="/#how" onclick={closeMenu}>How it works</a>
        <a href="/changelog" onclick={closeMenu}>Changelog</a>
        <a class="button button-light on-white" href={cloudUrl} onclick={closeMenu}>Log in to CleanTake Cloud</a>
        <a class="button button-primary" href="/#start" onclick={closeMenu}>Set up CleanTake</a>
      </div>
    {/if}
  </nav>
</header>

<style>
  .masthead { position: fixed; top: 0; left: 0; right: 0; z-index: 20; padding-top: 16px; transition: transform 300ms cubic-bezier(0.45, 0, 0.55, 1); }
  .masthead.hidden { transform: translateY(-120%); }
  .pill { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 24px; height: 64px; padding: 0 12px 0 24px; border: 1px solid var(--line); border-radius: 999px; background: rgb(255 255 255 / 0.72); -webkit-backdrop-filter: saturate(140%) blur(18px); backdrop-filter: saturate(140%) blur(18px); }
  .links { display: flex; align-items: center; gap: 32px; }
  .actions { display: flex; align-items: center; gap: 8px; }
  .links a { font-size: 16px; font-weight: 500; transition: opacity 200ms; }
  .links a:hover { opacity: 0.8; }
  .menu { display: none; flex: none; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: var(--ink); color: var(--white); }
  .menu svg { width: 20px; height: 20px; }
  .sheet { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; padding: 12px; border: 1px solid var(--line); border-radius: 24px; background: var(--white); box-shadow: 0 8px 24px rgb(12 10 8 / 0.08); }
  .sheet > a:not(.button) { padding: 12px; font-weight: 500; }
  .sheet .button { margin-top: 8px; }
  @media (max-width: 1020px) {
    .links, .actions { display: none; }
    .menu { display: inline-flex; }
  }
  @media (max-width: 640px) {
    nav { padding-inline: 12px; }
    .pill { height: 56px; padding: 0 6px 0 16px; }
  }
</style>
