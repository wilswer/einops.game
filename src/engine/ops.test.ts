import { describe, expect, it } from 'vitest';
import {
  EinopsError,
  applyStep,
  applySteps,
  arange,
  fromValues,
  rearrange,
  reduce,
  repeat,
  type Tensor,
} from './index';

const A = (shape: number[]) => arange(shape);
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

const values: [string, () => Tensor, number[], number[]][] = [
  [
    'transpose',
    () => rearrange(A([2, 3]), 'h w -> w h'),
    [3, 2],
    [0, 3, 1, 4, 2, 5],
  ],
  [
    'merge b-major',
    () => rearrange(A([2, 3, 4]), 'b h w -> h (b w)'),
    [3, 8],
    [0, 1, 2, 3, 12, 13, 14, 15],
  ],
  [
    'split and swap',
    () => rearrange(A([12]), '(a b) -> b a', { a: 3 }),
    [4, 3],
    [0, 4, 8, 1, 5, 9, 2, 6, 10, 3, 7, 11],
  ],
  [
    'inferred split',
    () => rearrange(A([6]), '(a b) -> a b', { b: 3 }),
    [2, 3],
    range(6),
  ],
  [
    'unit axis',
    () => rearrange(A([2, 3]), 'h w -> 1 h w'),
    [1, 2, 3],
    range(6),
  ],
  [
    'merge order',
    () => rearrange(A([2, 3]), 'h w -> (w h)'),
    [6],
    [0, 3, 1, 4, 2, 5],
  ],
  ['sum rows', () => reduce(A([2, 3]), 'h w -> h', 'sum'), [2], [3, 12]],
  ['scalar', () => reduce(A([2, 3]), 'h w ->', 'sum'), [], [15]],
  [
    'max pool',
    () => reduce(A([4, 4]), '(h h2) (w w2) -> h w', 'max', { h2: 2, w2: 2 }),
    [2, 2],
    [5, 7, 13, 15],
  ],
  [
    'anonymous pool',
    () => reduce(A([4, 4]), '(h 2) (w 2) -> h w', 'min'),
    [2, 2],
    [0, 2, 8, 10],
  ],
  [
    'batch mean',
    () => reduce(A([2, 3, 4]), 'b h w -> h w', 'mean'),
    [3, 4],
    range(12).map((i) => i + 6),
  ],
  [
    'repeat new axis',
    () => repeat(A([3]), 'i -> i r', { r: 2 }),
    [3, 2],
    [0, 0, 1, 1, 2, 2],
  ],
  [
    'repeat anonymous',
    () => repeat(A([2, 3]), 'h w -> (h 2) w'),
    [4, 3],
    [0, 1, 2, 0, 1, 2, 3, 4, 5, 3, 4, 5],
  ],
];

describe('ops values', () => {
  it.each(values)('%s', (_name, run, shape, expected) => {
    const out = run();
    expect(out.shape).toEqual(shape);
    if (_name === 'merge b-major') {
      expect(out.values.slice(0, 8)).toEqual(expected);
    } else {
      expect(out.values).toEqual(expected);
    }
  });
});

describe('ops origins', () => {
  it('repeat origins match values', () => {
    const out = repeat(A([3]), 'i -> i r', { r: 2 });
    expect(out.origins).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it('reduce origins', () => {
    expect(reduce(A([2, 3]), 'h w -> h', 'sum').origins).toEqual([-1, -1]);
  });
  it('single-element reduce', () => {
    expect(reduce(A([1, 3]), 'a w -> w', 'max').origins).toEqual([0, 1, 2]);
  });
});

const errors: [string, () => Tensor, string, string?][] = [
  ['negative size', () => rearrange(A([6]), '(a b) -> a b', { a: -2 }), 'size'],
  ['NaN size', () => rearrange(A([6]), '(a b) -> a b', { a: NaN }), 'size'],
  [
    'Infinity size',
    () => rearrange(A([6]), '(a b) -> a b', { a: Infinity }),
    'size',
  ],
  [
    'unsafe integer size',
    () => rearrange(A([6]), '(a b) -> a b', { a: 2 ** 53 }),
    'size',
  ],
  [
    'NaN size on a new axis',
    () => repeat(A([2]), 'h -> h r', { r: NaN }),
    'size',
  ],
  [
    'Infinity size on a new axis',
    () => repeat(A([2]), 'h -> h r', { r: Infinity }),
    'size',
  ],
  [
    'unsafe size on a new axis',
    () => repeat(A([2]), 'h -> h r', { r: 2 ** 53 }),
    'size',
  ],
  [
    'size key not in pattern',
    () => rearrange(A([2, 3]), 'h w -> w h', { z: 2 }),
    'unknown-axis',
  ],
  [
    'anonymous on the right of reduce',
    () => reduce(A([2, 3]), 'h w -> (h 2)', 'sum'),
    'unsupported',
  ],
  [
    'anonymous on the left of repeat',
    () => repeat(A([4]), '(a 2) -> a r', { r: 2 }),
    'unsupported',
  ],
  [
    'rank error message',
    () => rearrange(A([2, 3]), 'b h w -> w h b'),
    'rank',
    "The pattern's left side has 3 axes, but the tensor has 2.",
  ],
  [
    'split error message',
    () => rearrange(A([4]), '(a b) -> a b', { a: 3 }),
    'size',
    "(a b) has size 4, which can't split into 3 × something.",
  ],
  ['missing axis', () => rearrange(A([2, 3]), 'h w -> h'), 'missing-axis'],
  ['unknown axis', () => rearrange(A([2, 3]), 'h w -> h w c'), 'unknown-axis'],
  ['two unknowns', () => rearrange(A([6]), '(a b) -> a b'), 'size'],
  ['zero size', () => rearrange(A([6]), '(a b) -> a b', { a: 0 }), 'size'],
  [
    'fractional size',
    () => rearrange(A([6]), '(a b) -> a b', { a: 1.5 }),
    'size',
  ],
  ['new axis without size', () => repeat(A([2]), 'h -> h c'), 'size'],
  [
    'reduce unknown axis',
    () => reduce(A([2, 3]), 'h w -> h c', 'sum'),
    'unknown-axis',
  ],
  [
    'anonymous in rearrange',
    () => rearrange(A([2, 3]), 'h w -> (h 2) w'),
    'unsupported',
  ],
  [
    'too big',
    () => repeat(A([200]), 'i -> i a b c', { a: 8, b: 8, c: 8 }),
    'too-big',
  ],
  [
    'huge anonymous size on the left',
    () => reduce(A([6]), '(a 99999999999999999999) -> a', 'sum'),
    'size',
  ],
  [
    'huge anonymous size on the right',
    () => repeat(A([2]), 'h -> (h 99999999999999999999)'),
    'too-big',
  ],
];

describe('ops errors', () => {
  it.each(errors)('%s', (_name, run, code, message) => {
    let err: unknown;
    try {
      run();
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(EinopsError);
    expect((err as EinopsError).code).toBe(code);
    if (message) expect((err as EinopsError).message).toBe(message);
  });
});

describe('inherited property names as axes', () => {
  it('constructor is a normal axis name with a size', () => {
    const out = rearrange(A([6]), '(constructor b) -> constructor b', { b: 3 });
    expect(out.shape).toEqual([2, 3]);
    expect(out.values).toEqual(range(6));
  });
  it.each(['toString', 'valueOf', 'hasOwnProperty'])(
    '%s needs no size',
    (n) => {
      const out = rearrange(A([2, 3]), `${n} w -> w ${n}`);
      expect(out.shape).toEqual([3, 2]);
      expect(out.values).toEqual([0, 3, 1, 4, 2, 5]);
    },
  );
  it('repeat with a new axis named constructor still needs a size', () => {
    expect(() => repeat(A([2]), 'h -> h constructor')).toThrow(EinopsError);
    expect(
      repeat(A([2]), 'h -> h constructor', { constructor: 2 }).shape,
    ).toEqual([2, 2]);
  });
});

describe('steps', () => {
  it('applySteps chains steps', () => {
    const out = applySteps(A([2, 3]), [
      { op: 'rearrange', pattern: 'h w -> w h' },
      { op: 'reduce', pattern: 'w h -> w', reduction: 'sum' },
      { op: 'repeat', pattern: 'w -> w r', sizes: { r: 2 } },
    ]);
    expect(out.shape).toEqual([3, 2]);
    expect(out.values).toEqual([3, 3, 5, 5, 7, 7]);
    expect(
      applyStep(fromValues([2], [1, 2]), {
        op: 'repeat',
        pattern: 'i -> i',
        sizes: {},
      }).values,
    ).toEqual([1, 2]);
  });
});
