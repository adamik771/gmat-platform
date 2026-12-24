import { pacingStatus } from "./pacing"
import type { Section } from "@/types"

type Attempt = {
  submitted: boolean
  confidence: "low" | "medium" | "high" | null
  elapsedMs: number
  hintsRevealed: number
}

// Eligibility deliberately has no access to the answer key.
export function blindQueue(attempts: Attempt[], questions: { section: Section }[]) {
  const eligible = attempts.flatMap((a, i) => a.submitted && !a.hintsRevealed ? [i] : [])
  const flagged = eligible.filter(i => {
    const a = attempts[i]
    return a.confidence === "low" || a.confidence === "medium" ||
      pacingStatus(a.elapsedMs, questions[i].section).state === "long"
  })
  return flagged.length ? flagged : eligible.filter(i => !attempts[i].confidence)
}

export function retryInsight(first: boolean, retry: boolean) {
  if (!first && retry) return "Missed, then correct. Check where time pressure or a decision got in the way."
  if (first && !retry) return "Correct, then changed. What made you doubt your first answer?"
  if (first) return "Correct both times. Check that you can explain why."
  return "Missed twice. Compare your method with the explanation before moving on."
}
