import { describe, expect, it } from 'vitest';
import { createTally } from './tally';

describe('createTally', () => {
  it('counts a solved puzzle once', () => {
    const tally = createTally();
    tally.record('p1', false);
    tally.record('p1', false);
    expect(tally.count()).toBe(1);
  });

  it("doesn't count a puzzle solved after showing its answer", () => {
    const tally = createTally();
    tally.record('p2', true);
    expect(tally.count()).toBe(0);
  });

  it('never counts a puzzle once its answer was shown', () => {
    const tally = createTally();
    tally.record('p2', true);
    tally.record('p2', false);
    expect(tally.count()).toBe(0);
    tally.markShown('p3');
    tally.record('p3', false);
    expect(tally.count()).toBe(0);
  });

  it('keeps tallies apart', () => {
    const a = createTally();
    const b = createTally();
    a.record('p1', false);
    expect(b.count()).toBe(0);
  });
});
