import { describe, expect, it } from 'vitest';
import golden from '../../fixtures/einops-golden.json';
import { EinopsError, applyStep, fromValues, type Step } from './index';

interface GoldenCase {
  name: string;
  shape: number[];
  fill: 'arange' | 'scrambled';
  step: Step;
  expect: { shape: number[]; values: number[] } | { error: string };
}

const cases = golden.cases as GoldenCase[];

function input({ shape, fill }: GoldenCase) {
  const n = shape.reduce((a, b) => a * b, 1);
  const values = Array.from({ length: n }, (_, i) =>
    fill === 'arange' ? i : (i * 37 + 11) % 101,
  );
  return fromValues(shape, values);
}

describe(`golden parity with einops ${golden.einops_version}`, () => {
  it.each(cases)('$name', (c) => {
    const run = () => applyStep(input(c), c.step);
    if ('error' in c.expect) {
      expect(run).toThrow(EinopsError);
      return;
    }
    const out = run();
    expect(out.shape).toEqual(c.expect.shape);
    expect(out.values).toHaveLength(c.expect.values.length);
    c.expect.values.forEach((v, i) => {
      expect(Math.abs(out.values[i] - v)).toBeLessThanOrEqual(1e-9);
    });
  });
});
