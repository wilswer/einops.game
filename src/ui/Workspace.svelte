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
  import { PANEL_FRAME } from './layout';
  import Chip from './Chip.svelte';
  import SplitDialog from './SplitDialog.svelte';
  import TensorView from './TensorView.svelte';
  import { codeTokens } from './theme';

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

  let resultWidth = $state(0); // a pixel result grows to fill the row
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
    if (e.key !== 'Escape') return;
    selected.set(null);
    splitting = null; // closes the split dialog, as Cancel does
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

<!-- data-op colors the chips and drop zones after the selected op. -->
<div
  class="workspace card"
  class:placing={$selected !== null || $dragging !== null}
  data-op={builder.op}
  data-testid="workspace"
>
  <div class="builder" class:locked={disabled} inert={disabled}>
    <div class="row">
      {#each level.file.allowed_ops as op (op)}
        <button
          type="button"
          class="tab"
          aria-pressed={builder.op === op}
          data-op={op}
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

    <!-- The ink bar holds only code: an incomplete step shows its message in
         plain text, and a solved level shows nothing. -->
    {#if !disabled}
      {#if step.ok}
        <!-- prettier-ignore -->
        <code class="code" data-testid="code-line">{#each codeTokens(code) as t, i (i)}<span class={t.kind}>{t.text}</span>{/each}</code>
      {:else}
        <p class="pending" data-testid="code-line">{code}</p>
      {/if}
    {/if}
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
  <div class="result" bind:clientWidth={resultWidth}>
    <section>
      <h2>
        Your result{result.ok
          ? ` · shape ${formatShape(result.tensor.shape)}`
          : ''}
      </h2>
      <div
        class="card panel"
        class:blank={!result.ok}
        data-testid="tensor-panel"
      >
        {#if result.ok}
          <TensorView
            tensor={result.tensor}
            axes={result.axes.map((a) => a.name)}
            originCount={level.start.values.length}
            renderer={level.renderer}
            width={resultWidth - PANEL_FRAME}
          />
        {:else}
          <div class="empty"></div>
        {/if}
      </div>
    </section>
    <!-- An incomplete step already says what is missing, under the board. -->
    {#if step.ok}
      <p
        class="match"
        class:ok={result.ok && result.matches}
        data-testid="match-indicator"
      >
        {verdict}
      </p>
    {/if}
  </div>
{:else if !disabled}
  <!-- A puzzle hides the result where it would be, but says so; an error
       still shows. -->
  <div class="result">
    <p class="note" data-testid="puzzle-note">
      Puzzle: your result shows when you commit.
    </p>
    {#if step.ok && !result.ok}
      <p class="match" data-testid="match-indicator">{result.message}</p>
    {/if}
  </div>
{/if}

<style>
  .workspace {
    margin-top: 2rem;
    padding: 16px 18px 18px;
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
    color: var(--muted);
  }
  button {
    background: var(--page);
  }
  /* Each op tab wears its own op's color (data-op on the tab). */
  .tab {
    background: var(--c-tint);
  }
  .tab[aria-pressed='true'] {
    background: var(--c);
    color: var(--c-on);
    box-shadow: var(--piece-shade);
  }
  .tab[aria-pressed='true']:active {
    box-shadow: var(--piece-shade-pressed);
  }
  .primary {
    padding: 10px 20px 13px;
    border-radius: 14px;
    background: var(--repeat);
    color: var(--ink); /* white on green fails contrast */
    box-shadow: var(--piece-shade);
    font-size: 1.05rem;
  }
  .primary:active:not(:disabled) {
    box-shadow: var(--piece-shade-pressed);
  }
  /* Squishes while pressed, springs back on release. */
  @media (prefers-reduced-motion: no-preference) {
    .primary {
      transition: transform 0.3s cubic-bezier(0.3, 1.6, 0.5, 1);
    }
    .primary:active:not(:disabled) {
      transform: scale(1.08, 0.86);
      transition-duration: 0.06s;
    }
  }
  .small {
    padding: 1px 8px 4px;
    background: #fff;
    font-size: 0.75rem;
  }
  .tray,
  .output,
  .bin {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    min-height: 58px;
    box-sizing: border-box;
    padding: 8px 12px;
    border: 3px dashed transparent;
    border-radius: 16px;
  }
  .tray {
    gap: 14px;
    margin-bottom: 1rem;
    background: var(--page);
  }
  .input,
  .parts {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .parts {
    font: 600 18px var(--font-display);
  }
  .slot {
    padding: 4px 11px 6px;
    border: 2px dashed var(--outline);
    border-radius: 12px;
    color: var(--muted);
    font: 500 17px/1.2 var(--font-display);
  }
  .output,
  .bin {
    border-color: var(--outline);
    background: #fff;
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
    border-color: var(--c);
  }
  .output:global([data-drop-over]),
  .tray:global([data-drop-over]),
  .bin:global([data-drop-over]) {
    background: var(--c-tint);
  }
  .gap {
    align-self: stretch;
    width: 10px;
    margin: 0 2px;
    border-radius: 4px;
  }
  .placing .gap {
    background: var(--c-tint);
  }
  .gap:global([data-drop-over]) {
    background: var(--c);
  }
  .group {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border-radius: 16px;
    background: var(--c-tint-2); /* stays visible on a --c-tint drop-over */
  }
  .paren {
    padding: 0 2px;
    color: var(--ink);
    font: 600 22px/1 var(--font-display);
  }
  input {
    width: 3.5rem;
  }
  .message {
    color: var(--error);
    font-size: 0.9rem;
  }
  /* The code bar: ink, with function names and strings picked out. */
  .code,
  .pending {
    display: block;
    margin: 0;
    padding: 12px 16px;
    border-radius: 12px;
    font: 15px/1.5 var(--font-mono);
  }
  .code {
    background: var(--ink);
    color: var(--page);
  }
  .pending {
    background: var(--c-tint);
    color: var(--muted);
    font-family: var(--font-body);
  }
  .fn {
    color: var(--code-fn);
  }
  .str {
    color: var(--code-str);
  }
  .result {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2rem;
    margin-top: 1.5rem;
  }
  .result section {
    min-width: 0; /* a wide tensor scrolls in its panel, not the page */
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.05rem;
  }
  .panel {
    display: inline-block;
    box-sizing: border-box;
    max-width: 100%;
    padding: 12px 14px;
    overflow-x: auto;
    vertical-align: top; /* scrolling moves the baseline to the bottom edge */
  }
  .panel.blank {
    border-style: dashed;
    background: transparent;
    /* Nothing to scroll: keeps the baseline alignment it had. */
    overflow: visible;
    vertical-align: baseline;
  }
  .empty {
    width: 120px;
    height: 60px;
  }
  .match {
    font-weight: 600;
    color: var(--muted);
  }
  .note {
    margin: 0;
    color: var(--muted);
  }
  .match.ok {
    padding: 4px 12px;
    border-radius: 999px;
    background: var(--repeat-tint);
    color: var(--ink);
  }
  .match.ok::before {
    content: '✓ ';
  }
  @media (max-width: 600px) {
    .bin {
      flex-basis: 100%; /* its own row, the reductions below it */
    }
  }
</style>
