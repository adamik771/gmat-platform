import Link from "next/link"
import { notFound } from "next/navigation"
import {
  getQuestionsBySetSlug,
  getQuestionsByIds,
  getChapterTest,
  parseChapterTestSlug,
  getChapterBySlug,
  type ParsedQuestion,
} from "@/lib/content"
import { createSupabaseServer } from "@/lib/supabase/server"
import {
  PAYWALL_ENABLED,
  effectiveTierForUser,
  practiceTestsAllowed,
} from "@/lib/entitlements"
import UpgradeGate from "@/components/shared/UpgradeGate"
import {
  DEFAULT_LEVEL,
  getLevelForSlug,
  getTopicSkillLevels,
  pickAdaptiveOrder,
  pickFreshOrder,
  type TopicSkillLevel,
} from "@/lib/topic-skill"
import {
  balanceDataSufficiencyOrder,
} from "@/lib/question-selection"
import { TOPIC_TO_SET } from "@/lib/topic-chapter-map"
import { loadPracticeExposure, loadSelectionState } from "@/lib/practice-exposure-data"
import { PREVIOUS_PRACTICE_TEST_IDS } from "@/lib/previous-practice-tests"
import { isRetiredQuestion, previousDeck } from "@/lib/question-revisions"
import { readSavedForReview } from "@/lib/spaced-review"
import SessionClient, { type SessionQuestion, type WeakTopicHint } from "./SessionClient"

function toSessionQuestion(q: ParsedQuestion): SessionQuestion {
  return {
    id: q.id, number: q.number, section: q.section, topic: q.topic,
    subtopic: q.subtopic, difficulty: q.difficulty, type: q.type,
    prompt: q.prompt, context: q.context, options: q.options,
    correctAnswer: q.correctAnswer, correctAnswerLetter: q.correctAnswerLetter,
    explanation: q.explanation, hints: q.hints, fastestPath: q.fastestPath,
    commonTrap: q.commonTrap, mistakeAnalysis: q.mistakeAnalysis, takeaway: q.takeaway,
    twoPartColumns: q.twoPartColumns, twoPartCorrectAnswers: q.twoPartCorrectAnswers,
    chartSpec: q.chartSpec,
  }
}

export default async function PracticeSessionPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  // A chapter-test slug (`ch-<chapterSlug>-t<n>`) runs a specific curated subset
  // of a chapter's questions; any other slug is a topic-set (all questions in a
  // bank file). Try the chapter-test path first — its shape can't collide with a
  // topic-set slug — then fall back.
  const chapterTest = getChapterTest(slug)
  let setLabel: string | undefined
  if (chapterTest) {
    const parsed = parseChapterTestSlug(slug)
    const chapterTitle = parsed ? getChapterBySlug(parsed.chapterSlug)?.title : undefined
    setLabel = chapterTitle ? `${chapterTitle} · ${chapterTest.label}` : chapterTest.label
  }

  // Paywall gate: free accounts get the first test of each chapter; the rest
  // are paid. Fully skipped while PAYWALL_ENABLED is off (no extra query).
  // Only applies to chapter-test slugs — topic-set / custom / review slugs
  // are gated elsewhere or not at all.
  if (PAYWALL_ENABLED && chapterTest) {
    const parsedForGate = parseChapterTestSlug(slug)
    if (parsedForGate) {
      const supabase = await createSupabaseServer()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      const tier = user
        ? await effectiveTierForUser(supabase, user, new Date())
        : "free"
      if (parsedForGate.testIndex > practiceTestsAllowed(tier)) {
        return (
          <UpgradeGate
            feature="More practice tests"
            blurb="Free accounts get the first test in every chapter. Unlock every test in all chapters across Quant, Verbal, and Data Insights — hundreds of original, timing-targeted questions."
            perks={[
              "Every practice test in every chapter",
              "Hundreds of additional original questions",
              "Full per-chapter coverage, easy to hard",
            ]}
          />
        )
      }
    }
  }

  const questions = chapterTest
    ? getQuestionsByIds(chapterTest.questionIds)
    : getQuestionsBySetSlug(slug)
  if (questions.length === 0) notFound()

  // Filter out questions that still have 0 parseable options after parsing
  // (shouldn't happen now that TPA tables produce row-label options, but
  // kept as a safety net for any future format).
  const playable: SessionQuestion[] = questions
    .filter((q) => q.options.length > 0)
    .map(toSessionQuestion)

  // The ordinary entitlement gate above applies equally to old memberships.
  const previousQuestions = chapterTest && PREVIOUS_PRACTICE_TEST_IDS[slug]
    ? getQuestionsByIds([...PREVIOUS_PRACTICE_TEST_IDS[slug]]).map(toSessionQuestion)
    : undefined
  // Only send the changed items, not a second copy of an entire drill.
  const oldDeck = previousDeck(playable.map(q => q.id))
  const retiredQuestions = oldDeck
    ? getQuestionsByIds(oldDeck.filter(isRetiredQuestion)).map(toSessionQuestion)
    : undefined

  if (playable.length === 0) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="p-6 rounded-xl border border-white/[0.08] bg-[#111111]">
          <h1 className="text-xl font-bold text-[#F0F0F0] mb-2">{questions[0].topic}</h1>
          <p className="text-sm text-[#888888] mb-4">
            This question format requires a custom answer UI that isn&apos;t supported in
            the practice session yet.
          </p>
          <Link
            href="/practice"
            className="inline-block text-xs px-3 py-1.5 rounded-lg font-medium hover:opacity-90"
            style={{ backgroundColor: "#C9A84C", color: "#0A0A0A" }}
          >
            Back to Practice
          </Link>
        </div>
      </div>
    )
  }

  // Adaptive ordering. Reads the student's per-topic skill level from
  // user_metadata and reorders `playable` so level-appropriate questions
  // lead. Falls back to file order when the student has fewer than
  // MIN_ATTEMPTS_FOR_ADAPTIVE attempts on this slug — predictable
  // behaviour for new users. Auth/metadata errors are non-fatal.
  //
  // Also computes the student's weakest topic from practice_attempts so
  // the completion screen can show a specific "Practice X next" CTA
  // instead of the generic "invest in a weaker area" fallback.
  let skill: TopicSkillLevel = {
    level: DEFAULT_LEVEL,
    attempts: 0,
    updatedAt: 0,
  }
  let weakestTopic: WeakTopicHint | null = null
  // question id -> most recent attempt (epoch ms), for seen-aware ordering.
  let lastSeenAtMs: ReadonlyMap<string, number> = new Map()
  // Already-saved-for-review ids so the per-question save button reflects
  // server truth instead of remounting as "unsaved" on every navigation.
  let savedForReview: string[] = []
  let userId = ""
  let initialActivePractice: unknown = null
  let historyAvailable = false
  try {
    const supabase = await createSupabaseServer()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) {
      userId = user.id
      const { state, errored } = await loadSelectionState(supabase, user)
      initialActivePractice = state.active_practice ?? null
      const levels = getTopicSkillLevels(state)
      skill = getLevelForSlug(levels, slug)
      savedForReview = Array.from(readSavedForReview(state))

      const exposure = await loadPracticeExposure(supabase, user, state, errored)
      const attempts = exposure.rows
      lastSeenAtMs = exposure.lastSeen
      historyAvailable = !exposure.errored

      if (attempts && attempts.length > 0) {
        const stats = new Map<string, { total: number; correct: number }>()
        for (const row of attempts) {
          const t = row.topic as string | null
          if (!t) continue
          const s = stats.get(t) ?? { total: 0, correct: 0 }
          s.total += 1
          if (row.is_correct) s.correct += 1
          stats.set(t, s)
        }

        const currentTopic = questions[0].topic
        const worst = [...stats.entries()]
          .filter(([t, s]) => t !== currentTopic && s.total >= 3)
          .map(([t, s]) => ({ topic: t, accuracy: s.correct / s.total }))
          .sort((a, b) => a.accuracy - b.accuracy)[0]

        // Only surface a specific recommendation when there's a real gap.
        // Topics at ≥75% don't need a redirect — the student is fine there.
        if (worst && worst.accuracy < 0.75) {
          // Set slug, not chapter slug — this href feeds /practice/session,
          // which only resolves question-bank set slugs (see TOPIC_TO_SET).
          const practiceSlug = TOPIC_TO_SET[worst.topic] ?? null
          if (practiceSlug) {
            weakestTopic = { topic: worst.topic, practiceSlug, accuracy: worst.accuracy }
          }
        }
      }
    }
  } catch {
    // Anonymous or supabase down — keep defaults / skip recommendation.
  }
  // Chapter tests are fixed, curated sets — retaking one repeats it by
  // design, so they keep the plain adaptive order. Topic drills serve the
  // whole bank file and are where "the same questions keep coming up" bit:
  // unseen material now leads, then least-recently-seen.
  const adaptive = chapterTest
    ? pickAdaptiveOrder(playable, skill)
    : pickFreshOrder(playable, skill, lastSeenAtMs)
  const delivered = balanceDataSufficiencyOrder(adaptive, {
    lastSeenAt: lastSeenAtMs,
    seed: [...slug].reduce((sum, char) => sum + char.charCodeAt(0), 0),
  })

  return (
    <>
    {!historyAvailable && !chapterTest && (
      <p role="status" className="mb-4 text-[13px] leading-relaxed text-[#C9A84C]">
        Some study history could not be loaded. This drill may repeat earlier
        questions. Refresh to retry; your saved work has not been changed.
      </p>
    )}
    <SessionClient
      userId={userId}
      slug={slug}
      topic={questions[0].topic}
      section={questions[0].section}
      questions={delivered}
      previousQuestions={previousQuestions}
      retiredQuestions={retiredQuestions}
      skillLevel={skill.level}
      skillAttempts={skill.attempts}
      weakestTopic={weakestTopic ?? undefined}
      setLabel={setLabel}
      initialSavedForReview={savedForReview}
      initialActivePractice={initialActivePractice}
    />
    </>
  )
}
