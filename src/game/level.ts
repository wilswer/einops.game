import { applySteps, arange, fromValues, type Tensor } from '../engine';
import lettersImage from '../content/assets/letters.json';
import type { LevelFile, Renderer, ResolvedLevel } from './types';

const IMAGES = { letters: lettersImage } as const;

/** A start tensor: whatever the fill, each element's origin is its flat index. */
export function makeStart(start: LevelFile['start']): Tensor {
  const t = startValues(start);
  return { ...t, origins: t.values.map((_, i) => i) };
}

function startValues(start: LevelFile['start']): Tensor {
  const fill = start.fill ?? 'arange';
  if (fill === 'arange') return arange(start.shape);
  if ('values' in fill) return fromValues(start.shape, fill.values);
  const image = IMAGES[fill.image];
  if (start.shape.join(',') !== image.shape.join(',')) {
    throw new Error(
      `image '${fill.image}' has shape [${image.shape.join(', ')}], level wants [${start.shape.join(', ')}]`,
    );
  }
  return fromValues(start.shape, image.values);
}

export function resolveLevel(
  file: LevelFile,
  courseRenderer: Renderer,
): ResolvedLevel {
  if (file.mode !== 'learn' && file.mode !== 'puzzle') {
    throw new Error(`level ${file.id}: mode must be "learn" or "puzzle"`);
  }
  const { shape, axes } = file.start;
  if (axes.length !== shape.length) {
    throw new Error(`level ${file.id}: axes and shape differ in length`);
  }
  const start = makeStart(file.start);
  return {
    file,
    start,
    startAxes: axes.map((name, i) => ({ name, size: shape[i] })),
    target: applySteps(start, file.solution),
    par: file.solution.length,
    renderer: file.renderer ?? courseRenderer,
  };
}
