import { isValidAxisName, type Op, type Reduction, type Step } from '../engine';
import { PYTHON_KEYWORDS } from './axisNames';
import type { AxisInfo } from './types';

export type Elem =
  | { kind: 'axis'; id: string } // id = elementary axis name (unsplit axis or split part)
  | { kind: 'new'; id: string; size: number } // repeat only
  | { kind: 'unit'; id: string }; // printed as `1`; ids u1, u2, … are internal
export interface SplitPart {
  name: string;
  size: number | null; // null = inferred
}
export interface BuilderState {
  op: Op;
  axes: AxisInfo[]; // the current tensor's axes
  splits: Record<string, SplitPart[]>; // input axis name → parts
  output: Elem[][]; // groups in output order
  binned: string[]; // reduce only
  reduction: Reduction; // default "mean"
}
export type Place =
  | { to: 'group'; group: number; index: number } // insert into an existing group
  | { to: 'gap'; at: number } // new group at this position
  | { to: 'tray' }
  | { to: 'bin' };
export type Result<T> = { ok: true; value: T } | { ok: false; message: string };

export function createBuilder(axes: AxisInfo[], op: Op): BuilderState {
  return {
    op,
    axes: axes.map((a) => ({ ...a })),
    splits: {},
    output: [],
    binned: [],
    reduction: 'mean',
  };
}

/** The tensor's axes with splits applied and inferred part sizes resolved. */
export function elementaryAxes(s: BuilderState): AxisInfo[] {
  return s.axes.flatMap((axis) => {
    const parts = s.splits[axis.name];
    if (!parts) return [axis];
    const given = parts.reduce((p, part) => p * (part.size ?? 1), 1);
    return parts.map((part) => ({
      name: part.name,
      size: part.size ?? axis.size / given,
    }));
  });
}

/** Elementary axes that are in neither the output nor the bin. */
export function trayIds(s: BuilderState): string[] {
  const placed = new Set([...s.output.flat().map((e) => e.id), ...s.binned]);
  return elementaryAxes(s)
    .map((a) => a.name)
    .filter((name) => !placed.has(name));
}

function dropIds(s: BuilderState, ids: Set<string>): BuilderState {
  return {
    ...s,
    output: s.output
      .map((g) => g.filter((e) => !ids.has(e.id)))
      .filter((g) => g.length > 0),
    binned: s.binned.filter((id) => !ids.has(id)),
  };
}

const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max));

export function move(s: BuilderState, id: string, place: Place): BuilderState {
  const names = new Set(elementaryAxes(s).map((a) => a.name));
  const inOutput = s.output.flat().find((e) => e.id === id);
  const elem: Elem | undefined =
    inOutput ?? (names.has(id) ? { kind: 'axis', id } : undefined);
  if (!elem) return s;

  if (place.to === 'bin') {
    // Only elementary axes can be reduced away, and only while reducing.
    if (s.op !== 'reduce' || elem.kind !== 'axis') return s;
    const rest = dropIds(s, new Set([id]));
    return { ...rest, binned: [...rest.binned, id] };
  }

  const rest = dropIds(s, new Set([id]));
  if (place.to === 'tray') return rest;

  if (place.to === 'gap') {
    const at = clamp(place.at, rest.output.length);
    return {
      ...rest,
      output: [...rest.output.slice(0, at), [elem], ...rest.output.slice(at)],
    };
  }

  const target = rest.output[place.group];
  if (!target) return s;
  if (elem.kind === 'unit' || target.some((e) => e.kind === 'unit')) return s;
  const index = clamp(place.index, target.length);
  const group = [...target.slice(0, index), elem, ...target.slice(index)];
  return {
    ...rest,
    output: rest.output.map((g, i) => (i === place.group ? group : g)),
  };
}

export const MAX_NEW_AXIS_SIZE = 8;

/** Adds a new axis (repeat only) named r, r2, r3… at the given place. */
export function addNewAxis(
  s: BuilderState,
  size: number,
  place: Place,
): Result<BuilderState> {
  const fail = (message: string): Result<BuilderState> => ({
    ok: false,
    message,
  });
  if (!Number.isInteger(size) || size < 1 || size > MAX_NEW_AXIS_SIZE) {
    return fail(`Pick a size from 1 to ${MAX_NEW_AXIS_SIZE}.`);
  }
  if (s.op !== 'repeat') return fail('New axes only exist in repeat.');
  if (place.to === 'tray' || place.to === 'bin') {
    return fail('Put the new axis in the output.');
  }

  const taken = new Set([
    ...s.axes.map((a) => a.name),
    ...elementaryAxes(s).map((a) => a.name),
    ...s.output.flat().map((e) => e.id),
  ]);
  let id = 'r';
  for (let n = 2; taken.has(id); n++) id = `r${n}`;
  const elem: Elem = { kind: 'new', id, size };

  if (place.to === 'gap') {
    const at = clamp(place.at, s.output.length);
    return {
      ok: true,
      value: {
        ...s,
        output: [...s.output.slice(0, at), [elem], ...s.output.slice(at)],
      },
    };
  }
  const target = s.output[place.group];
  if (!target) return fail('Put the new axis in the output.');
  if (target.some((e) => e.kind === 'unit')) {
    return fail("A unit axis can't share a group.");
  }
  const index = clamp(place.index, target.length);
  const group = [...target.slice(0, index), elem, ...target.slice(index)];
  return {
    ok: true,
    value: {
      ...s,
      output: s.output.map((g, i) => (i === place.group ? group : g)),
    },
  };
}

export function setReduction(
  s: BuilderState,
  reduction: Reduction,
): BuilderState {
  return { ...s, reduction };
}

/** Switches the op; leaving repeat drops new axes, leaving reduce empties the bin. */
export function setOp(s: BuilderState, op: Op): BuilderState {
  if (op === s.op) return s;
  let next: BuilderState = { ...s, op };
  if (s.op === 'repeat') {
    const gone = new Set(
      s.output.flat().flatMap((e) => (e.kind === 'new' ? [e.id] : [])),
    );
    next = dropIds(next, gone);
  }
  if (s.op === 'reduce') next = { ...next, binned: [] };
  return next;
}

export function addUnit(s: BuilderState, at: number): BuilderState {
  const taken = new Set([
    ...s.output.flat().map((e) => e.id),
    ...elementaryAxes(s).map((a) => a.name),
  ]);
  let n = 1;
  while (taken.has(`u${n}`)) n++;
  const i = clamp(at, s.output.length);
  return {
    ...s,
    output: [
      ...s.output.slice(0, i),
      [{ kind: 'unit', id: `u${n}` }],
      ...s.output.slice(i),
    ],
  };
}

export function unsplitAxis(s: BuilderState, axis: string): BuilderState {
  const parts = s.splits[axis];
  if (!parts) return s;
  const { [axis]: _removed, ...splits } = s.splits;
  return { ...dropIds(s, new Set(parts.map((p) => p.name))), splits };
}

export function splitAxis(
  s: BuilderState,
  axis: string,
  parts: SplitPart[],
): Result<BuilderState> {
  const fail = (message: string): Result<BuilderState> => ({
    ok: false,
    message,
  });
  const info = s.axes.find((a) => a.name === axis);
  if (!info) return fail(`${axis} isn't an axis here.`);
  if (parts.length < 2) return fail('Split into at least two parts.');

  // Names used elsewhere: other axes, the parts of other splits and unit ids.
  const used = new Set([
    ...s.axes
      .filter((a) => a.name !== axis)
      .flatMap((a) => s.splits[a.name]?.map((p) => p.name) ?? [a.name]),
    ...s.output.flat().flatMap((e) => (e.kind === 'axis' ? [] : [e.id])),
  ]);
  for (const { name } of parts) {
    if (!isValidAxisName(name)) return fail(`${name} isn't a valid axis name.`);
    // The copied code is Python, where a keyword can't be a keyword argument.
    if (PYTHON_KEYWORDS.has(name)) {
      return fail(`${name} is a Python keyword, so it can't be an axis name.`);
    }
    if (used.has(name)) return fail(`${name} is already used.`);
    used.add(name);
  }

  const given = parts.flatMap((p) => (p.size === null ? [] : [p.size]));
  if (given.some((n) => !Number.isInteger(n) || n < 1)) {
    return fail('Sizes must be whole numbers of 1 or more.');
  }
  const blanks = parts.length - given.length;
  if (blanks > 1) return fail('Leave at most one size blank.');

  const product = given.reduce((p, n) => p * n, 1);
  if (blanks === 0) {
    if (product !== info.size) {
      return fail(
        `${given.join(' × ')} = ${product}, but ${axis} has size ${info.size}.`,
      );
    }
  } else if (info.size % product !== 0) {
    const factors = parts.map((p) => p.size ?? 'something').join(' × ');
    return fail(
      `${axis} has size ${info.size}, which can't split into ${factors}.`,
    );
  }

  const cleared = unsplitAxis(s, axis);
  const next = dropIds(cleared, new Set([axis]));
  return {
    ok: true,
    value: {
      ...next,
      splits: { ...next.splits, [axis]: parts.map((p) => ({ ...p })) },
    },
  };
}

function groupText(group: Elem[]): string {
  const items = group.map((e) => (e.kind === 'unit' ? '1' : e.id));
  return items.length === 1 ? items[0] : `(${items.join(' ')})`;
}

export function toStep(s: BuilderState): Result<Step> {
  if (trayIds(s).length > 0) {
    return {
      ok: false,
      message:
        s.op === 'reduce'
          ? 'Put every axis in the output or the bin.'
          : 'Place every axis in the output.',
    };
  }
  const left = s.axes
    .map((a) => {
      const parts = s.splits[a.name];
      return parts ? `(${parts.map((p) => p.name).join(' ')})` : a.name;
    })
    .join(' ');
  const right = s.output.map(groupText).join(' ');
  const pattern = `${left} ->${right ? ` ${right}` : ''}`;

  const sizes: Record<string, number> = {};
  for (const parts of Object.values(s.splits)) {
    for (const p of parts) if (p.size !== null) sizes[p.name] = p.size;
  }
  for (const e of s.output.flat()) if (e.kind === 'new') sizes[e.id] = e.size;

  if (s.op === 'reduce') {
    return {
      ok: true,
      value: { op: 'reduce', pattern, reduction: s.reduction, sizes },
    };
  }
  return { ok: true, value: { op: s.op, pattern, sizes } };
}
