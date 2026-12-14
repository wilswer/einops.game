<script lang="ts">
  import { parseRoute } from './router';
  import CourseMap from './ui/CourseMap.svelte';
  import LevelScreen from './ui/LevelScreen.svelte';
  import About from './ui/About.svelte';
  import NotFound from './ui/NotFound.svelte';
  import Footer from './ui/Footer.svelte';

  let route = $state(parseRoute(window.location.hash));
</script>

<svelte:window
  onhashchange={() => (route = parseRoute(window.location.hash))}
/>

<div class="page">
  <main>
    {#if route.page === 'map'}
      <CourseMap />
    {:else if route.page === 'level'}
      <LevelScreen id={route.id} />
    {:else if route.page === 'about'}
      <About />
    {:else}
      <NotFound />
    {/if}
  </main>
  <Footer />
</div>

<style>
  :global(body) {
    margin: 0;
    font-family:
      system-ui,
      -apple-system,
      'Segoe UI',
      Roboto,
      sans-serif;
    color: #222;
    background: #fff;
    line-height: 1.5;
  }
  .page {
    max-width: 56rem;
    margin: 0 auto;
    padding: 2rem 1.5rem;
  }
  :global(a) {
    color: #2457c5;
  }
</style>
