<script lang="ts">
  const cases = [
    {
      title: 'Pull request walkthrough',
      text: 'Show reviewers why the change exists before they read the diff.',
      image: 'editor-selected-v1', width: 172, left: -7, top: -12,
      alt: 'A video scene open in the real CleanTake editor.',
      tag: 'MP4 + matching thumbnail', tagAt: 'bottom-right'
    },
    {
      title: 'Team changelog',
      text: 'Give teammates a short video of what shipped.',
      image: 'editor-selected-v1', width: 233, left: -28, top: -106,
      alt: 'The CleanTake timeline with scene, text, and audio tracks.',
      tag: '30 seconds to 3 minutes', tagAt: 'top-left'
    },
    {
      title: 'Release demo',
      text: 'Walk users through a new feature, step by step.',
      image: 'editor-selected-detail-v1', width: 125, left: -2, top: 0,
      alt: 'Clippy in the CleanTake editor with an edit request.',
      tag: 'Editable project files', tagAt: 'bottom-left'
    }
  ];
</script>

<section class="use-cases section" id="why" aria-labelledby="use-cases-heading">
  <div class="wrap">
    <div class="heading">
      <p class="overline">What to make</p>
      <h2 class="section-heading" id="use-cases-heading">Explaining a change takes <span class="mark">longer than making it.</span></h2>
      <p class="lede">Reviewers read the diff without the context behind it. Teammates miss what shipped. A clean demo means a screen recorder, retakes, and an editor nobody on the team knows.</p>
    </div>
    <div class="cards">
      {#each cases as item}
        <article>
          <div class="frame">
            <img src={`/images/${item.image}-1200.webp`} alt={item.alt} loading="lazy" decoding="async" style:width={`${item.width}%`} style:left={`${item.left}%`} style:top={`${item.top}%`} />
            <span class={`chip fragment ${item.tagAt}`}><i></i>{item.tag}</span>
          </div>
          <div class="text">
            <h3 class="title-3">{item.title}</h3>
            <p class="body-2">{item.text}</p>
          </div>
        </article>
      {/each}
    </div>
  </div>
</section>

<style>
  .use-cases { background: var(--white); }
  .wrap { display: flex; flex-direction: column; gap: 56px; }
  .cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
  article { display: flex; flex-direction: column; gap: 16px; padding: 12px 12px 32px; border-radius: 32px; background: var(--surface); }
  .frame { position: relative; aspect-ratio: 10 / 7; overflow: hidden; border-radius: 24px; background: var(--frame); }
  .frame img { position: absolute; display: block; max-width: none; height: auto; }
  .fragment { position: absolute; z-index: 1; height: auto; padding: 8px 12px; border-radius: 16px; font-size: 13px; line-height: 18px; box-shadow: 0 8px 24px rgb(43 42 65 / 0.12); }
  .top-left { left: 16px; top: 16px; }
  .bottom-left { left: 16px; bottom: 16px; }
  .bottom-right { right: 16px; bottom: 16px; }
  .text { display: flex; flex-direction: column; gap: 12px; padding: 8px 20px 0; }
  @media (max-width: 991px) { .cards { grid-template-columns: minmax(0, 560px); } }
  @media (max-width: 640px) { .wrap { gap: 40px; } }
</style>
