import { numel } from '../engine/tensor';
import type { Renderer } from '../game/types';

export interface TileLayout {
  gridRows: number; // slice grid (rank 4: first axis)
  gridCols: number; // slice grid (rank 3: first axis, rank 4: second axis)
  rows: number; // rows inside one slice
  cols: number; // columns inside one slice
}

export function tileLayout(shape: readonly number[]): TileLayout {
  const n = shape.length;
  const cols = n >= 1 ? shape[n - 1] : 1;
  const rows = n >= 2 ? shape[n - 2] : 1;
  const gridCols = n >= 3 ? shape[n - 3] : 1;
  const gridRows = n >= 4 ? shape[n - 4] : 1;
  return { gridRows, gridCols, rows, cols };
}

/** Flat row-major index of element (r, c) in slice (gr, gc). */
export function tileIndex(
  l: TileLayout,
  gr: number,
  gc: number,
  r: number,
  c: number,
): number {
  return ((gr * l.gridCols + gc) * l.rows + r) * l.cols + c;
}

export const DRAW_CAP: Record<Renderer, number> = { tiles: 400, pixels: 4096 };

export function tooBig(shape: readonly number[], renderer: Renderer): boolean {
  return numel(shape) > DRAW_CAP[renderer];
}
