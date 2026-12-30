"use client"

import Link from "next/link"
import { useState } from "react"
import { ArrowRight, BookOpen } from "lucide-react"
import type { Section } from "@/types"
import type { PracticeTarget } from "@/lib/practice-resume"
import { usePracticeTarget } from "@/components/shared/usePracticeCheckpoint"
import { recoveryDrill, recoveryKinds, type RecoveryKind } from "@/lib/mistake-recovery"

const prompts: Record<RecoveryKind, string> = {
  concept: "Find the first step you couldn’t explain. Read that part of the lesson, then close it and reconstruct the step from memory.",
  calculation: "Redo just the line where the numbers diverged. Estimate the sign and size first, then compare your calculation with the solution.",
  timing: "Find the step that took the longest. Choose a quicker first move and try it in Exam mode using the session timer.",
  misread: "Restate the question in your own words. Point to the condition, comparison or unit that rules out your original answer.",
  verify: "Before reading the solution, explain why your answer beats the closest alternative. Then test that reasoning on a different question.",
}

interface Props {
  initial: RecoveryKind
  section: Section
  topic: string
  prompt: string
  reading: { href: string; title: string } | null
  items: string[]
  unavailable: boolean
  resume: PracticeTarget
  owner: string
}

export default function RecoveryCoach({ initial, section, topic, prompt, reading, items, unavailable, resume, owner }: Props) {
  const checkpoint = usePracticeTarget(owner, resume)
  const [focus, setFocus] = useState(initial)
  const drill = recoveryDrill(section, topic, items, focus)
  return (
    <section aria-label="Targeted review" className="border-y border-white/10 py-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold">What needs work?</h2>
        <select className="rounded-md border border-white/20 bg-[#141414] px-3 py-2 text-sm text-[#e8c97a]"
          value={focus} aria-label="Review focus" onChange={e => setFocus(e.target.value as RecoveryKind)}>
          {Object.entries(recoveryKinds).map(([key, label]) => (
            (key !== "calculation" || section !== "Verbal") && <option key={key} value={key}>{label}</option>
          ))}
        </select>
      </div>
      <div aria-live="polite" className="space-y-3 text-[15px] leading-relaxed text-[#d2d0cb]">
        <p className="max-w-[68ch]">{prompts[focus]}</p>
        {focus === "misread" && (
          <blockquote className="whitespace-pre-line border-l-2 border-[#c9a84c] pl-4">
            {prompt.split(/\b(except|not|at least|at most|only|must|unless|exactly|least|most|each|per|before|after|distinct|positive|negative|integer)\b/gi)
              .map((part, i) => i % 2 ? <mark key={i} className="bg-[#c9a84c]/20 text-[#f5d688]">{part}</mark> : part)}
          </blockquote>
        )}
        {focus === "concept" && (reading ? (
          <Link href={reading.href} className="inline-flex items-center gap-2 text-[#e8c97a] hover:underline">
            <BookOpen className="shrink-0" size={16} /> {reading.title}
          </Link>
        ) : <a className="text-[#e8c97a]" href="#worked-solution">Read the worked solution</a>)}
        {checkpoint ? (
          <Link prefetch={false} href={checkpoint.href} className="block text-[#e8c97a]">Resume your unfinished session before starting a new set <ArrowRight className="inline" size={16} /></Link>
        ) : unavailable ? <p>Practice history couldn’t be verified. Refresh before starting a new set.</p>
          : drill ? (
            <div className="flex flex-wrap items-center gap-3">
              <Link href={drill.href} prefetch={false} className="inline-flex items-center gap-3 rounded-md bg-[#e4c678] px-4 py-3 text-sm font-semibold text-[#0b0b0a]">
                Try {drill.count} fresh {drill.count === 1 ? "question" : "questions"} <ArrowRight size={16} />
              </Link>
              <span className="text-sm">{topic}{drill.target && " · Aim for " + drill.target + " total"}</span>
            </div>
          ) : <p>No unseen matches left for this skill. Redo the original on paper before checking the solution.</p>}
      </div>
    </section>
  )
}
