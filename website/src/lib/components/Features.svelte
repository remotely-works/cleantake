<script lang="ts">
  const features = [
    { title: 'Styles', text: 'Explainer, before and after, launch teaser, feature walkthrough, or a vertical social short.', icon: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5zM4 9h16M9 4v5M15 4v5' },
    { title: 'Length', text: '30 seconds to 3 minutes, or any length you set.', icon: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 9v4l2.5 1.5M10 2.5h4' },
    { title: 'Look', text: 'Light, dark, mixed, or your product’s own colours.', icon: 'M12 21a9 9 0 1 1 9-9c0 2.5-2 3.5-3.5 3.5H15a1.5 1.5 0 0 0-1 2.6A1.7 1.7 0 0 1 12 21ZM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01' },
    { title: 'Voice', text: 'None, ElevenLabs, a free local voice (Kokoro), or your own recording. Music is optional and is added only with your approval.', icon: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21' }
  ];
</script>

<section class="features section" aria-labelledby="features-heading">
  <div class="wrap">
    <div class="heading">
      <p class="overline">Make it yours</p>
      <h2 class="section-heading" id="features-heading">Set the style, length, look, and voice.</h2>
    </div>
    <ul>
      {#each features as feature}
        <li>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={feature.icon} /></svg>
          <h3 class="title-3">{feature.title}</h3>
          <p class="body-2">{feature.text}</p>
        </li>
      {/each}
    </ul>
  </div>
</section>

<style>
  .features { background: var(--surface); }
  .wrap { display: flex; flex-direction: column; gap: 56px; }
  ul { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px; margin: 0; padding: 0; list-style: none; }
  li { display: flex; flex-direction: column; gap: 12px; padding: 32px; border-radius: 32px; background: var(--white); }
  svg { width: 32px; height: 32px; color: var(--ink); }
  h3 { padding-top: 24px; }
  @media (max-width: 1100px) { ul { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 640px) { .wrap { gap: 40px; } ul { grid-template-columns: 1fr; } li { padding: 24px; border-radius: 24px; } h3 { padding-top: 12px; } }
</style>
