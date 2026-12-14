export function formatValue(v: number): string {
  const whole = Math.round(v);
  const r = Math.abs(v - whole) <= 1e-9 ? whole : Math.round(v * 100) / 100;
  return r === 0 ? '0' : String(r); // also turns -0 into '0'
}

// numpy style: () for a scalar, (6,) for rank 1, (2, 3) otherwise.
export function formatShape(shape: readonly number[]): string {
  if (shape.length === 1) return `(${shape[0]},)`;
  return `(${shape.join(', ')})`;
}

export function formatStars(stars: 1 | 2 | 3 | undefined): string {
  return stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '';
}
