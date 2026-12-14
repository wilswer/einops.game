import { EinopsError } from './errors';
import { parsePattern, type AxisTerm, type Group } from './pattern';
import { NO_ORIGIN, numel, type Tensor } from './tensor';

export type Op = 'rearrange' | 'reduce' | 'repeat';
export type Reduction = 'mean' | 'sum' | 'max' | 'min';
export type Sizes = Readonly<Record<string, number>>;
export type Step =
  | { op: 'rearrange'; pattern: string; sizes?: Sizes }
  | { op: 'reduce'; pattern: string; reduction: Reduction; sizes?: Sizes }
  | { op: 'repeat'; pattern: string; sizes?: Sizes };

export const MAX_ELEMENTS = 100_000;

// An elementary axis: a named axis, or one anonymous axis (keyed by side and
// position so it never matches an axis on the other side).
interface Axis {
  key: string;
  size: number;
}

const termKey = (t: AxisTerm, side: string, i: number) =>
  t.kind === 'named' ? t.name : `#${side}${i}`;

function groupLabel(g: Group): string {
  const parts = g.map((t) => (t.kind === 'named' ? t.name : String(t.size)));
  return parts.length === 1 ? parts[0] : `(${parts.join(' ')})`;
}

// Own properties only: axes named constructor, toString, ... are valid names.
function ownSize(sizes: Sizes, name: string): number | undefined {
  return Object.hasOwn(sizes, name) ? sizes[name] : undefined;
}

function checkSizes(sizes: Sizes): void {
  for (const [name, v] of Object.entries(sizes)) {
    if (!Number.isSafeInteger(v) || v <= 0) {
      throw new EinopsError(
        'size',
        `The size given for ${name} must be a positive whole number, but it is ${v}.`,
      );
    }
  }
}

// Resolve the size of every elementary axis on the left, one group per tensor axis.
function resolveLeft(shape: readonly number[], left: Group[], sizes: Sizes) {
  if (left.length !== shape.length) {
    throw new EinopsError(
      'rank',
      `The pattern's left side has ${left.length} axes, but the tensor has ${shape.length}.`,
    );
  }
  const axes: Axis[] = [];
  let anon = 0;
  left.forEach((group, gi) => {
    const dim = shape[gi];
    const label = groupLabel(group);
    const known: number[] = [];
    const unknown: string[] = [];
    const resolved = group.map((t) => {
      const key = termKey(t, 'l', anon++);
      const size = t.kind === 'anon' ? t.size : ownSize(sizes, t.name);
      if (size === undefined) unknown.push(key);
      else known.push(size);
      return { key, size };
    });
    const product = known.reduce((a, b) => a * b, 1);
    if (unknown.length > 1) {
      throw new EinopsError(
        'size',
        `${label} has more than one unknown size (${unknown.join(', ')}); give sizes for all but one.`,
      );
    }
    if (unknown.length === 1) {
      if (dim % product !== 0) {
        throw new EinopsError(
          'size',
          `${label} has size ${dim}, which can't split into ${[...known, 'something'].join(' × ')}.`,
        );
      }
      const inferred = dim / product;
      for (const a of resolved) if (a.size === undefined) a.size = inferred;
    } else if (product !== dim) {
      throw new EinopsError(
        'size',
        `${label} has size ${dim}, but its parts multiply to ${product}.`,
      );
    }
    axes.push(...(resolved as Axis[]));
  });
  return axes;
}

function rightAxes(right: Group[], leftAxes: Axis[], sizes: Sizes): Axis[] {
  const leftSize = new Map(leftAxes.map((a) => [a.key, a.size]));
  const axes: Axis[] = [];
  let anon = 0;
  for (const group of right) {
    for (const t of group) {
      const key = termKey(t, 'r', anon++);
      const size =
        t.kind === 'anon' ? t.size : (leftSize.get(key) ?? ownSize(sizes, key));
      if (size === undefined) {
        throw new EinopsError(
          'size',
          `${key} is a new axis on the right side, so its size is needed (for example sizes {${key}: 2}).`,
        );
      }
      axes.push({ key, size });
    }
  }
  return axes;
}

function checkUsed(sizes: Sizes, names: Set<string>): void {
  for (const name of Object.keys(sizes)) {
    if (!names.has(name)) {
      throw new EinopsError(
        'unknown-axis',
        `A size was given for ${name}, but ${name} isn't in the pattern.`,
      );
    }
  }
}

const hasAnon = (groups: Group[]) =>
  groups.some((g) => g.some((t) => t.kind === 'anon'));
const namesOf = (groups: Group[]) =>
  new Set(groups.flat().flatMap((t) => (t.kind === 'named' ? [t.name] : [])));

function run(
  x: Tensor,
  op: Op,
  pattern: string,
  reduction: Reduction | null,
  sizes: Sizes,
): Tensor {
  const { left, right } = parsePattern(pattern);
  checkSizes(sizes);
  const leftNames = namesOf(left);
  const rightNames = namesOf(right);
  checkUsed(sizes, new Set([...leftNames, ...rightNames]));

  if (op === 'rearrange' && (hasAnon(left) || hasAnon(right))) {
    throw new EinopsError(
      'unsupported',
      "rearrange can't use numbers of 2 or more as axes; give the axis a name.",
    );
  }
  if (op === 'repeat' && hasAnon(left)) {
    throw new EinopsError(
      'unsupported',
      "repeat can't have numbers of 2 or more on the left side.",
    );
  }
  if (op === 'reduce' && hasAnon(right)) {
    throw new EinopsError(
      'unsupported',
      "reduce can't have numbers of 2 or more on the right side.",
    );
  }
  const missing = (from: Set<string>, within: Set<string>) =>
    [...from].find((n) => !within.has(n));
  if (op !== 'reduce') {
    const gone = missing(leftNames, rightNames);
    if (gone !== undefined) {
      throw new EinopsError(
        'missing-axis',
        `${gone} is on the left side but missing from the right; ${op} can't drop axes (reduce does that).`,
      );
    }
  }
  if (op !== 'repeat') {
    const extra = missing(rightNames, leftNames);
    if (extra !== undefined) {
      throw new EinopsError(
        'unknown-axis',
        `${extra} is on the right side but not on the left; only repeat can add axes.`,
      );
    }
  }

  const lAxes = resolveLeft(x.shape, left, sizes);
  const rAxes = rightAxes(right, lAxes, sizes);
  return compute(x, op, reduction, right, lAxes, rAxes);
}

function compute(
  x: Tensor,
  op: Op,
  reduction: Reduction | null,
  right: Group[],
  lAxes: Axis[],
  rAxes: Axis[],
): Tensor {
  // Output shape: one dimension per right group, in rAxes order.
  const shape: number[] = [];
  let at = 0;
  for (const g of right) {
    let n = 1;
    for (let k = 0; k < g.length; k++) n *= rAxes[at++].size;
    shape.push(n);
  }
  const total = numel(shape);
  if (total > MAX_ELEMENTS) {
    throw new EinopsError(
      'too-big',
      `The result would have ${total} elements, more than the limit of ${MAX_ELEMENTS}.`,
    );
  }

  const lStride = new Map<string, number>();
  let stride = 1;
  for (let i = lAxes.length - 1; i >= 0; i--) {
    lStride.set(lAxes[i].key, stride);
    stride *= lAxes[i].size;
  }
  const rightKeys = new Set(rAxes.map((a) => a.key));
  // Offsets (into the input) spanned by the left axes that are summed away.
  let offsets = [0];
  for (const a of lAxes) {
    if (rightKeys.has(a.key)) continue;
    const s = lStride.get(a.key)!;
    offsets = offsets.flatMap((o) =>
      Array.from({ length: a.size }, (_, i) => o + i * s),
    );
  }

  const values = new Array<number>(total);
  const origins = new Array<number>(total);
  const rem = rAxes.map((a) => a.size);
  for (let o = 0; o < total; o++) {
    let rest = o;
    let base = 0;
    for (let i = rAxes.length - 1; i >= 0; i--) {
      const idx = rest % rem[i];
      rest = (rest - idx) / rem[i];
      base += idx * (lStride.get(rAxes[i].key) ?? 0);
    }
    if (op === 'reduce') {
      const vals = offsets.map((off) => x.values[base + off]);
      values[o] = reduceValues(vals, reduction!);
      origins[o] =
        offsets.length === 1 ? x.origins[base + offsets[0]] : NO_ORIGIN;
    } else {
      values[o] = x.values[base];
      origins[o] = x.origins[base];
    }
  }
  return { shape, values, origins };
}

function reduceValues(vals: number[], reduction: Reduction): number {
  switch (reduction) {
    case 'sum':
      return vals.reduce((a, b) => a + b, 0);
    case 'mean':
      return vals.reduce((a, b) => a + b, 0) / vals.length;
    case 'max':
      return vals.reduce((a, b) => (b > a ? b : a));
    case 'min':
      return vals.reduce((a, b) => (b < a ? b : a));
  }
}

export function rearrange(
  x: Tensor,
  pattern: string,
  sizes: Sizes = {},
): Tensor {
  return run(x, 'rearrange', pattern, null, sizes);
}

export function reduce(
  x: Tensor,
  pattern: string,
  reduction: Reduction,
  sizes: Sizes = {},
): Tensor {
  return run(x, 'reduce', pattern, reduction, sizes);
}

export function repeat(x: Tensor, pattern: string, sizes: Sizes = {}): Tensor {
  return run(x, 'repeat', pattern, null, sizes);
}

export function applyStep(x: Tensor, step: Step): Tensor {
  switch (step.op) {
    case 'rearrange':
      return rearrange(x, step.pattern, step.sizes);
    case 'reduce':
      return reduce(x, step.pattern, step.reduction, step.sizes);
    case 'repeat':
      return repeat(x, step.pattern, step.sizes);
  }
}

export function applySteps(x: Tensor, steps: readonly Step[]): Tensor {
  return steps.reduce(applyStep, x);
}
