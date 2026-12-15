import type { Step } from '../engine';
import { DIFFICULTIES, generateLevelFile, type Difficulty } from './endless';

/** 100 fixed seeds per difficulty: the sample real einops verifies. */
export const SAMPLE_SEEDS: readonly string[] = Array.from(
  { length: 100 },
  (_, i) => `v${i}`,
);

export interface SamplePuzzle {
  difficulty: Difficulty;
  seed: string;
  start: { shape: number[]; axes: string[] };
  solution: Step[];
}

export function samplePuzzles(): SamplePuzzle[] {
  return DIFFICULTIES.flatMap((difficulty) =>
    SAMPLE_SEEDS.map((seed) => {
      const { start, solution } = generateLevelFile(difficulty, seed);
      return {
        difficulty,
        seed,
        start: { shape: start.shape, axes: start.axes },
        solution,
      };
    }),
  );
}
