export interface Tensor {
  readonly shape: readonly number[];
  readonly values: readonly number[]; // row-major
  readonly origins: readonly number[]; // flat index in the level's start tensor, or NO_ORIGIN
}

export const NO_ORIGIN = -1;

export function numel(shape: readonly number[]): number {
  return shape.reduce((a, b) => a * b, 1);
}

export function arange(shape: readonly number[]): Tensor {
  const n = numel(shape);
  const idx = Array.from({ length: n }, (_, i) => i);
  return { shape: [...shape], values: idx, origins: [...idx] };
}

export function fromValues(
  shape: readonly number[],
  values: readonly number[],
): Tensor {
  if (values.length !== numel(shape)) {
    throw new Error(
      `shape [${shape.join(', ')}] needs ${numel(shape)} values, got ${values.length}`,
    );
  }
  return {
    shape: [...shape],
    values: [...values],
    origins: values.map(() => NO_ORIGIN),
  };
}

export function tensorsEqual(a: Tensor, b: Tensor, tol = 1e-9): boolean {
  if (a.shape.length !== b.shape.length) return false;
  if (a.shape.some((d, i) => d !== b.shape[i])) return false;
  return a.values.every((v, i) => Math.abs(v - b.values[i]) <= tol);
}
