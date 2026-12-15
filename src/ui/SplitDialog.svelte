<script lang="ts">
  import { untrack } from 'svelte';
  import type { SplitPart } from '../game/builder';
  import type { AxisInfo } from '../game/types';

  let {
    axis,
    parts,
    onsplit,
    onunsplit,
    oncancel,
  }: {
    axis: AxisInfo;
    parts?: SplitPart[]; // set when the axis is already split
    onsplit: (parts: SplitPart[]) => string | null; // an error, or null when done
    onunsplit: () => void;
    oncancel: () => void;
  } = $props();

  // The props only seed the form: the parent opens a new dialog per axis.
  let rows = $state(
    untrack(() =>
      parts
        ? parts.map((p) => ({ name: p.name, size: p.size?.toString() ?? '' }))
        : [1, 2].map((n) => ({ name: `${axis.name}${n}`, size: '' })),
    ),
  );
  let error = $state('');

  function addPart() {
    rows.push({ name: `${axis.name}${rows.length + 1}`, size: '' });
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    const next = rows.map((r) => ({
      name: r.name.trim(),
      size: r.size.trim() === '' ? null : Number(r.size),
    }));
    error = onsplit(next) ?? '';
  }
</script>

<form
  class="split"
  aria-label="Split {axis.name}"
  data-testid="split-dialog"
  onsubmit={submit}
>
  <p>
    Split <b>{axis.name}</b> (size {axis.size}) into parts. Leave one size blank
    and einops works it out.
  </p>
  {#each rows as row, i (i)}
    <div class="row">
      <label>
        Name <input data-testid="split-name-{i}" bind:value={row.name} />
      </label>
      <label>
        Size
        <input
          data-testid="split-size-{i}"
          inputmode="numeric"
          placeholder="auto"
          bind:value={row.size}
        />
      </label>
    </div>
  {/each}
  {#if error}
    <p class="error" role="alert" data-testid="split-error">{error}</p>
  {/if}
  <div class="buttons">
    <button type="button" data-testid="split-add" onclick={addPart}>
      + part
    </button>
    <button type="submit" class="ok" data-testid="split-ok">Split</button>
    <button type="button" data-testid="split-cancel" onclick={oncancel}>
      Cancel
    </button>
    {#if parts}
      <button type="button" data-testid="unsplit-btn" onclick={onunsplit}>
        Unsplit
      </button>
    {/if}
  </div>
</form>

<style>
  .split {
    margin: 0 0 1rem;
    padding: 0.75rem 1rem;
    border: 2px solid var(--outline);
    border-radius: 14px;
    background: #f6f7ff;
    font-size: 0.9rem;
  }
  .split p {
    margin: 0 0 0.5rem;
  }
  .row {
    display: flex;
    gap: 1rem;
    margin-bottom: 0.4rem;
  }
  input {
    width: 5rem;
    font: 14px var(--font-mono);
  }
  @media (max-width: 600px) {
    input {
      font-size: 16px; /* smaller text makes iOS zoom in on focus */
    }
  }
  .error {
    color: var(--error);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  /* The dialog sits in the workspace: Split takes the op's color. */
  .ok {
    background: var(--c);
    color: var(--c-on);
    box-shadow: var(--piece-shade);
  }
  .ok:active {
    box-shadow: var(--piece-shade-pressed);
  }
</style>
