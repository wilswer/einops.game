import { NO_ORIGIN } from '../engine/tensor';

export function originColor(origin: number, count: number): string {
  if (origin === NO_ORIGIN) return 'hsl(0 0% 82%)';
  const t = count > 1 ? origin / (count - 1) : 0;
  return `hsl(${Math.round(265 - t * 235)} 70% 72%)`;
}
