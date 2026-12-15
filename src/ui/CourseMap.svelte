<script lang="ts">
  import type { Course } from '../game/course';
  import type { ChapterFile } from '../game/types';
  import { courses, progress } from './appState';
  import { formatStars, starsLabel } from './format';
  import { chapterColor } from './theme';

  // No level field for it: the color follows the ops the levels allow.
  function family(course: Course, chapter: ChapterFile) {
    return chapterColor(
      chapter.levels.flatMap(
        (id) => course.levels.get(id)?.file.allowed_ops ?? [],
      ),
    );
  }
</script>

{#each courses as course (course.file.id)}
  <section>
    <h1>{course.file.title}</h1>
    <p class="lede">
      Move axes around until your tensor matches the target. Fewer commits, more
      stars.
    </p>
    {#each course.file.chapters as chapter, ci (chapter.id)}
      <section
        class="chapter card"
        data-op={family(course, chapter)}
        data-testid="chapter-{chapter.id}"
      >
        <h2>
          <span class="num" aria-hidden="true">{ci}</span>
          <span class="sr-only">Chapter {ci}:</span>
          {chapter.title}
        </h2>
        <ul>
          {#each chapter.levels as id (id)}
            {@const level = course.levels.get(id)}
            {@const stars = progress.get(id)?.stars}
            <li>
              <a
                class="level"
                class:solved={stars !== undefined}
                href="#/level/{id}"
                data-testid="level-link-{id}"
              >
                <span class="name">{level?.file.title ?? id}</span>
                <span class="meta">
                  <span data-testid="level-mode-{id}">
                    {level?.file.mode === 'puzzle' ? 'Puzzle' : 'Learn'}
                  </span>
                  <span class="stars" role="img" aria-label={starsLabel(stars)}>
                    {stars ? formatStars(stars) : '☆☆☆'}
                  </span>
                </span>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </section>
{/each}

<section class="chapter card" data-op="mixed" data-testid="endless-card">
  <h2>Endless practice</h2>
  <p class="lede">
    Random puzzles that mix everything from the course. Pick easy, medium or
    hard. No par, no stars.
  </p>
  <a class="start" href="#/endless" data-testid="endless-link">
    Start practicing →
  </a>
</section>

<style>
  .lede {
    margin: 0 0 1.25rem;
    color: var(--muted);
  }
  .chapter {
    margin-bottom: 1.1rem;
    padding: 14px 16px 16px;
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 0 12px;
    font-size: 1.2rem;
  }
  .num {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    box-sizing: border-box;
    padding-bottom: 3px;
    border-radius: 9px;
    background: var(--c);
    color: var(--c-on);
    box-shadow: var(--piece-shade);
    font-size: 1rem;
  }
  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .level {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 150px;
    padding: 10px 12px 12px;
    border-radius: 14px;
    background: var(--c-tint);
    color: var(--ink);
    box-shadow: var(--piece-shade-soft);
    text-decoration: none;
  }
  .level:active {
    box-shadow: var(--piece-shade-soft-pressed);
  }
  .level.solved {
    background: var(--c);
    color: var(--c-on);
    box-shadow: var(--piece-shade);
  }
  .level.solved:active {
    box-shadow: var(--piece-shade-pressed);
  }
  .name {
    font: 500 1rem/1.25 var(--font-display);
  }
  .meta {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    font-size: 0.8rem;
  }
  .stars {
    letter-spacing: 1px;
  }
  .level:not(.solved) .stars {
    color: var(--muted);
  }
  .start {
    display: inline-flex;
    align-items: center;
    min-height: 44px; /* easy to tap, like the level tiles */
    padding: 0 16px;
    border-radius: 14px;
    background: var(--c-tint);
    color: var(--ink);
    box-shadow: var(--piece-shade-soft);
    font: 500 1rem/1.25 var(--font-display);
    text-decoration: none;
  }
  .start:active {
    box-shadow: var(--piece-shade-soft-pressed);
  }
  @media (max-width: 600px) {
    ul {
      flex-direction: column; /* one full-width block per row, not ragged */
    }
  }
</style>
