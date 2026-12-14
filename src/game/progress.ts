import { stars } from './session';

export const PROGRESS_KEY = 'einops.game/progress/v1';

export interface LevelProgress {
  bestSteps: number;
  stars: 1 | 2 | 3;
}
export interface ProgressStore {
  get(id: string): LevelProgress | undefined;
  record(id: string, steps: number, par: number): LevelProgress; // keeps the fewest steps
  all(): Record<string, LevelProgress>;
}

function isProgress(v: unknown): v is LevelProgress {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.bestSteps === 'number' &&
    Number.isInteger(p.bestSteps) &&
    p.bestSteps > 0 &&
    (p.stars === 1 || p.stars === 2 || p.stars === 3)
  );
}

function load(
  storage: Pick<Storage, 'getItem'> | null,
): Record<string, LevelProgress> {
  const out: Record<string, LevelProgress> = {};
  try {
    const raw = storage?.getItem(PROGRESS_KEY);
    if (!raw) return out;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return out;
    }
    for (const [id, v] of Object.entries(parsed)) {
      if (isProgress(v)) out[id] = { bestSteps: v.bestSteps, stars: v.stars };
    }
  } catch {
    // unreadable storage or corrupt JSON: start empty
  }
  return out;
}

export function createProgressStore(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
): ProgressStore {
  const entries = load(storage);
  return {
    get: (id) => entries[id],
    all: () => ({ ...entries }),
    record(id, steps, par) {
      const old = entries[id];
      if (old && old.bestSteps <= steps) return old;
      const next: LevelProgress = {
        bestSteps: steps,
        stars: stars(steps, par),
      };
      entries[id] = next;
      try {
        storage?.setItem(PROGRESS_KEY, JSON.stringify(entries));
      } catch {
        // quota or private mode: keep the in-memory state
      }
      return next;
    },
  };
}
