<script lang="ts">
  import { courses, progress } from './appState';
  import { findLevel, nextLevelId } from '../game/course';
  import type { BuilderState } from '../game/builder';
  import { solutionToPython, stepToPython } from '../game/codegen';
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
  import IntroPanel from './IntroPanel.svelte';
  import Hints from './Hints.svelte';

  let { id }: { id: string } = $props();

  const ref = $derived(findLevel(courses, id));
  // A fresh session whenever the route names another level.
  let session = $derived<Session | undefined>(ref && startSession(ref.level));

  function onCommit(builder: BuilderState) {
    if (!ref || !session) return;
    session = commit(session, builder);
    if (isSolved(session)) {
      progress.record(id, session.commits, ref.level.par);
    }
  }
  let copyState = $state<'idle' | 'copied' | 'failed'>('idle');
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  let copiedCode = $state('');
  // Back to idle whenever the level or its solved state changes.
  $effect(() => {
    void id;
    void (session && isSolved(session));
    copyState = 'idle';
    clearTimeout(copiedTimer);
  });

  async function onCopy() {
    if (!ref || !session) return;
    const code = solutionToPython(
      ref.level,
      session.committed.map((c) => c.step),
    );
    clearTimeout(copiedTimer);
    try {
      await navigator.clipboard.writeText(code);
      copyState = 'copied';
      copiedTimer = setTimeout(() => (copyState = 'idle'), 2000);
    } catch {
      copiedCode = code;
      copyState = 'failed';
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
  {@const commits = play.commits}
  {@const solved = isSolved(play)}
  <p><a href="#/">← Course map</a></p>
  <h1>{level.file.title}</h1>
  <p class="header" data-testid="level-header">
    {course.file.title} · Chapter {chapterIndex}: {chapter.title} · Level {levelIndex +
      1} · par {level.par}
  </p>
  {#key level.file.id}
    {#if level.file.intro}
      <IntroPanel text={level.file.intro} />
    {/if}
  {/key}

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
      mode={level.file.mode}
      session={play}
      disabled={solved}
      oncommit={onCommit}
      onundo={onUndo}
      onreset={onReset}
    />
  {/key}

  {#key level.file.id}
    <Hints {level} />
  {/key}

  {#if solved}
    {@const nextId = nextLevelId(course, id)}
    <p class="banner" role="status" data-testid="solved-banner">
      <span class="stars" data-testid="stars">
        {formatStars(stars(commits, level.par))}
      </span>
      Solved in {commits}
      {commits === 1 ? 'commit' : 'commits'} (par {level.par})
      <button type="button" data-testid="copy-btn" onclick={onCopy}>
        {copyState === 'copied' ? 'Copied' : 'Copy as Python'}
      </button>
      {#if nextId}
        <a class="next" data-testid="next-btn" href={`#/level/${nextId}`}>
          Next level →
        </a>
      {/if}
    </p>
    {#if copyState === 'failed'}
      <p role="alert">Couldn't copy. Select the code below.</p>
      <pre data-testid="copy-fallback">{copiedCode}</pre>
    {/if}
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
  .header {
    color: #666;
  }
  .next {
    margin-left: 0.75rem;
  }
  pre {
    font:
      14px ui-monospace,
      monospace;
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
