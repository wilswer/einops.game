import { describe, expect, it } from 'vitest';
import { parseRoute } from './router';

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
  ])('%j -> %j', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });
});
