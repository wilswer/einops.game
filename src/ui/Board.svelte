<script lang="ts">
  import type { BuilderState } from '../game/builder';
  import { current, isSolved, type Session } from '../game/session';
  import type { Mode, ResolvedLevel } from '../game/types';
  import { formatShape } from './format';
  import { PANEL_FRAME } from './layout';
  import TensorView from './TensorView.svelte';
  import TargetMini from './TargetMini.svelte';
  import Workspace from './Workspace.svelte';

  let {
    level,
    session,
    mode,
    oncommit,
    onundo,
    onreset,
  }: {
    level: ResolvedLevel;
    session: Session;
    mode: Mode;
    oncommit: (b: BuilderState) => void;
    onundo: () => void;
    onreset: () => void;
  } = $props();

  let columnWidth = $state(0); // pixel views grow to fill the column
  let targetPanel = $state<HTMLElement>();

  const now = $derived(current(session));
  const steps = $derived(session.committed.length);
  const solved = $derived(isSolved(session));
</script>

<TargetMini {level} panel={targetPanel} />

<div class="views" bind:clientWidth={columnWidth}>
  <section>
    <h2>
      {steps === 0 ? 'Start' : `After step ${steps}`} · shape {formatShape(
        now.tensor.shape,
      )}
    </h2>
    <div class="card panel" data-testid="tensor-panel">
      <!-- Commit, undo and reset hand in a new session, which remounts the
           view; past the start, its tiles pop in. -->
      {#key session}
        <TensorView
          tensor={now.tensor}
          axes={now.axes.map((a) => a.name)}
          originCount={level.start.values.length}
          renderer={level.renderer}
          pop={steps > 0}
          width={columnWidth - PANEL_FRAME}
        />
      {/key}
    </div>
  </section>
  <section>
    <h2>Target · shape {formatShape(level.target.shape)}</h2>
    <div class="card panel" data-testid="tensor-panel" bind:this={targetPanel}>
      <TensorView
        tensor={level.target}
        originCount={level.start.values.length}
        renderer={level.renderer}
        width={columnWidth - PANEL_FRAME}
      />
    </div>
  </section>
</div>

{#key level.file.id}
  <Workspace
    {level}
    {mode}
    {session}
    disabled={solved}
    {oncommit}
    {onundo}
    {onreset}
  />
{/key}

<style>
  .views {
    display: flex;
    flex-wrap: wrap;
    gap: 1.5rem 3rem;
  }
  .views section {
    min-width: 0; /* a wide tensor scrolls in its panel, not the page */
  }
  h2 {
    margin: 1rem 0 0.5rem;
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
</style>
