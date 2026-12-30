import type { Section } from "@/types"

export interface WeekSample {
  questions: number
  seconds: number | null
}

export interface PracticeWeek {
  weekKey: string
  weekLabel: string
  index: number
  overallAccuracy: number | null
  quant: number | null
  verbal: number | null
  di: number | null
  samples: Record<"Overall" | Section, WeekSample>
}

const metric = { Overall: "overallAccuracy", Quant: "quant", Verbal: "verbal", DI: "di" } as const

// Dates refer to active weeks, which need not be consecutive. Do not infer
// improvement from a tiny sample, or faster answers from missing time.
export function describePractice(weeks: PracticeWeek[], section: keyof typeof metric) {
  const key = metric[section]
  const active = weeks.flatMap(week => {
    const accuracy = week[key]
    return accuracy === null ? [] : [{ ...week.samples[section], accuracy, date: week.weekLabel }]
  })
  const latest = active.at(-1)
  const previous = active.at(-2)
  if (!latest || !previous || Math.min(latest.questions, previous.questions) < 10) {
    return { latest, previous, points: null, seconds: null }
  }
  return {
    latest, previous,
    points: latest.accuracy - previous.accuracy,
    seconds: latest.seconds === null || previous.seconds === null ? null : latest.seconds - previous.seconds,
  }
}
