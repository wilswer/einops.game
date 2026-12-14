<script lang="ts">
  import { parseRoute } from './router';
  import CourseMap from './ui/CourseMap.svelte';
  import LevelScreen from './ui/LevelScreen.svelte';
  import About from './ui/About.svelte';
  import NotFound from './ui/NotFound.svelte';
  import Footer from './ui/Footer.svelte';
  import TitleTiles from './ui/TitleTiles.svelte';

  let route = $state(parseRoute(window.location.hash));
</script>

<svelte:window
  onhashchange={() => (route = parseRoute(window.location.hash))}
/>

<div class="page">
  <header>
    <TitleTiles />
  </header>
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
  .page {
    max-width: 56rem;
    margin: 0 auto;
    padding: 1.5rem 1.5rem 2rem;
  }
  header {
    margin-bottom: 1.5rem;
  }
</style>
