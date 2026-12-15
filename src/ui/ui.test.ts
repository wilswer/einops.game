import { describe, expect, it } from 'vitest';
import {
  formatShape,
  formatStars,
  formatValue,
  rangeCaption,
  starsLabel,
  valueRange,
} from './format';
import { originColor } from './colors';
import {
  DRAW_CAP,
  PIXEL_CELL,
  TILE_CELL,
  fitCells,
  sliceLabel,
  tileIndex,
  tileLayout,
  tileTextScale,
  tooBig,
} from './layout';
import { chapterColor, codeTokens, contrast } from './theme';
import appCss from '../app.css?raw';

describe('chapterColor', () => {
  it('is the op when a chapter uses one, else mixed', () => {
    expect(chapterColor(['rearrange'])).toBe('rearrange');
    expect(chapterColor(['reduce'])).toBe('reduce');
    expect(chapterColor(['repeat'])).toBe('repeat');
    expect(chapterColor(['rearrange', 'reduce'])).toBe('mixed');
    expect(chapterColor(['rearrange', 'reduce', 'repeat'])).toBe('mixed');
  });
});

describe('contrast', () => {
  it('is the WCAG 2 ratio', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5);
  });
  it('text on filled pieces passes AA', () => {
    const INK = '#1f2a55';
    for (const fill of ['#4e60fa', '#7c4dff']) {
      expect(contrast('#ffffff', fill)).toBeGreaterThanOrEqual(4.5);
    }
    const tints = ['#e3e7ff', '#c9d0ff', '#ffe3cf', '#d3f3e4', '#ece4ff'];
    for (const fill of ['#ff8b42', '#1fb57a', '#ffc83d', ...tints]) {
      expect(contrast(INK, fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('group parentheses pass AA on each --<family>-tint-2', () => {
    // Read the tokens from the stylesheet itself, so the check can't drift.
    const token = (name: string) =>
      appCss.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})\\b`, 'i'))?.[1];
    expect(token('rearrange-tint-2')).toBe('#c9d0ff');
    const paren = token('ink'); // the group's parentheses are ink
    expect(paren).toBe('#1f2a55');
    for (const family of ['rearrange', 'reduce', 'repeat', 'mixed']) {
      const tint2 = token(`${family}-tint-2`);
      expect(tint2, family).toBeDefined();
      expect(contrast(paren!, tint2!), family).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('codeTokens', () => {
  it('marks function names and strings, keeping the text', () => {
    const line = "reduce(x, 'b h -> h', 'mean')";
    expect(codeTokens(line)).toEqual([
      { text: 'reduce', kind: 'fn' },
      { text: '(x, ', kind: 'plain' },
      { text: "'b h -> h'", kind: 'str' },
      { text: ', ', kind: 'plain' },
      { text: "'mean'", kind: 'str' },
      { text: ')', kind: 'plain' },
    ]);
  });
  it('leaves keyword sizes and parentheses inside strings alone', () => {
    const line = "rearrange(x, 'b (h w) -> b h w', h=2)";
    const tokens = codeTokens(line);
    expect(tokens.map((t) => t.text).join('')).toBe(line);
    expect(tokens.filter((t) => t.kind === 'fn')).toEqual([
      { text: 'rearrange', kind: 'fn' },
    ]);
    expect(tokens.filter((t) => t.kind === 'str')).toEqual([
      { text: "'b (h w) -> b h w'", kind: 'str' },
    ]);
  });
});

describe('formatShape', () => {
  it('prints numpy style', () => {
    expect(formatShape([])).toBe('()');
    expect(formatShape([6])).toBe('(6,)');
    expect(formatShape([2, 3])).toBe('(2, 3)');
    expect(formatShape([2, 3, 4])).toBe('(2, 3, 4)');
  });
});

describe('formatStars', () => {
  it('prints filled and empty stars, nothing when unsolved', () => {
    expect(formatStars(undefined)).toBe('');
    expect(formatStars(1)).toBe('★☆☆');
    expect(formatStars(2)).toBe('★★☆');
    expect(formatStars(3)).toBe('★★★');
  });
});

describe('starsLabel', () => {
  it('reads the stars out, or says the level is unsolved', () => {
    expect(starsLabel(undefined)).toBe('not solved yet');
    expect(starsLabel(1)).toBe('1 of 3 stars');
    expect(starsLabel(2)).toBe('2 of 3 stars');
    expect(starsLabel(3)).toBe('3 of 3 stars');
  });
});

describe('formatValue', () => {
  it('prints whole numbers as integers', () => {
    expect(formatValue(3)).toBe('3');
    expect(formatValue(-0)).toBe('0');
    expect(formatValue(3 + 1e-12)).toBe('3');
  });
  it('rounds other values to 2 decimals', () => {
    expect(formatValue(2.5)).toBe('2.5');
    expect(formatValue(1 / 3)).toBe('0.33');
  });
  it('normalizes a rounded negative zero', () => {
    expect(formatValue(-0.001)).toBe('0');
  });
});

describe('valueRange', () => {
  it('is the smallest and the largest value', () => {
    expect(valueRange([3, -1, 2.5, 7])).toEqual({ lo: -1, hi: 7 });
    expect(valueRange([4])).toEqual({ lo: 4, hi: 4 });
  });
});

describe('rangeCaption', () => {
  it('says which values white and black stand for', () => {
    expect(rangeCaption([0, 1, 0, 1])).toBe('white 0 · black 1');
    // The mean and the sum of six letters draw alike; their captions differ.
    expect(rangeCaption([0, 5 / 6, 0.5])).toBe('white 0 · black 0.83');
    expect(rangeCaption([0, 5, 3])).toBe('white 0 · black 5');
  });
  it('names the one value of a flat tensor, drawn gray', () => {
    expect(rangeCaption([2, 2, 2])).toBe('gray 2');
  });
});

describe('originColor', () => {
  it('ramps hue from 265 to 30', () => {
    expect(originColor(0, 24)).toBe('hsl(265 90% 84%)');
    expect(originColor(23, 24)).toBe('hsl(30 90% 84%)');
  });
  it('handles a single element', () => {
    expect(originColor(0, 1)).toBe('hsl(265 90% 84%)');
  });
  it('uses gray for NO_ORIGIN', () => {
    expect(originColor(-1, 24)).toBe('hsl(0 0% 82%)');
  });
});

describe('tileLayout', () => {
  it('lays out each rank', () => {
    expect(tileLayout([])).toEqual({
      gridRows: 1,
      gridCols: 1,
      rows: 1,
      cols: 1,
    });
    expect(tileLayout([5])).toEqual({
      gridRows: 1,
      gridCols: 1,
      rows: 1,
      cols: 5,
    });
    expect(tileLayout([2, 3])).toEqual({
      gridRows: 1,
      gridCols: 1,
      rows: 2,
      cols: 3,
    });
    expect(tileLayout([2, 3, 4])).toEqual({
      gridRows: 1,
      gridCols: 2,
      rows: 3,
      cols: 4,
    });
    expect(tileLayout([2, 2, 3, 4])).toEqual({
      gridRows: 2,
      gridCols: 2,
      rows: 3,
      cols: 4,
    });
  });
  it('maps grid positions to flat indices', () => {
    expect(tileIndex(tileLayout([2, 3, 4]), 0, 1, 0, 0)).toBe(12);
    expect(tileIndex(tileLayout([2, 2, 3, 4]), 1, 0, 2, 3)).toBe(
      (1 * 2 + 0) * 12 + 2 * 4 + 3,
    );
  });
});

describe('tileTextScale', () => {
  it('keeps up to three characters at full size', () => {
    expect(tileTextScale('5')).toBe(1);
    expect(tileTextScale('123')).toBe(1);
  });
  it('shrinks a longer value to the width of three characters', () => {
    expect(tileTextScale('4.67')).toBe(0.75);
    expect(tileTextScale('-12.35')).toBe(0.5);
  });
});

describe('tooBig', () => {
  it('compares against the per-renderer cap', () => {
    expect(DRAW_CAP).toEqual({ tiles: 400, pixels: 4096 });
    expect(tooBig([20, 20, 20], 'tiles')).toBe(true);
    expect(tooBig([6, 8, 8], 'pixels')).toBe(false);
    // The brief lists [6,8,8] (384 elements) as too big for tiles, which
    // contradicts the 400 cap; use 432 elements and the boundary instead.
    expect(tooBig([6, 8, 9], 'tiles')).toBe(true);
    expect(tooBig([20, 20], 'tiles')).toBe(false);
    expect(tooBig([6, 8, 8], 'tiles')).toBe(false);
  });
});

describe('fitCells', () => {
  it('draws small images larger, up to 16 px', () => {
    expect(fitCells([8, 8], PIXEL_CELL, 310)).toBe(16);
    expect(fitCells([8, 8], PIXEL_CELL, 100)).toBe(12); // 12.5
  });
  it('keeps wide images at 6 px or more', () => {
    // Six 8 × 8 slices in a row, 16 px apart: (310 - 80) / 48 is under 6.
    expect(fitCells([6, 8, 8], PIXEL_CELL, 310)).toBe(6);
    expect(fitCells([6, 8, 8], PIXEL_CELL, 800)).toBe(15); // 720 / 48
  });
  it('fits the height too', () => {
    expect(fitCells([16, 24], PIXEL_CELL, 318, 160)).toBe(10); // not 13
  });
  it('counts the gaps between tiles and the slice labels', () => {
    // 12 tiles and 11 gaps of 3 px: (300 - 33) / 12 = 22.25.
    expect(fitCells([12], TILE_CELL, 300)).toBe(22);
    expect(fitCells([3, 8], TILE_CELL, 318, 200)).toBe(26);
    // Two rows of slices, 14 px apart, each with an 18 px label above:
    // 2 * (2t + 3 + 18) + 14 <= 150 gives t <= 23.5.
    expect(fitCells([2, 3, 2, 2], TILE_CELL, 1000, 150)).toBe(23);
  });
  it('never goes below the minimum', () => {
    expect(fitCells([200], TILE_CELL, 300)).toBe(TILE_CELL.min);
    expect(fitCells([6, 8, 8], PIXEL_CELL, 0)).toBe(PIXEL_CELL.min);
  });
});

describe('sliceLabel', () => {
  it('names a slice by its axes, or by indices without names', () => {
    expect(sliceLabel(2, ['h', 'w'], 0, 0)).toBe('');
    expect(sliceLabel(3, ['b', 'h', 'w'], 0, 1)).toBe('b=1');
    expect(sliceLabel(3, undefined, 0, 1)).toBe('1');
    expect(sliceLabel(4, ['b', 'c', 'h', 'w'], 1, 0)).toBe('b=1, c=0');
    expect(sliceLabel(4, undefined, 1, 0)).toBe('1,0');
  });
});
