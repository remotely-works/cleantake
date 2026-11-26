<script lang="ts">
  import LineIcon from './LineIcon.svelte';
</script>

<section class="trust wrap" id="trust" aria-labelledby="trust-heading">
  <div>
    <p class="overline">Your project stays yours</p>
    <h2 class="section-heading" id="trust-heading">CleanTake reads your project. It never commits, pushes, or uploads your work.</h2>
  </div>
  <ul>
    <li><LineIcon name="folder" />Videos are saved outside your repository.</li>
    <li><LineIcon name="approve" />Nothing is exported until you approve it.</li>
    <li><LineIcon name="file" />You keep the editable project files for the next revision.</li>
  </ul>
</section>

<style>
  .trust { display: grid; grid-template-columns: 0.85fr 1.15fr; gap: 90px; align-items: end; padding-block: 88px; border-top: 1px solid var(--line); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 14px; padding: 18px 0; border-bottom: 1px solid var(--line); line-height: 1.6; }
  li:first-child { padding-top: 6px; }
  li:last-child { border: 0; }
  @media (max-width: 900px) { .trust { gap: 40px; } }
  @media (max-width: 620px) { .trust { grid-template-columns: 1fr; gap: 28px; padding-block: 56px; } li { font-size: 15px; } }
</style>
