import { describe, expect, it } from 'vitest';
import { EinopsError } from './errors';
import { isValidAxisName, parsePattern } from './pattern';

const N = (name: string) => ({ kind: 'named', name });
const A = (size: number) => ({ kind: 'anon', size });

function codeOf(pattern: string): string | undefined {
  try {
    parsePattern(pattern);
  } catch (e) {
    expect(e).toBeInstanceOf(EinopsError);
    return (e as EinopsError).code;
  }
  return undefined;
}

describe('parsePattern', () => {
  it('parses groups, units and anonymous axes', () => {
    const p = parsePattern('b (h w) 1 -> (h 2) () b w');
    expect(p.left).toEqual([[N('b')], [N('h'), N('w')], []]);
    expect(p.right).toEqual([[N('h'), A(2)], [], [N('b')], [N('w')]]);
  });

  it('allows an empty right side', () => {
    expect(parsePattern('h w ->').right).toEqual([]);
  });

  it('allows no whitespace around the arrow', () => {
    const p = parsePattern('h w->w h');
    expect(p.left).toEqual([[N('h')], [N('w')]]);
    expect(p.right).toEqual([[N('w')], [N('h')]]);
  });

  it('drops a unit inside a group', () => {
    expect(parsePattern('(h 1 w) -> h w').left).toEqual([[N('h'), N('w')]]);
  });

  it.each([
    'h w',
    'h -> w -> h',
    '(h w -> h w',
    '((h)) -> h',
    '2x -> x',
    'h_ -> h_',
    '0 h -> h',
    '02 h -> h',
    'h w) -> h',
    'h $ -> h',
  ])('rejects %j as syntax', (pattern) => {
    expect(codeOf(pattern)).toBe('syntax');
  });

  it('rejects duplicates on one side', () => {
    expect(codeOf('h h -> h')).toBe('duplicate-axis');
    expect(codeOf('h -> (h h)')).toBe('duplicate-axis');
  });

  it('rejects ellipsis', () => {
    expect(codeOf('... h -> h')).toBe('unsupported');
  });
});

describe('isValidAxisName', () => {
  it('accepts and rejects names', () => {
    expect(isValidAxisName('h')).toBe(true);
    expect(isValidAxisName('h_1')).toBe(true);
    expect(isValidAxisName('h_')).toBe(false);
    expect(isValidAxisName('2x')).toBe(false);
  });
});
