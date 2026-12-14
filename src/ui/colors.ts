import { NO_ORIGIN } from '../engine/tensor';

/** The hue ramp, violet (265) to orange (30), over `count` steps. */
export function rampHue(i: number, count: number): number {
  const t = count > 1 ? i / (count - 1) : 0;
  return Math.round(265 - t * 235);
}

export function originColor(origin: number, count: number): string {
  if (origin === NO_ORIGIN) return 'hsl(0 0% 82%)';
  return `hsl(${rampHue(origin, count)} 90% 84%)`;
}
