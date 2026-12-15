<script lang="ts">
  import { onMount } from 'svelte';
  import type { BuilderState } from '../game/builder';
  import { answerHint, stepToPython } from '../game/codegen';
  import {
    DIFFICULTIES,
    generatePuzzle,
    type Difficulty,
  } from '../game/endless';
  import { randomSeed } from '../game/rng';
  import {
    commit,
    isSolved,
    reset,
    startSession,
    undo,
    type Session,
  } from '../game/session';
  import type { ResolvedLevel } from '../game/types';
  import { endlessHash } from '../router';
  import { endlessPrefs, tally } from './appState';
  import Board from './Board.svelte';
  import NotFound from './NotFound.svelte';
  import SolvedBanner from './SolvedBanner.svelte';

  let { puzzle }: { puzzle?: { difficulty: Difficulty; seed: string } } =
    $props();

  // App keys this screen on the puzzle, so everything below starts fresh for
  // each one: the session, the two reveals and the next seed.
  const level = $derived.by((): ResolvedLevel | undefined => {
    if (!puzzle) return undefined;
    try {
      return generatePuzzle(puzzle.difficulty, puzzle.seed);
    } catch (error) {
      console.error(error);
      return undefined; // a seed or difficulty the generator refuses
    }
  });
  let session = $derived<Session | undefined>(level && startSession(level));
  let showResult = $state(false);
  let answerShown = $state(false);
  // Drawn once, so the Next link points at one puzzle for as long as this one
  // is on screen.
  const nextSeed = randomSeed();
  let solvedCount = $state(tally.count());

  onMount(() => {
    if (puzzle) {
      endlessPrefs.difficulty = puzzle.difficulty;
    } else {
      // Replace, not assign: Back must not bounce off the bare route.
      location.replace(endlessHash(endlessPrefs.difficulty, randomSeed()));
    }
    window.scrollTo(0, 0);
  });

  function onCommit(builder: BuilderState) {
    if (!level || !session) return;
    session = commit(session, builder);
    if (isSolved(session)) {
      tally.record(level.file.id, answerShown);
      solvedCount = tally.count();
    }
  }
  function onUndo() {
    if (session) session = undo(session);
  }
  function onReset() {
    if (session) session = reset(session);
  }
  function showAnswer() {
    if (!level) return;
    answerShown = true;
    tally.markShown(level.file.id);
  }
  function newPuzzle(difficulty: Difficulty) {
    location.hash = endlessHash(difficulty, randomSeed());
  }

  const label = (d: string) => d[0].toUpperCase() + d.slice(1);
</script>

{#if puzzle}
  {#if !level || !session}
    <NotFound message="Puzzle not found" />
  {:else}
    {@const play = session}
    {@const difficulty = puzzle.difficulty}
    <p class="back"><a href="#/">← Course map</a></p>
    <h1>Endless practice</h1>
    <p class="header" data-testid="endless-header">
      {label(difficulty)} · {solvedCount} solved
    </p>
    <div class="switch" role="group" aria-label="Difficulty">
      {#each DIFFICULTIES as d (d)}
        <button
          type="button"
          data-testid="difficulty-{d}"
          aria-pressed={d === difficulty}
          onclick={() => d !== difficulty && newPuzzle(d)}
        >
          {label(d)}
        </button>
      {/each}
    </div>

    <Board
      {level}
      session={play}
      mode={showResult ? 'learn' : 'puzzle'}
      oncommit={onCommit}
      onundo={onUndo}
      onreset={onReset}
    />

    <div class="actions">
      {#if !showResult}
        <button
          type="button"
          data-testid="show-result-btn"
          onclick={() => (showResult = true)}
        >
          Show result
        </button>
      {/if}
      {#if !answerShown}
        <button
          type="button"
          data-testid="show-answer-btn"
          onclick={showAnswer}
        >
          Show answer
        </button>
      {/if}
      <button
        type="button"
        data-testid="new-puzzle-btn"
        onclick={() => newPuzzle(difficulty)}
      >
        New puzzle
      </button>
    </div>
    {#if answerShown}
      <pre data-testid="answer">{answerHint(level.file.solution)}</pre>
    {/if}

    {#if isSolved(play)}
      {#key level.file.id}
        <SolvedBanner
          {level}
          steps={play.committed.map((c) => c.step)}
          commits={play.commits}
          next={{
            href: endlessHash(difficulty, nextSeed),
            label: 'Next puzzle →',
          }}
        />
      {/key}
    {/if}

    <section class="steps">
      <p data-testid="step-count">Commits: {play.commits}</p>
      {#if play.committed.length > 0}
        <ol>
          {#each play.committed as done, i (i)}
            <li><code>{stepToPython(done.step)}</code></li>
          {/each}
        </ol>
      {/if}
    </section>
  {/if}
{/if}

<style>
  .back {
    margin: 0 0 0.5rem;
  }
  .header {
    color: var(--muted);
  }
  .switch,
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0.75rem 0;
  }
  button {
    padding: 7px 14px 10px;
    border: 0;
    border-radius: 12px;
    background: #fff;
    color: var(--ink);
    box-shadow: var(--piece-shade-soft);
    font: 500 15px/1.25 var(--font-display);
    cursor: pointer;
  }
  button:active {
    box-shadow: var(--piece-shade-soft-pressed);
  }
  button[aria-pressed='true'] {
    background: var(--gold);
  }
  @media (max-width: 600px) {
    .back a,
    button {
      display: inline-flex;
      align-items: center;
      min-height: 44px; /* easy to tap */
    }
  }
  pre {
    padding: 12px 16px;
    border-radius: 12px;
    background: var(--ink);
    color: var(--page);
    overflow-x: auto;
    font: 14px var(--font-mono);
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
