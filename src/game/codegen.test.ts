import { describe, expect, it } from 'vitest';
import type { Step } from '../engine';
import { answerHint, solutionToPython, stepToPython } from './codegen';
import { resolveLevel } from './level';
import type { LevelFile } from './types';

function level(start: LevelFile['start'], solution: Step[] = []) {
  const file: LevelFile = {
    id: 't',
    title: 't',
    mode: 'learn',
    start,
    solution,
    allowed_ops: ['rearrange', 'reduce', 'repeat'],
    hints: [],
  };
  return resolveLevel(file, 'tiles');
}

describe('stepToPython', () => {
  it('writes a rearrange call', () => {
    expect(stepToPython({ op: 'rearrange', pattern: 'b h w -> h (b w)' })).toBe(
      "rearrange(x, 'b h w -> h (b w)')",
    );
  });

  it('orders kwargs by first appearance in the pattern', () => {
    expect(
      stepToPython({
        op: 'reduce',
        pattern: '(h h2) (w w2) -> h w',
        reduction: 'max',
        sizes: { w2: 2, h2: 2 },
      }),
    ).toBe("reduce(x, '(h h2) (w w2) -> h w', 'max', h2=2, w2=2)");
  });

  it('puts kwargs not found in the pattern last, in insertion order', () => {
    expect(
      stepToPython({
        op: 'repeat',
        pattern: 'h w -> h w c',
        sizes: { z: 1, c: 3, y: 2 },
      }),
    ).toBe("repeat(x, 'h w -> h w c', c=3, z=1, y=2)");
  });

  it('writes a repeat call', () => {
    expect(
      stepToPython({ op: 'repeat', pattern: 'h w -> h w c', sizes: { c: 3 } }),
    ).toBe("repeat(x, 'h w -> h w c', c=3)");
  });

  it('adds no kwargs for empty sizes and honors varName', () => {
    expect(
      stepToPython({ op: 'rearrange', pattern: 'a b -> b a', sizes: {} }, 'y'),
    ).toBe("rearrange(y, 'a b -> b a')");
  });
});

describe('answerHint', () => {
  it('puts a one-step answer on the same line', () => {
    expect(answerHint([{ op: 'rearrange', pattern: 'b h w -> h (b w)' }])).toBe(
      "Answer: rearrange(x, 'b h w -> h (b w)')",
    );
  });

  it('writes each step of a longer answer as an assignment to x', () => {
    expect(
      answerHint([
        { op: 'reduce', pattern: 'h w -> h', reduction: 'mean' },
        { op: 'repeat', pattern: 'h -> h w', sizes: { w: 4 } },
      ]),
    ).toBe(
      "Answer:\nx = reduce(x, 'h w -> h', 'mean')\nx = repeat(x, 'h -> h w', w=4)",
    );
  });
});

describe('solutionToPython', () => {
  it('writes a full runnable solution', () => {
    const steps: Step[] = [{ op: 'rearrange', pattern: 'b h w -> h (b w)' }];
    const l = level({ shape: [2, 3, 4], axes: ['b', 'h', 'w'] }, steps);
    expect(solutionToPython(l, steps)).toBe(
      [
        'import numpy as np',
        'from einops import rearrange',
        '',
        'x = np.arange(24.0).reshape(2, 3, 4)',
        "x = rearrange(x, 'b h w -> h (b w)')",
        '',
      ].join('\n'),
    );
  });

  it('omits reshape for a rank-1 start', () => {
    const l = level({ shape: [6], axes: ['n'] });
    expect(solutionToPython(l, [])).toContain('x = np.arange(6.0)\n');
    expect(solutionToPython(l, [])).not.toContain('reshape');
  });

  it('omits the einops import with zero steps', () => {
    const l = level({ shape: [6], axes: ['n'] });
    expect(solutionToPython(l, [])).toBe(
      'import numpy as np\n\nx = np.arange(6.0)\n',
    );
  });

  it('writes explicit values', () => {
    const l = level({
      shape: [2, 2],
      axes: ['h', 'w'],
      fill: { values: [3, 1, 2.5, 5] },
    });
    expect(solutionToPython(l, [])).toContain(
      'x = np.array([3, 1, 2.5, 5], dtype=float).reshape(2, 2)\n',
    );
  });

  it('writes rank-1 explicit values without reshape', () => {
    const l = level({ shape: [2], axes: ['n'], fill: { values: [1, 2] } });
    expect(solutionToPython(l, [])).toContain(
      'x = np.array([1, 2], dtype=float)\n',
    );
  });

  it('writes the letters image as an explicit array', () => {
    const l = level({
      shape: [6, 8, 8],
      axes: ['n', 'h', 'w'],
      fill: { image: 'letters' },
    });
    expect(solutionToPython(l, [])).toMatch(
      /x = np\.array\(\[[\d., ]+\], dtype=float\)\.reshape\(6, 8, 8\)\n$/,
    );
  });

  it('imports only the used ops, in alphabetical order', () => {
    const steps: Step[] = [
      { op: 'repeat', pattern: 'h w -> h w c', sizes: { c: 2 } },
      { op: 'reduce', pattern: 'h w c -> h w', reduction: 'sum' },
    ];
    const l = level({ shape: [2, 3], axes: ['h', 'w'] }, steps);
    expect(solutionToPython(l, steps)).toContain(
      'from einops import reduce, repeat\n',
    );
  });
});
