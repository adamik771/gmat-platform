export interface ResultItem {
  outcome: "correct" | "incorrect" | "skipped"
  elapsedMs: number
  confident: boolean
}

export function reviewSummary(rows: ResultItem[]) {
  const misses = rows.filter(r => r.outcome === "incorrect")
  const skipped = rows.filter(r => r.outcome === "skipped").length
  const answered = rows.length - skipped
  const correct = answered - misses.length
  const priority = misses.find(r => r.confident) ?? misses[0] ?? rows.find(r => r.outcome === "skipped")
  return {
    correct,
    answered,
    skipped,
    misses: misses.length,
    confidentMisses: misses.filter(r => r.confident).length,
    priorityIndex: priority ? rows.indexOf(priority) : null,
    perfect: rows.length > 0 && correct === rows.length,
  }
}
