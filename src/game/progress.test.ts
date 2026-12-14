import { describe, expect, it } from 'vitest';
import { PROGRESS_KEY, createProgressStore } from './progress';

function fakeStorage(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(PROGRESS_KEY, initial);
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

const throwing = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('quota');
  },
};

describe('progress store', () => {
  it('keeps the best (fewest) steps', () => {
    const p = createProgressStore(fakeStorage());
    p.record('a', 3, 1);
    p.record('a', 1, 1);
    p.record('a', 2, 1);
    expect(p.get('a')).toEqual({ bestCommits: 1, stars: 3 });
  });

  it('record keeps the fewest commits', () => {
    const p = createProgressStore(fakeStorage());
    p.record('a', 3, 1);
    expect(p.record('a', 2, 1)).toEqual({ bestCommits: 2, stars: 2 });
    expect(p.record('a', 3, 1)).toEqual({ bestCommits: 2, stars: 2 });
  });

  it('entries in the old bestSteps shape are dropped', () => {
    const p = createProgressStore(
      fakeStorage(JSON.stringify({ a: { bestSteps: 1, stars: 3 } })),
    );
    expect(p.all()).toEqual({});
  });

  it('survives corrupt JSON', () => {
    const p = createProgressStore(fakeStorage('{nope'));
    expect(p.all()).toEqual({});
    expect(p.record('a', 2, 1)).toEqual({ bestCommits: 2, stars: 2 });
  });

  it('treats non-object JSON as empty and drops invalid entries', () => {
    expect(createProgressStore(fakeStorage('[1]')).all()).toEqual({});
    expect(createProgressStore(fakeStorage('5')).all()).toEqual({});
    expect(createProgressStore(fakeStorage('null')).all()).toEqual({});
    const p = createProgressStore(
      fakeStorage(
        JSON.stringify({
          ok: { bestCommits: 2, stars: 2 },
          zero: { bestCommits: 0, stars: 2 },
          frac: { bestCommits: 1.5, stars: 2 },
          star4: { bestCommits: 1, stars: 4 },
          junk: 'x',
        }),
      ),
    );
    expect(p.all()).toEqual({ ok: { bestCommits: 2, stars: 2 } });
  });

  it('works when storage throws', () => {
    const p = createProgressStore(throwing);
    expect(p.record('a', 1, 1)).toEqual({ bestCommits: 1, stars: 3 });
    expect(p.get('a')).toEqual({ bestCommits: 1, stars: 3 });
  });

  it('works with null storage', () => {
    const p = createProgressStore(null);
    p.record('a', 2, 1);
    expect(p.get('a')).toEqual({ bestCommits: 2, stars: 2 });
    expect(p.get('b')).toBeUndefined();
  });

  it('persists under PROGRESS_KEY', () => {
    const st = fakeStorage();
    createProgressStore(st).record('a', 1, 1);
    expect(JSON.parse(st.data.get(PROGRESS_KEY)!)).toEqual({
      a: { bestCommits: 1, stars: 3 },
    });
  });

  it('loads saved progress', () => {
    const st = fakeStorage();
    createProgressStore(st).record('a', 1, 1);
    expect(createProgressStore(st).get('a')?.stars).toBe(3);
  });
});
