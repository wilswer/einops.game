import { loadCourses } from '../game/course';
import { createProgressStore } from '../game/progress';

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // access itself can throw (blocked cookies, privacy modes)
  }
}

export const courses = loadCourses();
export const progress = createProgressStore(safeStorage());
