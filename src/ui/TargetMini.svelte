<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import type { ResolvedLevel } from '../game/types';
  import { formatShape } from './format';
  import {
    PIXEL_CELL,
    TILE_CELL,
    fitCells,
    sliceLabel,
    tileLayout,
    tooBig,
    type CellSpec,
  } from './layout';
  import TileGrid from './TileGrid.svelte';
  import PixelGrid from './PixelGrid.svelte';

  // On a phone the start and target stack above the workspace, so the target
  // scrolls away while you build. This compact copy sticks to the top of the
  // screen once the full target panel (`panel`) has scrolled up out of view.
  let { level, panel }: { level: ResolvedLevel; panel?: HTMLElement } =
    $props();

  const phone = new MediaQuery('max-width: 600px');
  const MAX_SHARE = 0.3; // of the screen's height
  // The copy's padding, border and heading around the tensor (see the CSS).
  const CHROME = { width: 28, height: 40 };
  const MINI_PIXEL: CellSpec = { ...PIXEL_CELL, min: 2 };

  const target = $derived(level.target);
  const rank = $derived(target.shape.length);
  const layout = $derived(tileLayout(target.shape));
  const labelSlice = (gr: number, gc: number) =>
    sliceLabel(rank, undefined, gr, gc);

  let columnWidth = $state(0);
  let innerHeight = $state(0);
  const size = $derived(
    fitCells(
      target.shape,
      level.renderer === 'tiles' ? TILE_CELL : MINI_PIXEL,
      columnWidth - CHROME.width,
      MAX_SHARE * innerHeight - CHROME.height,
    ),
  );

  // Read on every scroll: a fling or a jump can carry the panel past the top
  // edge between two frames, which an IntersectionObserver would miss.
  let shown = $state(false);
  function update() {
    shown = phone.current && !!panel && panel.getBoundingClientRect().top < 0;
  }
  $effect(update);
</script>

<svelte:window bind:innerHeight onscroll={update} onresize={update} />

{#if phone.current && !tooBig(target.shape, level.renderer)}
  <!-- Takes no room in the page: the copy hangs below it, over the content. -->
  <div class="anchor" bind:clientWidth={columnWidth}>
    {#if shown}
      <!-- A visual copy only: the full target is announced once, above. -->
      <div class="mini" data-testid="target-mini" aria-hidden="true">
        <p class="head">Target · shape {formatShape(target.shape)}</p>
        {#if level.renderer === 'tiles'}
          <TileGrid
            tensor={target}
            {layout}
            originCount={level.start.values.length}
            sliceLabel={labelSlice}
            {size}
          />
        {:else}
          <PixelGrid
            tensor={target}
            {layout}
            sliceLabel={labelSlice}
            px={size}
          />
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .anchor {
    position: sticky;
    top: 0;
    z-index: 10;
    height: 0;
  }
  /* Flat, like every container; it hangs from the top edge of the screen.
     Tinted, so it stands apart from the white workspace card it covers. */
  .mini {
    box-sizing: border-box;
    padding: 6px 12px 8px;
    overflow-x: auto;
    border: 2px solid var(--outline);
    border-top: none;
    border-radius: 0 0 var(--radius) var(--radius);
    background: var(--rearrange-tint);
  }
  .head {
    margin: 0 0 4px;
    color: var(--muted);
    font: 600 0.85rem/1.25 var(--font-display);
  }
</style>
