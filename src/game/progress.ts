import { stars } from './session';

export const PROGRESS_KEY = 'einops.game/progress/v1';

export interface LevelProgress {
  bestCommits: number;
  stars: 1 | 2 | 3;
}
export interface ProgressStore {
  get(id: string): LevelProgress | undefined;
  record(id: string, commits: number, par: number): LevelProgress; // keeps the fewest commits
  all(): Record<string, LevelProgress>;
}

function isProgress(v: unknown): v is LevelProgress {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.bestCommits === 'number' &&
    Number.isInteger(p.bestCommits) &&
    p.bestCommits > 0 &&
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
      if (isProgress(v))
        out[id] = { bestCommits: v.bestCommits, stars: v.stars };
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
    record(id, commits, par) {
      const old = entries[id];
      if (old && old.bestCommits <= commits) return old;
      const next: LevelProgress = {
        bestCommits: commits,
        stars: stars(commits, par),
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
