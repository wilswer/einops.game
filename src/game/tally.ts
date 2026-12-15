// Endless mode's solved count. It lives only in memory: nothing endless is
// written to storage, so a reload starts the count again.

export interface Tally {
  /** Counts a puzzle once, unless its answer was shown at any point. */
  record(puzzleId: string, answerShown: boolean): void;
  /** Notes that the puzzle's answer was shown: it never counts afterwards. */
  markShown(puzzleId: string): void;
  count(): number;
}

export function createTally(): Tally {
  const solved = new Set<string>();
  // Back remounts a puzzle with its answer hidden again, so the tally keeps
  // the memory.
  const shown = new Set<string>();
  return {
    record(puzzleId, answerShown) {
      if (answerShown) shown.add(puzzleId);
      if (!shown.has(puzzleId)) solved.add(puzzleId);
    },
    markShown(puzzleId) {
      shown.add(puzzleId);
    },
    count() {
      return solved.size;
    },
  };
}
