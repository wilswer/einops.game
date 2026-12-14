<script lang="ts">
  import { courses } from './appState';
  import { findLevel } from '../game/course';
  import { formatShape } from './format';
  import TensorView from './TensorView.svelte';
  import NotFound from './NotFound.svelte';

  let { id }: { id: string } = $props();

  const ref = $derived(findLevel(courses, id));
</script>

{#if !ref}
  <NotFound message="Level not found" />
{:else}
  {@const { course, chapterIndex, levelIndex, level } = ref}
  {@const chapter = course.file.chapters[chapterIndex]}
  <p><a href="#/">← Course map</a></p>
  <h1>{level.file.title}</h1>
  <p class="header" data-testid="level-header">
    {course.file.title} · Chapter {chapterIndex}: {chapter.title} · Level {levelIndex +
      1} · par {level.par}
  </p>
  {#if level.file.intro}
    <p class="intro">{level.file.intro}</p>
  {/if}

  <div class="views">
    <section>
      <h2>Start · shape {formatShape(level.start.shape)}</h2>
      <TensorView
        tensor={level.start}
        axes={level.startAxes.map((a) => a.name)}
        originCount={level.start.values.length}
        renderer={level.renderer}
      />
    </section>
    <section>
      <h2>Target · shape {formatShape(level.target.shape)}</h2>
      <TensorView
        tensor={level.target}
        originCount={level.start.values.length}
        renderer={level.renderer}
      />
    </section>
  </div>
  <!-- Task 14: drag workspace and play loop go below the views -->
{/if}

<style>
  .header {
    color: #666;
  }
  .intro {
    max-width: 40rem;
  }
  .views {
    display: flex;
    flex-wrap: wrap;
    gap: 3rem;
  }
  h2 {
    font-size: 1rem;
    font-weight: 600;
  }
</style>
