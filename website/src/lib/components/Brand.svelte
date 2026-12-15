<script lang="ts">
  let { footer = false }: { footer?: boolean } = $props();
</script>

<a class="brand" class:footer href="/#top" aria-label="CleanTake by Remotely, home">
  <svg class="logo-mark" viewBox="0 0 26 30" fill="none" stroke="currentColor" stroke-width="2.55" stroke-linecap="round" aria-hidden="true"><path d="M11 1.5 4.5 28.5M21.5 1.5 15 28.5" /></svg>
  <span class="lockup">
    <span class="wordmark">cleantake</span>
    <span class="endorsement">by Remotely</span>
  </span>
</a>

<style>
  .brand { display: inline-flex; align-items: center; gap: 15px; color: inherit; }
  .logo-mark { flex: none; width: 26px; height: 30px; }
  .lockup { display: inline-flex; align-items: baseline; gap: 8px; }
  .wordmark { font: 600 24px/24px var(--display); letter-spacing: -0.02em; }
  .endorsement { color: var(--muted); font-size: 12px; font-weight: 500; line-height: 14px; letter-spacing: 0; }
  .footer { gap: 12px; }
  .footer .logo-mark { width: 21px; height: 24px; }
  .footer .wordmark { font-size: 20px; line-height: 20px; }
  .footer .endorsement { color: var(--on-dark-muted); font-size: 11px; }
  @media (max-width: 640px) {
    .brand { gap: 12px; }
    .lockup { flex-direction: column; align-items: flex-start; gap: 2px; }
    .wordmark { font-size: 20px; line-height: 20px; }
    .endorsement { font-size: 11px; }
  }
</style>
