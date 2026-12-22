// Fresh exercises get new IDs. This map runs backwards for restoring old
// decks only. It must never transfer a student's answer to a different item.
const previous = new Map<string, string>([
  ["data-sufficiency-q101", "data-sufficiency-q18"],
  ["data-sufficiency-q102", "data-sufficiency-q25"],
  ["data-sufficiency-q103", "data-sufficiency-q29"],
  ["data-sufficiency-q104", "data-sufficiency-q31"],
  ["data-sufficiency-q105", "data-sufficiency-q35"],
  ["data-sufficiency-q106", "data-sufficiency-q41"],
  ["data-sufficiency-q107", "data-sufficiency-q44"],
  ["data-sufficiency-q108", "data-sufficiency-q47"],
  ["data-sufficiency-q109", "data-sufficiency-q50"],
  ["data-sufficiency-q110", "data-sufficiency-q54"],
  ["data-sufficiency-q111", "data-sufficiency-q55"],
  ["data-sufficiency-q112", "data-sufficiency-q85"],
  ["data-sufficiency-q113", "data-sufficiency-q96"],
  ["data-sufficiency-q114", "data-sufficiency-q51"],
  ["challenge-quant-03-estimation-v2-q1", "challenge-quant-03-estimation-v1-q1"],
  ["table-analysis-q94", "table-analysis-q31"],
  ["two-part-analysis-q96", "two-part-analysis-q30"],
  ["two-part-analysis-q97", "two-part-analysis-q63"],
  ["two-part-analysis-q98", "two-part-analysis-q75"],
  ["two-part-analysis-q99", "two-part-analysis-q82"],
  ["algebra-q138", "algebra-q128"],
  ["arithmetic-q133", "arithmetic-q40"],
  ["backsolving-q54", "backsolving-q2"],
  ["backsolving-q55", "backsolving-q45"],
  ["estimation-q36", "estimation-q20"],
  ["estimation-q37", "estimation-q33"],
])

const retired = new Set(previous.values())

export function isRetiredQuestion(id: string) {
  return retired.has(id)
}

export function previousDeck(ids: readonly string[]): string[] | undefined {
  if (!ids.some(id => previous.has(id))) return undefined
  return ids.map(id => previous.get(id) ?? id)
}

// Keep numbered tests stable even though replacement IDs are allocated
// beyond the end of each bank.
export function practiceOrder(q: { id: string; number: number }) {
  const old = previous.get(q.id)
  return old ? Number(old.split("-q").at(-1)) : q.number
}
