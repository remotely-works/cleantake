<script lang="ts">
  import { createSetupPrompt, harnesses, installationUrl, manualInstallCommands, type Harness } from '#lib/installation.js';
  import CopyButton from './CopyButton.svelte';
  let harness = $state<Harness>(harnesses[0]);
  let includeEditor = $state(true);
  const prompt = $derived(createSetupPrompt(harness, includeEditor));
</script>

<section class="setup" id="start" aria-labelledby="install-heading">
  <div class="wrap setup-grid">
    <div class="setup-intro">
      <h2 class="section-heading" id="install-heading">Let your agent<br />handle setup.</h2>
      <p>Choose the agent on your computer. Copy the prompt and paste it into a local session. It checks the requirements and sets up CleanTake with your permission.</p>
      <p class="setup-expectation">One click copies the instructions. Your agent runs them after you paste and approve them.</p>
      <p class="access-note">CleanTake is currently private. You need access to the GitHub repository before you can install it.</p>
      <a class="text-link" href={installationUrl} target="_blank" rel="noopener noreferrer">Read the setup guide<span class="sr-only"> (opens GitHub in a new tab)</span></a>
    </div>
    <div class="setup-panel">
      <fieldset>
        <legend>Which agent do you use?</legend>
        <div class="agent-options">
          {#each harnesses as option}
            <label class:chosen={harness.id === option.id}>
              <input class="sr-only" type="radio" name="harness" value={option.id} checked={harness.id === option.id} onchange={() => harness = option} />
              <span>{option.name}</span>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m3 8 3 3 7-7" /></svg>
            </label>
          {/each}
        </div>
      </fieldset>
      <label class="editor-option"><input type="checkbox" bind:checked={includeEditor} /><span>Include the visual editor<small>The skill also works on its own.</small></span></label>
      {#if harness.id === 'pi' && includeEditor}<p class="pi-note">The skill runs in Pi. Clippy in the editor currently needs Codex or Claude Code.</p>{/if}
      <label class="prompt-label" for="setup-prompt">Your setup prompt</label>
      <textarea id="setup-prompt" readonly value={prompt} rows="5" spellcheck="false" aria-describedby="paste-help"></textarea>
      <div class="copy-action"><CopyButton text={prompt} label="Copy setup prompt" successMessage={`Setup prompt for ${harness.name} copied. Paste it into a local agent session.`} /></div>
      <p class="paste-help" id="paste-help" role="status">Paste into {harness.name}. {includeEditor ? 'Includes the local editor.' : 'Installs the skill only.'}</p>
      <details class="manual-setup">
        <summary>Prefer manual setup?</summary>
        <div class="manual-content">
          <p>Run this from a permanent folder. If you already have a checkout or installation, use the <a class="text-link" href={installationUrl} target="_blank" rel="noopener noreferrer">setup guide</a> to reuse it.</p>
          <pre>{manualInstallCommands(harness)}</pre>
          <p>{harness.restart} Open the project you want to explain, then send:</p>
          <pre>{harness.firstVideo}</pre>
          <p>CleanTake runs its bundled setup when needed. The editor has separate setup steps in the guide.</p>
        </div>
      </details>
    </div>
  </div>
</section>

<style>
  .setup { padding: 88px 0; background: var(--surface); }
  .setup-grid { display: grid; grid-template-columns: 0.85fr 1.15fr; gap: 90px; align-items: start; }
  .setup-intro { padding-top: 14px; }
  .setup-intro > p { max-width: 400px; margin: 24px 0 0; color: var(--muted); }
  .setup-intro > .setup-expectation { font-size: 14px; }
  .setup-intro > .access-note { margin: 30px 0 19px; padding-left: 15px; border-left: 2px solid var(--ink); color: var(--ink); font-size: 14px; }
  .setup-intro > a { font-size: 14px; }
  .setup-panel { min-width: 0; padding: 32px; border: 1px solid var(--line); border-radius: 12px; background: white; }
  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
  legend { padding: 0; margin-bottom: 14px; font-size: 17px; font-weight: 600; }
  .agent-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .agent-options label { position: relative; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 56px; padding: 10px 6px; border: 1px solid var(--line); border-radius: 6px; font-size: 13px; font-weight: 400; text-align: center; cursor: pointer; transition: background 180ms, border-color 180ms, color 180ms; }
  .agent-options label:hover { background: var(--surface); }
  .agent-options label.chosen { background: var(--accent); border-color: var(--accent); color: var(--ink); }
  .agent-options label:has(input:focus-visible) { outline: 2px solid var(--ink); outline-offset: 4px; }
  .agent-options svg { flex-shrink: 0; width: 14px; height: 14px; opacity: 0; }
  .agent-options .chosen svg { opacity: 1; }
  .editor-option { display: flex; align-items: start; gap: 10px; margin: 22px 0; font-size: 14px; cursor: pointer; }
  .editor-option input { flex-shrink: 0; width: 18px; height: 18px; margin: 3px 0 0; accent-color: var(--accent); }
  .editor-option small { display: block; margin-top: 3px; color: var(--muted); font-size: 12px; }
  .pi-note { padding: 12px 14px; border-radius: 8px; background: var(--surface); color: var(--muted); font-size: 12px; }
  .prompt-label { display: block; margin-bottom: 10px; font-size: 13px; font-weight: 600; }
  textarea { display: block; width: 100%; min-height: 140px; max-height: 460px; padding: 15px; resize: vertical; border: 1px solid var(--line); border-radius: 6px; background: #fafaf8; color: var(--muted); font-size: 13px; line-height: 1.75; }
  .copy-action { display: grid; margin-top: 16px; }
  .copy-action :global(.copy) { width: 100%; }
  .paste-help { margin: 11px 0 0; color: var(--muted); font-size: 12px; text-align: center; }
  .manual-setup { margin-top: 24px; padding-top: 19px; border-top: 1px solid var(--line); font-size: 13px; }
  summary { width: fit-content; font-weight: 500; }
  .manual-content p { margin: 16px 0 12px; color: var(--muted); font-size: 12px; }
  pre { overflow-wrap: anywhere; margin: 0; padding: 14px; border-radius: 8px; background: var(--surface); font: 11px/1.9 ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre-wrap; }
  @media (max-width: 1000px) { .setup-grid { gap: 40px; } .setup-panel { padding: 25px; } .agent-options { gap: 6px; } .agent-options label { font-size: 12px; } }
  @media (max-width: 700px) {
    .setup { padding: 58px 0; }
    .setup-grid { grid-template-columns: 1fr; gap: 30px; }
    .setup-intro { padding: 0; }
    .setup-intro > p { max-width: 100%; }
    .setup-panel { padding: 23px; }
    textarea { min-height: 165px; font-size: 16px; line-height: 1.6; }
  }
  @media (max-width: 360px) { .setup-panel { padding: 17px; } .agent-options label { gap: 3px; padding-inline: 3px; font-size: 11px; } }
</style>
