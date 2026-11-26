<script lang="ts">
  import EditorDemo from '#lib/components/EditorDemo.svelte';
  import Hero from '#lib/components/Hero.svelte';
  import Features from '#lib/components/Features.svelte';
  import FrequentlyAskedQuestions from '#lib/components/FrequentlyAskedQuestions.svelte';
  import Trust from '#lib/components/Trust.svelte';
  import InstallSection from '#lib/components/InstallSection.svelte';
  import SiteFooter from '#lib/components/SiteFooter.svelte';
  import SiteNavigation from '#lib/components/SiteNavigation.svelte';
  import UseCases from '#lib/components/UseCases.svelte';
  import Workflow from '#lib/components/Workflow.svelte';

  const title = 'CleanTake | Explain your change on video, without recording it';
  const description = 'Ask Claude Code, Codex, or Pi for a short video of a pull request, changelog, or release. CleanTake builds it from your project’s real code.';
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <meta name="theme-color" content="#ffffff" />
  <link rel="canonical" href="https://cleantake.dev/" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="CleanTake" />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <meta property="og:url" content="https://cleantake.dev/" />
  <meta property="og:image" content="https://cleantake.dev/images/cleantake-editor-social.jpg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="The real CleanTake editor with a selected title, editing request, and timeline." />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="https://cleantake.dev/images/cleantake-editor-social.jpg" />
  <meta name="twitter:title" content={title} />
  <meta name="twitter:description" content={description} />
</svelte:head>

<a class="skip-link" href="#main">Skip to content</a>
<div id="top"></div>
<header class="masthead"><SiteNavigation /></header>
<div class="page-frame">
  <main id="main" tabindex="-1">
    <Hero />
    <UseCases />
    <Workflow />
    <Features />
    <EditorDemo />
    <FrequentlyAskedQuestions />
    <Trust />
    <InstallSection />
  </main>
  <SiteFooter />
</div>

<style>
  .masthead { position: sticky; top: 0; z-index: 20; border-bottom: 1px solid var(--line); background: var(--white); }
  .page-frame { background: var(--ink); }
  main { border-radius: 0 0 24px 24px; background: var(--white); }
</style>
