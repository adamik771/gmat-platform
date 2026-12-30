/**
 * The chapter reader turns each answer into a separate blockquote paragraph
 * marked for ChapterAnswer. Keep this display pass separate from flashcard
 * identity: old review keys are derived from the original single-answer split.
 */

export const REVEAL_SENTINEL = "⦙REVEAL⦙"

// Match response cues at sentence boundaries, not the first question mark.
// Prompts can contain several questions, quoted questions and (a)/(b) labels.
const responseCues = [
  /^\((?:Because |Answers?: |Hint: |Fewer topics |The recommendation |Each spaced return |\d\S*: )/,
  /^If you can (?:say |explain |articulate |trace |picture |classify )/,
  /^If (?:you (?:wrote|said)|your (?:sentence mentions|answer is)) /,
  /^(?:Say the mechanism out loud|One sentence|Work it|Articulate the mechanism|Say it out loud): /,
  /^(?:Articulating the boundary|The items have no identity|Rephrasing helps only|Saying it aloud forces|Putting the reason in your own words|Can you name two independent reasons) /,
]

function splitReflection(body: string, prefix: string): string {
  const gap = "\n" + prefix.trimEnd() + "\n" + prefix
  for (const stop of body.matchAll(/[.!?][")]? +/g)) {
    const cut = stop.index + stop[0].length
    let answer = body.slice(cut)
    if (!responseCues.some(cue => cue.test(answer))) continue
    const prompt = body.slice(0, cut).trimEnd()
    // A follow-up exercise gets its own reveal, not a spoiler in the first.
    const pair = answer.match(/^\((Answers?: .+?)\) (Now apply them: .+)$/)
    if (pair) {
      return prompt + gap + REVEAL_SENTINEL + pair[1] + gap + splitReflection(pair[2], prefix)
    }
    if (answer.startsWith("(")) {
      const span = lastTopLevelParen(answer)
      if (!span) continue
      if (span.open === 0) answer = answer.slice(1, span.close) + answer.slice(span.close + 1)
    }
    // Emphasise the model response inside the surrounding coaching.
    answer = answer.replace(/^(If you can (?:say|explain(?: it as)?|articulate) )("[^"]+")/, "$1**$2**")
    if (answer.startsWith("Can you name two independent reasons ")) answer = "Hint: " + answer
    return prompt + gap + REVEAL_SENTINEL + answer
  }
  return body
}

// Some checks embed examples in the prompt instead of putting a model
// response after it. Move those examples without consuming math or citations.
function normalizeRecallExamples(body: string): string {
  return body
    .replace(
      /to estimate \((spread choices, [^)]+)\) and the two that tell you to compute exactly \((tight choices, [^)]+)\)\./,
      "to estimate and the two that tell you to compute exactly. (Estimate: $1. Compute exactly: $2.)"
    )
    .replace(/paragraph roles \((introduce, [^)]+)\)\./, "paragraph roles. ($1.)")
}

function splitRecall(raw: string, prefix: string): string {
  const body = normalizeRecallExamples(raw)
  const gap = "\n" + prefix.trimEnd() + "\n" + prefix
  const blocks: string[] = []
  let start = 0
  let depth = 0
  let open = 0
  // Only a standalone group after a sentence can answer it. In particular,
  // P(n, k), list labels and nested expressions must stay with their text.
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "(") {
      if (depth === 0) open = i
      depth++
    }
    if (body[i] !== ")") continue
    depth--
    if (depth < 0) return raw
    if (depth !== 0) continue
    const before = body.slice(start, open)
    if (!/[.!?]["”]? +$/.test(before)) continue
    const answer = body.slice(open + 1, i).trim()
    if (!answer || /^[A-Za-z0-9]$/.test(answer) || isCitation(answer)) continue
    // Keep a list of equations on separate lines inside the same disclosure.
    const response = answer.replace(/^Answers?: +/, "")
    const steps = response.split("; ")
    const formatted = steps.length >= 3 && steps.every(step => step.includes("="))
      ? steps.join(";  \n" + prefix)
      : response
    blocks.push(before.trim(), REVEAL_SENTINEL + formatted)
    start = i + 1
  }
  if (depth !== 0) return raw

  const tail = body.slice(start).trim()
  // A final application may have its own unparenthesized worked answer.
  const prose = tail.match(/^(.+?[.!?]) +((?:The answer: |If you said "|Yes — |Distances: ).+)$/)
  if (prose) {
    blocks.push(prose[1], REVEAL_SENTINEL + prose[2].replace(/^The answer: you /, "You "))
  } else if (blocks.length && tail) {
    // Keep instructions and unanswered follow-ups visible. Feedback can name
    // the solution (e.g. "medians are a sort move"), so reveal it with the answer.
    if (/^(?:Then explain|Say |Answer from memory|Pull this from memory|Before testing)/.test(tail) || /\?(?: |$)/.test(tail)) {
      blocks.push(tail)
    } else {
      blocks[blocks.length - 1] += "  \n" + prefix + tail
    }
  }
  return blocks.length ? blocks.join(gap) : raw
}

export function transformChapterPrompts(md: string): string {
  return md.replace(
    /^((?:> *)?)(\*\*(Recall check|Self-explanation prompt)\.\*\* +)(.+)$/gm,
    (_, prefix: string, label: string, kind: string, body: string) =>
      prefix + label + (kind === "Recall check" ? splitRecall(body, prefix) : splitReflection(body, prefix))
  )
}

/** Locate the last top-level balanced parenthetical group in `s`, matching
 *  depth so nested parens in the answer (e.g. `(2+1)(1+1)`) stay together. */
function lastTopLevelParen(s: string): { open: number; close: number } | null {
  const close = s.lastIndexOf(")")
  if (close < 0) return null
  let depth = 0
  for (let i = close; i >= 0; i--) {
    const ch = s[i]
    if (ch === ")") depth++
    else if (ch === "(") {
      depth--
      if (depth === 0) return { open: i, close }
    }
  }
  return null // unbalanced — bail
}

/** `(Roediger & Karpicke, 2006)` or `(Cepeda et al., 2006)` — a source
 *  citation in the coaching, not an answer to hide. */
function isCitation(answer: string): boolean {
  return /\b(19|20)\d{2}$/.test(answer) || /\bet al\./.test(answer)
}

// Compatibility for cardsFor: changing even the coaching here changes a
// student's stored review key. Readers must use transformChapterPrompts.
export function transformRecallChecks(md: string): string {
  return md
    .split("\n")
    .map((line) => {
      const m = line.match(/^(\s*>\s*)\*\*Recall check\.\*\*\s+(.*)$/)
      if (!m) return line
      const [, prefix, rawBody] = m
      const content = rawBody.trimEnd()

      const span = lastTopLevelParen(content)
      if (!span) return line // no parenthetical — self-test, leave inline
      const { open, close } = span
      if (open <= 0) return line // no question text before the paren

      const answer = content.slice(open + 1, close).trim()
      const before = content.slice(0, open).trimEnd()
      const after = content.slice(close + 1).trim()
      if (!answer || !before) return line
      if (/^[A-Za-z0-9]$/.test(answer)) return line // bare `(a)`/`(6)` list label, not an answer
      if (isCitation(answer)) return line // citation, not an answer
      if (/[()]/.test(after)) return line // stray paren in tail — not the answer

      // Keep the question plus any trailing coaching visible; hide only the
      // parenthetical answer behind the reveal toggle.
      const question = after ? `${before} ${after}` : before
      const blank = prefix.trimEnd() // the `>` for the blank blockquote line
      return `${prefix}**Recall check.** ${question}\n${blank}\n${prefix}${REVEAL_SENTINEL}${answer}`
    })
    .join("\n")
}
