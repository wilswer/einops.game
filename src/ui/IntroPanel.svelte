<script lang="ts">
  let { text }: { text: string } = $props();

  let dismissed = $state(false);

  // Paragraphs split on blank lines; `backticks` become <code>. Rendered as
  // Svelte text nodes, so nothing is ever interpreted as HTML.
  const paragraphs = $derived(
    text
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter((p) => p !== '')
      .map((p) =>
        p
          .split('`')
          .map((part, i) => ({ part, code: i % 2 === 1 }))
          .filter((seg) => seg.part !== ''),
      ),
  );
</script>

{#if !dismissed}
  <aside class="intro card" data-testid="intro-panel">
    {#each paragraphs as segs, i (i)}
      <p>
        <!-- prettier-ignore -->
        {#each segs as seg, j (j)}{#if seg.code}<code>{seg.part}</code>{:else}{seg.part}{/if}{/each}
      </p>
    {/each}
    <button
      type="button"
      data-testid="intro-dismiss"
      onclick={() => (dismissed = true)}
    >
      Got it
    </button>
  </aside>
{/if}

<style>
  .intro {
    max-width: 40rem;
    margin: 1rem 0;
    padding: 0.5rem 1.1rem 1rem;
  }
  code {
    padding: 1px 5px;
    border-radius: 5px;
    background: var(--page);
    font: 14px var(--font-mono);
  }
  button {
    background: var(--page);
  }
</style>
