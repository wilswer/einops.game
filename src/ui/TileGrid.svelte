<script lang="ts">
  import type { Tensor } from '../engine/tensor';
  import { formatValue } from './format';
  import { originColor } from './colors';
  import {
    TILE_CELL,
    tileIndex,
    tileTextScale,
    type TileLayout,
  } from './layout';

  let {
    tensor,
    layout,
    originCount,
    sliceLabel,
    pop = false,
    size = TILE_CELL.max,
  }: {
    tensor: Tensor;
    layout: TileLayout;
    originCount: number;
    sliceLabel: (gr: number, gc: number) => string;
    pop?: boolean;
    size?: number; // px per tile; the number and corners scale with it
  } = $props();

  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
</script>

<div class="slices" style="--tile: {size}px">
  {#each range(layout.gridRows) as gr (gr)}
    <div class="slice-row">
      {#each range(layout.gridCols) as gc (gc)}
        <div class="slice">
          {#if sliceLabel(gr, gc)}
            <div class="label">{sliceLabel(gr, gc)}</div>
          {/if}
          <div
            class="tiles"
            style="grid-template-columns: repeat({layout.cols}, var(--tile))"
          >
            {#each range(layout.rows) as r (r)}
              {#each range(layout.cols) as c (c)}
                {@const i = tileIndex(layout, gr, gc, r, c)}
                {@const text = formatValue(tensor.values[i])}
                <div
                  class="tile"
                  class:pop
                  data-testid="tile"
                  style:background={originColor(tensor.origins[i], originCount)}
                  style:--fit={tileTextScale(text)}
                >
                  {text}
                </div>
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
  .tiles {
    display: grid;
    gap: 3px;
  }
  /* Flat: tiles are read, not grabbed. */
  .tile {
    width: var(--tile);
    height: var(--tile);
    border-radius: calc(var(--tile) * 7 / 26);
    display: flex;
    align-items: center;
    justify-content: center;
    font: 700 calc(var(--tile) * 12 / 26 * var(--fit)) var(--font-body);
    font-variant-numeric: tabular-nums;
    color: var(--ink);
  }
  .pop {
    animation: pop 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) both;
  }
  @keyframes pop {
    from {
      transform: scale(0.3);
      opacity: 0;
    }
    to {
      transform: none;
      opacity: 1;
    }
  }
</style>
