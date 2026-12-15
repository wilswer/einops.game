import type { Step } from '../engine';
import type { ResolvedLevel } from './types';

const OP_ORDER = ['rearrange', 'reduce', 'repeat'] as const;

const num = (v: number) => (Number.isInteger(v) ? v.toFixed(0) : String(v));

// Axis names in order of first appearance, left side then right side.
function namesInPattern(pattern: string): string[] {
  const seen: string[] = [];
  for (const m of pattern.matchAll(/[\p{L}_][\p{L}\p{N}_]*/gu)) {
    if (!seen.includes(m[0])) seen.push(m[0]);
  }
  return seen;
}

export function stepToPython(step: Step, varName = 'x'): string {
  const args = [varName, `'${step.pattern}'`];
  if (step.op === 'reduce') args.push(`'${step.reduction}'`);
  const sizes = step.sizes ?? {};
  const keys = Object.keys(sizes);
  const inPattern = namesInPattern(step.pattern).filter((n) =>
    keys.includes(n),
  );
  const rest = keys.filter((k) => !inPattern.includes(k));
  for (const k of [...inPattern, ...rest]) args.push(`${k}=${sizes[k]}`);
  return `${step.op}(${args.join(', ')})`;
}

/**
 * The generated last hint. One step stays on the "Answer:" line; longer
 * answers put each step on its own line as `x = <call>`, so each call reads
 * as applying to the previous step's result.
 */
export function answerHint(steps: readonly Step[]): string {
  if (steps.length === 1) return `Answer: ${stepToPython(steps[0])}`;
  return ['Answer:', ...steps.map((s) => `x = ${stepToPython(s)}`)].join('\n');
}

function startLine(level: ResolvedLevel): string {
  const { shape } = level.file.start;
  const fill = level.file.start.fill ?? 'arange';
  const reshape = shape.length > 1 ? `.reshape(${shape.join(', ')})` : '';
  if (fill === 'arange') {
    const n = shape.reduce((a, b) => a * b, 1);
    return `x = np.arange(${n}.0)${reshape}`;
  }
  const values = level.start.values.map(num).join(', ');
  return `x = np.array([${values}], dtype=float)${reshape}`;
}

export function solutionToPython(
  level: ResolvedLevel,
  steps: readonly Step[],
): string {
  const used = OP_ORDER.filter((op) => steps.some((s) => s.op === op));
  const lines = ['import numpy as np'];
  if (used.length > 0) lines.push(`from einops import ${used.join(', ')}`);
  lines.push('', startLine(level));
  for (const s of steps) lines.push(`x = ${stepToPython(s)}`);
  return lines.join('\n') + '\n';
}
