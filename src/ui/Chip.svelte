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
  /* Colors come from the workspace's selected op (--c, --c-on, --c-tint). */
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px 9px;
    border: none;
    border-radius: 12px;
    background: var(--c);
    color: var(--c-on);
    box-shadow: var(--piece-shade);
    font: 500 17px/1.2 var(--font-display);
    cursor: grab;
    user-select: none;
    touch-action: none; /* touch drags must not scroll the page */
  }
  .chip:active {
    box-shadow: var(--piece-shade-pressed);
  }
  .chip.new,
  .chip.unit {
    background: var(--c-tint);
    color: var(--ink);
    box-shadow: var(--piece-shade-soft);
  }
  .chip.unit {
    background: #dfe3f3;
  }
  .size {
    padding: 0 7px;
    border-radius: 999px;
    background: #fff;
    color: var(--ink);
    font: 600 12px/1.5 var(--font-body);
  }
  /* The selection ring sits inside the piece; the focus ring stays outside. */
  .chip.selected {
    box-shadow:
      inset 0 0 0 3px var(--gold),
      var(--piece-shade);
    transform: translateY(-2px);
  }
  .chip.new.selected,
  .chip.unit.selected {
    box-shadow:
      inset 0 0 0 3px var(--gold),
      var(--piece-shade-soft);
  }
  .chip:global([data-dragging]) {
    opacity: 0.35;
  }
  .chip:global([data-drop-over]) {
    outline: 3px dashed var(--ink);
    outline-offset: 2px;
  }
</style>
