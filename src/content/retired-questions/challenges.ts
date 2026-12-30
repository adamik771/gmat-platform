import type { ChapterChallenge } from "../../lib/chapter-challenges"

// Immutable original for past attempts only.
export const retiredQuantChallenges: ChapterChallenge[] = [
  {
    challengeFor: "quant-03-estimation",
    section: "Quant",
    topic: "Problem-Solving Strategy",
    type: "Problem Solving",
    prompt: "Two square plots have areas of 10,201 and 9,997 square metres. A fence goes along one side of each plot. To the nearest centimetre, how much longer is the longer fence? (1 metre = 100 centimetres.)",
    options: ["101 cm","102 cm","103 cm","104 cm","204 cm"],
    correctAnswer: 1,
    explanation: "The longer side is 101 m. The shorter is just below 100 m. How far below? The missing area is 3, so the missing length is 3 divided by the sum of 100 and the shorter side.\n\nThat sum is just under 200. The missing length is therefore just OVER 0.015 m, or 1.5 cm. It is below 3/199 m, so the gap between the fences is just over 101.5 cm. Round up to 102. Treating the shorter side as exactly 100 loses the deciding centimetres.",
  },
]
