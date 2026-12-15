<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Step } from '../engine';
  import { solutionToPython } from '../game/codegen';
  import type { ResolvedLevel } from '../game/types';
  import { formatStars } from './format';
  import { stars } from '../game/session';

  let {
    level,
    steps,
    commits,
    par,
    next,
  }: {
    level: ResolvedLevel;
    steps: readonly Step[];
    commits: number;
    par?: number;
    next?: { href: string; label: string };
  } = $props();

  // The banner mounts when the level is solved and unmounts otherwise, so the
  // copy state starts idle each time without a reset.
  let copyState = $state<'idle' | 'copied' | 'failed'>('idle');
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  let copiedCode = $state('');

  onDestroy(() => clearTimeout(copiedTimer));

  async function onCopy() {
    const code = solutionToPython(level, steps);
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
</script>

<p class="banner" role="status" data-testid="solved-banner">
  {#if par !== undefined}
    <span class="stars" data-testid="stars">
      {formatStars(stars(commits, par))}
    </span>
  {/if}
  <span>
    Solved in {commits}
    {commits === 1 ? 'commit' : 'commits'}{par !== undefined
      ? ` (par ${par})`
      : ''}
  </span>
  <span class="buttons">
    <button type="button" data-testid="copy-btn" onclick={onCopy}>
      {copyState === 'copied' ? 'Copied' : 'Copy as Python'}
    </button>
    {#if next}
      <a class="next" data-testid="next-btn" href={next.href}>
        {next.label}
      </a>
    {/if}
  </span>
</p>
{#if copyState === 'failed'}
  <p role="alert">Couldn't copy. Select the code below.</p>
  <pre data-testid="copy-fallback">{copiedCode}</pre>
{/if}

<style>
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
  @media (max-width: 600px) {
    .buttons {
      margin-left: 0; /* wrapped below the stars, they start at the left */
    }
    .next {
      display: inline-flex;
      align-items: center;
      box-sizing: border-box;
      min-height: 44px; /* as tall as the buttons beside it */
    }
  }
  [role='alert'] {
    color: var(--error);
  }
  pre {
    padding: 12px 16px;
    border-radius: 12px;
    background: var(--ink);
    color: var(--page);
    overflow-x: auto;
    font: 14px var(--font-mono);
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
