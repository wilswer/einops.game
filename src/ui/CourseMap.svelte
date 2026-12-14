<script lang="ts">
  import { courses, progress } from './appState';
  import { formatStars } from './format';
</script>

{#each courses as course (course.file.id)}
  <section>
    <h1>{course.file.title}</h1>
    {#each course.file.chapters as chapter, ci (chapter.id)}
      <h2>Chapter {ci}: {chapter.title}</h2>
      <ul>
        {#each chapter.levels as id (id)}
          <li>
            <a href="#/level/{id}" data-testid="level-link-{id}">
              {course.levels.get(id)?.file.title ?? id}
            </a>
            <span class="stars" aria-label="stars">
              {formatStars(progress.get(id)?.stars)}
            </span>
          </li>
        {/each}
      </ul>
    {/each}
  </section>
{/each}

<style>
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    margin: 0.5rem 0;
  }
  .stars {
    margin-left: 0.5rem;
    color: #c98a00;
  }
</style>
