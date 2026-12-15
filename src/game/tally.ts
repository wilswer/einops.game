// Endless mode's solved count. It lives only in memory: nothing endless is
// written to storage, so a reload starts the count again.

export interface Tally {
  /** Counts a puzzle once. A solve after showing the answer doesn't count. */
  record(puzzleId: string, answerShown: boolean): void;
  count(): number;
}

export function createTally(): Tally {
  const solved = new Set<string>();
  return {
    record(puzzleId, answerShown) {
      if (!answerShown) solved.add(puzzleId);
    },
    count() {
      return solved.size;
    },
  };
}
