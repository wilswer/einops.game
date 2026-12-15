import { describe, expect, it } from 'vitest';
import { endlessHash, parseRoute } from './router';

describe('parseRoute', () => {
  it.each([
    ['', { page: 'map' }],
    ['#', { page: 'map' }],
    ['#/', { page: 'map' }],
    ['#/level/shapes-01', { page: 'level', id: 'shapes-01' }],
    ['#/about', { page: 'about' }],
    ['#/nope', { page: 'notFound' }],
    ['#/level/', { page: 'notFound' }],
    ['#/level', { page: 'notFound' }],
    ['#/about/x', { page: 'notFound' }],
    ['about', { page: 'notFound' }],
    ['#/level/a%20b', { page: 'level', id: 'a b' }],
    ['#/level/%E0%A4%A', { page: 'notFound' }], // a malformed escape
    ['#/endless', { page: 'endless' }],
    [
      '#/endless/medium/k3x9',
      { page: 'endless', puzzle: { difficulty: 'medium', seed: 'k3x9' } },
    ],
    ['#/endless/', { page: 'notFound' }],
    ['#/endless/easy', { page: 'notFound' }],
    ['#/endless/easy/', { page: 'notFound' }],
    ['#/endless/insane/k3x9', { page: 'notFound' }],
    ['#/endless/easy/K3X9', { page: 'notFound' }],
    ['#/endless/easy/a-b', { page: 'notFound' }],
    ['#/endless/easy/k3x9/x', { page: 'notFound' }],
    [`#/endless/easy/${'a'.repeat(13)}`, { page: 'notFound' }],
  ])('%j -> %j', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });

  it('endlessHash round-trips through parseRoute', () => {
    expect(endlessHash('hard', 'abc')).toBe('#/endless/hard/abc');
    expect(parseRoute(endlessHash('hard', 'abc'))).toEqual({
      page: 'endless',
      puzzle: { difficulty: 'hard', seed: 'abc' },
    });
  });
});
