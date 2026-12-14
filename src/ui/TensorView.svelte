<script lang="ts">
  import { numel, type Tensor } from '../engine/tensor';
  import type { Renderer } from '../game/types';
  import { tileLayout, tooBig } from './layout';
  import TileGrid from './TileGrid.svelte';
  import PixelGrid from './PixelGrid.svelte';

  let {
    tensor,
    axes,
    originCount,
    renderer,
    pop = false,
  }: {
    tensor: Tensor;
    axes?: string[];
    originCount: number;
    renderer: Renderer;
    pop?: boolean; // the tiles pop in as they mount
  } = $props();

  const rank = $derived(tensor.shape.length);
  const layout = $derived(tileLayout(tensor.shape));
  const big = $derived(tooBig(tensor.shape, renderer));
  const shapeText = $derived(`(${tensor.shape.join(', ')})`);

  const colLabel = $derived(axes && rank >= 1 ? `${axes[rank - 1]} →` : '');
  const rowLabel = $derived(axes && rank >= 2 ? `${axes[rank - 2]} ↓` : '');

  // Slice labels: "b=0" with axis names, plain indices without.
  function sliceLabel(gr: number, gc: number): string {
    if (rank === 3) return axes ? `${axes[0]}=${gc}` : `${gc}`;
    if (rank === 4) {
      return axes ? `${axes[0]}=${gr}, ${axes[1]}=${gc}` : `${gr},${gc}`;
    }
    return '';
  }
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
        <TileGrid {tensor} {layout} {originCount} {sliceLabel} {pop} />
      {:else}
        <PixelGrid {tensor} {layout} {sliceLabel} {pop} />
      {/if}
    </div>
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
  .too-big {
    font: 13px var(--font-mono);
    color: var(--muted);
    padding: 12px;
    border: 2px dashed var(--outline);
    border-radius: 12px;
  }
</style>
