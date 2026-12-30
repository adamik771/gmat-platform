import Link from "next/link"
import StudentTour from "@/components/shared/StudentTour"
import { unstable_rethrow } from "next/navigation"
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Compass,
  Lock,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react"
import { createSupabaseServer } from "@/lib/supabase/server"
import { getUserState } from "@/lib/user-state"
import { isReplaySession } from "@/lib/utils"
import { reportDataFailure } from "@/lib/server-data-observability"
import {
  computeCalibration,
  type CalibrationReport,
  type ChapterProgressMap,
} from "@/lib/calibration"
import { getQuestionsForHistory } from "@/lib/content"
import type { Section } from "@/types"
import {
  PAYWALL_ENABLED,
  canAccess,
  effectiveTierForUser,
} from "@/lib/entitlements"
import UpgradeGate from "@/components/shared/UpgradeGate"
import AnalyticsClient, {
  type DifficultyTimingRow,
  type ErrorPatternSummary,
  type PacingRow,
  type ScoreTrendPoint,
  type TopicRow,
} from "./AnalyticsClient"

// Minimum attempts required to trust a per-topic accuracy — anything below
// and a couple of lucky / unlucky answers dominate the number.
const TOPIC_MIN_ATTEMPTS = 5
const PACING_MIN_ATTEMPTS = 5
const DIFFICULTY_TIMING_MIN_ATTEMPTS = 3

// Per-section target pace in minutes (reference for the "over / under"
// color coding). Quant allots ~2 min/q, Verbal ~1.75 (CR/RC mix), DI ~2.5.
const SECTION_TARGET_MIN: Record<Section, number> = {
  Quant: 2.0,
  Verbal: 1.75,
  DI: 2.5,
}

/** Shape returned by the get_analytics_aggregates() RPC — compact per-group
 *  aggregates the database computes from practice_attempts (RLS-scoped to the
 *  caller), replacing the legacy ~20k-row fetch + JS fan-out. */
type AnalyticsAggregates = {
  attempt_count: number
  topic_stats: { section: Section; topic: string; total: number; correct: number }[]
  section_time: { section: Section; total_ms: number; cnt: number }[]
  difficulty_time: {
    section: Section
    difficulty: string
    total_ms: number
    cnt: number
    correct: number
  }[]
  section_totals: { section: Section; total: number; correct: number }[]
  confidence_buckets: { confidence: string; total: number; correct: number }[]
  confidence_rated_count: number
  error_patterns: { efficient: number; labored: number; rushed: number; stuck: number }
  week_count: number
}

export default async function AnalyticsPage() {
  let owner = ""
  let scoreTrend: ScoreTrendPoint[] = []
  let topicRows: TopicRow[] = []
  let pacingRows: PacingRow[] = []
  let difficultyTimingRows: DifficultyTimingRow[] = []
  let errorPatterns: ErrorPatternSummary | null = null
  let calibration: CalibrationReport | null = null
  let hasData = false
  /** True when the analytics reads failed — a failed read must not render
   *  as the "take your baseline" empty state. */
  let loadFailed = false
  let loadFailureReported = false

  // Baseline gate — the only pre-data signal the locked view needs.
  let officialExamCount = 0

  try {
    const supabase = await createSupabaseServer()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      owner = user.id
      const state = await getUserState(supabase, user)

      // Paywall gate (reference implementation). Fully skipped while
      // PAYWALL_ENABLED is off — no extra query, no behavior change, the page
      // renders exactly as before. Flip PAYWALL_ENABLED=true to make the full
      // analytics dashboard a paid feature. Copy this guard to gate any other
      // surface (mock simulator, review queue, test builder).
      if (PAYWALL_ENABLED) {
        const tier = await effectiveTierForUser(supabase, user, new Date())
        if (!canAccess(tier, "analytics")) {
          return (
            <UpgradeGate
              feature="Analytics"
              blurb="Per-topic accuracy, pacing breakdowns, behaviour patterns, calibration, and your score trajectory — the full diagnostic picture of where your points are going."
              perks={[
                "Per-topic accuracy and timing across Quant, Verbal, and Data Insights",
                "Behaviour patterns: efficient, labored, rushed, or stuck",
                "Confidence calibration and score-prediction accuracy",
                "Full mock and practice score trajectory",
              ]}
            />
          )
        }
      }

      // Official baseline — entering the first mba.com practice-exam score
      // unlocks several modules. Read from relocated user state.
      const metaOfficialScores = state.official_exam_scores
      officialExamCount = Array.isArray(metaOfficialScores)
        ? metaOfficialScores.length
        : 0
      // ---------- Calibration (chapter_progress + practice_attempts) ----------
      // chapter_progress is written cross-device via /api/chapter-progress;
      // practice_attempts.confidence is written by SessionClient on session
      // submit. The two sources are merged below once attempts are fetched.
      const chapterProgress = state.chapter_progress as
        | ChapterProgressMap
        | undefined

      // ---------- Score trajectory ----------
      const eightWeeksAgo = new Date(Date.now() - 56 * 86400000).toISOString()

      // The score-trajectory sessions read and the attempt aggregates are
      // independent (both scoped to this user) so fetch them concurrently. The
      // per-topic / pacing / per-difficulty / behaviour / accuracy /
      // confidence fan-out now runs in Postgres via get_analytics_aggregates()
      // (RLS-scoped) and returns compact per-group rows instead of ~20k raw
      // attempts; the same thresholds + rounding are applied below.
      const [sessionsRes, aggregatesRes] = await Promise.all([
        supabase
          .from("practice_sessions")
          .select("slug, topic, section, created_at, total_questions, correct_count, total_time_ms")
          .eq("user_id", user.id)
          .gte("created_at", eightWeeksAgo)
          .order("created_at", { ascending: true }),
        supabase.rpc("get_analytics_aggregates"),
      ])
      if (sessionsRes.error) {
        loadFailureReported = true
        reportDataFailure(sessionsRes.error, {
          surface: "analytics",
          operation: "score_trajectory_sessions",
          table: "practice_sessions",
        })
        throw sessionsRes.error
      }
      if (aggregatesRes.error) {
        loadFailureReported = true
        reportDataFailure(aggregatesRes.error, {
          surface: "analytics",
          operation: "analytics_aggregates",
          rpc: "get_analytics_aggregates",
        })
        throw aggregatesRes.error
      }

      const sessions = sessionsRes.data
      const aggRaw = aggregatesRes.data
      const agg = (aggRaw ?? null) as AnalyticsAggregates | null

      if (sessions && sessions.length > 0) {
        // Question-weighted, review-excluded (same rules as the dashboard's
        // weekly accuracy): an unweighted mean of session accuracies let a
        // 2-question review replay of past misses count like a 45-question
        // set and systematically dragged the trajectory down.
        type Tally = { correct: number; total: number; ms: number | null }
        type Bucket = { overall: Tally; Quant: Tally; Verbal: Tally; DI: Tally }
        const newTally = (): Tally => ({ correct: 0, total: 0, ms: 0 })
        const weeks = new Map<string, Bucket>()
        for (const s of sessions) {
          if (isReplaySession(s.slug as string, (s as { topic?: string }).topic))
            continue
          const d = new Date(s.created_at as string)
          const weekStart = new Date(d)
          weekStart.setDate(d.getDate() - d.getDay())
          // Local-date key (NOT toISOString, which is UTC) so a session near
          // midnight isn't bucketed into the wrong week in non-UTC timezones.
          const key = `${weekStart.getFullYear()}-${String(
            weekStart.getMonth() + 1
          ).padStart(2, "0")}-${String(weekStart.getDate()).padStart(2, "0")}`
          const bucket =
            weeks.get(key) ?? {
              overall: newTally(),
              Quant: newTally(),
              Verbal: newTally(),
              DI: newTally(),
            }
          const total = (s.total_questions as number) ?? 0
          const correct = (s.correct_count as number) ?? 0
          const record = (tally: Tally) => {
            tally.total += total
            tally.correct += correct
            if (total > 0) {
              const ms = s.total_time_ms
              tally.ms = tally.ms !== null && typeof ms === "number" && ms > 1000 * total
                ? tally.ms + ms : null
            }
          }
          record(bucket.overall)
          const sec = s.section as string
          if (sec === "Quant" || sec === "Verbal" || sec === "DI") record(bucket[sec])
          weeks.set(key, bucket)
        }

        scoreTrend = [...weeks.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([weekKey, b], i) => {
            const [wy, wm, wd] = weekKey.split("-").map(Number)
            const weekDate = new Date(wy, (wm ?? 1) - 1, wd ?? 1)
            const pct = (tal: Tally) =>
              tal.total > 0 ? (tal.correct / tal.total) * 100 : null
            const overallAcc = pct(b.overall)
            const sample = (t: Tally) => ({
              questions: t.total,
              seconds: t.ms === null || t.total === 0 ? null : Math.round(t.ms / 1000 / t.total),
            })
            return {
              weekKey,
              weekLabel: weekDate.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
              samples: { Overall: sample(b.overall), Quant: sample(b.Quant), Verbal: sample(b.Verbal), DI: sample(b.DI) },
              index: i,
              overallAccuracy: overallAcc !== null ? Math.round(overallAcc) : null,
              quant: pct(b.Quant) !== null ? Math.round(pct(b.Quant)!) : null,
              verbal: pct(b.Verbal) !== null ? Math.round(pct(b.Verbal)!) : null,
              di: pct(b.DI) !== null ? Math.round(pct(b.DI)!) : null,
            }
          })
      }

      // ---------- Calibration (chapter progress + practice buckets) ----------
      // Chapter-progress confidence comes from user_state; the practice side is
      // the confidence buckets the RPC returned. Normalize medium→med to match
      // computeCalibration's tier keys.
      const practiceTierTotals: Partial<
        Record<"low" | "med" | "high", { total: number; correct: number }>
      > = {}
      for (const b of agg?.confidence_buckets ?? []) {
        const level =
          b.confidence === "low"
            ? "low"
            : b.confidence === "high"
              ? "high"
              : b.confidence === "medium"
                ? "med"
                : null
        if (!level) continue
        const cur = practiceTierTotals[level] ?? { total: 0, correct: 0 }
        cur.total += b.total
        cur.correct += b.correct
        practiceTierTotals[level] = cur
      }
      if (chapterProgress || Object.keys(practiceTierTotals).length > 0) {
        calibration = computeCalibration(
          chapterProgress,
          getQuestionsForHistory(),
          undefined,
          practiceTierTotals,
        )
      }

      if (agg && agg.attempt_count > 0) {
        hasData = true

        // ---------- Per-topic accuracy ----------
        // Filter to topics with enough attempts to trust, sort by volume.
        topicRows = (agg.topic_stats ?? [])
          .filter((r) => r.total >= TOPIC_MIN_ATTEMPTS)
          .map((r) => ({
            topic: r.topic,
            section: r.section,
            attempts: r.total,
            accuracy: Math.round((r.correct / r.total) * 100),
          }))
          .sort((a, b) => b.attempts - a.attempts)

        // ---------- Pacing per section ----------
        // section_time holds valid-time (>1s) total ms + count per section.
        const secTime = new Map<Section, { total: number; count: number }>()
        for (const r of agg.section_time ?? []) {
          if (
            r.section === "Quant" ||
            r.section === "Verbal" ||
            r.section === "DI"
          ) {
            secTime.set(r.section, { total: r.total_ms, count: r.cnt })
          }
        }
        pacingRows = (["Quant", "Verbal", "DI"] as const)
          .filter((sec) => (secTime.get(sec)?.count ?? 0) >= PACING_MIN_ATTEMPTS)
          .map((sec) => {
            const st = secTime.get(sec)!
            const avgMin = st.total / st.count / 60000
            const target = SECTION_TARGET_MIN[sec]
            return {
              section: sec,
              avgMin: Math.round(avgMin * 10) / 10,
              targetMin: target,
              // "over" in time = slower than target = red.
              over: avgMin > target,
            }
          })

        // ---------- Per-difficulty timing ----------
        // Per (section, difficulty) average time + accuracy over valid-time
        // attempts. Sorted Quant→Verbal→DI, then Beginner→Intermediate→Advanced.
        difficultyTimingRows = (agg.difficulty_time ?? [])
          .filter((r) => r.cnt >= DIFFICULTY_TIMING_MIN_ATTEMPTS)
          .map((r) => ({
            section: r.section,
            difficulty: r.difficulty,
            attempts: r.cnt,
            avgMin: Math.round((r.total_ms / r.cnt / 60000) * 10) / 10,
            accuracy: Math.round((r.correct / r.cnt) * 100),
          }))
          .sort((a, b) => {
            const secOrder: Record<Section, number> = { Quant: 0, Verbal: 1, DI: 2 }
            if (a.section !== b.section) return secOrder[a.section] - secOrder[b.section]
            const diffOrder: Record<string, number> = {
              Beginner: 0,
              Intermediate: 1,
              Advanced: 2,
            }
            return (diffOrder[a.difficulty] ?? 99) - (diffOrder[b.difficulty] ?? 99)
          })

        // ---------- Behaviour-pattern breakdown ----------
        // efficient (fast+right) / labored (slow+right) / rushed (fast+wrong)
        // / stuck (slow+wrong), classified in SQL against each section's
        // valid-time baseline. Middle-tempo attempts are unlabelled.
        const ep = agg.error_patterns
        if (ep) {
          const totalLabelled = ep.efficient + ep.labored + ep.rushed + ep.stuck
          // n >= 30: tempo-pattern shares at a handful of labelled
          // attempts are noise presented as diagnosis ("you rush") —
          // hold the card back until the sample can carry it.
          if (totalLabelled >= 30) {
            errorPatterns = {
              efficient: ep.efficient,
              labored: ep.labored,
              rushed: ep.rushed,
              stuck: ep.stuck,
              totalLabelled,
            }
          }
        }

      }
    }
  } catch (error) {
    unstable_rethrow(error)
    // Supabase unavailable — flag it; the baseline view below would tell
    // a student with months of history to go take their baseline exam.
    if (!loadFailureReported) {
      reportDataFailure(error, {
        surface: "analytics",
        operation: "page_load",
      })
    }
    loadFailed = true
  }

  // Honest failure state before the stage gate: a failed read is NOT
  // "no data yet".
  if (loadFailed && !hasData) {
    return (
      <div className="max-w-2xl mx-auto mt-16 p-8 rounded-2xl border border-white/[0.06] bg-[#0F0F0F] text-center">
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.22em] mb-4"
          style={{ color: "#C9A84C" }}
        >
          Analytics
        </p>
        <h1 className="font-display text-2xl font-semibold text-[#F0F0F0] tracking-[-0.02em] leading-[1.15] mb-3">
          Couldn&apos;t load your analytics.
        </h1>
        <p className="text-[14px] text-[#C0C0C0] leading-[1.75]">
          Your history is safe — this is a loading problem, not a data
          problem. Refresh to retry.
        </p>
      </div>
    )
  }

  // === Stage gate ===
  // Pre-data: render an analytics-specific baseline view (focused
  // unlock checklist + locked module previews). Avoids stacking six
  // empty cards that read as "the app isn't built yet." NBA is no
  // longer surfaced on /analytics — it's the dashboard's job, and on
  // this page it produced "baseline required / continue plan"
  // contradictions.
  if (!hasData) {
    return (
      <BaselineView owner={owner} officialExamCount={officialExamCount} />
    )
  }

  return (
    <>
      <AnalyticsClient
        owner={owner}
        scoreTrend={scoreTrend}
        topicRows={topicRows}
        pacingRows={pacingRows}
        difficultyTimingRows={difficultyTimingRows}
        errorPatterns={errorPatterns}
        calibration={calibration}
        hasData={hasData}
      />
    </>
  )
}

const EYEBROW_BASE =
  "text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C9A84C]"

/**
 * Pre-data analytics view. Replaces the wall of "not enough data yet"
 * panels that the previous design rendered into. Three blocks: an
 * action-driven unlock hero, an unlock checklist with progress per
 * threshold, and a 2x3 grid of locked module previews so the
 * categories of analysis that *will* unlock are still visible.
 */
function BaselineView({
  owner,
  officialExamCount,
}: {
  owner: string
  officialExamCount: number
}) {
  // This view only renders while attempt_count === 0, so every
  // attempt-derived "progress" number here would be 0 by construction —
  // the old six-row have/need checklist with progress bars could never
  // display anything but 0/N (one attempt anywhere and the whole page
  // flips to active mode). Only the baseline exam is a real, trackable
  // step at this stage; per-module thresholds live on the locked cards.
  const baselineDone = officialExamCount > 0

  const lockedModules: Array<{
    Icon: typeof BarChart3
    title: string
    answers: string
    unlock: string
  }> = [
    {
      Icon: TrendingUp,
      title: "Readiness trajectory",
      answers: "Are you moving toward your target score?",
      unlock: "Unlocks after 2+ weeks of practice.",
    },
    {
      Icon: Compass,
      title: "Topic accuracy",
      answers: "Which topics are limiting your score?",
      unlock: "Unlocks after 5+ attempts in a topic.",
    },
    {
      Icon: Clock,
      title: "Section pacing",
      answers: "Is your timing stable per section?",
      unlock: "Unlocks after 5+ timed attempts per section.",
    },
    {
      Icon: Sparkles,
      title: "Strengths & weaknesses",
      answers: "Where do you finish strongest, where do you leak?",
      unlock: "Unlocks after 5+ attempts in 2+ topics.",
    },
    {
      Icon: Target,
      title: "Calibration",
      answers: "Are you over- or under-confident on what you know?",
      unlock: "Unlocks after 10+ confidence-rated answers.",
    },
  ]

  // Hero CTA dynamically targets the most impactful next action.
  // Baseline exam first; then add practice volume; once attempts exist
  // the analytics page itself flips to active mode (not this branch).
  const primaryHref = baselineDone ? "/practice" : "/mock"
  const primaryLabel = baselineDone
    ? "Run your first practice set"
    : "Enter your baseline official exam"

  return (
    <div className="max-w-6xl mx-auto space-y-10">
      {/* === Unlock hero === */}
      <section
        className="relative overflow-hidden rounded-2xl border"
        style={{
          borderColor: "rgba(201,168,76,0.22)",
          backgroundColor: "#0A0A0A",
        }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse 60% 60% at 0% 50%, rgba(201,168,76,0.12) 0%, transparent 60%), radial-gradient(ellipse 50% 60% at 100% 100%, rgba(201,168,76,0.05) 0%, transparent 60%)",
          }}
          aria-hidden
        />
        <div
          className="absolute inset-0 pointer-events-none bg-grain opacity-[0.03] mix-blend-overlay"
          aria-hidden
        />
        <div className="relative p-7 sm:p-10 max-w-3xl">
          <div className="flex items-center gap-2 mb-3">
            <Lock className="w-3.5 h-3.5" style={{ color: "#C9A84C" }} />
            <p className={EYEBROW_BASE}>Performance map · locked</p>
            {owner && <StudentTour owner={owner} page="Analytics" />}
          </div>
          <h1 className="font-display text-4xl sm:text-[44px] font-semibold text-[#F0F0F0] tracking-[-0.02em] leading-[1.04]">
            Your performance map activates after the{" "}
            <span className="font-display-italic" style={{ color: "#C9A84C" }}>
              baseline.
            </span>
          </h1>
          <p className="mt-4 text-[15px] text-[#C0C0C0] leading-[1.7]">
            Six analytics modules unlock as your data grows: accuracy
            trajectory, topic accuracy, section pacing, strengths &amp;
            weaknesses, confidence calibration, and error-pattern review.
            Baseline exam first; the rest follow.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              data-tour={baselineDone ? "firstSet" : "baseline"}
              href={primaryHref}
              className="group inline-flex items-center gap-2 px-5 py-3 rounded-lg text-[13px] font-semibold transition-transform duration-200 hover:-translate-y-0.5"
              style={{ backgroundColor: "#C9A84C", color: "#0A0A0A" }}
            >
              {primaryLabel}
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              data-tour="custom"
              href="/test-builder"
              className="inline-flex items-center gap-2 px-4 py-3 rounded-lg text-[13px] font-semibold border transition-colors"
              style={{
                borderColor: "rgba(255,255,255,0.10)",
                color: "#C0C0C0",
              }}
            >
              Build a custom set
            </Link>
          </div>
        </div>
      </section>

      {/* === First step — the one real, trackable item at this stage === */}
      <section>
        <div className="flex items-center gap-3 mb-5">
          <p className={EYEBROW_BASE}>First step</p>
          <div
            className="h-px flex-1"
            style={{
              background:
                "linear-gradient(to right, rgba(201,168,76,0.3), transparent)",
            }}
            aria-hidden
          />
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[#0D0D0D] p-2">
          <div className="flex items-center gap-4 px-4 py-3 rounded-lg">
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
              style={{
                backgroundColor: baselineDone
                  ? "rgba(62,207,142,0.15)"
                  : "rgba(255,255,255,0.04)",
                border: `1px solid ${
                  baselineDone
                    ? "rgba(62,207,142,0.35)"
                    : "rgba(255,255,255,0.08)"
                }`,
              }}
              aria-hidden
            >
              {baselineDone && (
                <CheckCircle2
                  className="w-3.5 h-3.5"
                  style={{ color: "#3ECF8E" }}
                />
              )}
            </span>
            <div className="flex-1 min-w-0">
              <p
                className="text-[13px] font-semibold tracking-tight"
                style={{
                  color: baselineDone ? "rgba(240,240,240,0.7)" : "#F0F0F0",
                }}
              >
                Official baseline exam
              </p>
              <p className="text-[11px] mt-0.5" style={{ color: "#888888" }}>
                {baselineDone
                  ? "Score entered — practice attempts unlock the modules below."
                  : "Take an official mba.com practice exam and enter the score on the Mock page."}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* === Locked module previews ===
          Replaces the previous wall of "Not enough data yet" cards.
          Each tile names what it will answer, not just that it's empty. */}
      <section>
        <div className="flex items-center gap-3 mb-5">
          <p data-tour="modules" className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#888888]">
            Modules that unlock
          </p>
          <div
            className="h-px flex-1"
            style={{
              background:
                "linear-gradient(to right, rgba(255,255,255,0.10), transparent)",
            }}
            aria-hidden
          />
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {lockedModules.map(({ Icon, title, answers, unlock }) => (
            <div
              key={title}
              className="p-4 rounded-xl border flex flex-col gap-2.5"
              style={{
                borderColor: "rgba(255,255,255,0.05)",
                backgroundColor: "rgba(255,255,255,0.012)",
              }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg"
                  style={{ backgroundColor: "rgba(255,255,255,0.04)" }}
                >
                  <Icon
                    className="w-3.5 h-3.5"
                    style={{ color: "rgba(255,255,255,0.4)" }}
                  />
                </span>
                <Lock
                  className="w-3 h-3"
                  style={{ color: "rgba(255,255,255,0.3)" }}
                  aria-hidden
                />
              </div>
              <p
                className="text-[14px] font-semibold tracking-tight"
                style={{ color: "rgba(240,240,240,0.7)" }}
              >
                {title}
              </p>
              <p
                className="text-[12px] leading-snug italic"
                style={{ color: "rgba(192,192,192,0.5)" }}
              >
                Answers: {answers}
              </p>
              <p
                className="text-[11px] mt-1"
                style={{ color: "rgba(255,255,255,0.4)" }}
              >
                {unlock}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
