import { isDifficulty, type Difficulty } from './game/endless';
import { SEED_PATTERN } from './game/rng';

export type Route =
  | { page: 'map' }
  | { page: 'level'; id: string }
  | { page: 'about' }
  | { page: 'endless'; puzzle?: { difficulty: Difficulty; seed: string } }
  | { page: 'notFound' };

export function endlessHash(difficulty: Difficulty, seed: string): string {
  return `#/endless/${difficulty}/${seed}`;
}

export function parseRoute(hash: string): Route {
  if (hash === '' || hash === '#' || hash === '#/') return { page: 'map' };
  if (hash === '#/about') return { page: 'about' };
  if (hash === '#/endless') return { page: 'endless' };
  const e = /^#\/endless\/([^/]+)\/([^/]+)$/.exec(hash);
  if (e) {
    const [, difficulty, seed] = e;
    if (isDifficulty(difficulty) && SEED_PATTERN.test(seed)) {
      return { page: 'endless', puzzle: { difficulty, seed } };
    }
    return { page: 'notFound' };
  }
  const m = /^#\/level\/([^/]+)$/.exec(hash);
  if (m) {
    try {
      return { page: 'level', id: decodeURIComponent(m[1]) };
    } catch {
      return { page: 'notFound' }; // a malformed % escape throws URIError
    }
  }
  return { page: 'notFound' };
}
