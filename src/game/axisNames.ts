import { elementaryAxes, type BuilderState } from './builder';
import type { AxisInfo } from './types';

/** Python's hard keywords (keyword.kwlist): einops compiles names into code. */
export const PYTHON_KEYWORDS: ReadonlySet<string> = new Set([
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
]);

/** `base`, else `base2`, `base3`…; never a name in `taken` or a keyword. */
export function uniqueName(base: string, taken: ReadonlySet<string>): string {
  const free = (name: string) => !taken.has(name) && !PYTHON_KEYWORDS.has(name);
  if (free(base)) return base;
  for (let n = 2; ; n++) if (free(`${base}${n}`)) return `${base}${n}`;
}

/** The result tensor's axes, as built (use when `toStep(s)` is ok). */
export function nextAxes(s: BuilderState): AxisInfo[] {
  const sizes = new Map(elementaryAxes(s).map((a) => [a.name, a.size]));
  const taken = new Set<string>();
  return s.output.map((group) => {
    const real = group.filter((e) => e.kind !== 'unit');
    const name = uniqueName(
      real.length ? real.map((e) => e.id).join('') : 'u',
      taken,
    );
    taken.add(name);
    const size = real.reduce(
      (p, e) => p * (e.kind === 'new' ? e.size : (sizes.get(e.id) ?? 1)),
      1,
    );
    return { name, size };
  });
}
