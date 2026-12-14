import {
  EinopsError,
  applyStep,
  tensorsEqual,
  type Step,
  type Tensor,
} from '../engine';
import { nextAxes } from './axisNames';
import { toStep, type BuilderState } from './builder';
import type { AxisInfo, ResolvedLevel } from './types';

export interface Committed {
  step: Step;
  result: Tensor;
  axes: AxisInfo[];
}
export interface Session {
  level: ResolvedLevel;
  committed: Committed[];
  /** Every commit made, undone or not; stars count these. */
  commits: number;
}
export type Preview =
  | {
      ok: true;
      step: Step;
      tensor: Tensor;
      axes: AxisInfo[];
      matches: boolean;
    }
  | { ok: false; message: string };

export function startSession(level: ResolvedLevel): Session {
  return { level, committed: [], commits: 0 };
}

export function current(s: Session): { tensor: Tensor; axes: AxisInfo[] } {
  const last = s.committed[s.committed.length - 1];
  return last
    ? { tensor: last.result, axes: last.axes }
    : { tensor: s.level.start, axes: s.level.startAxes };
}

/** Applies the builder's step to the current tensor; throws EinopsError. */
function run(s: Session, b: BuilderState): Committed {
  const built = toStep(b);
  if (!built.ok) throw new EinopsError('missing-axis', built.message);
  const result = applyStep(current(s).tensor, built.value);
  return { step: built.value, result, axes: nextAxes(b) };
}

export function preview(s: Session, b: BuilderState): Preview {
  try {
    const c = run(s, b);
    return {
      ok: true,
      step: c.step,
      tensor: c.result,
      axes: c.axes,
      matches: tensorsEqual(c.result, s.level.target),
    };
  } catch (e) {
    if (e instanceof EinopsError) return { ok: false, message: e.message };
    throw e;
  }
}

export function commit(s: Session, b: BuilderState): Session {
  return {
    ...s,
    committed: [...s.committed, run(s, b)],
    commits: s.commits + 1,
  };
}

export function undo(s: Session): Session {
  return { ...s, committed: s.committed.slice(0, -1) };
}

export function reset(s: Session): Session {
  return { ...s, committed: [] };
}

export function isSolved(s: Session): boolean {
  return tensorsEqual(current(s).tensor, s.level.target);
}

export function stars(commits: number, par: number): 1 | 2 | 3 {
  if (commits <= par) return 3;
  return commits === par + 1 ? 2 : 1;
}
