export function formatValue(v: number): string {
  const whole = Math.round(v);
  const r = Math.abs(v - whole) <= 1e-9 ? whole : Math.round(v * 100) / 100;
  return r === 0 ? '0' : String(r); // also turns -0 into '0'
}

/** The smallest and largest value: a pixel view draws them white and black. */
export function valueRange(values: readonly number[]): {
  lo: number;
  hi: number;
} {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return { lo, hi };
}

/** A pixel view's legend: the values its white and its black stand for. */
export function rangeCaption(values: readonly number[]): string {
  const { lo, hi } = valueRange(values);
  if (lo === hi) return `gray ${formatValue(lo)}`; // a flat tensor draws gray
  return `white ${formatValue(lo)} · black ${formatValue(hi)}`;
}

// numpy style: () for a scalar, (6,) for rank 1, (2, 3) otherwise.
export function formatShape(shape: readonly number[]): string {
  if (shape.length === 1) return `(${shape[0]},)`;
  return `(${shape.join(', ')})`;
}

export function formatStars(stars: 1 | 2 | 3 | undefined): string {
  return stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '';
}

/** The stars in words, for screen readers. */
export function starsLabel(stars: 1 | 2 | 3 | undefined): string {
  return stars ? `${stars} of 3 stars` : 'not solved yet';
}
