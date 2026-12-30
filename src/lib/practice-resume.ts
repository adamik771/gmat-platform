/**
 * Durable active-practice snapshots.
 *
 * One bounded snapshot is kept per user. The browser writes it immediately
 * and the API mirrors it into user_state so a chapter test or custom set can
 * resume after navigation, refresh, browser restart, or a device switch.
 * Finished sessions are never restored.
 */

import { MAX_PRACTICE_QUESTIONS } from "./practice-save"
import { previousDeck } from "./question-revisions"

export const PRACTICE_RESUME_VERSION = 1 as const
export const PRACTICE_RESUME_TTL_MS = 7 * 24 * 60 * 60_000
const MAX_QUESTION_MS = 30 * 60_000

export type ResumeConfidence = "low" | "medium" | "high"

export interface PracticeResumeQuestionState {
  selected: number | null
  twoPartSelections?: (number | null)[]
  submitted: boolean
  elapsedMs: number
  hintsRevealed: number
  confidence: ResumeConfidence | null
  firstInteractionMs: number | null
}

export interface PracticeResumeSnapshot {
  version: typeof PRACTICE_RESUME_VERSION
  userId: string
  slug: string
  questionIds: string[]
  states: PracticeResumeQuestionState[]
  currentIdx: number
  currentElapsedMs: number
  mode: "exam" | "study"
  isReplay: boolean
  /** Optional labels for rebuilding a Test Builder URL. Older v1 saves lack these. */
  customTopic?: string
  customSection?: "Quant" | "Verbal" | "DI"
  /** Only on custom redos: distinguish the original URL from a different custom set. */
  customSourceIds?: string[]
  updatedAt: number
}

export interface ResumeQuestionShape {
  id: string
  options: unknown[]
  twoPartColumns?: unknown[]
  hints?: unknown[]
}

function finiteInt(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  )
}

function parseRaw(raw: unknown): unknown {
  if (typeof raw !== "string") return raw
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

/** Structural validation used by the API before a snapshot enters user_state. */
export function parsePracticeResumeSnapshot(
  raw: unknown
): PracticeResumeSnapshot | null {
  const value = parseRaw(raw)
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const v = value as Partial<PracticeResumeSnapshot>
  if (
    v.version !== PRACTICE_RESUME_VERSION ||
    typeof v.userId !== "string" ||
    v.userId.length < 1 ||
    v.userId.length > 100 ||
    typeof v.slug !== "string" ||
    v.slug.length < 1 ||
    v.slug.length > 160 ||
    !Array.isArray(v.questionIds) ||
    v.questionIds.length < 1 ||
    v.questionIds.length > MAX_PRACTICE_QUESTIONS ||
    !v.questionIds.every(
      (id) => typeof id === "string" && id.length > 0 && id.length <= 160
    ) ||
    new Set(v.questionIds).size !== v.questionIds.length ||
    !Array.isArray(v.states) ||
    v.states.length !== v.questionIds.length ||
    !finiteInt(v.currentIdx, 0, v.questionIds.length - 1) ||
    !finiteInt(v.currentElapsedMs, 0, MAX_QUESTION_MS) ||
    (v.mode !== "exam" && v.mode !== "study") ||
    typeof v.isReplay !== "boolean" ||
    !finiteInt(v.updatedAt, 1, Number.MAX_SAFE_INTEGER)
  ) {
    return null
  }

  for (const state of v.states) {
    if (!state || typeof state !== "object" || Array.isArray(state)) return null
    const s = state as Partial<PracticeResumeQuestionState>
    if (
      !(
        s.selected === null ||
        finiteInt(s.selected, 0, 99)
      ) ||
      typeof s.submitted !== "boolean" ||
      !finiteInt(s.elapsedMs, 0, MAX_QUESTION_MS) ||
      !finiteInt(s.hintsRevealed, 0, 10) ||
      !(
        s.confidence === null ||
        s.confidence === "low" ||
        s.confidence === "medium" ||
        s.confidence === "high"
      ) ||
      !(
        s.firstInteractionMs === null ||
        finiteInt(s.firstInteractionMs, 0, MAX_QUESTION_MS)
      ) ||
      !(
        s.twoPartSelections === undefined ||
        (Array.isArray(s.twoPartSelections) &&
          s.twoPartSelections.length <= 10 &&
          s.twoPartSelections.every(
            (selection) =>
              selection === null || finiteInt(selection, 0, 99)
          ))
      )
    ) {
      return null
    }
  }

  return v as PracticeResumeSnapshot
}

function currentSnapshot(raw: unknown, userId: string, now: number) {
  const snapshot = parsePracticeResumeSnapshot(raw)
  if (
    !snapshot || snapshot.userId !== userId ||
    now - snapshot.updatedAt > PRACTICE_RESUME_TTL_MS ||
    snapshot.updatedAt > now + 60_000
  ) return null
  return snapshot
}

/** The Practice hub needs a destination, not the student's saved answers. */
export function practiceContinuation(raw: unknown, userId: string, now = Date.now()) {
  const snapshot = currentSnapshot(raw, userId, now)
  if (!snapshot) return null
  const { slug, questionIds, customTopic, customSection } = snapshot
  // Review queues are regenerated daily and aren't practice session routes.
  if (!/^[a-z0-9-]+$/.test(slug) || slug.startsWith("review-")) return null
  let href = `/practice/session/${slug}`
  let title = "Custom test"
  if (slug === "custom") {
    const source = customReplaySource(snapshot) ?? questionIds
    if (source.length > 100 || !source.every(id => /^[a-z0-9-]+-q\d+$/i.test(id))) return null
    const params = new URLSearchParams({ ids: source.join(",") })
    if (typeof customTopic === "string" && customTopic.trim() && customTopic.length <= 80) {
      title = customTopic
      params.set("topic", title)
    }
    if (customSection === "Quant" || customSection === "Verbal" || customSection === "DI") {
      params.set("section", customSection)
    }
    href += "?" + params.toString()
    if (href.length > 7500) return null
  }
  return {
    slug, href, title, total: questionIds.length,
    answered: snapshot.states.filter(state => state.submitted).length,
    position: snapshot.currentIdx + 1,
    isReplay: snapshot.isReplay,
    updatedAt: snapshot.updatedAt,
  }
}

export type PracticeContinuation = NonNullable<ReturnType<typeof practiceContinuation>>

// Only send a route and its timestamp to the planner, not the saved answers.
export type PracticeTarget = { href: string; updatedAt: number } | null

export function practiceTarget(raw: unknown, userId: string, now = Date.now()): PracticeTarget {
  const active = currentSnapshot(raw, userId, now)
  if (!active) return null
  const review = /^review-(quant|verbal|di|all)-/.exec(active.slug)
  const href = review ? "/review/" + review[1] : practiceContinuation(active, userId, now)?.href ?? "/practice"
  return { href, updatedAt: active.updatedAt }
}

export function newestTarget(server: PracticeTarget, local: unknown, userId: string, now = Date.now()) {
  const device = practiceTarget(local, userId, now)
  return device && (!server || device.updatedAt >= server.updatedAt) ? device : server
}

function customReplaySource(snapshot: PracticeResumeSnapshot) {
  const ids = snapshot.customSourceIds
  if (snapshot.slug !== "custom" || !snapshot.isReplay || !Array.isArray(ids) ||
    ids.length > 100 || !ids.every(id => typeof id === "string" && id.length <= 160)) return null
  const source = new Set(ids)
  return source.size === ids.length && snapshot.questionIds.every(id => source.has(id)) ? ids : null
}

/** Reattach answers by ID in saved order, never by position in today's deck. */
export function restorePracticeResume<T extends ResumeQuestionShape>(
  raw: unknown,
  incomingQuestions: T[],
  expected: { userId: string; slug: string; now?: number }
): { snapshot: PracticeResumeSnapshot; questions: T[] } | null {
  const snapshot = currentSnapshot(raw, expected.userId, expected.now ?? Date.now())
  if (!snapshot || snapshot.slug !== expected.slug) return null
  const byId = new Map(incomingQuestions.map((question) => [question.id, question]))
  // Redos contain only missed IDs. A custom URL can also name an unrelated
  // deck, so require its exact source membership before accepting a subset.
  const fixedReplay = snapshot.isReplay && snapshot.slug !== "custom" && !snapshot.slug.startsWith("review-")
  if (!fixedReplay) {
    const source = customReplaySource(snapshot) ?? snapshot.questionIds
    if (source.length !== incomingQuestions.length || !source.every(id => byId.has(id))) return null
  }
  const ordered: T[] = []
  for (const id of snapshot.questionIds) {
    const question = byId.get(id)
    if (!question) return null
    ordered.push(question)
  }

  for (let i = 0; i < ordered.length; i++) {
    const question = ordered[i]
    const state = snapshot.states[i]
    if (state.selected !== null && state.selected >= question.options.length) {
      return null
    }
    const columnCount = question.twoPartColumns?.length ?? 0
    if (columnCount > 0) {
      if (
        !state.twoPartSelections ||
        state.twoPartSelections.length !== columnCount ||
        state.twoPartSelections.some(
          (selection) => selection !== null && selection >= question.options.length
        )
      ) {
        return null
      }
    } else if (state.twoPartSelections !== undefined) {
      return null
    }
    if (state.hintsRevealed > (question.hints?.length ?? 0)) return null
  }

  return { snapshot, questions: ordered }
}

export function practiceResumeStorageKey(userId: string): string {
  return `practice-resume:${userId}`
}

/** Only explicit, server-supplied historical memberships may restore an old set. */
export function restorePracticeResumeVersions<T extends ResumeQuestionShape>(
  raw: unknown,
  current: T[],
  previous: T[] | undefined,
  expected: { userId: string; slug: string; now?: number },
  retired?: T[],
) {
  const live = restorePracticeResume(raw, current, expected)
  if (live) return { ...live, previousVersion: false }
  if (retired?.length) {
    const ids = previousDeck(current.map(q => q.id))
    if (ids) {
      const byId = new Map([...current, ...retired].map(q => [q.id, q]))
      const deck = ids.map(id => byId.get(id)).filter((q): q is T => !!q)
      const restored = deck.length === ids.length && restorePracticeResume(raw, deck, expected)
      if (restored) return { ...restored, previousVersion: true }
    }
  }
  const old = previous?.length ? restorePracticeResume(raw, previous, expected) : null
  return old ? { ...old, previousVersion: true } : null
}
