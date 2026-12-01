<script lang="ts">
  import { createSetupPrompt, harnesses, installationUrl, manualInstallCommands, repositoryUrl, type Harness } from '#lib/installation.js';
  import CopyButton from './CopyButton.svelte';
  import LineIcon from './LineIcon.svelte';
  let harness = $state<Harness>(harnesses[0]);
  const prompt = $derived(createSetupPrompt(harness));
</script>

<section class="setup section" id="start" aria-labelledby="trust-heading">
  <div class="wrap">
    <div class="trust">
      <p class="overline">Your project stays yours</p>
      <h2 class="section-heading" id="trust-heading">One paste to set up. One command to make a video.</h2>
      <ul>
        <li><LineIcon name="check" size={18} />Videos are saved outside your repository.</li>
        <li><LineIcon name="check" size={18} />Nothing is exported until you approve it.</li>
        <li><LineIcon name="check" size={18} />You keep the editable project files for the next revision.</li>
      </ul>
    </div>
    <div class="card">
      <h3 id="install-heading">Set up in one paste.</h3>
      <p class="body-2">Choose your agent and copy the prompt. Paste it into your agent. It checks what your computer needs and asks before it installs anything.</p>
      <fieldset>
        <legend class="field-label">Your agent</legend>
        <div class="agent-track">
          {#each harnesses as option}
            <label class:chosen={harness.id === option.id}>
              <input class="sr-only" type="radio" name="harness" value={option.id} checked={harness.id === option.id} onchange={() => harness = option} />
              {#if harness.id === option.id}
                <span class="chosen-check" aria-hidden="true"><LineIcon name="check" size={14} /></span>
              {/if}
              <span>{option.name}</span>
            </label>
          {/each}
        </div>
      </fieldset>
      {#if harness.id === 'pi'}
        <p class="pi-note" role="note">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.4" />
            <path d="M8 7v4.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            <circle cx="8" cy="4.8" r="0.9" fill="currentColor" />
          </svg>
          <span>CleanTake makes videos in Pi. Clippy in the editor needs Claude Code or Codex.</span>
        </p>
      {/if}
      <label class="field-label" for="setup-prompt">Your setup prompt</label>
      <textarea id="setup-prompt" readonly value={prompt} rows="2" spellcheck="false" aria-describedby="paste-help"></textarea>
      <CopyButton text={prompt} label="Copy setup prompt" successMessage={`Setup prompt for ${harness.name} copied. Paste it into ${harness.name}.`} />
      <p class="note" id="paste-help" role="status">Copying installs nothing. Paste it into {harness.name} and approve the setup there.</p>
      <details class="manual-setup">
        <summary>Prefer manual setup?</summary>
        <div class="manual-content">
          <p>Run this from a permanent folder. If you already have a checkout or installation, use the <a class="text-link" href={installationUrl} target="_blank" rel="noopener noreferrer">setup guide</a> to reuse it.</p>
          <pre>{manualInstallCommands(harness)}</pre>
          <p>{harness.restart} Open the project you want to explain, then send:</p>
          <pre>{harness.firstVideo}</pre>
          <p>CleanTake runs its bundled setup when needed. Keep the editor terminal open; press Ctrl+C to stop it.</p>
        </div>
      </details>
      <p class="note">CleanTake is open source under the MIT License. <a class="text-link" href={repositoryUrl} target="_blank" rel="noopener noreferrer">View on GitHub<span class="sr-only"> (opens in a new tab)</span></a></p>
    </div>
  </div>
</section>

<style>
  .setup { background: var(--surface); }
  .wrap { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 24px; align-items: start; }
  .trust { grid-column: 1 / span 6; display: flex; flex-direction: column; gap: 24px; }
  ul { display: flex; flex-direction: column; gap: 12px; margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: 12px; font-size: 16px; line-height: 24px; }
  .card { grid-column: 8 / span 5; display: flex; flex-direction: column; gap: 14px; min-width: 0; padding: 40px; border-radius: 32px; background: var(--white); }
  h3 { margin: 0; font: 600 24px/32px var(--display); letter-spacing: -0.02em; }
  fieldset { min-width: 0; margin: 4px 0 0; padding: 0; border: 0; }
  legend.field-label { margin: 0 0 8px; padding: 0; }
  .agent-track { display: inline-flex; flex-wrap: wrap; gap: 4px; padding: 4px; border-radius: 999px; background: var(--surface); }
  .agent-track label { display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 16px; border-radius: 999px; color: var(--muted); font-size: 14px; font-weight: 500; cursor: pointer; transition: opacity 200ms, background-color 200ms, color 200ms; }
  .agent-track label:hover { opacity: 0.8; }
  .agent-track label.chosen { background: var(--ink); color: var(--white); }
  .agent-track label:has(input:focus-visible) { outline: 2px solid var(--ink); outline-offset: 3px; }
  .chosen-check { display: inline-flex; color: var(--accent); }
  .field-label { margin: 4px 0 0; color: var(--muted); font-size: 13px; font-weight: 500; line-height: 18px; }
  textarea { display: block; width: 100%; padding: 14px 16px; resize: vertical; border: 0; border-radius: 16px; background: var(--surface); color: var(--ink); font: 400 13px/20px var(--mono); }
  .pi-note { display: flex; align-items: flex-start; gap: 8px; margin: 0; color: var(--ink); font-size: 14px; line-height: 20px; }
  .pi-note svg { flex: none; margin-top: 2px; }
  .note { margin: 0; color: var(--muted); font-size: 13px; line-height: 20px; }
  .card :global(.copy) { margin-top: 4px; }
  .manual-setup { padding-top: 12px; border-top: 1px solid var(--line); font-size: 14px; }
  summary { width: fit-content; font-weight: 500; }
  .manual-content p { margin: 14px 0 10px; color: var(--muted); font-size: 14px; line-height: 20px; }
  pre { overflow-wrap: anywhere; margin: 0; padding: 14px 16px; border-radius: 16px; background: var(--surface); font: 12px/1.8 var(--mono); white-space: pre-wrap; }
  @media (max-width: 991px) { .trust, .card { grid-column: 1 / -1; } .card { margin-top: 32px; } }
  @media (max-width: 640px) { .card { padding: 24px; border-radius: 24px; } h3 { font-size: 28px; line-height: 32px; } textarea { font-size: 14px; } }
</style>
