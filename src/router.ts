export type Route =
  | { page: 'map' }
  | { page: 'level'; id: string }
  | { page: 'about' }
  | { page: 'notFound' };

export function parseRoute(hash: string): Route {
  if (hash === '' || hash === '#' || hash === '#/') return { page: 'map' };
  if (hash === '#/about') return { page: 'about' };
  const m = /^#\/level\/([^/]+)$/.exec(hash);
  if (m) return { page: 'level', id: decodeURIComponent(m[1]) };
  return { page: 'notFound' };
}
