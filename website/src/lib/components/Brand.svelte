<script lang="ts">
  let { compact = false }: { compact?: boolean } = $props();
</script>

<a class="brand" class:compact href="#top" aria-label="CleanTake home">
  <span class="brand-mark" aria-hidden="true"></span>
  cleantake
</a>

<style>
  .brand { display: flex; align-items: center; gap: 10px; font-size: 28px; font-weight: 700; letter-spacing: -1.5px; }
  .brand-mark { display: inline-block; width: 25px; height: 24px; border-inline: 7px solid currentColor; transform: skew(-16deg); }
  .compact { font-size: 22px; }
  .compact .brand-mark { width: 19px; height: 19px; border-inline-width: 5px; }
  @media (max-width: 620px) { .brand { font-size: 25px; } .compact { font-size: 22px; } }
</style>
