<script lang="ts">
  import type { Tensor } from '../engine/tensor';
  import { PIXEL_CELL, tileIndex, type TileLayout } from './layout';

  let {
    tensor,
    layout,
    sliceLabel,
    pop = false,
    px = PIXEL_CELL.min,
  }: {
    tensor: Tensor;
    layout: TileLayout;
    sliceLabel: (gr: number, gc: number) => string;
    pop?: boolean;
    px?: number; // screen pixels per tensor element
  } = $props();

  const range = (n: number) => Array.from({ length: n }, (_, i) => i);

  // Grayscale across the whole tensor: min is white, max is black.
  const gray = $derived.by(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of tensor.values) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return (v: number): string => {
      if (hi === lo) return '#ddd';
      const level = Math.round(255 * (1 - (v - lo) / (hi - lo)));
      return `rgb(${level} ${level} ${level})`;
    };
  });
</script>

<div class="slices">
  {#each range(layout.gridRows) as gr (gr)}
    <div class="slice-row">
      {#each range(layout.gridCols) as gc (gc)}
        <div class="slice">
          {#if sliceLabel(gr, gc)}
            <div class="label">{sliceLabel(gr, gc)}</div>
          {/if}
          <div
            class="image"
            class:pop
            style="grid-template-columns: repeat({layout.cols}, {px}px); grid-auto-rows: {px}px"
          >
            {#each range(layout.rows) as r (r)}
              {#each range(layout.cols) as c (c)}
                <div
                  style="background: {gray(
                    tensor.values[tileIndex(layout, gr, gc, r, c)],
                  )}"
                ></div>
              {/each}
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/each}
</div>

<style>
  .slices {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .slice-row {
    display: flex;
    gap: 16px;
  }
  .slice {
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-items: center;
  }
  .label {
    font: 11px var(--font-mono);
    color: var(--muted);
  }
  .image {
    display: grid;
    gap: 0;
    border-radius: 4px;
    overflow: hidden;
  }
  .pop {
    animation: pop 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) both;
  }
  @keyframes pop {
    from {
      transform: scale(0.6);
      opacity: 0;
    }
    to {
      transform: none;
      opacity: 1;
    }
  }
</style>
