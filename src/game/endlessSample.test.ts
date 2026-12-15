import { expect, it } from 'vitest';
import verified from '../../fixtures/endless-verified.json';
import { generatePuzzle } from './endless';
import { samplePuzzles, type SamplePuzzle } from './endlessSample';

type Verified = SamplePuzzle & {
  target: { shape: number[]; values: number[] };
};
const entries = verified as Verified[];

it('the sample file matches the generator', async () => {
  await expect(
    JSON.stringify(samplePuzzles(), null, 1) + '\n',
  ).toMatchFileSnapshot('../../fixtures/endless-sample.json');
});

it('real einops verified exactly this sample', () => {
  expect(entries.map(({ target: _t, ...rest }) => rest)).toEqual(
    samplePuzzles(),
  );
});

it.each(entries.map((e) => [e.difficulty, e.seed, e] as const))(
  '%s/%s: the engine gives the einops target',
  (d, seed, e) => {
    const t = generatePuzzle(d, seed).target;
    expect(t.shape).toEqual(e.target.shape);
    e.target.values.forEach((v, i) =>
      expect(Math.abs(t.values[i] - v)).toBeLessThanOrEqual(1e-9),
    );
  },
);
