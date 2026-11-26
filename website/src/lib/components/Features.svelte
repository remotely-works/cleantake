<script lang="ts">
  import LineIcon, { type LineIconName } from './LineIcon.svelte';
  const features: { icon: LineIconName; title: string; text: string }[] = [
    { icon: 'styles', title: 'Styles', text: 'Explainer, before and after, launch teaser, feature walkthrough, or a vertical social short.' },
    { icon: 'length', title: 'Length', text: '30 seconds to 3 minutes, or any length you set.' },
    { icon: 'look', title: 'Look', text: 'Light, dark, mixed, or your product’s own colours.' },
    { icon: 'voice', title: 'Voice', text: 'None, ElevenLabs, a free local voice (Kokoro), or your own recording. Music is optional and is added only with your approval.' }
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
          <LineIcon name={feature.icon} size={32} />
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
  h3 { padding-top: 24px; }
  @media (max-width: 1100px) { ul { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 640px) { .wrap { gap: 40px; } ul { grid-template-columns: 1fr; } li { padding: 24px; border-radius: 24px; } h3 { padding-top: 12px; } }
</style>
