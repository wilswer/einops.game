import { describe, expect, it } from 'vitest';
import { PYTHON_KEYWORDS, nextAxes, uniqueName } from './axisNames';
import {
  addNewAxis,
  addUnit,
  createBuilder,
  move,
  splitAxis,
  type BuilderState,
} from './builder';

const AXES = [
  { name: 'b', size: 2 },
  { name: 'h', size: 3 },
  { name: 'w', size: 4 },
];

describe('uniqueName', () => {
  it('has Python’s 35 hard keywords', () => {
    expect(PYTHON_KEYWORDS.size).toBe(35);
  });

  it('returns the base when free', () => {
    expect(uniqueName('bw', new Set())).toBe('bw');
  });

  it('never returns a keyword', () => {
    expect(uniqueName('if', new Set())).toBe('if2');
  });

  it('counts up past taken names', () => {
    expect(uniqueName('bw', new Set(['bw', 'bw2']))).toBe('bw3');
  });
});

describe('nextAxes', () => {
  it('names a merged group by joining its axes', () => {
    let s = createBuilder(AXES, 'rearrange');
    s = move(s, 'h', { to: 'gap', at: 0 });
    s = move(s, 'b', { to: 'gap', at: 1 });
    s = move(s, 'w', { to: 'group', group: 1, index: 1 });
    expect(nextAxes(s)).toEqual([
      { name: 'h', size: 3 },
      { name: 'bw', size: 8 },
    ]);
  });

  it('uses inferred split sizes', () => {
    let s = createBuilder(AXES, 'rearrange');
    const r = splitAxis(s, 'w', [
      { name: 'w1', size: 2 },
      { name: 'w2', size: null },
    ]);
    if (!r.ok) throw new Error(r.message);
    s = r.value;
    for (const id of ['b', 'h', 'w1', 'w2']) {
      s = move(s, id, { to: 'gap', at: 99 });
    }
    expect(nextAxes(s)).toEqual([
      { name: 'b', size: 2 },
      { name: 'h', size: 3 },
      { name: 'w1', size: 2 },
      { name: 'w2', size: 2 },
    ]);
  });

  it('names a unit group u', () => {
    let s: BuilderState = createBuilder(
      [
        { name: 'h', size: 2 },
        { name: 'w', size: 3 },
      ],
      'rearrange',
    );
    s = addUnit(s, 0);
    s = move(s, 'h', { to: 'gap', at: 1 });
    s = move(s, 'w', { to: 'gap', at: 2 });
    expect(nextAxes(s)).toEqual([
      { name: 'u', size: 1 },
      { name: 'h', size: 2 },
      { name: 'w', size: 3 },
    ]);
  });

  it('avoids Python keywords', () => {
    let s = createBuilder(
      [
        { name: 'i', size: 2 },
        { name: 'f', size: 3 },
      ],
      'rearrange',
    );
    s = move(s, 'i', { to: 'gap', at: 0 });
    s = move(s, 'f', { to: 'group', group: 0, index: 1 });
    expect(nextAxes(s)).toEqual([{ name: 'if2', size: 6 }]);
  });

  it('avoids names already given in this step', () => {
    let s = createBuilder(
      [
        { name: 'bw', size: 2 },
        { name: 'b', size: 2 },
        { name: 'w', size: 3 },
      ],
      'rearrange',
    );
    s = move(s, 'bw', { to: 'gap', at: 0 });
    s = move(s, 'b', { to: 'gap', at: 1 });
    s = move(s, 'w', { to: 'group', group: 1, index: 1 });
    expect(nextAxes(s).map((a) => a.name)).toEqual(['bw', 'bw2']);
  });

  it('names only the axes that stay', () => {
    // The binned axis is not in the result, so no name is taken for it.
    let s = createBuilder(AXES, 'reduce');
    s = move(s, 'b', { to: 'bin' });
    s = move(s, 'h', { to: 'gap', at: 0 });
    s = move(s, 'w', { to: 'gap', at: 1 });
    expect(nextAxes(s)).toEqual([
      { name: 'h', size: 3 },
      { name: 'w', size: 4 },
    ]);
  });

  it('includes new axes in repeat', () => {
    let s = createBuilder(AXES.slice(1), 'repeat');
    s = move(s, 'h', { to: 'gap', at: 0 });
    s = move(s, 'w', { to: 'gap', at: 1 });
    const r = addNew(s, 3, { to: 'group', group: 1, index: 1 });
    expect(nextAxes(r)).toEqual([
      { name: 'h', size: 3 },
      { name: 'wr', size: 12 },
    ]);
  });
});

function addNew(
  s: BuilderState,
  size: number,
  place: Parameters<typeof addNewAxis>[2],
): BuilderState {
  const r = addNewAxis(s, size, place);
  if (!r.ok) throw new Error(r.message);
  return r.value;
}
