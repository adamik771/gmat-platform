"use client"

import { useState } from "react"
import StudentTour from "@/components/shared/StudentTour"
import { describePractice, type PracticeWeek as ScoreTrendPoint } from "@/lib/practice-trend"
import { TOPIC_TO_SET } from "@/lib/topic-chapter-map"
import Link from "next/link"
import dynamic from "next/dynamic"
import {
  ArrowRight,
  BarChart3,
  Brain,
  Clock,
  Gauge,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react"
import EmptyState from "@/components/shared/EmptyState"
import type { CalibrationReport } from "@/lib/calibration"
import type { Section } from "@/types"

export type { ScoreTrendPoint }

export interface TopicRow {
  topic: string
  section: Section
  attempts: number
  accuracy: number
}

export interface PacingRow {
  section: Section
  avgMin: number
  targetMin: number
  over: boolean
}

export interface DifficultyTimingRow {
  section: Section
  difficulty: string
  attempts: number
  avgMin: number
  accuracy: number
}

export interface ErrorPatternSummary {
  /** Correct + fast: efficient, the outcome you want. */
  efficient: number
  /** Correct + slow: labored — got it right but burned time. */
  labored: number
  /** Wrong + fast: rushed — panic, misread, skipped steps. */
  rushed: number
  /** Wrong + slow: stuck — conceptual gap even with extra time. */
  stuck: number
  totalLabelled: number
}

const CARD_BASE = "relative rounded-lg border border-white/[0.08] bg-[#0D0D0D] p-4 sm:p-6"
const EYEBROW = "text-xs font-semibold text-[#C9A84C]"

// Lazy-load the recharts chart so the ~97KB charting library stays out of the
// /analytics initial bundle and loads after the page hydrates. The placeholder
// reserves the chart's 240px height so there is no layout shift.
const ScoreTrajectoryChart = dynamic(() => import("./ScoreTrajectoryChart"), {
  ssr: false,
  loading: () => <div style={{ height: 240 }} aria-hidden="true" />,
})

export default function AnalyticsClient({
  owner,
  scoreTrend,
  topicRows,
  pacingRows,
  difficultyTimingRows,
  errorPatterns,
  calibration,
  hasData,
}: {
  owner: string
  scoreTrend: ScoreTrendPoint[]
  topicRows: TopicRow[]
  pacingRows: PacingRow[]
  difficultyTimingRows: DifficultyTimingRow[]
  errorPatterns: ErrorPatternSummary | null
  calibration: CalibrationReport | null
  hasData: boolean
}) {
  const [section, setSection] = useState<Section | "Overall">("Overall")
  const [expanded, setExpanded] = useState(false)
  const { latest, previous, points, seconds } = describePractice(scoreTrend, section)
  const topics = topicRows.filter(t => section === "Overall" || t.section === section)
  const displayedTopics = expanded ? topics : topics.slice(0, 5)
  const candidate = topics.filter(t => t.attempts >= 10 && t.accuracy < 75)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts)[0]
  const drill = candidate && TOPIC_TO_SET[candidate.topic]
  const paceLabel = (seconds: number | null) => seconds === null ? "" :
    ` · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} per question`
  const headline = points === null ? "Practice accuracy"
    : points === 0 ? "Accuracy held steady"
    : `Accuracy ${points > 0 ? "rose" : "fell"} by ${Math.abs(points)} percentage ${Math.abs(points) === 1 ? "point" : "points"}`
  const pace = seconds === null ? null : seconds === 0 ? "Time per question stayed the same."
    : `Each answer took ${Math.abs(seconds)} ${Math.abs(seconds) === 1 ? "second" : "seconds"} ${seconds > 0 ? "longer" : "less"} on average.`
  const nextMove = candidate
    ? `Your all-time accuracy here is ${candidate.accuracy}% across ${candidate.attempts} attempts. ${seconds !== null && seconds > 0
      ? "Try five questions. On each one, note where you hesitated and check how much time that step took."
      : "Redo one miss without the solution, then try a fresh question on the same skill."}`
    : points !== null && points < 0
    ? "Compare two recent misses. Did you choose the wrong method, or make a mistake applying it?"
    : "Try a mixed set to check whether you can choose the right method without a topic cue."

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <section aria-label="Weekly accuracy trajectory">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#f0f0f0]">Practice trends</h1>
          <div data-tour="section" role="group" aria-label="Section" className="flex max-w-full items-center gap-1">
            {(["Overall", "Quant", "Verbal", "DI"] as const).map(key => (
              <button type="button" key={key} aria-pressed={key === section}
                aria-label={key === "DI" ? "Data Insights" : key}
                onClick={() => { setSection(key); setExpanded(false) }}
                className="min-h-10 min-w-10 rounded-md px-2 text-[13px] font-medium text-[#b5b3ae] hover:text-[#f0f0f0] aria-pressed:bg-[#C9A84C]/15 aria-pressed:text-[#e8c97a] sm:px-4">
                {key === "DI" ? <><span className="sm:hidden">DI</span><span className="hidden sm:inline">Data Insights</span></> : key}
              </button>
            ))}
          </div>
          {owner && <StudentTour owner={owner} page="Analytics" />}
        </div>
        <div className="grid gap-y-6 pt-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(260px,1fr)] lg:gap-8">
          <div className="min-w-0">
            <div data-tour={latest ? "accuracy" : undefined} aria-live="polite">
              <p className="text-[13px] text-[#b5b3ae]">{section === "DI" ? "Data Insights" : section} · {latest ? `Week of ${latest.date} · ${latest.questions} answered${paceLabel(latest.seconds)}` : "Last 8 weeks"}</p>
              {latest && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 mt-2">
                  <strong data-tour-focus className="font-display text-[42px] font-semibold text-[#e8c97a] leading-tight">{latest.accuracy}%</strong>
                  <div>
                    <h2 className="text-base font-semibold text-[#f0f0f0]">{headline}</h2>
                    {pace && <p className="text-[13px] text-[#c0c0c0]">{pace}</p>}
                  </div>
                </div>
              )}
              {previous && (
                <p className="mt-2 text-xs text-[#b5b3ae]">
                  Week of {previous.date}: {previous.accuracy}% on {previous.questions} questions{paceLabel(previous.seconds)}.
                  {points === null && " Too few answers to compare reliably."}
                </p>
              )}
            </div>
            {previous ? (
              <div className="mt-5">
                <ScoreTrajectoryChart data={scoreTrend} section={section} />
                <div className="flex flex-wrap gap-4 text-xs text-[#b5b3ae]">
                  {section === "Overall" && Object.entries({ Overall: "#C9A84C", Quant: "#c0c0c0", Verbal: "#e8c97a", DI: "#3ecf8e" }).map(([label,color]) =>
                    <span key={label} className="inline-flex items-center gap-1.5">
                      <span className="w-4 border-t-2" style={{ borderColor: color, borderStyle: label === "Overall" ? "solid" : "dashed" }} />{label}
                    </span>
                  )}
                  <span className="ml-auto">Active weeks · Last 8 weeks · No replays</span>
                </div>
              </div>
            ) : (
              <p data-tour={latest ? undefined : "noRecent"} className="mt-4 text-sm text-[#b5b3ae]">
                {latest ? "One active week so far. A second week will give you a comparison." : "No scored practice in this view yet."}
              </p>
            )}
          </div>
          <aside className="border-t border-white/10 pt-5 lg:border-t-0 lg:border-l lg:pl-7 lg:pt-0">
            <p className="text-[13px] font-medium text-[#C9A84C]">Next practice</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-[#f0f0f0]">
              {candidate ? candidate.topic : points !== null && points < 0 ? "Review your misses" : "Mixed practice"}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#c0c0c0]">{nextMove}</p>
            <Link data-tour="next" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-md bg-[#C9A84C] px-4 text-sm font-semibold text-[#0b0b0a] hover:bg-[#e8c97a]"
              href={drill ? `/practice/session/${drill}` : candidate || (points !== null && points < 0) ? "/error-log" : "/test-builder"}>
              {drill ? "Practice this topic" : candidate || (points !== null && points < 0) ? "Open error log" : "Build a test"} <ArrowRight size={16} aria-hidden />
            </Link>
          </aside>
        </div>
      </section>

      <section className="border-t border-white/10 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 data-tour="topics" className="font-display text-2xl font-semibold text-[#f0f0f0]">Topic accuracy</h2>
          <p className="text-xs text-[#b5b3ae]">{section === "Overall" ? "All sections" : section} · All time · At least 5 attempts</p>
        </div>
        {topics.length > 0 ? (
          <div className="mt-4 divide-y divide-white/[0.06]">
            {displayedTopics.map(t => {
              const color = t.accuracy >= 75 ? "#3ecf8e" : t.accuracy >= 65 ? "#c9a84c" : "#ff6b6b"
              const slug = TOPIC_TO_SET[t.topic]
              return (
                <Link data-tour="topic" key={t.section + t.topic} href={slug ? `/practice/session/${slug}` : "/practice"}
                  className="group grid grid-cols-[minmax(0,1fr)_5rem_3.25rem_auto] items-center gap-2 py-3 text-sm sm:grid-cols-[minmax(10rem,1fr)_minmax(5rem,2fr)_6rem_4rem_auto] sm:gap-5">
                  <span className="text-[#f0f0f0] group-hover:text-[#e8c97a]">{t.topic}</span>
                  <span className="hidden h-1.5 rounded-full bg-white/10 sm:block">
                    <span className="block h-full rounded-full" style={{ width: t.accuracy+"%", backgroundColor: color }} />
                  </span>
                  <span className="text-right text-xs text-[#b5b3ae]">{t.attempts} attempts</span>
                  <strong className="text-right tabular-nums" style={{ color }}>{t.accuracy}%</strong>
                  <ArrowRight size={15} color="#C9A84C" aria-hidden />
                </Link>
              )
            })}
            {topics.length > 5 && (
              <button data-tour="expand" onClick={() => setExpanded(v => !v)} aria-expanded={expanded} className="pt-4 text-sm text-[#e8c97a]">
                {expanded ? "Show fewer topics" : `View all ${topics.length} topics`}
              </button>
            )}
          </div>
        ) : <p className="mt-3 text-sm text-[#b5b3ae]">No topics with enough attempts in this section.</p>}
      </section>

      <h2 className="border-t border-white/10 pt-6 font-display text-2xl font-semibold text-[#f0f0f0]">All sections · Detailed reports</h2>
      {/* Pacing */}
      <div className={CARD_BASE}>
          <p className={EYEBROW + " mb-2"}>Section Pacing</p>
          <h2 data-tour="pace" className="font-display text-xl sm:text-2xl font-semibold text-[#F0F0F0] tracking-[-0.01em] leading-[1.15]">
            Time per question
          </h2>
          <p className="mt-2 text-[13px] text-[#888888] leading-relaxed">
            Average vs. section target.
          </p>
          <div className="mt-6">
            {pacingRows.length > 0 ? (
              <div className="space-y-4">
                {pacingRows.map((p) => {
                  // Widest visible bar at 2× target (so over-target shows >50%
                  // of the track). Keeps the graphic meaningful even for a
                  // large blowup.
                  const widthPct = Math.min(
                    100,
                    (p.avgMin / (p.targetMin * 2)) * 100
                  )
                  const color = p.over ? "#FF4444" : "#3ECF8E"
                  return (
                    <div key={p.section} className="flex items-center justify-between">
                      <span className="text-[11px] uppercase tracking-[0.18em] text-[#C0C0C0] font-semibold w-12 flex-shrink-0">
                        {p.section}
                      </span>
                      <div className="flex-1 mx-4 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                      <div className="flex items-baseline gap-2 w-28 flex-shrink-0 justify-end">
                        <span
                          className="font-display text-base font-semibold tabular-nums"
                          style={{ color }}
                        >
                          {p.avgMin.toFixed(1)}m
                        </span>
                        <span className="text-[10px] text-[#888888] tabular-nums">
                          / {p.targetMin}m
                        </span>
                        {p.over ? (
                          <TrendingUp
                            className="w-3 h-3"
                            style={{ color }}
                            aria-label="over target"
                          />
                        ) : (
                          <TrendingDown
                            className="w-3 h-3"
                            style={{ color }}
                            aria-label="under target"
                          />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="Pacing needs more attempts"
                description="Average time per question appears once a section has at least 5 timed attempts."
                ctaHref="/practice"
                ctaLabel="Practice"
                size="sm"
              />
            )}
          </div>
      </div>

      {/* Calibration — confidence rating vs actual accuracy, pulled from
          ChapterReader's per-question confidence capture. */}
      {calibration && calibration.totalRated > 0 && (
        <div className={CARD_BASE}>
          <p className={EYEBROW + " mb-2"}>Calibration</p>
          <div className="flex items-start gap-3">
            <Brain
              className="w-5 h-5 mt-1 flex-shrink-0"
              style={{ color: "#C9A84C" }}
            />
            <div>
              <h2 data-tour="confidence" className="font-display text-xl sm:text-2xl font-semibold text-[#F0F0F0] tracking-[-0.01em] leading-[1.15]">
                Do you know what you{" "}
                <span className="font-display-italic" style={{ color: "#C9A84C" }}>
                  know?
                </span>
              </h2>
              <p className="mt-2 text-[13px] text-[#888888] leading-relaxed">
                Self-rated confidence on chapter check-questions vs. actual
                accuracy. Metacognition is one of the strongest predictors of
                test performance.
              </p>
            </div>
          </div>

          <div
            className="mt-6 p-4 rounded-xl text-[13px] leading-relaxed"
            style={{
              backgroundColor:
                calibration.verdict === "well-calibrated"
                  ? "rgba(62,207,142,0.06)"
                  : calibration.verdict === "overconfident"
                    ? "rgba(255,68,68,0.06)"
                    : calibration.verdict === "underconfident"
                      ? "rgba(201,168,76,0.06)"
                      : "rgba(255,255,255,0.03)",
              color:
                calibration.verdict === "well-calibrated"
                  ? "#3ECF8E"
                  : calibration.verdict === "overconfident"
                    ? "#FF4444"
                    : calibration.verdict === "underconfident"
                      ? "#C9A84C"
                      : "#C0C0C0",
              border: `1px solid ${
                calibration.verdict === "well-calibrated"
                  ? "rgba(62,207,142,0.18)"
                  : calibration.verdict === "overconfident"
                    ? "rgba(255,68,68,0.18)"
                    : calibration.verdict === "underconfident"
                      ? "rgba(201,168,76,0.22)"
                      : "rgba(255,255,255,0.08)"
              }`,
            }}
          >
            {calibration.headline}
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {calibration.tiers.map((tier) => {
              // Per-tier minimum sample. A 100% reading from "1/1
              // correct" was the page's most embarrassing analytics
              // bug — below MIN_TIER_SAMPLE we render a "collecting"
              // state instead of a percentage + delta.
              const MIN_TIER_SAMPLE = 5
              const enough = tier.total >= MIN_TIER_SAMPLE
              const pct =
                tier.total === 0 ? null : Math.round(tier.accuracy * 100)
              const ideal =
                tier.level === "high" ? 85 : tier.level === "med" ? 65 : 45
              const delta = enough && pct !== null ? pct - ideal : null
              return (
                <div
                  key={tier.level}
                  className="p-5 rounded-xl border border-white/[0.06] bg-[#0A0A0A]"
                >
                  <p className="text-[10px] uppercase tracking-[0.22em] text-[#888888] font-semibold mb-2">
                    {tier.label} confidence
                  </p>
                  {tier.total === 0 ? (
                    <p className="font-display text-3xl font-semibold text-[#888888]">
                      —
                    </p>
                  ) : !enough ? (
                    <>
                      <p className="font-display text-2xl font-semibold text-[#888888] leading-none">
                        Collecting
                      </p>
                      <p className="text-[11px] text-[#888888] mt-2 tabular-nums">
                        {tier.total} / {MIN_TIER_SAMPLE} rated
                      </p>
                      <div className="mt-2 h-1 rounded-full bg-white/[0.06] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (tier.total / MIN_TIER_SAMPLE) * 100
                              )
                            )}%`,
                            backgroundColor: "#C9A84C",
                          }}
                        />
                      </div>
                      <p className="text-[10px] text-[#666666] mt-2 italic leading-snug">
                        Need {MIN_TIER_SAMPLE - tier.total} more rated answer
                        {MIN_TIER_SAMPLE - tier.total === 1 ? "" : "s"} before
                        this tier reads cleanly.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-display text-4xl font-semibold text-[#F0F0F0] tabular-nums leading-none">
                        {pct}
                        <span className="text-lg font-normal text-[#888888]">
                          %
                        </span>
                      </p>
                      <p className="text-[11px] text-[#888888] mt-2">
                        {tier.correct} / {tier.total} correct
                        {delta !== null && (
                          <span
                            className="ml-2 font-semibold tabular-nums"
                            style={{
                              color:
                                Math.abs(delta) < 8
                                  ? "#3ECF8E"
                                  : delta > 0
                                    ? "#3ECF8E"
                                    : "#FF4444",
                            }}
                          >
                            {delta > 0 ? "+" : ""}
                            {delta} vs ideal
                          </span>
                        )}
                      </p>
                    </>
                  )}
                </div>
              )
            })}
          </div>
          <p className="text-[11px] text-[#888888] mt-4 leading-relaxed italic">
            Well-calibrated benchmarks: High ≈ 85%, Medium ≈ 65%, Low ≈ 45%.
            Close to those numbers = you know what you know. Far below on High
            = overconfident; far above on Low = second-guessing yourself.
          </p>
        </div>
      )}

      {/* Error pattern breakdown — efficient / labored / rushed / stuck */}
      {errorPatterns && errorPatterns.totalLabelled > 0 && (
        <div className={CARD_BASE}>
          <p className={EYEBROW + " mb-2"}>Tempo × accuracy</p>
          <h2 data-tour="patterns" className="font-display text-xl sm:text-2xl font-semibold text-[#F0F0F0] tracking-[-0.01em] leading-[1.15]">
            How you{" "}
            <span className="font-display-italic" style={{ color: "#C9A84C" }}>
              answered.
            </span>
          </h2>
          <p className="mt-2 text-[13px] text-[#888888] leading-relaxed">
            Descriptive, not diagnostic: each attempt is fast or slow only
            relative to how long YOU typically take on that section, and
            middle-tempo attempts aren&apos;t counted. Use it to spot where
            time went, not as a verdict on how you think.
          </p>
          <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">
            <PatternCard
              label="Efficient"
              description="Correct and fast for you."
              count={errorPatterns.efficient}
              total={errorPatterns.totalLabelled}
              tone="good"
            />
            <PatternCard
              label="Labored"
              description="Correct but slow for you."
              count={errorPatterns.labored}
              total={errorPatterns.totalLabelled}
              tone="warn"
            />
            <PatternCard
              label="Rushed"
              description="Wrong + fast for you."
              count={errorPatterns.rushed}
              total={errorPatterns.totalLabelled}
              tone="bad"
            />
            <PatternCard
              label="Stuck"
              description="Wrong + slow for you."
              count={errorPatterns.stuck}
              total={errorPatterns.totalLabelled}
              tone="bad"
            />
          </div>
        </div>
      )}

      {/* Per-difficulty timing — how long on easy vs hard in each section */}
      {difficultyTimingRows.length > 0 && (
        <div className={CARD_BASE}>
          <p className={EYEBROW + " mb-2"}>Time by Difficulty</p>
          <h2 data-tour="difficulty" className="font-display text-xl sm:text-2xl font-semibold text-[#F0F0F0] tracking-[-0.01em] leading-[1.15]">
            Easy, medium, hard.
          </h2>
          <p className="mt-2 text-[13px] text-[#888888] leading-relaxed">
            Average time and accuracy by difficulty within each section. If
            your easy-question times are high, you&apos;re leaving bankable
            minutes on the table; if your hard-question accuracy drops off a
            cliff, consider spending less time there and guessing.
          </p>
          <div className="mt-6 overflow-x-auto rounded-xl border border-white/[0.05]">
            <table className="w-full text-[13px]">
              <thead>
                <tr
                  className="text-left border-b border-white/[0.05]"
                  style={{ backgroundColor: "#0A0A0A" }}
                >
                  <th className="py-3 px-4 text-[10px] uppercase tracking-[0.18em] font-semibold text-[#888888]">
                    Section
                  </th>
                  <th className="py-3 px-4 text-[10px] uppercase tracking-[0.18em] font-semibold text-[#888888]">
                    Difficulty
                  </th>
                  <th className="py-3 px-4 text-[10px] uppercase tracking-[0.18em] font-semibold text-[#888888] text-right">
                    Attempts
                  </th>
                  <th className="py-3 px-4 text-[10px] uppercase tracking-[0.18em] font-semibold text-[#888888] text-right">
                    Avg Time
                  </th>
                  <th className="py-3 px-4 text-[10px] uppercase tracking-[0.18em] font-semibold text-[#888888] text-right">
                    Accuracy
                  </th>
                </tr>
              </thead>
              <tbody>
                {difficultyTimingRows.map((r) => (
                  <tr
                    key={`${r.section}|${r.difficulty}`}
                    className="border-b border-white/[0.04] last:border-0 transition-colors hover:bg-white/[0.02]"
                  >
                    <td className="py-3 px-4 text-[#F0F0F0]">{r.section}</td>
                    <td className="py-3 px-4 text-[#C0C0C0]">{r.difficulty}</td>
                    <td className="py-3 px-4 text-right text-[#C0C0C0] tabular-nums">
                      {r.attempts}
                    </td>
                    <td className="py-3 px-4 text-right text-[#F0F0F0] tabular-nums">
                      {r.avgMin.toFixed(1)}m
                    </td>
                    <td
                      className="py-3 px-4 text-right font-display font-semibold tabular-nums"
                      style={{
                        color:
                          r.accuracy >= 75
                            ? "#3ECF8E"
                            : r.accuracy >= 50
                              ? "#C9A84C"
                              : "#FF4444",
                      }}
                    >
                      {r.accuracy}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!hasData && <FirstRunState />}
    </div>
  )
}

function FirstRunState() {
  return (
    <div
      className="p-8 sm:p-10 rounded-2xl border border-white/[0.06] bg-[#0F0F0F] text-center"
      style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)" }}
    >
      <div
        className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-5"
        style={{
          backgroundColor: "rgba(201,168,76,0.12)",
          border: "1px solid rgba(201,168,76,0.28)",
        }}
      >
        <Sparkles className="w-6 h-6" style={{ color: "#C9A84C" }} />
      </div>
      <p className={EYEBROW + " mb-4"}>First run</p>
      <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F0F0F0] tracking-[-0.02em] leading-[1.1] mb-3">
        Analytics appear after your first{" "}
        <span className="font-display-italic" style={{ color: "#C9A84C" }}>
          practice session.
        </span>
      </h2>
      <p className="text-[14px] text-[#C0C0C0] leading-[1.75] max-w-md mx-auto mb-6">
        Every panel on this page updates automatically as you work through
        practice sets — topic accuracy, pacing, behaviour patterns, and
        calibration.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/practice"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 hover:opacity-90 hover:scale-[1.02]"
          style={{ backgroundColor: "#C9A84C", color: "#0A0A0A" }}
        >
          Start practicing
          <ArrowRight className="w-4 h-4" />
        </Link>
        <Link
          href="/mock"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold border transition-colors hover:border-white/[0.22]"
          style={{
            borderColor: "rgba(255,255,255,0.12)",
            color: "#F0F0F0",
          }}
        >
          Open the exam plan
        </Link>
      </div>
    </div>
  )
}

function PatternCard({
  label,
  description,
  count,
  total,
  tone,
}: {
  label: string
  description: string
  count: number
  total: number
  tone: "good" | "warn" | "bad"
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  const colour =
    tone === "good" ? "#3ECF8E" : tone === "warn" ? "#C9A84C" : "#FF4444"
  const Icon = tone === "good" ? Zap : tone === "warn" ? Clock : Gauge
  return (
    <div
      className="p-5 rounded-xl border bg-[#0A0A0A] transition-colors duration-300"
      style={{ borderColor: colour + "22" }}
    >
      <div className="flex items-center gap-2 mb-3">
        <Icon className="w-4 h-4" style={{ color: colour }} />
        <span
          className="text-[10px] uppercase tracking-[0.22em] font-semibold"
          style={{ color: colour }}
        >
          {label}
        </span>
      </div>
      <p className="font-display text-3xl font-semibold text-[#F0F0F0] tabular-nums leading-none">
        {count}
        <span className="text-sm font-normal text-[#888888]">
          {" · "}
          {pct}%
        </span>
      </p>
      <p className="text-[12px] text-[#888888] leading-snug mt-3">
        {description}
      </p>
    </div>
  )
}
