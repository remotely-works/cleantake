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
      <h2 class="section-heading" id="trust-heading">CleanTake reads your project. It never commits, pushes, or uploads your work.</h2>
      <ul>
        <li><LineIcon name="folder" />Videos are saved outside your repository.</li>
        <li><LineIcon name="approve" />Nothing is exported until you approve it.</li>
        <li><LineIcon name="file" />You keep the editable project files for the next revision.</li>
      </ul>
    </div>
    <div class="card">
      <h3 id="install-heading">Set up in one paste.</h3>
      <p class="body-2">Choose your agent and copy the prompt. Paste it into your agent. It checks what your computer needs and asks before it installs anything.</p>
      <fieldset>
        <legend class="sr-only">Which agent do you use?</legend>
        <div class="agent-options">
          {#each harnesses as option}
            <label class:chosen={harness.id === option.id}>
              <input class="sr-only" type="radio" name="harness" value={option.id} checked={harness.id === option.id} onchange={() => harness = option} />
              <span class="logo"><img src={`/images/agents/${option.id}.svg`} alt="" width="16" height="16" /></span>
              <span>{option.name}</span>
            </label>
          {/each}
        </div>
      </fieldset>
      {#if harness.id === 'pi'}<p class="note">CleanTake makes videos in Pi. Clippy in the editor needs Claude Code or Codex.</p>{/if}
      <label class="field-label" for="setup-prompt">Your setup prompt · sets up CleanTake and its editor</label>
      <textarea id="setup-prompt" readonly value={prompt} rows="3" spellcheck="false" aria-describedby="paste-help"></textarea>
      <CopyButton text={prompt} label="Copy setup prompt" successMessage={`Setup prompt for ${harness.name} copied. Paste it into ${harness.name}.`} />
      <p class="note" id="paste-help" role="status">Copying installs nothing. Paste it into {harness.name} and approve the setup there.</p>
      <p class="field-label">Then open your project and send:</p>
      <code>{harness.firstVideo}</code>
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
  .card { grid-column: 8 / span 5; display: flex; flex-direction: column; gap: 16px; min-width: 0; padding: 40px; border-radius: 32px; background: var(--white); }
  h3 { margin: 0; font: 600 40px/44px var(--display); letter-spacing: -0.02em; }
  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
  .agent-options { display: flex; flex-wrap: wrap; gap: 8px; }
  .agent-options label { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px 0 8px; border-radius: 999px; background: var(--surface); font-size: 14px; font-weight: 500; cursor: pointer; transition: opacity 200ms; }
  .agent-options label:hover { opacity: 0.8; }
  .agent-options label.chosen { background: var(--ink); color: var(--white); }
  .agent-options label:has(input:focus-visible) { outline: 2px solid var(--ink); outline-offset: 3px; }
  .logo { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; background: var(--white); }
  .logo img { width: 16px; height: 16px; }
  .field-label { margin: 8px 0 0; font-size: 14px; font-weight: 500; line-height: 20px; }
  textarea { display: block; width: 100%; padding: 14px 16px; resize: vertical; border: 0; border-radius: 16px; background: var(--surface); color: var(--ink); font: 14px/22px var(--body); }
  code { display: block; padding: 14px 16px; overflow-wrap: anywhere; border-radius: 16px; background: var(--surface); font: 13px/20px var(--mono); }
  .note { margin: 0; color: var(--muted); font-size: 14px; line-height: 20px; }
  .card :global(.copy) { margin-top: 8px; }
  .manual-setup { padding-top: 16px; border-top: 1px solid var(--line); font-size: 14px; }
  summary { width: fit-content; font-weight: 500; }
  .manual-content p { margin: 16px 0 12px; color: var(--muted); font-size: 14px; line-height: 20px; }
  pre { overflow-wrap: anywhere; margin: 0; padding: 14px 16px; border-radius: 16px; background: var(--surface); font: 12px/1.8 var(--mono); white-space: pre-wrap; }
  @media (max-width: 991px) { .trust, .card { grid-column: 1 / -1; } .card { margin-top: 32px; } }
  @media (max-width: 640px) { .card { padding: 24px; border-radius: 24px; } h3 { font-size: 32px; line-height: 36px; } textarea { font-size: 16px; } }
</style>
