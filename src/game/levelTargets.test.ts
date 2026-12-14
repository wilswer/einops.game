import { describe, expect, it } from 'vitest';
import targets from '../../fixtures/level-targets.json';
import { loadCourses } from './course';

type Target = { shape: number[]; values: number[] };
const fixture = targets as Record<string, Target>;

describe('level targets match real einops (fixtures/level-targets.json)', () => {
  const levels = loadCourses().flatMap((c) => [...c.levels.entries()]);

  it('covers exactly the levels in the content', () => {
    expect(levels.map(([id]) => id).sort()).toEqual(
      Object.keys(fixture).sort(),
    );
  });

  it.each(levels)('level %s resolves to the fixture target', (id, level) => {
    const expected = fixture[id];
    expect(level.target.shape).toEqual(expected.shape);
    expect(level.target.values).toHaveLength(expected.values.length);
    expected.values.forEach((v, i) => {
      expect(Math.abs(level.target.values[i] - v)).toBeLessThanOrEqual(1e-9);
    });
  });
});
