import { useState } from "react"
import { ArrowRight, Check, ChevronLeft, ChevronRight, Minus, X } from "lucide-react"
import Link from "next/link"
import { reviewSummary } from "@/lib/practice-results"
import { recoveryQueue, type RecoveryAttempt } from "@/lib/mistake-recovery"

const outcomes = {
  correct: { icon: Check, color: "#3ECF8E", name: "Correct" },
  incorrect: { icon: X, color: "#FF6B6B", name: "Incorrect" },
  skipped: { icon: Minus, color: "#888888", name: "Skipped" },
}

const PAGE = 12

export default function ResultsOverview({
  rows, totalTime, formatTime, onReview, saved,
}: {
  rows: RecoveryAttempt[]
  saved: boolean
  totalTime: number
  formatTime: (milliseconds: number) => string
  onReview: (index: number) => void
}) {
  const [start, setStart] = useState(0)
  const [selected, select] = useState(0)
  const queue = saved ? recoveryQueue(rows) : []
  const item = queue[selected] ?? queue[0]
  const { correct, answered, skipped, misses, confidentMisses, priorityIndex, perfect } = reviewSummary(rows)
  const end = Math.min(start + PAGE, rows.length)
  const pageLength = end - start
  const columns = pageLength <= 7 ? "basis-0" : pageLength <= 10 ? "basis-1/5" : "basis-1/6"
  const longest = Math.max(1, ...rows.map(row => row.elapsedMs))
  const priority = priorityIndex === null ? null : priorityIndex + 1
  const accuracy = answered ? Math.round(correct / answered * 100) : null

  return (
    <section aria-label="Session summary" className="space-y-6">
      <div className="grid gap-5 border-y border-white/10 py-5 lg:grid-cols-[1fr_auto] lg:items-center">
        <div>
          <p className="text-sm text-[#b5b3ae]">Accuracy on submitted answers</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">
            <strong className="font-display text-[42px] font-semibold leading-tight text-[#e8c97a]">
              {accuracy === null ? "Not scored" : `${accuracy}%`}
            </strong>
            <div className="text-sm leading-6 text-[#c0c0c0] tabular-nums">
              <p>{answered > 0 && `${correct} of ${answered} correct`}{skipped > 0 && `${answered ? " · " : ""}${skipped} skipped`}</p>
              <p>{formatTime(totalTime)} total time</p>
            </div>
          </div>
        </div>
        {item ? (
          <div className="flex min-w-0 flex-wrap items-center gap-4">
            <div className="min-w-0">
              <label className="block text-sm font-semibold text-[#f0f0f0]" htmlFor="review-choice">Review next</label>
              <select id="review-choice" className="mt-2 max-w-full rounded-md border border-white/15 bg-[#131313] px-2 py-2 text-sm"
                value={selected} onChange={e => select(Number(e.target.value))}>
                {queue.map(({ index, reason }, i) => <option key={index} value={i}>Q{index+1} · {reason}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" className="py-2 text-sm text-[#d2d0cb] hover:underline" onClick={() => onReview(item.index)}>
                Review Q{item.index + 1}
              </button>
              <Link prefetch={false} href={item.href}
                className="inline-flex min-h-11 items-center gap-3 rounded-md bg-[#e4c678] px-4 text-sm font-semibold text-[#0b0b0a] hover:bg-[#e8c97a]">
                Work on this <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        ) : priority !== null ? (
          <div className="flex flex-wrap items-center gap-4">
            <div className="max-w-[32ch] text-sm leading-relaxed">
              <h2 className="font-semibold text-[#f0f0f0]">
                {confidentMisses ? "High-confidence miss" : misses ? "First missed question" : "Unanswered questions"}
              </h2>
              <p className="text-[#b5b3ae]">
                {confidentMisses ? `You felt sure about Q${priority}. Check which step led you off course.`
                  : misses ? `Compare your reasoning on Q${priority} with the solution.`
                  : "Skipped questions don’t count toward accuracy."}
              </p>
            </div>
            <button type="button" onClick={() => onReview(priority - 1)}
              className="inline-flex min-h-11 items-center gap-3 rounded-md bg-[#c9a84c] px-4 text-sm font-semibold text-[#0b0b0a] hover:bg-[#e8c97a]">
              {misses ? "Review" : "View"} Q{priority} <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        ) : perfect && <p className="text-sm text-[#3ecf8e]">All questions correct</p>}
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-[#f0f0f0]">Time per question</h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#c0c0c0]">
            {([["correct", correct], ["incorrect", misses], ["skipped", skipped]] as const).map(([key, count]) => {
              const { icon: Icon, color, name } = outcomes[key]
              return count > 0 && <span className="inline-flex items-center gap-1" key={key}>
                <Icon size={15} color={color} aria-hidden />{count} {name.toLowerCase()}
              </span>
            })}
          </div>
        </div>
        <div className="@container mt-4">
          <div className="flex flex-wrap gap-y-4">
            {rows.slice(start, end).map((row, offset) => {
              const number = start + offset + 1
              const { icon: Icon, color, name } = outcomes[row.outcome]
              const highlight = row.confident && row.outcome === "incorrect"
              const time = formatTime(row.elapsedMs)
              const label = `Q${number}: ${name}, ${time}${highlight ? ", high confidence" : ""}`
              return (
                <button key={number} type="button" aria-label={label} title={label}
                  onClick={() => onReview(number - 1)}
                  className={`group flex min-h-11 min-w-0 grow flex-col items-center gap-1 rounded-md py-2 text-[11px] tabular-nums hover:bg-white/5 focus-visible:outline-[#e8c97a] @xs:text-xs @2xl:basis-1/12 ${columns}`}>
                  <span className="text-[#c0c0c0]">{time}</span>
                  <span className="flex h-16 w-full items-end justify-center border-b border-white/15 @2xl:h-24">
                    <span className="w-1/3 max-w-8 rounded-t-sm opacity-85 group-hover:opacity-100"
                      style={{ backgroundColor: color, height: `max(2px, ${100 * row.elapsedMs / longest}%)` }} />
                  </span>
                  <span className={`inline-flex items-center gap-0.5 py-1 font-medium ${highlight ? "text-[#e8c97a] font-bold" : "text-[#f0f0f0]"}`}>
                    <Icon size={13} color={color} aria-hidden />{number}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        {rows.length > PAGE && (
          <div className="mt-2 flex items-center justify-end gap-2 text-xs text-[#c0c0c0]">
            <button aria-label="Previous questions" title="Previous questions" disabled={start === 0}
              className="p-3 disabled:opacity-40" onClick={() => setStart(start - PAGE)}><ChevronLeft size={16} /></button>
            <span aria-live="polite">{start + 1}–{end} of {rows.length}</span>
            <button aria-label="Next questions" title="Next questions" disabled={end === rows.length}
              className="p-3 disabled:opacity-40" onClick={() => setStart(start + PAGE)}><ChevronRight size={16} /></button>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-[13px] text-[#b5b3ae]">
          {(["correct", "incorrect"] as const).map(key => {
            const items = rows.filter(row => row.outcome === key)
            if (!items.length) return null
            const avg = items.reduce((sum, r) => sum + r.elapsedMs, 0) / items.length
            return <p key={key}>{outcomes[key].name} · {items.length === 1 ? "time" : "average"} <strong className="ml-1 tabular-nums text-[#f0f0f0]">{formatTime(avg)}</strong></p>
          })}
        </div>
      </div>
    </section>
  )
}
