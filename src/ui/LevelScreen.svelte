<script lang="ts">
  import { courses, progress } from './appState';
  import { findLevel } from '../game/course';
  import type { BuilderState } from '../game/builder';
  import { stepToPython } from '../game/codegen';
  import {
    commit,
    current,
    isSolved,
    reset,
    startSession,
    stars,
    undo,
    type Session,
  } from '../game/session';
  import { formatShape, formatStars } from './format';
  import TensorView from './TensorView.svelte';
  import NotFound from './NotFound.svelte';
  import Workspace from './Workspace.svelte';

  let { id }: { id: string } = $props();

  const ref = $derived(findLevel(courses, id));
  // A fresh session whenever the route names another level.
  let session = $derived<Session | undefined>(ref && startSession(ref.level));

  function onCommit(builder: BuilderState) {
    if (!ref || !session) return;
    session = commit(session, builder);
    if (isSolved(session)) {
      progress.record(id, session.committed.length, ref.level.par);
    }
  }
  function onUndo() {
    if (session) session = undo(session);
  }
  function onReset() {
    if (session) session = reset(session);
  }
</script>

{#if !ref || !session}
  <NotFound message="Level not found" />
{:else}
  {@const { course, chapterIndex, levelIndex, level } = ref}
  {@const chapter = course.file.chapters[chapterIndex]}
  {@const play = session}
  {@const now = current(play)}
  {@const steps = play.committed.length}
  {@const solved = isSolved(play)}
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
      <h2>
        {steps === 0 ? 'Start' : `After step ${steps}`} · shape {formatShape(
          now.tensor.shape,
        )}
      </h2>
      <TensorView
        tensor={now.tensor}
        axes={now.axes.map((a) => a.name)}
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

  {#key level.file.id}
    <Workspace
      {level}
      session={play}
      disabled={solved}
      oncommit={onCommit}
      onundo={onUndo}
      onreset={onReset}
    />
  {/key}

  {#if solved}
    <p class="banner" role="status" data-testid="solved-banner">
      <span class="stars" data-testid="stars">
        {formatStars(stars(steps, level.par))}
      </span>
      Solved in {steps}
      {steps === 1 ? 'step' : 'steps'} (par {level.par})
    </p>
  {/if}

  <section class="steps">
    <p data-testid="step-count">Steps: {steps} · par {level.par}</p>
    {#if steps > 0}
      <ol>
        {#each play.committed as done, i (i)}
          <li><code>{stepToPython(done.step)}</code></li>
        {/each}
      </ol>
    {/if}
  </section>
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
  .banner {
    margin: 1.5rem 0 0;
    padding: 0.75rem 1rem;
    border-radius: 8px;
    background: #e8f5ec;
    color: #1a7f37;
    font-weight: 600;
  }
  .stars {
    margin-right: 0.5rem;
    color: #c98a00;
  }
  .steps {
    margin-top: 1.5rem;
  }
  .steps code {
    font:
      14px ui-monospace,
      monospace;
  }
</style>
