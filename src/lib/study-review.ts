// Each supplemental activity is its own top-level user_state patch.
export const reviewKinds = ["easy", "medium", "hard", "full", "later"] as const
export type ReviewKind = (typeof reviewKinds)[number]
export type ReviewRecord = {
  ids: string[]
  answers: boolean[]
  flags: number[]
  done: boolean
  at: number
}
export type Records = Partial<Record<ReviewKind, ReviewRecord>>
export type RecallProgress = { box: number; due: number; recalledAt?: number }
export type RecallCard = {
  id: string
  front: string
  back: string
  sectionId: string
  source: string
}
export type Deck = {
  slug: string
  title: string
  section: string
  count: number
  due: number
  next: number | null
  started: boolean
}
export const recallKey = (slug: string, id: string) =>
  `recall:${slug}:${id}` as const
export const reviewKey = (slug: string, kind: ReviewKind) =>
  `workshop:${slug}:${kind}` as const

const days = [1, 3, 7, 14, 30]
const day = 86400000
export function readRating(raw: unknown): RecallProgress | null {
  const r = raw as RecallProgress | undefined
  return r &&
    Number.isInteger(r.box) &&
    r.box >= 0 &&
    r.box <= days.length &&
    Number.isSafeInteger(r.due) &&
    r.due >= 0 &&
    r.due < 8640000000000000
    ? r
    : null
}
export function nextRating(
  previous: RecallProgress | null,
  known: boolean,
  now: number
): RecallProgress {
  if (!known) return { box: 0, due: now }
  // Early optional practice must not advance the interval twice.
  if (previous && previous.due > now) return previous
  const box = Math.min(days.length, (previous?.box ?? 0) + 1)
  return { box, due: now + days[box - 1] * day, recalledAt: now }
}

export function parseRecord(raw: unknown): ReviewRecord | null {
  const r = raw as ReviewRecord | undefined
  if (
    !r ||
    !Array.isArray(r.ids) ||
    !r.ids.length ||
    r.ids.length > 30 ||
    !r.ids.every(
      (id) => typeof id === "string" && /^[a-z0-9-]{1,100}$/.test(id)
    ) ||
    new Set(r.ids).size !== r.ids.length ||
    !Array.isArray(r.answers) ||
    !r.answers.length ||
    r.answers.length > r.ids.length ||
    r.answers.some((a) => typeof a !== "boolean") ||
    r.done !== (r.answers.length === r.ids.length) ||
    !Array.isArray(r.flags) ||
    r.flags.length > r.answers.length ||
    r.flags.some(
      (i) => !Number.isInteger(i) || i < 0 || i >= r.answers.length
    ) ||
    !Number.isSafeInteger(r.at) ||
    r.at <= 0 ||
    r.at > 8640000000000000 - day * 3
  )
    return null
  return {
    ids: r.ids,
    answers: r.answers,
    flags: r.flags,
    done: r.done,
    at: r.at,
  }
}

export function retentionDue(records: Records, latestSet: number | null) {
  const times = Object.values(records)
    .filter((r) => r?.done)
    .map((r) => r.at)
  if (latestSet) times.push(latestSet)
  return times.length ? Math.min(...times) + 3 * day : null
}

export function sameDeck(questions: { id: string }[], record?: ReviewRecord) {
  return record &&
    record.ids.length === questions.length &&
    record.ids.every((id, i) => questions[i]?.id === id)
    ? record
    : undefined
}
