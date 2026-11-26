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

<button class="copy button button-lg button-primary" disabled={copying} aria-busy={copying} onclick={copy}>
  {copying ? 'Copying…' : copied ? 'Copied' : failed ? 'Try copying again' : label}
</button>
<span class="sr-only" role="status">{message}</span>

<style>
  .copy { width: 100%; }
  .copy:disabled { opacity: 0.4; }
</style>
