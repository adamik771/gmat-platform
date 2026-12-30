"use client"

import { useState } from "react"
import Link from "next/link"
import { ChevronDown } from "lucide-react"
import { OfficialPractice } from "@/components/dashboard/OfficialPractice"
import type { PlannerInput } from "@/lib/weekly-planner"

function Accuracy({ total, correct }: { total: number; correct: number }) {
  return total ? <>{Math.round(100 * correct / total)}% <span className="text-xs text-[#b5b3ae]">({correct}/{total})</span></> : <>Pending</>
}

export default function PlanInsights({ owner, input }: { owner: string; input: PlannerInput }) {
  const [selected, select] = useState("")
  const rows = input.retentionScores
  const revisit = rows?.filter(r => r.revisit) ?? []
  const chapters = input.chapters.filter(ch => ch.hasSets && ch.section !== "General" && (!ch.ahead || ch.read))
  const current = chapters.find(c => c.key === selected) ??
    chapters.find(c => !c.ahead && c.read && revisit.some(r => c.key === "chapter-" + r.slug)) ??
    chapters.find(c => !c.ahead && c.read) ?? chapters.find(c => !c.ahead)
  const pace = Object.entries(input.pace ?? {})
  const summary = "flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 py-3 font-medium hover:text-[#e3c578] [&::-webkit-details-marker]:hidden [details[open]>&>svg]:rotate-180"
  return (
    <section aria-label="Practice and insights" className="mt-8 mb-3 text-sm leading-relaxed">
      <h2 className="pb-3">Practice and insights</h2>
      <div className="divide-y divide-white/10 border-y border-white/10">
        <details id="retention">
          <summary className={summary}>Seven-day retention{revisit.length > 0 && " · " + revisit.length + " to revisit"}<ChevronDown className="text-[#b5b3ae]" aria-hidden /></summary>
          <p className="mb-3 max-w-2xl text-[#b5b3ae]">First attempts on unseen practice questions, without hints. Each chapter’s first week starts with its first eligible question. Repeated passages and chapter exercises don’t count.</p>
          {!rows ? <p className="pb-4">Full history unavailable. No retention estimate this time.</p> :
            !rows.length ? <p className="pb-4">Complete a chapter test to start your comparison.</p> :
            <table className="mb-4 w-full table-fixed text-left text-sm tabular-nums">
              <thead><tr className="text-[#b5b3ae]"><th className="w-[44%]">Chapter</th><th>First week</th><th>Day 8+</th></tr></thead>
              <tbody>{rows.map(r => (
                <tr key={r.slug} className="border-t border-white/10">
                  <td className="py-3 pr-3 break-words"><Link href={"/chapters/" + r.slug} className="hover:underline">{r.title}</Link>
                    {r.revisit && <span className="block text-xs text-[#e8c97a]">Revisit</span>}</td>
                  <td><Accuracy {...r.initial} /></td><td><Accuracy {...r.delayed} /></td>
                </tr>
              ))}</tbody>
            </table>}
          <p className="mb-3 text-xs text-[#b5b3ae]">A drop of 15 percentage points or more with at least 3 questions on each side raises practice priority. Difficulty can differ between sets.</p>
        </details>
        <details id="pace">
          <summary className={summary}>Chapter timing · {pace.length ? "Personalised" : "Learning your pace"}<ChevronDown className="text-[#b5b3ae]" aria-hidden /></summary>
          <p className="mb-3 max-w-2xl text-[#b5b3ae]">Estimates start at 100 words per minute and 3 minutes per check. Reading includes examples. Checks include explanation review. Each estimate adjusts after 3 usable sections in that subject.</p>
          {pace.map(([section, value]) => <p className="mb-3" key={section}>
            <strong>{section}</strong> · {value.readingSamples >= 3 ? Math.round(100 / value.reading) + " words/min" : "Reading pending"}
            {" · "}{value.checkSamples >= 3 ? (value.check * 3).toFixed(1) + " min/check" : "Checks pending"}
          </p>)}
        </details>
        <details id="official-practice">
          <summary className={summary}>Official question practice<ChevronDown className="text-[#b5b3ae]" aria-hidden /></summary>
          {!chapters.length ? <p className="mb-3">Your first official set will appear when you reach a practice chapter.</p> :
            <select className="w-full max-w-lg rounded border border-white/20 bg-[#141414] p-2" aria-label="Practice chapter"
              value={current?.key ?? ""} onChange={e => select(e.target.value)}>
              {!current && <option disabled value="">Choose a chapter you’ve already read</option>}
              {chapters.map(ch => <option key={ch.key} value={ch.key}>{ch.title}</option>)}
            </select>}
          {current && current.section !== "General" && <OfficialPractice owner={owner} key={current.key} minutes={30}
            topic={{ ...current, slug: current.key.slice(8), section: current.section }} />}
        </details>
      </div>
    </section>
  )
}
