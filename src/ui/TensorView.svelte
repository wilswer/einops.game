<script lang="ts">
  import { numel, type Tensor } from '../engine/tensor';
  import type { Renderer } from '../game/types';
  import { rangeCaption } from './format';
  import {
    PIXEL_CELL,
    fitCells,
    sliceLabel,
    tileLayout,
    tooBig,
  } from './layout';
  import TileGrid from './TileGrid.svelte';
  import PixelGrid from './PixelGrid.svelte';

  let {
    tensor,
    axes,
    originCount,
    renderer,
    pop = false,
    width,
  }: {
    tensor: Tensor;
    axes?: string[];
    originCount: number;
    renderer: Renderer;
    pop?: boolean; // the tiles pop in as they mount
    width?: number; // px the view may take: pixel views grow to fill it
  } = $props();

  const EDGE_LABEL = 40; // room for the row label beside the grid

  const rank = $derived(tensor.shape.length);
  const layout = $derived(tileLayout(tensor.shape));
  const big = $derived(tooBig(tensor.shape, renderer));
  const shapeText = $derived(`(${tensor.shape.join(', ')})`);

  const colLabel = $derived(axes && rank >= 1 ? `${axes[rank - 1]} →` : '');
  const rowLabel = $derived(axes && rank >= 2 ? `${axes[rank - 2]} ↓` : '');
  const labelSlice = (gr: number, gc: number) => sliceLabel(rank, axes, gr, gc);

  const px = $derived(
    width === undefined
      ? PIXEL_CELL.min
      : fitCells(tensor.shape, PIXEL_CELL, width - (rowLabel ? EDGE_LABEL : 0)),
  );
</script>

<div
  class="tensor-view"
  data-testid="tensor-view"
  aria-label="Tensor of shape {shapeText}"
  role="img"
>
  {#if big}
    <div class="too-big">Too big to draw: {numel(tensor.shape)} elements</div>
  {:else}
    {#if colLabel}
      <div class="edge top">{colLabel}</div>
    {/if}
    <div class="body">
      {#if rowLabel}
        <div class="edge left">{rowLabel}</div>
      {/if}
      {#if renderer === 'tiles'}
        <TileGrid
          {tensor}
          {layout}
          {originCount}
          sliceLabel={labelSlice}
          {pop}
        />
      {:else}
        <PixelGrid {tensor} {layout} sliceLabel={labelSlice} {pop} {px} />
      {/if}
    </div>
    {#if renderer === 'pixels'}
      <!-- Each view spreads its own range from white to black: say what it is. -->
      <p class="range" data-testid="pixel-range">
        {rangeCaption(tensor.values)}
      </p>
    {/if}
  {/if}
</div>

<style>
  .tensor-view {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .body {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .edge {
    font: 11px var(--font-mono);
    color: var(--muted);
    white-space: nowrap;
  }
  .range {
    margin: 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .too-big {
    font: 13px var(--font-mono);
    color: var(--muted);
    padding: 12px;
    border: 2px dashed var(--outline);
    border-radius: 12px;
  }
</style>
