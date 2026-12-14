import { EinopsError } from './errors';

export type AxisTerm =
  { kind: 'named'; name: string } | { kind: 'anon'; size: number }; // anon size >= 2
export type Group = AxisTerm[]; // `1` and `()` become []; a `1` inside a group is dropped
export interface ParsedPattern {
  left: Group[];
  right: Group[];
}

const NAME_RE = /^[A-Za-z](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/;

export function isValidAxisName(name: string): boolean {
  return NAME_RE.test(name);
}

type Token =
  | { t: 'name'; name: string }
  | { t: 'int'; value: number }
  | { t: '(' }
  | { t: ')' }
  | { t: '->' };

function tokenize(pattern: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < pattern.length) {
    const c = pattern[i];
    if (/\s/.test(c)) {
      i++;
    } else if (c === '(' || c === ')') {
      tokens.push({ t: c });
      i++;
    } else if (pattern.startsWith('->', i)) {
      tokens.push({ t: '->' });
      i += 2;
    } else if (pattern.startsWith('...', i)) {
      throw new EinopsError(
        'unsupported',
        "Ellipsis (...) isn't supported in this game.",
      );
    } else if (/[A-Za-z0-9_]/.test(c)) {
      let j = i;
      while (j < pattern.length && /[A-Za-z0-9_]/.test(pattern[j])) j++;
      const word = pattern.slice(i, j);
      i = j;
      if (/^[0-9]+$/.test(word)) {
        if (word.startsWith('0')) {
          throw new EinopsError(
            'syntax',
            `"${word}" isn't a valid axis size: sizes start at 1 and can't have a leading zero.`,
          );
        }
        tokens.push({ t: 'int', value: Number(word) });
      } else if (isValidAxisName(word)) {
        tokens.push({ t: 'name', name: word });
      } else {
        throw new EinopsError(
          'syntax',
          `"${word}" isn't a valid axis name: it must start with a letter and can't end with an underscore.`,
        );
      }
    } else {
      throw new EinopsError('syntax', `Unexpected character "${c}".`);
    }
  }
  return tokens;
}

function parseSide(tokens: Token[], side: 'left' | 'right'): Group[] {
  const groups: Group[] = [];
  const seen = new Set<string>();
  let current: Group | null = null; // the open parenthesized group, if any

  const addTerm = (term: AxisTerm | null) => {
    if (term?.kind === 'named') {
      if (seen.has(term.name)) {
        throw new EinopsError(
          'duplicate-axis',
          `${term.name} appears twice on the ${side} side.`,
        );
      }
      seen.add(term.name);
    }
    if (current) {
      if (term) current.push(term);
    } else {
      groups.push(term ? [term] : []);
    }
  };

  for (const tok of tokens) {
    if (tok.t === '(') {
      if (current) {
        throw new EinopsError('syntax', "Parentheses can't be nested.");
      }
      current = [];
    } else if (tok.t === ')') {
      if (!current) {
        throw new EinopsError('syntax', 'Found ) without a matching (.');
      }
      groups.push(current);
      current = null;
    } else if (tok.t === 'name') {
      addTerm({ kind: 'named', name: tok.name });
    } else if (tok.t === 'int') {
      addTerm(tok.value === 1 ? null : { kind: 'anon', size: tok.value });
    }
  }
  if (current) {
    throw new EinopsError('syntax', 'Found ( without a matching ).');
  }
  return groups;
}

export function parsePattern(pattern: string): ParsedPattern {
  const tokens = tokenize(pattern);
  const arrows = tokens.flatMap((tok, i) => (tok.t === '->' ? [i] : []));
  if (arrows.length === 0) {
    throw new EinopsError(
      'syntax',
      'A pattern needs an arrow (->) between the left and right sides.',
    );
  }
  if (arrows.length > 1) {
    throw new EinopsError('syntax', 'A pattern can only have one arrow (->).');
  }
  return {
    left: parseSide(tokens.slice(0, arrows[0]), 'left'),
    right: parseSide(tokens.slice(arrows[0] + 1), 'right'),
  };
}
