import { loadCourses } from '../game/course';
import { type Difficulty } from '../game/endless';
import { createProgressStore } from '../game/progress';
import { createTally } from '../game/tally';

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // access itself can throw (blocked cookies, privacy modes)
  }
}

export const courses = loadCourses();
export const progress = createProgressStore(safeStorage());

// Endless mode's in-memory solved count, and the last difficulty chosen there.
// Memory only: nothing endless is written to storage.
export const tally = createTally();
export const endlessPrefs: { difficulty: Difficulty } = { difficulty: 'easy' };
