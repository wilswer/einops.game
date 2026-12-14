import { describe, expect, it } from 'vitest';
import { EinopsError } from '../engine';
import { nextAxes } from './axisNames';
import {
  addNewAxis,
  createBuilder,
  move,
  setReduction,
  splitAxis,
  type BuilderState,
} from './builder';
import { resolveLevel } from './level';
import {
  commit,
  current,
  isSolved,
  preview,
  reset,
  stars,
  startSession,
  undo,
} from './session';
import type { LevelFile } from './types';

const FILE: LevelFile = {
  id: 'test-level',
  title: 'Test',
  mode: 'learn',
  start: { shape: [2, 3, 4], axes: ['b', 'h', 'w'] },
  solution: [{ op: 'rearrange', pattern: 'b h w -> h (b w)', sizes: {} }],
  allowed_ops: ['rearrange', 'reduce', 'repeat'],
  hints: [],
};
const level = () => resolveLevel(FILE, 'tiles');

function solutionBuilder(axes = level().startAxes): BuilderState {
  let b = createBuilder(axes, 'rearrange');
  b = move(b, 'h', { to: 'gap', at: 0 });
  b = move(b, 'b', { to: 'gap', at: 1 });
  return move(b, 'w', { to: 'group', group: 1, index: 1 });
}

describe('session', () => {
  it('one correct step solves at par', () => {
    const s = commit(startSession(level()), solutionBuilder());
    expect(isSolved(s)).toBe(true);
    expect(stars(s.committed.length, s.level.par)).toBe(3);
  });

  it('a two-step path also solves', () => {
    let s = startSession(level());
    let b = createBuilder(s.level.startAxes, 'rearrange');
    b = move(b, 'b', { to: 'gap', at: 0 });
    b = move(b, 'h', { to: 'gap', at: 1 });
    b = move(b, 'w', { to: 'gap', at: 2 });
    s = commit(s, b);
    expect(isSolved(s)).toBe(false);

    let b2 = createBuilder(nextAxes(b), 'rearrange');
    b2 = move(b2, 'h', { to: 'gap', at: 0 });
    b2 = move(b2, 'b', { to: 'gap', at: 1 });
    b2 = move(b2, 'w', { to: 'group', group: 1, index: 1 });
    s = commit(s, b2);
    expect(isSolved(s)).toBe(true);
    expect(s.committed).toHaveLength(2);
  });

  it('scores stars', () => {
    expect(stars(2, 1)).toBe(2);
    expect(stars(3, 1)).toBe(1);
    expect(stars(1, 2)).toBe(3);
  });

  it('undo pops one step and reset empties', () => {
    const s0 = startSession(level());
    const s1 = commit(s0, solutionBuilder());
    expect(undo(s1).committed).toHaveLength(0);
    expect(reset(s1).committed).toHaveLength(0);
    expect(s1.committed).toHaveLength(1);
    expect(undo(s0).committed).toHaveLength(0);
  });

  it('commits counts every commit, even undone ones', () => {
    const s0 = startSession(level());
    expect(s0.commits).toBe(0);
    const s1 = commit(s0, solutionBuilder());
    const s2 = commit(undo(s1), solutionBuilder());
    expect(s2.committed).toHaveLength(1);
    expect(s2.commits).toBe(2);
    const s3 = reset(s2);
    expect(s3.committed).toHaveLength(0);
    expect(s3.commits).toBe(2);
  });

  it('an incomplete commit throws and leaves the session unchanged', () => {
    const s = startSession(level());
    const empty = createBuilder(s.level.startAxes, 'rearrange');
    expect(() => commit(s, empty)).toThrow(EinopsError);
    expect(s.committed).toHaveLength(0);
  });

  it('an engine failure throws the EinopsError', () => {
    const s = startSession(level());
    // The builder believes b has size 6, but the tensor's b has size 2.
    const wrong = [{ name: 'b', size: 6 }, ...s.level.startAxes.slice(1)];
    const r = splitAxis(createBuilder(wrong, 'rearrange'), 'b', [
      { name: 'b1', size: 3 },
      { name: 'b2', size: 2 },
    ]);
    if (!r.ok) throw new Error(r.message);
    let bad = r.value;
    for (const [i, id] of ['b1', 'b2', 'h', 'w'].entries()) {
      bad = move(bad, id, { to: 'gap', at: i });
    }
    expect(() => commit(s, bad)).toThrow(EinopsError);
    expect(s.committed).toHaveLength(0);
  });

  it('preview reports messages and matches', () => {
    const s = startSession(level());
    const empty = preview(s, createBuilder(s.level.startAxes, 'rearrange'));
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.message).toMatch(/axis/i);
    const ok = preview(s, solutionBuilder());
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.matches).toBe(true);
    expect(s.committed).toHaveLength(0);
  });

  it('commits a builder-made reduce step through the engine', () => {
    let b = createBuilder(level().startAxes, 'reduce');
    b = move(b, 'b', { to: 'bin' });
    b = move(b, 'h', { to: 'gap', at: 0 });
    b = move(b, 'w', { to: 'gap', at: 1 });
    b = setReduction(b, 'max');
    const s = commit(startSession(level()), b);
    expect(current(s).tensor.shape).toEqual([3, 4]);
    expect(current(s).axes).toEqual([
      { name: 'h', size: 3 },
      { name: 'w', size: 4 },
    ]);
    expect(s.committed[0].step).toMatchObject({
      op: 'reduce',
      reduction: 'max',
    });
  });

  it('commits a builder-made repeat step through the engine', () => {
    let b = createBuilder(level().startAxes, 'repeat');
    b = move(b, 'b', { to: 'gap', at: 0 });
    b = move(b, 'h', { to: 'gap', at: 1 });
    b = move(b, 'w', { to: 'gap', at: 2 });
    const added = addNewAxis(b, 3, { to: 'gap', at: 3 });
    if (!added.ok) throw new Error(added.message);
    const s = commit(startSession(level()), added.value);
    expect(current(s).tensor.shape).toEqual([2, 3, 4, 3]);
    expect(current(s).axes).toEqual([
      { name: 'b', size: 2 },
      { name: 'h', size: 3 },
      { name: 'w', size: 4 },
      { name: 'r', size: 3 },
    ]);
  });
});
