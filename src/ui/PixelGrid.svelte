<script lang="ts">
  import type { Tensor } from '../engine/tensor';
  import { tileIndex, type TileLayout } from './layout';

  const PX = 6; // screen pixels per tensor element

  let {
    tensor,
    layout,
    sliceLabel,
  }: {
    tensor: Tensor;
    layout: TileLayout;
    sliceLabel: (gr: number, gc: number) => string;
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
            style="grid-template-columns: repeat({layout.cols}, {PX}px); grid-auto-rows: {PX}px"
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
    font:
      11px ui-monospace,
      monospace;
    color: #6e6e73;
  }
  .image {
    display: grid;
    gap: 0;
  }
</style>
