import { describe, expect, it } from 'vitest';
import {
  addUnit,
  createBuilder,
  elementaryAxes,
  move,
  splitAxis,
  toStep,
  trayIds,
  unsplitAxis,
  type BuilderState,
  type SplitPart,
} from './builder';

const AXES = [
  { name: 'b', size: 2 },
  { name: 'h', size: 3 },
  { name: 'w', size: 4 },
];

function fresh(): BuilderState {
  return createBuilder(AXES, 'rearrange');
}

function split(s: BuilderState, axis: string, parts: SplitPart[]) {
  const r = splitAxis(s, axis, parts);
  if (!r.ok) throw new Error(r.message);
  return r.value;
}

function hWithBw(): BuilderState {
  let s = fresh();
  s = move(s, 'h', { to: 'gap', at: 0 });
  s = move(s, 'b', { to: 'gap', at: 1 });
  return move(s, 'w', { to: 'group', group: 1, index: 1 });
}

describe('builder: rearrange', () => {
  it('builds h (b w)', () => {
    expect(toStep(hWithBw())).toEqual({
      ok: true,
      value: { op: 'rearrange', pattern: 'b h w -> h (b w)', sizes: {} },
    });
  });

  it('respects the order inside a group', () => {
    let s = fresh();
    s = move(s, 'h', { to: 'gap', at: 0 });
    s = move(s, 'b', { to: 'gap', at: 1 });
    s = move(s, 'w', { to: 'group', group: 1, index: 0 });
    expect(toStep(s)).toMatchObject({
      ok: true,
      value: { pattern: 'b h w -> h (w b)' },
    });
  });

  it('is incomplete until every axis is placed', () => {
    expect(toStep(fresh())).toEqual({
      ok: false,
      message: 'Place every axis in the output.',
    });
  });

  it('removes a group when its last chip leaves', () => {
    const s = move(hWithBw(), 'h', { to: 'tray' });
    expect(s.output).toHaveLength(1);
    expect(trayIds(s)).toEqual(['h']);
  });

  it('indexes places by the final position', () => {
    // [[h],[b,w]]: moving h to gap 1 (after its group vanished) is the end.
    let s = move(hWithBw(), 'h', { to: 'gap', at: 1 });
    expect(s.output.map((g) => g.map((e) => e.id))).toEqual([
      ['b', 'w'],
      ['h'],
    ]);
    // Reordering inside a group: w to index 0 of the group it leaves.
    s = move(s, 'w', { to: 'group', group: 0, index: 0 });
    expect(s.output[0].map((e) => e.id)).toEqual(['w', 'b']);
  });

  it('clamps indices past the end', () => {
    let s = move(fresh(), 'h', { to: 'gap', at: 99 });
    s = move(s, 'b', { to: 'group', group: 0, index: 99 });
    expect(s.output.map((g) => g.map((e) => e.id))).toEqual([['h', 'b']]);
  });

  it('ignores a move to the bin unless reducing', () => {
    const s = hWithBw();
    expect(move(s, 'h', { to: 'bin' })).toEqual(s);
  });

  it('splits with an inferred part', () => {
    let s = split(fresh(), 'w', [
      { name: 'w1', size: 2 },
      { name: 'w2', size: null },
    ]);
    expect(elementaryAxes(s).slice(-2)).toEqual([
      { name: 'w1', size: 2 },
      { name: 'w2', size: 2 },
    ]);
    for (const id of ['b', 'h', 'w1', 'w2']) {
      s = move(s, id, { to: 'gap', at: 99 });
    }
    expect(toStep(s)).toEqual({
      ok: true,
      value: {
        op: 'rearrange',
        pattern: 'b h (w1 w2) -> b h w1 w2',
        sizes: { w1: 2 },
      },
    });
  });

  it('unsplit returns the axis', () => {
    let s = split(fresh(), 'w', [
      { name: 'w1', size: 2 },
      { name: 'w2', size: null },
    ]);
    s = move(s, 'w1', { to: 'gap', at: 0 });
    s = unsplitAxis(s, 'w');
    expect(s.output).toEqual([]);
    expect(trayIds(s)).toContain('w');
    expect(s.splits).toEqual({});
  });

  it('splitting a placed axis sends its parts to the tray', () => {
    let s = move(fresh(), 'w', { to: 'gap', at: 0 });
    s = split(s, 'w', [
      { name: 'w', size: 2 },
      { name: 'w2', size: null },
    ]);
    expect(s.output).toEqual([]);
    expect(trayIds(s)).toEqual(['b', 'h', 'w', 'w2']);
  });

  it('re-splitting replaces the old split', () => {
    let s = split(fresh(), 'w', [
      { name: 'w1', size: 2 },
      { name: 'w2', size: null },
    ]);
    s = move(s, 'w1', { to: 'gap', at: 0 });
    s = split(s, 'w', [
      { name: 'a', size: 4 },
      { name: 'c', size: 1 },
    ]);
    expect(s.output).toEqual([]);
    expect(trayIds(s)).toEqual(['b', 'h', 'a', 'c']);
  });

  it('builds a unit axis', () => {
    let s = createBuilder(
      [
        { name: 'h', size: 2 },
        { name: 'w', size: 3 },
      ],
      'rearrange',
    );
    s = addUnit(s, 0);
    s = move(s, 'h', { to: 'gap', at: 1 });
    s = move(s, 'w', { to: 'gap', at: 2 });
    expect(toStep(s)).toMatchObject({
      ok: true,
      value: { pattern: 'h w -> 1 h w' },
    });
  });

  it('keeps units out of other groups and deletes them from the tray', () => {
    let s = addUnit(fresh(), 0);
    s = move(s, 'h', { to: 'gap', at: 1 });
    const unit = s.output[0][0];
    expect(move(s, unit.id, { to: 'group', group: 1, index: 0 })).toEqual(s);
    expect(move(s, 'b', { to: 'group', group: 0, index: 0 })).toEqual(s);
    expect(move(s, unit.id, { to: 'tray' }).output).toHaveLength(1);
    const two = addUnit(s, 0);
    expect(new Set(two.output.flat().map((e) => e.id)).size).toBe(3);
  });

  it('never mutates its input', () => {
    const s = hWithBw();
    const before = structuredClone(s);
    move(s, 'h', { to: 'tray' });
    addUnit(s, 0);
    splitAxis(s, 'w', [
      { name: 'w1', size: 2 },
      { name: 'w2', size: null },
    ]);
    unsplitAxis(s, 'w');
    toStep(s);
    expect(s).toEqual(before);
  });
});

describe('splitAxis rejects', () => {
  const p = (name: string, size: number | null): SplitPart => ({ name, size });
  it.each([
    [
      [p('w1', 3), p('w2', null)],
      "w has size 4, which can't split into 3 × something.",
    ],
    [[p('w1', 0), p('w2', null)], 'Sizes must be whole numbers of 1 or more.'],
    [
      [p('w1', 1.5), p('w2', null)],
      'Sizes must be whole numbers of 1 or more.',
    ],
    [[p('w1', null), p('w2', null)], 'Leave at most one size blank.'],
    [[p('w1', 2), p('w2', 3)], '2 × 3 = 6, but w has size 4.'],
    [[p('h', 2), p('w2', null)], 'h is already used.'],
    [[p('x', 2), p('x', 2)], 'x is already used.'],
    [[p('2x', 2), p('w2', null)], "2x isn't a valid axis name."],
    [[p('w1', 4)], 'Split into at least two parts.'],
  ])('%j', (parts, message) => {
    const s = fresh();
    const before = structuredClone(s);
    expect(splitAxis(s, 'w', parts)).toEqual({ ok: false, message });
    expect(s).toEqual(before);
  });

  it('rejects a part named like a unit in the output', () => {
    const s = addUnit(fresh(), 0);
    expect(splitAxis(s, 'w', [p('u1', 2), p('u2', null)])).toEqual({
      ok: false,
      message: 'u1 is already used.',
    });
  });

  it('lists every factor when the product is wrong', () => {
    const r = splitAxis(fresh(), 'w', [p('a', 2), p('b2', 2), p('c', 3)]);
    expect(r).toEqual({
      ok: false,
      message: '2 × 2 × 3 = 12, but w has size 4.',
    });
  });
});
