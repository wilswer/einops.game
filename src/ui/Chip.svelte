<script lang="ts">
  import {
    draggable,
    dropTarget,
    fromKeyboard,
    selected,
    type DropOptions,
  } from './dnd';

  let {
    id,
    label,
    size,
    kind = 'axis',
    testid,
    ondropside,
  }: {
    id: string;
    label: string;
    size?: number;
    kind?: 'axis' | 'new' | 'unit';
    testid: string;
    /** Makes the chip a drop target; `after` = its right half, or a key. */
    ondropside?: (dropped: string, after: boolean) => void;
  } = $props();

  let el = $state<HTMLButtonElement>();

  const target: DropOptions | null = $derived(
    ondropside
      ? {
          onDrop(dropped, event) {
            // A key press has no pointer position: it merges after the chip.
            if (fromKeyboard(event)) return ondropside(dropped, true);
            const r = el!.getBoundingClientRect();
            const x = (event as MouseEvent).clientX;
            ondropside(dropped, x > r.left + r.width / 2);
          },
        }
      : null,
  );
</script>

<button
  type="button"
  bind:this={el}
  class="chip {kind}"
  class:selected={$selected === id}
  aria-pressed={$selected === id}
  data-testid={testid}
  use:draggable={id}
  use:dropTarget={target}
>
  {label}{#if size !== undefined}<span class="size">{size}</span>{/if}
</button>

<style>
  .chip {
    display: inline-flex;
    align-items: center;
    padding: 6px 12px;
    border: none;
    border-radius: 999px;
    background: #2f6bd8;
    color: white;
    font:
      600 14px ui-monospace,
      monospace;
    cursor: grab;
    user-select: none;
    touch-action: none; /* touch drags must not scroll the page */
  }
  .chip.new {
    background: #0f8a7e;
  }
  .chip.unit {
    background: #8e8e93;
  }
  .size {
    margin-left: 4px;
    font-weight: 400;
    opacity: 0.7;
  }
  .chip.selected {
    box-shadow:
      0 0 0 2px white,
      0 0 0 4px #f0a500;
  }
  .chip:global([data-dragging]) {
    opacity: 0.35;
  }
  .chip:global([data-drop-over]) {
    box-shadow:
      0 0 0 2px white,
      0 0 0 4px #2f6bd8;
  }
</style>
