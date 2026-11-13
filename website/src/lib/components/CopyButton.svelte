<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  let { text, label = 'Copy commands', successMessage = 'Copied to clipboard.' }: { text: string; label?: string; successMessage?: string } = $props();
  let copied = $state(false);
  let copying = $state(false);
  let failed = $state(false);
  let message = $state('');
  let resetTimer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    text;
    clearTimeout(resetTimer);
    copied = false;
    failed = false;
    message = '';
  });

  async function copy() {
    const value = text;
    copying = true;
    copied = false;
    failed = false;
    message = '';
    let textarea: HTMLTextAreaElement | undefined;
    const focus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    try {
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.setAttribute('aria-hidden', 'true');
        document.body.append(textarea);
        textarea.select();
        if (!document.execCommand('copy')) throw new Error('Clipboard permission was denied');
      }
      if (text === value) {
        copied = true;
        message = successMessage;
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => { copied = false; }, 2400);
      }
    } catch {
      if (text === value) {
        failed = true;
        message = 'Copy is unavailable. Select the text and copy it manually.';
      }
    } finally {
      textarea?.remove();
      copying = false;
      if (textarea) {
        await tick();
        focus?.focus({ preventScroll: true });
      }
    }
  }

  onDestroy(() => clearTimeout(resetTimer));
</script>

<button class="copy" disabled={copying} aria-busy={copying} onclick={copy}>
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    {#if copied}<path d="m4 10 4 4 8-8" />{:else}<rect x="7" y="7" width="9" height="10" rx="2" /><path d="M12 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />{/if}
  </svg>
  {copying ? 'Copying…' : copied ? 'Copied' : failed ? 'Try copying again' : label}
</button>
<span class="sr-only" role="status">{message}</span>

<style>
  .copy { display: inline-flex; justify-content: center; align-items: center; gap: 9px; min-height: 48px; padding: 12px 20px; border: 0; border-radius: 6px; background: var(--accent); color: var(--ink); font-size: 15px; font-weight: 400; transition: background 180ms; }
  .copy:hover { background: var(--accent-hover); }
  .copy:disabled { opacity: 0.7; }
  svg { flex-shrink: 0; width: 18px; height: 18px; }
</style>
