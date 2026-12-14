<script lang="ts">
  import { rampHue } from './colors';

  const LETTERS = ['e', 'i', 'n', 'o', 'p', 's'];
</script>

<a class="title" href="#/" aria-label="einops.game" data-testid="title-tiles">
  {#each LETTERS as letter, i (i)}
    <span
      class="tile"
      data-testid="title-tile"
      style:background="hsl({rampHue(i, LETTERS.length)} 90% 78%)"
      style:animation-delay="{i * 90}ms"
    >
      {letter}
    </span>
  {/each}
  <span class="rest">.game</span>
</a>

<style>
  .title {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border-radius: 10px;
    color: var(--ink);
    text-decoration: none;
    perspective: 300px;
  }
  .tile {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    box-sizing: border-box;
    padding-bottom: 3px;
    border-radius: 9px;
    box-shadow: var(--piece-shade);
    font: 600 21px/1 var(--font-display);
    /* Turns over once when the page opens. */
    animation: flip-in 0.6s ease both;
  }
  .rest {
    margin-left: 6px;
    color: var(--rearrange-dark);
    font: 600 22px/1 var(--font-display);
  }
  @keyframes flip-in {
    from {
      transform: rotateX(90deg);
    }
    to {
      transform: none;
    }
  }
</style>
