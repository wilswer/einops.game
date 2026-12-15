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

/**
 * A tile's number fits three characters at full size; a longer one, such as
 * 4.67, shrinks to the same width so it stays inside its tile.
 */
export function tileTextScale(text: string): number {
  return text.length <= 3 ? 1 : 3 / text.length;
}

export const DRAW_CAP: Record<Renderer, number> = { tiles: 400, pixels: 4096 };

export function tooBig(shape: readonly number[], renderer: Renderer): boolean {
  return numel(shape) > DRAW_CAP[renderer];
}

/** A slice's label: "b=0" with axis names, plain indices without. */
export function sliceLabel(
  rank: number,
  axes: readonly string[] | undefined,
  gr: number,
  gc: number,
): string {
  if (rank === 3) return axes ? `${axes[0]}=${gc}` : `${gc}`;
  if (rank === 4) {
    return axes ? `${axes[0]}=${gr}, ${axes[1]}=${gc}` : `${gr},${gc}`;
  }
  return '';
}

/** How a renderer draws one element: the gap to its neighbors, the size range. */
export interface CellSpec {
  gap: number;
  min: number;
  max: number;
}
export const TILE_CELL: CellSpec = { gap: 3, min: 10, max: 26 };
export const PIXEL_CELL: CellSpec = { gap: 0, min: 6, max: 16 };

// The rest of a view's spacing, as TileGrid and PixelGrid draw it.
const SLICE_GAP = 16; // between slices in a row
const SLICE_ROW_GAP = 14; // between rows of slices
const SLICE_LABEL = 18; // a slice label and its gap (rank 3 and 4)

/** The tensor panel's side padding and border, around the view. */
export const PANEL_FRAME = 32;

/**
 * The largest whole cell size, within the spec's range, at which a view of
 * `shape` fits in `width` × `height` px.
 */
export function fitCells(
  shape: readonly number[],
  cell: CellSpec,
  width: number,
  height = Infinity,
): number {
  const l = tileLayout(shape);
  const labels = shape.length >= 3 ? l.gridRows * SLICE_LABEL : 0;
  const across =
    (width -
      l.gridCols * (l.cols - 1) * cell.gap -
      (l.gridCols - 1) * SLICE_GAP) /
    (l.gridCols * l.cols);
  const down =
    (height -
      l.gridRows * (l.rows - 1) * cell.gap -
      (l.gridRows - 1) * SLICE_ROW_GAP -
      labels) /
    (l.gridRows * l.rows);
  const size = Math.floor(Math.min(across, down));
  return Math.max(cell.min, Math.min(cell.max, size));
}
