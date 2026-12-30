"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ExternalLink } from "lucide-react"
import { difficulties, issues, officialAssignment, type OfficialLog } from "@/lib/study-signals"
import type { Task } from "@/lib/weekly-planner"

type Topic = NonNullable<Task["officialTopic"]>

export function OfficialPractice({ owner, topic, minutes }: { owner: string; topic: Topic; minutes: number }) {
  const [saved, setSaved] = useState<OfficialLog>()
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [editing, setEditing] = useState(false)
  const router = useRouter()
  const last = saved ?? topic.lastOfficial
  const next = officialAssignment(topic.section, minutes, last)

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const data = {
      total: Number(form.get("total")), correct: Number(form.get("correct")),
      solve: Number(form.get("solve")), review: Number(form.get("review")),
      issue: form.get("issue") as OfficialLog["issue"], difficulty: form.get("difficulty") as OfficialLog["difficulty"],
    }
    if (data.correct > data.total) return setError("Correct answers cannot exceed the number attempted.")
    setPending(true)
    setError("")
    try {
      const res = await fetch("/api/study-signals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner, slug: topic.slug, kind: "official", data }),
      })
      const result = await res.json()
      if (!res.ok || !result.ok) throw new Error()
      setSaved({ ...data, at: result.at })
      setEditing(false)
      router.refresh()
    } catch {
      setError("Save not confirmed. Please retry.")
    } finally {
      setPending(false)
    }
  }

  const control = "block w-full min-w-0 rounded border border-white/20 bg-[#141414] p-2 text-sm text-white"
  return (
    <section className="my-3 min-w-0 space-y-2 border-l-2 border-[#c9a84c] pl-3 text-sm leading-relaxed">
      {last && <div role="status" className="text-[#c9c7bf]">
        {saved ? "Saved" : "Latest official set"} · {last.correct}/{last.total} correct ({Math.round(100 * last.correct / last.total)}%)
        {" · "}{last.solve} min solving · {last.review} min review · {last.difficulty}
        {last.issue !== "None" && " · " + last.issue}
      </div>}
      <strong className="block text-[#e8c97a]">{last ? "Next official set" : "Official practice"} · {topic.title}</strong>
      <div>{next.total} unseen {next.total === 1 ? "question" : "questions"} · {next.difficulty} · {next.solve} min solving · {next.review} min review</div>
      <div className="text-[#c9c7bf]">{next.tip}</div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <a className="inline-flex items-center gap-1 text-[#e8c97a]" href="https://www.mba.com/exam-prep/gmat-official-starter-kit" target="_blank" rel="noopener noreferrer">
          Official Starter Kit <ExternalLink size={14} />
        </a>
        {!editing && <button type="button" className="font-medium text-[#e8c97a] underline underline-offset-4" onClick={() => setEditing(true)}>
          Log official set
        </button>}
      </div>
      {editing && <form onSubmit={save} className="max-w-lg space-y-3 pt-2">
        <div className="text-xs text-[#bebbb4]">Only log official questions. This updates the latest set for this chapter, not your graded scores.</div>
        <fieldset disabled={pending} className="grid min-w-0 grid-cols-2 gap-3">
          {([["total", "Attempted", 1, 100], ["correct", "Correct", 0, 100],
            ["solve", "Solve (min)", 1, 360], ["review", "Review (min)", 0, 360]] as const).map(([name, label, min, max]) =>
            <label key={name}>{label}<input className={control} type="number" required min={min} max={max}
              name={name} defaultValue={name === "correct" ? undefined : next[name]} /></label>
          )}
          <label className="min-w-0">Difficulty<select className={control} name="difficulty" defaultValue={next.difficulty}>
            {difficulties.map(v => <option key={v}>{v}</option>)}
          </select></label>
          <label className="min-w-0">Main issue<select required className={control} name="issue" defaultValue="">
            <option value="" disabled>Select</option>{issues.map(v => <option key={v}>{v}</option>)}
          </select></label>
        </fieldset>
        {error && <div role="alert">{error}</div>}
        <div className="flex flex-wrap gap-4">
          <button disabled={pending} type="submit" className="rounded-md bg-[#e8c97a] px-4 py-2 font-semibold text-black">{pending ? "Saving..." : "Save official set"}</button>
          <button disabled={pending} type="button" onClick={() => { setError(""); setEditing(false) }}>Cancel</button>
        </div>
      </form>}
    </section>
  )
}
