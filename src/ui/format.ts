export function formatValue(v: number): string {
  const whole = Math.round(v);
  const r = Math.abs(v - whole) <= 1e-9 ? whole : Math.round(v * 100) / 100;
  return r === 0 ? '0' : String(r); // also turns -0 into '0'
}
