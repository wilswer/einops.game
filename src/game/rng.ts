export interface Rng {
  /** A number in [0, 1). */
  next(): number;
  /** An integer in [lo, hi], inclusive at both ends. */
  int(lo: number, hi: number): number;
  /** True with probability p. */
  chance(p: number): boolean;
  pick<T>(xs: readonly T[]): T;
  /** A new shuffled array (Fisher-Yates); the input is left alone. */
  shuffle<T>(xs: readonly T[]): T[];
}

/** Seeds are 1 to 12 characters of lowercase letters and digits. */
export const SEED_PATTERN = /^[0-9a-z]{1,12}$/;

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
const RANDOM_SEED_LENGTH = 6;

/** FNV-1a, 32-bit: turns a seed string into a starting state. */
function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a small, fast PRNG; the same state gives the same sequence. */
function mulberry32(state: number): () => number {
  let a = state;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed: string): Rng {
  const next = mulberry32(hashSeed(seed));
  return {
    next,
    int(lo, hi) {
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    chance(p) {
      return next() < p;
    },
    pick(xs) {
      return xs[Math.floor(next() * xs.length)];
    },
    shuffle(xs) {
      const out = [...xs];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

/** A random 6-character seed, drawn from the browser's crypto source. */
export function randomSeed(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(RANDOM_SEED_LENGTH));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}
