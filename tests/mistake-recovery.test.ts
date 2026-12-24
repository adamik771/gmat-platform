import { describe, expect, it } from "vitest"
import { getAllChapters, getAllQuestions } from "@/lib/content"
import { loggedFocus, recoveryDrill, recoveryKind, recoveryQueue, type RecoveryAttempt } from "@/lib/mistake-recovery"
import { recoveryItems, recoveryReading } from "@/lib/recovery-material"

const base: RecoveryAttempt = {
  id: "arithmetic-q3", section: "Quant", outcome: "incorrect", elapsedMs: 90000,
  confident: false, lowConfidence: false, usedHint: false,
}

describe("mistake recovery", () => {
  it("puts a confident miss first, then misses, then uncertain or assisted correct answers", () => {
    const choices = recoveryQueue([
      { ...base, outcome:"correct" }, { ...base, outcome:"skipped", lowConfidence:true },
      { ...base, outcome:"correct", lowConfidence:true }, { ...base, elapsedMs:200000 },
      { ...base, confident:true }, { ...base, outcome:"correct", usedHint:true },
    ])
    expect(choices.map(c => c.index)).toEqual([4,3,2,5])
    expect(choices[1].href).toContain("recover=timing")
    expect(choices[2].href).toContain("recover=verify")
  })

  it("respects the student's recorded cause and rejects unknown modes", () => {
    expect(loggedFocus("CALC_SLIP")).toBe("calculation")
    expect(loggedFocus("TIME_SINK","R2")).toBe("misread")
    expect(loggedFocus("GI_UNITS","K2")).toBe("concept")
    expect(loggedFocus(null,"P2")).toBe("timing")
    expect(recoveryKind("__proto__")).toBeNull()
    expect(recoveryKind(["timing"])).toBeNull()
  })

  it("scales pacing targets to the actual set and stays inside the existing custom runner", () => {
    const ids = ["q1","q2","q3","q4"]
    expect(recoveryDrill("DI","Table Analysis",ids.slice(0,2),"timing")?.target).toBe("5:00")
    expect(recoveryDrill("Quant","Math",ids,"timing")?.count).toBe(3)
    expect(recoveryDrill("Quant","Math",ids,"calculation")?.count).toBe(2)
    expect(recoveryDrill("Verbal","CR",ids,"verify")?.href).toContain("/practice/session/custom?ids=q1&")
    expect(recoveryDrill("Quant","Math",[],"verify")).toBeNull()
  })

  const bank = getAllQuestions()
  const seed = bank.find(q=>q.id === base.id)!
  it("links a ratios exercise to the parts model, not the signed-numbers set where it appears", () => {
    expect(recoveryReading(seed,getAllChapters())?.href).toBe("/chapters/quant-18-ratios-proportions#ratio-fundamentals")
  })

  it("excludes the original, seen passages, duplicate stimuli, challenges and unavailable history", () => {
    const pool = [seed, ...["read","read","fresh","fresh","original"].map((context,i)=>({
      ...seed, id:"q"+i, context,
    })),{...seed,id:"held",challengeFor:"quant-18-ratios-proportions"}]
    const history = {lastSeen:new Map([["q0",123]]),errored:false}
    const ids = recoveryItems({...seed, context:"original"},pool,history)
    expect(ids).toHaveLength(1)
    expect(["q2","q3"]).toContain(ids[0])
    expect(recoveryItems(seed,bank,{...history,errored:true})).toEqual([])
    expect(recoveryItems(seed,bank,{...history,lastSeen:new Map(bank.map(q=>[q.id,123]))})).toEqual([])
  })
})
