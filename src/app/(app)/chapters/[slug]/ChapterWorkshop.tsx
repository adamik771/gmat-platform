"use client"

import Link from "next/link"
import { SessionControls } from "@/components/dashboard/TodaySession"
import { useEffect, useState, type ReactNode } from "react"
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  Check,
  ChevronRight,
  ExternalLink,
  Flag,
  Target,
  X,
} from "lucide-react"
import {
  retentionDue,
  sameDeck,
  type ReviewRecord,
  type Records,
  type ReviewKind,
} from "@/lib/study-review"
import type { ReaderQuestion as Question } from "./ChapterReader"
import s from "./workshop.module.css"

type NewRecord = (value: ReviewRecord) => Promise<boolean>
type QuestionProps = { ReviewQuestion: (props: { q: Question }) => ReactNode }
type WorkshopProps = QuestionProps & {
  slug: string
  title: string
  section: string
  extra: Question[]
  challenge?: Question
  owner?: string | null
  initial: Records
  follow: Question[]
  latestSet: number | null
  renderSets: (
    records: Records,
    save: (key: ReviewKind, value: ReviewRecord) => Promise<boolean>
  ) => ReactNode
  openExercise: (
    label: string,
    questions: Question[],
    saved: ReviewRecord | undefined,
    save: NewRecord,
    close: () => void
  ) => ReactNode
}
const count = (r: ReviewRecord) => r.answers.filter(Boolean).length
const short = (q: Question) => q.subtopic || q.topic || q.type
export function Results({
  questions,
  record,
  ReviewQuestion,
}: QuestionProps & { questions: Question[]; record: ReviewRecord }) {
  const [expanded, expand] = useState<Record<number, boolean>>({})
  const [only, filter] = useState(false)
  const review = questions.map((q, i) => ({
    q,
    i,
    correct: record.answers[i],
    flag: record.flags.includes(i),
  }))
  const needs = review.filter((a) => !a.correct || a.flag)
  const first = needs.find((a) => !a.correct) ?? needs[0]
  return (
    <div className={s.results}>
      <h3>
        {count(record)} of {questions.length} correct
      </h3>
      <p>
        {first
          ? "Try question " +
            (first.i + 1) +
            " again before opening the solution."
          : "Every answer was correct. Try a new problem while the idea is fresh."}
      </p>
      {needs.length > 0 && needs.length < review.length && (
        <button className={s.text} onClick={() => filter(!only)}>
          {only ? "All questions" : "Misses and guesses (" + needs.length + ")"}
        </button>
      )}
      {(only ? needs : review).map(({ q, i, correct, flag }) => (
        <details
          className={s.solution}
          key={q.id}
          onToggle={(e) => {
            const value = e.currentTarget.open
            expand((prev) => ({ ...prev, [i]: value }))
          }}
        >
          <summary>
            <span>
              {i + 1}. {short(q)}
            </span>
            <b
              style={{
                color: correct
                  ? flag
                    ? "var(--read-gold)"
                    : "var(--read-success)"
                  : "var(--read-error)",
              }}
            >
              {correct ? flag ? <Flag /> : <Check /> : <X />}
              {!correct ? "Missed" : flag ? "Guessed" : "Correct"}
            </b>
            <ChevronRight />
          </summary>
          {expanded[i] && <ReviewQuestion q={q} />}
        </details>
      ))}
    </div>
  )
}
function Diagram() {
  return (
    <figure className={s.chart}>
      <svg
        viewBox="0 0 360 202"
        role="img"
        aria-label="Start at 100. A 20% gain brings you to 120. A 20% loss on 120 brings you to 96."
      >
        <defs>
          <pattern
            id="etch"
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(30)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="5"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </pattern>
          <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="white" offset="0" stopOpacity=".9" />
            <stop stopColor="white" offset="1" stopOpacity=".02" />
          </linearGradient>
          <mask id="tone">
            <rect width="100%" height="100%" fill="url(#fade)" />
          </mask>
        </defs>
        <g stroke="currentColor" strokeWidth=".7">
          {[52, 86, 120, 154, 188].map((y) => (
            <path key={y} opacity=".18" d={"M14 " + y + "H346"} />
          ))}
          {[40, 110, 180, 250, 320].map((x) => (
            <path key={x} opacity=".18" d={"M" + x + " 34V188"} />
          ))}
          <path d="M40 120H320" strokeDasharray="4 4" opacity=".75" />
        </g>
        <path
          d="M40 120L180 52L320 133.6V188H40Z"
          fill="url(#etch)"
          mask="url(#tone)"
          opacity=".72"
        />
        <path
          d="M40 120L180 52L320 133.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        {(
          [
            [40, 120, "100"],
            [180, 52, "120"],
            [320, 133.6, "96"],
          ] as const
        ).map(([x, y, n], i) => (
          <g key={x}>
            <circle
              cx={x}
              cy={y}
              r="5"
              fill="var(--read-bg)"
              stroke="currentColor"
              strokeWidth="2.6"
            />
            <text
              className={s.num}
              textAnchor="middle"
              x={x}
              y={i === 0 ? y - 20 : i === 1 ? y - 21 : y + 34}
            >
              {n}
            </text>
          </g>
        ))}
        <g
          fontSize="15"
          textAnchor="middle"
          fontWeight="550"
          fill="currentColor"
        >
          <text x="91" y="70" transform="rotate(-26 91 70)">
            +20%
          </text>
          <text x="267" y="76" transform="rotate(30 267 76)">
            −20%
          </text>
        </g>
      </svg>
    </figure>
  )
}

const guideTitles: Record<string, string> = {
  "quant-percents-ratios": "Percents and ratios",
  "reading-quant-02-arithmetic-foundations": "Arithmetic foundations",
  "quant-master-chapter": "Quantitative master chapter",
  "quant-formula-sheet": "Quant formula sheet",
  "verbal-strategy-guide": "Verbal strategy guide",
  "rc-deep-dive": "Reading comprehension deep dive",
  "cr-deep-dive": "Critical reasoning deep dive",
  "di-strategy-guide": "Data Insights strategy guide",
  "di-master-chapter": "Data Insights master chapter",
}
const response = {
  Method:
    "Revisit a worked example, cover it, then reconstruct just the first step.",
  Timing:
    "Redo your slowest question untimed and identify the first point where another approach would save time.",
  Execution:
    "Compare your work with the solution and find the first step that differs.",
  "No issues": "Check this skill on a different problem in a few days.",
}
function Activity({
  title,
  info,
  action,
  icon,
  open,
  children,
}: {
  title: string
  info: string
  action: string
  icon: ReactNode
  open: () => void
  children?: ReactNode
}) {
  return (
    <div className={s.set}>
      <button
        type="button"
        className={s.item}
        onClick={open}
        aria-expanded={!!children}
      >
        {icon}
        <span>
          <strong>{title}</strong>
          <small>{info}</small>
        </span>
        <b>{action}</b>
        <ChevronRight />
      </button>
      {children && <div className={s.panel}>{children}</div>}
    </div>
  )
}
export function ChapterWorkshop({
  ReviewQuestion,
  slug,
  title,
  section,
  extra: checkpoint,
  follow,
  owner,
  initial,
  challenge,
  latestSet,
  renderSets,
  openExercise,
}: WorkshopProps) {
  const [records, set] = useState(initial)
  const [open, toggle] = useState("")
  const [official, rate] = useState("")
  const [run, start] = useState<"full" | "later" | null>(null)
  const [failed, retry] = useState<{
    kind: ReviewKind
    value: ReviewRecord
  } | null>(null)
  const full = sameDeck(checkpoint, records.full)
  const later = sameDeck(follow, records.later)
  const due = retentionDue(records, latestSet)
  const [now, setNow] = useState(0)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setTimeout(tick, 0)
    const interval = setInterval(tick, 60000)
    window.addEventListener("focus", tick)
    return () => {
      clearTimeout(id)
      clearInterval(interval)
      window.removeEventListener("focus", tick)
    }
  }, [])
  useEffect(() => {
    if (location.hash !== "#retention-check") return
    const frame = requestAnimationFrame(() => toggle("later"))
    return () => cancelAnimationFrame(frame)
  }, [slug])
  const available = !!later || !!(due && now >= due)

  async function record(kind: ReviewKind, value: ReviewRecord) {
    const supplemental = kind === "full" || kind === "later"
    // Original sets keep their own authoritative history and resume path.
    if (!supplemental && !value.done) return true
    let ok = false
    try {
      const response = await fetch("/api/study-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, owner, kind, record: value }),
        keepalive: true,
      })
      ok = response.ok && (await response.json()).ok === true
    } catch {
      /* A failed save must not advance a checkpoint. */
    }
    if (!ok && supplemental) return false
    if (!supplemental)
      retry((prev) =>
        ok ? (prev?.kind === kind ? null : prev) : { kind, value }
      )
    set((prev) => ({ ...prev, [kind]: value }))
    return true
  }
  const percent = slug === "quant-19-percents"
  const show = (name: string) => toggle(open === name ? "" : name)
  const reading = percent
    ? ["quant-percents-ratios", "reading-quant-02-arithmetic-foundations"]
    : section === "Quant"
      ? ["quant-master-chapter", "quant-formula-sheet"]
      : section === "Verbal"
        ? [
            "verbal-strategy-guide",
            slug.includes("-rc-") ? "rc-deep-dive" : "cr-deep-dive",
          ]
        : ["di-strategy-guide", "di-master-chapter"]
  const mainAction = full?.done
    ? open === "full"
      ? "Hide results"
      : "Review results"
    : full
      ? "Resume checkpoint"
      : "Start checkpoint"
  const qs = run === "later" ? follow : checkpoint
  return (
    <section className={s.workshop} aria-label="Chapter review">
      <div className={s.top}>
        <div>
          <div className={s.label}>
            <Flag />
            End of chapter
          </div>
          <h2>Chapter review</h2>
          <p>{title}</p>
          {checkpoint.length === 8 && (
            <button
              className={s.primary}
              disabled={!owner}
              onClick={() => (full?.done ? show("full") : start("full"))}
            >
              {mainAction} ·{" "}
              {full?.done ? count(full) + " of 8 correct" : "8 questions"}{" "}
              <ArrowRight />
            </button>
          )}
        </div>
        {percent && <Diagram />}
      </div>
      {open === "full" && full?.done && (
        <Results
          ReviewQuestion={ReviewQuestion}
          questions={checkpoint}
          record={full}
        />
      )}
      <div className={s.heading}>Practice sets</div>
      {renderSets(records, record)}
      {failed && (
        <p role="alert">
          Answer review has not synced.{" "}
          <button
            className={s.text}
            onClick={() => record(failed.kind, failed.value)}
          >
            Retry
          </button>
        </p>
      )}
      <div className={s.heading}>Keep practising</div>
      {challenge && (
        <a href="#chapter-challenge" className={s.item}>
          <Target />
          <span>
            <strong>Advanced challenge</strong>
            <small>Apply this chapter’s ideas without hints.</small>
          </span>
          <b>1 question</b>
          <ChevronRight />
        </a>
      )}
      <Activity
        title="Official GMAT practice"
        info="Work through three unseen questions."
        icon={<BookOpenCheck />}
        action="15 min"
        open={() => show("official")}
      >
        {open === "official" && (
          <>
            <p>
              Find three {section} questions on this topic in your Official
              Guide or the free Starter Kit. Allow eight minutes to solve and
              seven to review. Keep full exams for mock days.
            </p>
            <a
              className={s.text}
              target="_blank"
              rel="noopener noreferrer"
              href="https://www.mba.com/exam-prep/gmat-official-starter-kit"
            >
              Open Starter Kit <ExternalLink />
            </a>
            <p>What got in the way, including on correct guesses?</p>
            <div className={s.choices}>
              {Object.keys(response).map((reason) => (
                <button
                  key={reason}
                  aria-pressed={reason === official}
                  onClick={() => rate(reason)}
                >
                  {reason}
                </button>
              ))}
            </div>
            {official && <p>{response[official as keyof typeof response]}</p>}
          </>
        )}
      </Activity>
      <div id="retention-check" className="scroll-mt-6">
        <SessionControls anchor="retention-check" />
        {follow.length > 0 && !!(due || later) && (
          <Activity
            title="Retention check"
            info={
              follow.length +
              " follow-up question" +
              (follow.length > 1 ? "s" : "")
            }
            icon={<CalendarDays />}
            action={later?.done ? "Results" : available ? "Ready" : "Scheduled"}
            open={() => show("later")}
          >
            {open === "later" &&
              (later?.done ? (
                <Results
                  ReviewQuestion={ReviewQuestion}
                  questions={follow}
                  record={later}
                />
              ) : (
                <>
                  {available ? (
                    <button className={s.primary} onClick={() => start("later")}>
                      {later ? "Resume" : "Start"} retention check <ArrowRight />
                    </button>
                  ) : (
                    <p>
                      Due{" "}
                      {new Date(due!).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                      })}{" "}
                      in your study plan.
                    </p>
                  )}
                </>
              ))}
          </Activity>
        )}
      </div>
      <Activity
        title="Supporting readings"
        info="Optional guides for a closer look."
        icon={<BookOpen />}
        action="2 guides"
        open={() => show("read")}
      >
        {open === "read" &&
          reading.map((id) => (
            <Link
              key={id}
              prefetch={false}
              className={s.text}
              href={"/guides/" + id + "?chapter=" + slug}
            >
              {guideTitles[id]}
              <ArrowRight />
            </Link>
          ))}
      </Activity>
      {run &&
        openExercise(
          run === "later" ? "Retention check" : "Chapter checkpoint",
          qs,
          run === "later" ? later : full,
          (value) => record(run, value),
          () => {
            start(null)
            toggle("")
          }
        )}
    </section>
  )
}
