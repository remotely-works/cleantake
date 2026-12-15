<script lang="ts">
  import SiteNavigation from '#lib/components/SiteNavigation.svelte';
  import SiteFooter from '#lib/components/SiteFooter.svelte';
  import releases from '#lib/releases.json';

  const latest = releases.find(release => release.date);
  const dates = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });
</script>

<svelte:head>
  <title>Changelog | CleanTake</title>
  <meta name="description" content="What changed in each version of the CleanTake plugin for Claude Code, Codex and Pi." />
  <link rel="canonical" href="https://cleantake.dev/changelog" />
  <link rel="alternate" type="application/json" href="/changelog.json" title="CleanTake release notes" />
</svelte:head>

<a class="skip-link" href="#main">Skip to content</a>
<SiteNavigation />
<main id="main" tabindex="-1">
  <header>
    <div class="wrap">
      <h1 class="display">CleanTake <span class="mark">changelog</span></h1>
      <p class="lede">What’s changed in the plugin for Claude Code, Codex and Pi.</p>
      <div class="links">
        {#if latest}<a class="text-link" href={`#v${latest.version}`}>Latest release · v{latest.version}</a>{/if}
        <a class="text-link" href="/changelog.json" rel="external">Release notes as JSON</a>
        <a class="text-link" href="/version.json" rel="external">Latest version as JSON</a>
      </div>
    </div>
  </header>
  <div class="wrap history">
    {#each releases as release (release.version)}
      <article id={`v${release.version}`}>
        <div>
          <a class="version" href={`#v${release.version}`}>v{release.version}</a>
          <p class="overline">
            {#if release.date}<time datetime={release.date}>{dates.format(new Date(release.date))}</time>{:else}Upcoming{/if}
          </p>
        </div>
        <div>
          <h2>{release.title}</h2>
          {#each release.changes as change}<p>{change}</p>{/each}
        </div>
      </article>
    {/each}
  </div>
</main>
<SiteFooter />

<style>
  header { padding-block: 160px 72px; background: var(--surface); }
  .wrap { max-width: 1080px; }
  .lede { margin: 20px 0 0; }
  .links { display: flex; flex-wrap: wrap; gap: 12px 28px; margin-top: 32px; }
  .history { padding-block: 16px 80px; }
  article { display: grid; grid-template-columns: 1fr 3fr; gap: 24px; padding-block: 48px; scroll-margin-top: 96px; }
  article + article { border-top: 1px solid var(--line); }
  .version { font: 600 24px/32px var(--display); letter-spacing: -0.02em; }
  .version:hover { text-decoration: underline; }
  .overline { margin-top: 8px; }
  h2 { margin: 0; font: 600 32px/1.15 var(--display); letter-spacing: -0.02em; text-wrap: balance; }
  article p:not(.overline) { margin: 16px 0 0; max-width: 68ch; color: var(--ink-soft); }
  @media (max-width: 640px) {
    header { padding-block: 120px 48px; }
    article { grid-template-columns: 1fr; gap: 16px; padding-block: 32px; }
    article > div:first-child { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px 16px; }
    .version { font-size: 20px; }
    h2 { font-size: 26px; }
  }
</style>
