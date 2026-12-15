import { describe, expect, it } from 'vitest';
import { makeStart, resolveLevel } from './level';
import { findLevel, loadCourses, nextLevelId } from './course';
import type { LevelFile } from './types';

describe('makeStart', () => {
  it('fills arange by default', () => {
    const t = makeStart({ shape: [2, 3], axes: ['h', 'w'] });
    expect(t.values).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('rejects explicit values that do not match the shape', () => {
    expect(() =>
      makeStart({ shape: [2, 2], axes: ['h', 'w'], fill: { values: [1] } }),
    ).toThrow();
  });

  it('loads the letters image as 0/1 values', () => {
    const t = makeStart({
      shape: [6, 8, 8],
      axes: ['n', 'h', 'w'],
      fill: { image: 'letters' },
    });
    expect(t.shape).toEqual([6, 8, 8]);
    expect(new Set(t.values)).toEqual(new Set([0, 1]));
  });
});

describe('resolveLevel', () => {
  const found = findLevel(loadCourses(), 'shapes-01');

  it('derives target and par', () => {
    const level = found!.level;
    expect(level.par).toBe(1);
    expect(level.target.shape).toEqual([3, 2]);
    expect(level.startAxes).toEqual([
      { name: 'h', size: 2 },
      { name: 'w', size: 3 },
    ]);
  });

  it('rejects a missing or unknown mode', () => {
    const file = found!.level.file;
    const bad = (mode: unknown) =>
      resolveLevel({ ...file, mode } as unknown as LevelFile, 'tiles');
    const msg = `level ${file.id}: mode must be "learn" or "puzzle"`;
    expect(() => bad(undefined)).toThrow(msg);
    expect(() => bad('hard')).toThrow(msg);
    expect(() => bad('puzzle')).not.toThrow();
  });

  // Origins color the tiles: every start element's origin is its flat index.
  const fills: [string, LevelFile['start'], string][] = [
    ['arange', { shape: [2, 3], axes: ['h', 'w'] }, 'h w -> w h'],
    [
      'values',
      { shape: [2, 3], axes: ['h', 'w'], fill: { values: [5, 3, 8, 1, 9, 2] } },
      'h w -> w h',
    ],
    [
      'image',
      { shape: [6, 8, 8], axes: ['n', 'h', 'w'], fill: { image: 'letters' } },
      'n h w -> n w h',
    ],
  ];
  it.each(fills)(
    'gives a start with %s fill origins 0..n-1',
    (_, start, pattern) => {
      const file: LevelFile = {
        ...found!.level.file,
        start,
        solution: [{ op: 'rearrange', pattern }],
      };
      const level = resolveLevel(file, 'tiles');
      const n = level.start.values.length;
      expect(level.start.origins).toEqual(
        Array.from({ length: n }, (_, i) => i),
      );
    },
  );

  it("prefers the level's renderer", () => {
    const file: LevelFile = { ...found!.level.file, renderer: 'pixels' };
    expect(resolveLevel(file, 'tiles').renderer).toBe('pixels');
    expect(resolveLevel(found!.level.file, 'tiles').renderer).toBe('tiles');
  });
});

describe('courses', () => {
  it('wires up einops-basics', () => {
    const courses = loadCourses();
    expect(courses.map((c) => c.file.id)).toEqual(['einops-basics']);
    const c = courses[0];
    expect(nextLevelId(c, 'shapes-01')).toBe('shapes-02');
    expect(nextLevelId(c, 'shapes-03')).toBe('order-01'); // next chapter
    const ids = c.file.chapters.flatMap((ch) => ch.levels);
    expect(nextLevelId(c, ids[ids.length - 1])).toBeUndefined();
    expect(findLevel(courses, 'nope')).toBeUndefined();
  });

  it('reports chapter and level indices', () => {
    const ref = findLevel(loadCourses(), 'shapes-02')!;
    expect(ref.chapterIndex).toBe(0);
    expect(ref.levelIndex).toBe(1);
  });
});
