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

  <div class="views">
    <section>
      <h2>
        {steps === 0 ? 'Start' : `After step ${steps}`} · shape {formatShape(
          now.tensor.shape,
        )}
      </h2>
      <div class="card panel" data-testid="tensor-panel">
        <!-- Commit, undo and reset hand in a new session, which remounts the
             view; past the start, its tiles pop in. -->
        {#key play}
          <TensorView
            tensor={now.tensor}
            axes={now.axes.map((a) => a.name)}
            originCount={level.start.values.length}
            renderer={level.renderer}
            pop={steps > 0}
          />
        {/key}
      </div>
    </section>
    <section>
      <h2>Target · shape {formatShape(level.target.shape)}</h2>
      <div class="card panel" data-testid="tensor-panel">
        <TensorView
          tensor={level.target}
          originCount={level.start.values.length}
          renderer={level.renderer}
        />
      </div>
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
      <span>
        Solved in {commits}
        {commits === 1 ? 'commit' : 'commits'} (par {level.par})
      </span>
      <span class="buttons">
        <button type="button" data-testid="copy-btn" onclick={onCopy}>
          {copyState === 'copied' ? 'Copied' : 'Copy as Python'}
        </button>
        {#if nextId}
          <a class="next" data-testid="next-btn" href={`#/level/${nextId}`}>
            Next level →
          </a>
        {/if}
      </span>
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
  .views {
    display: flex;
    flex-wrap: wrap;
    gap: 1.5rem 3rem;
  }
  h2 {
    margin: 1rem 0 0.5rem;
    font-size: 1.05rem;
  }
  .panel {
    display: inline-block;
    padding: 12px 14px;
  }
  .banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    margin: 1.5rem 0 0;
    padding: 12px 16px;
    border-radius: 16px;
    background: var(--gold);
    color: var(--ink);
    font: 500 1.1rem/1.3 var(--font-display);
    animation: drop 0.5s cubic-bezier(0.3, 1.6, 0.5, 1) both;
  }
  .stars {
    font-size: 1.5rem;
    letter-spacing: 2px;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-left: auto;
  }
  .next {
    padding: 7px 14px 10px;
    border-radius: 12px;
    background: #fff;
    color: var(--ink);
    box-shadow: var(--piece-shade-soft);
    font: 500 15px/1.25 var(--font-display);
    text-decoration: none;
  }
  .next:active {
    box-shadow: var(--piece-shade-soft-pressed);
  }
  [role='alert'] {
    color: var(--error);
  }
  pre,
  .steps code {
    font: 14px var(--font-mono);
  }
  pre {
    padding: 12px 16px;
    border-radius: 12px;
    background: var(--ink);
    color: var(--page);
    overflow-x: auto;
  }
  .steps {
    margin-top: 1.5rem;
  }
  .steps code {
    padding: 2px 8px;
    border-radius: 6px;
    background: #fff;
  }
  @keyframes drop {
    from {
      transform: translateY(-14px);
      opacity: 0;
    }
    to {
      transform: none;
      opacity: 1;
    }
  }
</style>
