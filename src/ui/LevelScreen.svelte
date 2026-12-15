<script lang="ts">
  import { courses, progress } from './appState';
  import { findLevel, nextLevelId } from '../game/course';
  import type { BuilderState } from '../game/builder';
  import { stepToPython } from '../game/codegen';
  import {
    commit,
    isSolved,
    reset,
    startSession,
    undo,
    type Session,
  } from '../game/session';
  import Board from './Board.svelte';
  import SolvedBanner from './SolvedBanner.svelte';
  import NotFound from './NotFound.svelte';
  import IntroPanel from './IntroPanel.svelte';
  import Hints from './Hints.svelte';

  let { id }: { id: string } = $props();

  const ref = $derived(findLevel(courses, id));
  // A fresh session whenever the route names another level.
  let session = $derived<Session | undefined>(ref && startSession(ref.level));

  // A level opens at its top, where the intro is. The hash route matches no
  // element, so the browser would keep the last page's scroll position.
  $effect(() => {
    void id;
    window.scrollTo(0, 0);
  });

  function onCommit(builder: BuilderState) {
    if (!ref || !session) return;
    session = commit(session, builder);
    if (isSolved(session)) {
      progress.record(id, session.commits, ref.level.par);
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
  {@const steps = play.committed.length}
  {@const commits = play.commits}
  {@const solved = isSolved(play)}
  <p class="back"><a href="#/">← Course map</a></p>
  <h1>{level.file.title}</h1>
  <p class="header" data-testid="level-header">
    {course.file.title} · Chapter {chapterIndex}: {chapter.title} · Level {levelIndex +
      1} · <span class="par">par {level.par}</span>
  </p>
  {#key level.file.id}
    {#if level.file.intro}
      <IntroPanel text={level.file.intro} />
    {/if}
  {/key}

  <Board
    {level}
    session={play}
    mode={level.file.mode}
    oncommit={onCommit}
    onundo={onUndo}
    onreset={onReset}
  />

  {#key level.file.id}
    <Hints {level} />
  {/key}

  {#if solved}
    {@const nextId = nextLevelId(course, id)}
    <SolvedBanner
      {level}
      steps={play.committed.map((c) => c.step)}
      {commits}
      par={level.par}
      next={nextId
        ? { href: `#/level/${nextId}`, label: 'Next level →' }
        : undefined}
    />
  {/if}

  <section class="steps">
    <p data-testid="step-count">Commits: {commits} · par {level.par}</p>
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
  .back {
    margin: 0 0 0.5rem;
  }
  .header {
    color: var(--muted);
  }
  .par {
    display: inline-block;
    padding: 1px 9px 4px;
    border-radius: 8px;
    background: var(--gold);
    color: var(--ink);
    box-shadow: var(--piece-shade);
    font: 500 0.9rem/1.3 var(--font-display);
  }
  @media (max-width: 600px) {
    .back a {
      display: inline-flex;
      align-items: center;
      min-height: 44px; /* easy to tap */
    }
  }
  .steps {
    margin-top: 1.5rem;
  }
  .steps code {
    font: 14px var(--font-mono);
    padding: 2px 8px;
    border-radius: 6px;
    background: #fff;
  }
</style>
