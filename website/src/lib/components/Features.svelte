<script lang="ts">
  import LineIcon, { type LineIconName } from './LineIcon.svelte';
  const features: { icon: LineIconName; title: string; text: string }[] = [
    {
      icon: 'styles',
      title: 'Story',
      text: 'Build excitement with a launch teaser, explain with a feature walkthrough, show the impact before and after, or cut a vertical social short.'
    },
    {
      icon: 'length',
      title: 'Pace',
      text: 'Keep it short and energetic, or slow down to make a more complex change easy to follow. Choose 30 seconds, three minutes, or anything in between.'
    },
    {
      icon: 'brand',
      title: 'Brand',
      text: 'Use your product’s colours, typography, and assets in a light, dark, or mixed treatment.'
    },
    {
      icon: 'voice',
      title: 'Voice and music',
      text: 'Give the video a voice that fits the moment—clear and reassuring for a walkthrough, or energetic for a launch. Add music to build anticipation and momentum. CleanTake handles both in the same workflow.'
    }
  ];
</script>

<section class="features section" aria-labelledby="features-heading">
  <div class="wrap">
    <div class="heading">
      <p class="overline">Make it yours</p>
      <h2 class="section-heading" id="features-heading">Set the tone for your launch.</h2>
      <p class="lede">Build anticipation, make a complex feature feel simple, or give a small update enough energy to be noticed. Shape the story, pace, look, and sound around the moment—and your brand.</p>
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
