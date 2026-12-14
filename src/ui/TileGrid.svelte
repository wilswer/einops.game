<script lang="ts">
  import type { Tensor } from '../engine/tensor';
  import { formatValue } from './format';
  import { originColor } from './colors';
  import { tileIndex, type TileLayout } from './layout';

  let {
    tensor,
    layout,
    originCount,
    sliceLabel,
  }: {
    tensor: Tensor;
    layout: TileLayout;
    originCount: number;
    sliceLabel: (gr: number, gc: number) => string;
  } = $props();

  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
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
            class="tiles"
            style="grid-template-columns: repeat({layout.cols}, 26px)"
          >
            {#each range(layout.rows) as r (r)}
              {#each range(layout.cols) as c (c)}
                {@const i = tileIndex(layout, gr, gc, r, c)}
                <div
                  class="tile"
                  data-testid="tile"
                  style="background: {originColor(
                    tensor.origins[i],
                    originCount,
                  )}"
                >
                  {formatValue(tensor.values[i])}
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
    font:
      11px ui-monospace,
      monospace;
    color: #6e6e73;
  }
  .tiles {
    display: grid;
    gap: 3px;
  }
  .tile {
    width: 26px;
    height: 26px;
    border-radius: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    font:
      600 11px ui-monospace,
      monospace;
    color: #1d1d1f;
  }
</style>
