import type { ParsedQuestion } from "./content"
import { quantChallenges } from "../content/challenges/quant.ts"
import { retiredQuantChallenges } from "../content/retired-questions/challenges.ts"
import { verbalChallenges } from "../content/challenges/verbal.ts"
import { diChallenges } from "../content/challenges/di.ts"

export type ChapterChallenge = Pick<ParsedQuestion,
  "section" | "topic" | "type" | "prompt" | "options" | "correctAnswer" |
  "explanation" | "context" | "chartSpec" | "twoPartColumns" | "twoPartCorrectAnswers"
> & { challengeFor: string; version?: number }

// One permanent identity per authored challenge. Never recycle a version for a
// new stem or answer key: saved attempts must continue to resolve by ID.
function asQuestion({ version = 1, ...item }: ChapterChallenge): ParsedQuestion {
  const setSlug = "challenge-" + item.challengeFor + "-v" + version
  return {
    ...item,
    id: setSlug + "-q1",
    number: 1,
    setSlug,
    subtopic: item.type === "Problem Solving" ? item.topic : item.type,
    difficulty: "Advanced",
    correctAnswerLetter: "ABCDE"[item.correctAnswer] ?? "",
    rawBody: item.prompt,
    hints: [],
    relatedReading: item.challengeFor,
  }
}

export const chapterChallenges = [...quantChallenges, ...verbalChallenges, ...diChallenges].map(asQuestion)
export const retiredChallenges = retiredQuantChallenges.map(asQuestion)
