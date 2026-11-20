<script lang="ts">
  const title = 'The Door | a CleanTake film';
  const description = 'One door. Ten thousand founders. One bouncer. An 18-second trailer in which every quoted line is something Poke said at the door.';
  const pageUrl = 'https://cleantake.dev/films/the-door';
  const videoUrl = 'https://cleantake.dev/films/the-door/video';
  const posterUrl = 'https://cleantake.dev/films/the-door.jpg';

  const cards = [
    { kind: 'title card', line: 'One door.' },
    { kind: 'title card', line: 'Ten thousand founders.' },
    { kind: 'title card', line: 'One bouncer.' },
    { kind: 'the door', line: '“$45, final. that’s my ceiling”' },
    { kind: 'the door', line: '“take it or leave it”' },
    { kind: 'the door', line: '“you don’t get to swap coats and rejoin the line”' },
    { kind: 'the door', line: '“i am the door, man”' },
    { kind: 'the door', line: '“even if god himself posted it”' },
    { kind: 'title card', line: 'The Door' },
    { kind: 'end card', line: 'Not a penny more on this earth.' }
  ];
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <meta name="robots" content="noindex" />
  <meta name="theme-color" content="#0c0a08" />
  <link rel="canonical" href={pageUrl} />
  <meta property="og:type" content="video.other" />
  <meta property="og:site_name" content="CleanTake" />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <meta property="og:url" content={pageUrl} />
  <meta property="og:image" content={posterUrl} />
  <meta property="og:video" content={videoUrl} />
  <meta property="og:video:type" content="video/mp4" />
  <meta property="og:video:width" content="1280" />
  <meta property="og:video:height" content="720" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content={posterUrl} />
</svelte:head>

<div class="screening">
  <header>
    <a class="home" href="/" aria-label="CleanTake home">
      <span class="mark" aria-hidden="true"></span>
      cleantake
    </a>
    <span class="label">Film · 18 seconds</span>
  </header>

  <main>
    <!-- svelte-ignore a11y_media_has_caption -->
    <video controls playsinline preload="metadata" poster="/films/the-door.jpg" aria-describedby="shot-list">
      <source src="/films/the-door/video" type="video/mp4" />
    </video>

    <h1>The Door</h1>
    <p class="logline">One door. Ten thousand founders. One bouncer. Every quoted line is something Poke said at the door. We only did the lighting.</p>

    <section id="shot-list" aria-labelledby="shot-list-title">
      <h2 id="shot-list-title">Shot list</h2>
      <ol>
        {#each cards as card}
          <li><span class="kind">{card.kind}</span><span class="line">{card.line}</span></li>
        {/each}
      </ol>
      <p class="credit">This November · a CleanTake picture · starring Poke</p>
    </section>
  </main>
</div>

<style>
  .screening { min-height: 100vh; background: var(--ink); color: var(--white); padding: 28px clamp(16px, 5vw, 64px) 72px; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 16px; max-width: 960px; margin: 0 auto 32px; }
  .home { display: inline-flex; align-items: center; gap: 9px; font-size: 22px; font-weight: 700; letter-spacing: -1.2px; }
  .mark { display: inline-block; width: 19px; height: 19px; border-inline: 5px solid currentColor; transform: skew(-16deg); }
  .label { color: #a3a199; font-size: 14px; white-space: nowrap; }
  main { max-width: 960px; margin: 0 auto; }
  video { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: 14px; background: #000; }
  h1 { margin: 36px 0 10px; font: 700 clamp(40px, 8vw, 76px) / 1 var(--display); letter-spacing: -0.04em; }
  .logline { max-width: 60ch; margin: 0; color: #cfcdc5; font-size: 18px; }
  section { margin-top: 48px; padding-top: 28px; border-top: 1px solid #2b2925; }
  h2 { margin: 0 0 16px; color: var(--accent); font-size: 14px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
  ol { margin: 0; padding: 0; list-style: none; counter-reset: card; }
  li { display: grid; grid-template-columns: 2.2em 7.5em 1fr; gap: 8px; padding: 10px 0; border-bottom: 1px solid #1d1b18; counter-increment: card; }
  li::before { content: counter(card, decimal-leading-zero); color: #6b6a64; font-variant-numeric: tabular-nums; }
  .kind { color: #a3a199; font-size: 14px; align-self: center; }
  .line { font-size: 18px; overflow-wrap: anywhere; }
  .credit { margin: 28px 0 0; color: #a3a199; font-size: 14px; }
  .home:focus-visible { outline-color: var(--white); }
  @media (max-width: 520px) {
    li { grid-template-columns: 2.2em 1fr; }
    .kind { grid-column: 2; }
    .line { grid-column: 2; }
  }
</style>
