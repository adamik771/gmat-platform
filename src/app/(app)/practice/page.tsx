import { getPracticeChapterGroups, getQuestionSets } from "@/lib/content"
import { createSupabaseServer } from "@/lib/supabase/server"
import { collectAdaptiveSignals } from "@/lib/adaptive-plan-engine"
import { gatherFlaggedQuestionIds } from "@/lib/mock"
import { loadSelectionState } from "@/lib/practice-exposure-data"
import { loadChapterAttempts, type ChapterAttempt } from "@/lib/practice-history"
import { practiceContinuation, type PracticeContinuation } from "@/lib/practice-resume"
import {
  PAYWALL_ENABLED,
  effectiveTierForUser,
  practiceTestsAllowed,
} from "@/lib/entitlements"
import PracticeClient, { type PracticeRecommendation } from "./PracticeClient"

export default async function PracticePage() {
  // Per-chapter practice tests — derived from the question banks by subtopic
  // routing (see lib/practice-tests-map.ts). Each chapter carries a couple of
  // short, count-up-timed tests.
  const chapterGroups = getPracticeChapterGroups()

  // Recommended starting points — top 3 weak sub-skills the adaptive engine
  // surfaces, mapped to the topic-set the topicSlug points at. These still link
  // to the topic-based session route (resolved alongside chapter-test slugs).
  // Failure here is non-fatal: the page renders without recommendations.
  const topics = getQuestionSets().map(({ slug, topic }) => ({ slug, topic }))
  const knownSlugs = new Set(topics.map((s) => s.slug))
  let userId = ""
  let active: PracticeContinuation | null = null
  let historyIncomplete = true
  let stateUnavailable = true
  let recommendations: PracticeRecommendation[] = []
  let targetScore: number | null = null
  // How many tests per chapter are unlocked. null = no locking (paywall off):
  // the list renders every test as before. A number means lock tests beyond
  // that index (free accounts when the paywall is on).
  let lockTestsBeyond: number | null = PAYWALL_ENABLED ? practiceTestsAllowed("free") : null
  // test.id (`ch-<chapterSlug>-t<n>`) -> latest attempt summary, so the test
  // row shows "Review" + last score instead of "Start" (beta feedback).
  let attemptsBySlug: Record<string, ChapterAttempt> = {}
  try {
    const supabase = await createSupabaseServer()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) {
      userId = user.id
      const rawTarget = user.user_metadata?.target_score as number | null | undefined
      targetScore =
        typeof rawTarget === "number" &&
        Number.isInteger(rawTarget) &&
        rawTarget >= 205 &&
        rawTarget <= 805
          ? rawTarget
          : null
      const selection = loadSelectionState(supabase, user)
      const [tier, { state, errored }, history, signals] = await Promise.all([
        PAYWALL_ENABLED ? effectiveTierForUser(supabase, user, new Date()) : null,
        selection,
        loadChapterAttempts(supabase, user.id),
        selection.then(({ state, errored }) => errored ? null : collectAdaptiveSignals(
          supabase, user.id, state, { flaggedQuestionIds: gatherFlaggedQuestionIds(state) }
        )).catch(() => null),
      ])
      stateUnavailable = errored
      active = practiceContinuation(state.active_practice, user.id)
      attemptsBySlug = history.attempts
      historyIncomplete = history.incomplete
      if (PAYWALL_ENABLED && tier) {
        const allowed = practiceTestsAllowed(tier)
        lockTestsBeyond = Number.isFinite(allowed) ? allowed : null
      }
      recommendations = (signals?.topWeakSubskills ?? [])
        .filter((w) => !!w.setSlug && knownSlugs.has(w.setSlug))
        .slice(0, 3)
        .map((w) => ({
          slug: w.setSlug!,
          topic: w.topic,
          subskill: w.subskill,
          section: w.section,
          misses: w.misses,
        }))
    }
  } catch {
    // Leave results marked unavailable if the underlying account read failed.
  }

  return (
    <PracticeClient
      userId={userId}
      active={active}
      topics={topics}
      historyIncomplete={historyIncomplete}
      stateUnavailable={stateUnavailable}
      chapterGroups={chapterGroups}
      recommendations={recommendations}
      targetScore={targetScore}
      lockTestsBeyond={lockTestsBeyond}
      attemptsBySlug={attemptsBySlug}
    />
  )
}
