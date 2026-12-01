<script lang="ts">
  import ClosingCta from '#lib/components/ClosingCta.svelte';
  import EditorDemo from '#lib/components/EditorDemo.svelte';
  import Features from '#lib/components/Features.svelte';
  import FrequentlyAskedQuestions from '#lib/components/FrequentlyAskedQuestions.svelte';
  import Hero from '#lib/components/Hero.svelte';
  import InstallSection from '#lib/components/InstallSection.svelte';
  import Problem from '#lib/components/Problem.svelte';
  import SiteFooter from '#lib/components/SiteFooter.svelte';
  import SiteNavigation from '#lib/components/SiteNavigation.svelte';
  import UseCases from '#lib/components/UseCases.svelte';
  import WhyCleanTake from '#lib/components/WhyCleanTake.svelte';
  import Workflow from '#lib/components/Workflow.svelte';

  const title = 'CleanTake | Don’t just announce your new feature. Show it in a video.';
  const description = 'Turn what your team built into a polished launch video using your project’s real code, complete with narration and music. For software teams using Claude Code, Codex, or Pi.';
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <meta name="theme-color" content="#f5f4f1" />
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
<SiteNavigation />
<main id="main" tabindex="-1">
  <Hero />
  <Problem />
  <UseCases />
  <Workflow />
  <Features />
  <WhyCleanTake />
  <EditorDemo />
  <InstallSection />
  <FrequentlyAskedQuestions />
  <ClosingCta />
</main>
<SiteFooter />
