<script lang="ts">
  import { answerHint } from '../game/codegen';
  import type { ResolvedLevel } from '../game/types';

  let { level }: { level: ResolvedLevel } = $props();

  const teaching = $derived(level.file.hints);
  // The generated last hint: the file's hints never hold the answer.
  const answer = $derived(answerHint(level.file.solution));
  const all = $derived([...teaching, answer]);

  let shown = $state(0);
  const done = $derived(shown >= all.length);
</script>

<section class="hints">
  {#each all.slice(0, shown) as hint, i (i)}
    <!-- prettier-ignore -->
    <p class:answer={i === all.length - 1} data-testid={`hint-text-${i}`}>{hint}</p>
  {/each}
  {#if !done}
    <button type="button" data-testid="hint-btn" onclick={() => shown++}>
      {shown === 0 ? 'Show a hint' : 'Show another hint'}
    </button>
  {/if}
</section>

<style>
  .hints {
    margin-top: 1rem;
    max-width: 40rem;
  }
  p {
    margin: 0.5rem 0;
    padding: 0.5rem 0.85rem;
    border: 2px solid var(--outline);
    border-radius: 14px;
    background: #fff;
    white-space: pre-line;
  }
  .answer {
    font: 14px var(--font-mono);
    white-space: pre;
    overflow-x: auto; /* a long line scrolls in place, not the page */
  }
</style>
