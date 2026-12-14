<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Reduction } from '../engine';
  import * as B from '../game/builder';
  import type { BuilderState, Elem, Place, SplitPart } from '../game/builder';
  import { stepToPython } from '../game/codegen';
  import { current, preview, type Session } from '../game/session';
  import type { Mode, ResolvedLevel } from '../game/types';
  import {
    dragging,
    dropTarget,
    placeInGap,
    placeOnChip,
    selected,
  } from './dnd';
  import { formatShape } from './format';
  import Chip from './Chip.svelte';
  import SplitDialog from './SplitDialog.svelte';
  import TensorView from './TensorView.svelte';

  let {
    level,
    mode,
    session,
    disabled,
    oncommit,
    onundo,
    onreset,
  }: {
    level: ResolvedLevel;
    mode: Mode; // puzzle levels hide the live result
    session: Session;
    disabled: boolean; // solved: only undo and reset still work
    oncommit: (builder: BuilderState) => void;
    onundo: () => void;
    onreset: () => void;
  } = $props();

  const REDUCTIONS: Reduction[] = ['mean', 'sum', 'max', 'min'];

  // Each step starts empty on the first allowed op. Commit, undo and reset
  // hand in a new session, which resets the builder to its current axes.
  let builder = $derived(
    B.createBuilder(current(session).axes, level.file.allowed_ops[0]),
  );
  const sizes = $derived(
    new Map(B.elementaryAxes(builder).map((a) => [a.name, a.size])),
  );
  const inTray = $derived(new Set(B.trayIds(builder)));
  const step = $derived(B.toStep(builder));
  const code = $derived(step.ok ? stepToPython(step.value) : step.message);
  const result = $derived(preview(session, builder));
  const verdict = $derived(
    !result.ok
      ? result.message
      : result.matches
        ? 'Matches the target'
        : "Doesn't match the target yet",
  );

  let splitting = $state<string | null>(null);
  const splitInfo = $derived(builder.axes.find((a) => a.name === splitting));
  let newSize = $state<number | null>(2);
  let newAxisMessage = $state('');

  onDestroy(() => selected.set(null));

  function place(id: string, where: Place | null) {
    if (where) builder = B.move(builder, id, where);
  }

  function addNewAxis() {
    const at = { to: 'gap', at: builder.output.length } as const;
    const r = B.addNewAxis(builder, newSize ?? NaN, at);
    if (r.ok) builder = r.value;
    newAxisMessage = r.ok ? '' : r.message;
  }

  function split(parts: SplitPart[]): string | null {
    if (!splitting) return null;
    const r = B.splitAxis(builder, splitting, parts);
    if (!r.ok) return r.message;
    builder = r.value;
    splitting = null;
    selected.set(null); // the selected chip may be the axis just split
    return null;
  }

  function unsplit() {
    if (splitting) builder = B.unsplitAxis(builder, splitting);
    splitting = null;
    selected.set(null);
  }

  // Commit, undo and reset start a new step: clear this step's UI state too.
  function newStep(then: () => void) {
    splitting = null;
    newAxisMessage = '';
    selected.set(null);
    then();
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape') selected.set(null);
  }}
/>

{#snippet trayChip(id: string)}
  {#if inTray.has(id)}
    <Chip {id} label={id} size={sizes.get(id)} testid="chip-{id}" />
  {:else}
    <span class="slot">{id}</span>
  {/if}
{/snippet}

{#snippet gap(at: number)}
  <span
    class="gap"
    aria-label="Insert a new group at position {at + 1}"
    data-testid="gap-{at}"
    use:dropTarget={{
      onDrop: (id) => place(id, placeInGap(builder.output, id, at)),
    }}
  ></span>
{/snippet}

{#snippet outChip(elem: Elem)}
  <Chip
    id={elem.id}
    label={elem.kind === 'unit' ? '1' : elem.id}
    size={elem.kind === 'new' ? elem.size : undefined}
    kind={elem.kind}
    testid="out-chip-{elem.id}"
    ondropside={(id, after) =>
      place(id, placeOnChip(builder.output, id, elem.id, after))}
  />
{/snippet}

<div class="workspace" class:placing={$selected !== null || $dragging !== null}>
  <div class="builder" class:locked={disabled} inert={disabled}>
    <div class="row">
      {#each level.file.allowed_ops as op (op)}
        <button
          type="button"
          class="tab"
          aria-pressed={builder.op === op}
          data-testid="op-tab-{op}"
          onclick={() => (builder = B.setOp(builder, op))}
        >
          {op}
        </button>
      {/each}
    </div>

    <p class="label">Input axes</p>
    <div
      class="tray"
      role="group"
      aria-label="Return to the input axes"
      data-testid="tray"
      use:dropTarget={{ onDrop: (id) => place(id, { to: 'tray' }) }}
    >
      {#each builder.axes as axis (axis.name)}
        {@const parts = builder.splits[axis.name]}
        <span class="input">
          {#if parts}
            <span class="parts">
              <span>(</span>
              {#each parts as part (part.name)}
                {@render trayChip(part.name)}
              {/each}
              <span>)</span>
            </span>
          {:else}
            {@render trayChip(axis.name)}
          {/if}
          <button
            type="button"
            class="small"
            aria-label="Split {axis.name}"
            data-testid="split-btn-{axis.name}"
            onclick={() => (splitting = axis.name)}
          >
            split
          </button>
        </span>
      {/each}
    </div>
    {#if splitInfo}
      {#key splitInfo.name}
        <SplitDialog
          axis={splitInfo}
          parts={builder.splits[splitInfo.name]}
          onsplit={split}
          onunsplit={unsplit}
          oncancel={() => (splitting = null)}
        />
      {/key}
    {/if}

    <p class="label">Output: drop axes here, drop one onto another to merge</p>
    <div
      class="output"
      role="group"
      aria-label="Add as a new output group"
      data-testid="output-zone"
      use:dropTarget={{
        onDrop: (id) => place(id, { to: 'gap', at: builder.output.length }),
      }}
    >
      {#each builder.output as group, gi}
        {@render gap(gi)}
        {#if group.length > 1}
          <span class="group">
            <span class="paren">(</span>
            {#each group as elem (elem.id)}{@render outChip(elem)}{/each}
            <span class="paren">)</span>
          </span>
        {:else}
          {@render outChip(group[0])}
        {/if}
      {/each}
      {#if builder.output.length > 0}{@render gap(builder.output.length)}{/if}
    </div>

    {#if builder.op === 'reduce'}
      <div class="row">
        <div
          class="bin"
          role="group"
          aria-label="Drop here to reduce over this axis"
          data-testid="bin"
          use:dropTarget={{ onDrop: (id) => place(id, { to: 'bin' }) }}
        >
          <span class="label">Reduce away:</span>
          {#each builder.binned as id (id)}
            <Chip {id} label={id} size={sizes.get(id)} testid="bin-chip-{id}" />
          {/each}
        </div>
        {#each REDUCTIONS as r (r)}
          <button
            type="button"
            class="tab"
            aria-pressed={builder.reduction === r}
            data-testid="reduction-{r}"
            onclick={() => (builder = B.setReduction(builder, r))}
          >
            {r}
          </button>
        {/each}
      </div>
    {/if}

    <div class="row">
      <button
        type="button"
        data-testid="unit-btn"
        onclick={() => (builder = B.addUnit(builder, builder.output.length))}
      >
        Add an axis of size 1
      </button>
      {#if builder.op === 'repeat'}
        <label>
          New axis of size
          <input
            type="number"
            min="1"
            max={B.MAX_NEW_AXIS_SIZE}
            data-testid="new-axis-size"
            bind:value={newSize}
          />
        </label>
        <button type="button" data-testid="new-axis-btn" onclick={addNewAxis}>
          Add new axis
        </button>
        {#if newAxisMessage}<span class="message">{newAxisMessage}</span>{/if}
      {/if}
    </div>

    <p class="code">
      <span class="label">code:</span>
      <code data-testid="code-line">{code}</code>
    </p>
  </div>

  <div class="row actions">
    <button
      type="button"
      class="primary"
      data-testid="commit-btn"
      disabled={disabled || !result.ok}
      onclick={() => newStep(() => oncommit(builder))}
    >
      Commit step
    </button>
    <button
      type="button"
      data-testid="undo-btn"
      disabled={session.committed.length === 0}
      onclick={() => newStep(onundo)}
    >
      Undo
    </button>
    <button
      type="button"
      data-testid="reset-btn"
      onclick={() => newStep(onreset)}
    >
      Reset
    </button>
  </div>
</div>

{#if !disabled && mode === 'learn'}
  <div class="result">
    <section>
      <h2>
        Your result{result.ok
          ? ` · shape ${formatShape(result.tensor.shape)}`
          : ''}
      </h2>
      {#if result.ok}
        <TensorView
          tensor={result.tensor}
          axes={result.axes.map((a) => a.name)}
          originCount={level.start.values.length}
          renderer={level.renderer}
        />
      {:else}
        <div class="empty"></div>
      {/if}
    </section>
    <p
      class="match"
      class:ok={result.ok && result.matches}
      data-testid="match-indicator"
    >
      {verdict}
    </p>
  </div>
{:else if !disabled && step.ok && !result.ok}
  <div class="result">
    <p class="match" data-testid="match-indicator">{result.message}</p>
  </div>
{/if}

<style>
  .workspace {
    margin-top: 2rem;
    padding: 1.25rem;
    border: 1px solid #d2d2d7;
    border-radius: 10px;
    user-select: none;
  }
  .locked {
    opacity: 0.55;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 1rem;
  }
  .actions {
    margin: 1rem 0 0;
  }
  .label {
    margin: 0 0 0.4rem;
    font-size: 0.85rem;
    color: #6e6e73;
  }
  button {
    font: inherit;
    font-size: 0.9rem;
    padding: 4px 12px;
    border: 1px solid #d2d2d7;
    border-radius: 6px;
    background: white;
    cursor: pointer;
  }
  button:disabled {
    cursor: default;
    opacity: 0.5;
  }
  .tab {
    font-family: ui-monospace, monospace;
  }
  .tab[aria-pressed='true'],
  .primary {
    background: #2f6bd8;
    border-color: #2f6bd8;
    color: white;
    font-weight: 600;
  }
  .small {
    padding: 0 6px;
    font-size: 0.75rem;
    color: #6e6e73;
  }
  .tray,
  .output,
  .bin {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    min-height: 52px;
    box-sizing: border-box;
    padding: 8px 12px;
    border-radius: 10px;
  }
  .tray {
    gap: 14px;
    margin-bottom: 1rem;
    background: #f5f5f7;
  }
  .input,
  .parts {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .parts {
    font:
      600 16px ui-monospace,
      monospace;
    color: #6e6e73;
  }
  .slot {
    padding: 4px 10px;
    border: 2px dashed #c7c7cc;
    border-radius: 999px;
    color: #aeaeb2;
    font:
      600 14px ui-monospace,
      monospace;
  }
  .output,
  .bin {
    border: 2px dashed #d2d2d7;
  }
  .output {
    margin-bottom: 1rem;
  }
  .bin {
    gap: 8px;
    flex: 1;
  }
  .placing .output,
  .placing .tray,
  .placing .bin {
    border-color: #2f6bd8;
  }
  .output:global([data-drop-over]),
  .tray:global([data-drop-over]),
  .bin:global([data-drop-over]) {
    background: #eaf1fd;
  }
  .gap {
    align-self: stretch;
    width: 10px;
    margin: 0 2px;
    border-radius: 4px;
  }
  .placing .gap {
    background: #eaf1fd;
  }
  .gap:global([data-drop-over]) {
    background: #2f6bd8;
  }
  .group {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border: 2px dashed #2f6bd8;
    border-radius: 999px;
  }
  .paren {
    font:
      700 18px ui-monospace,
      monospace;
    color: #2f6bd8;
  }
  input {
    width: 3.5rem;
  }
  .message {
    color: #b3261e;
    font-size: 0.9rem;
  }
  .code {
    margin: 0;
    padding: 10px 12px;
    border: 1px solid #d2d2d7;
    border-radius: 8px;
    background: #f5f5f7;
    font:
      15px ui-monospace,
      monospace;
  }
  .code .label {
    margin-right: 0.5rem;
  }
  .result {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2rem;
    margin-top: 1.5rem;
  }
  h2 {
    font-size: 1rem;
    font-weight: 600;
  }
  .empty {
    width: 120px;
    height: 60px;
    border: 1px dashed #c7c7cc;
    border-radius: 6px;
  }
  .match {
    font-weight: 600;
    color: #6e6e73;
  }
  .match.ok {
    color: #1a7f37;
  }
  .match.ok::before {
    content: '✓ ';
  }
</style>
