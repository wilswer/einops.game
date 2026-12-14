import type { Op } from '../engine';

/** A color family: one per operation, and violet for chapters that mix them. */
export type Family = Op | 'mixed';

/** A chapter's color, from the union of its levels' `allowed_ops`. */
export function chapterColor(ops: Op[]): Family {
  return new Set(ops).size === 1 ? ops[0] : 'mixed';
}

function luminance(hex: string): number {
  const channel = (at: number) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** The WCAG 2 contrast ratio of two `#rrggbb` colors, from 1 to 21. */
export function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

export interface CodeToken {
  text: string;
  kind: 'fn' | 'str' | 'plain';
}

/** Splits a Python line for the code bar: function names, strings, the rest. */
export function codeTokens(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  // Odd parts of each split are the captured strings and function names.
  for (const [i, part] of line.split(/('[^']*')/).entries()) {
    if (i % 2 === 1) {
      tokens.push({ text: part, kind: 'str' });
      continue;
    }
    for (const [j, bit] of part.split(/([A-Za-z_]\w*(?=\())/).entries()) {
      if (bit !== '') tokens.push({ text: bit, kind: j % 2 ? 'fn' : 'plain' });
    }
  }
  return tokens;
}
