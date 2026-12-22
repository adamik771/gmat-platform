/**
 * Recall-check answer reveal — markdown preprocessing.
 *
 * Recall checks are authored inline in chapter markdown as a one-line
 * blockquote: `> **Recall check.** {question} ({answer}) {optional coaching}`.
 * Showing the answer right next to the question defeats retrieval practice —
 * the whole point is to answer from memory FIRST. So before the markdown is
 * parsed, we split off the parenthetical answer and re-emit it on its own
 * blockquote line prefixed with REVEAL_SENTINEL, which the reader turns into a
 * "Reveal answer" toggle. Any coaching that followed the answer ("...pull this
 * from memory before peeking") stays visible alongside the question — only the
 * parenthetical answer is hidden.
 *
 * The answer is always the LAST top-level parenthetical group on the line: an
 * earlier group can't be the answer because a later paren would sit in its
 * tail. Question-internal parens (`(a)`, `8^(2/3)`) and the trailing coaching
 * are left visible. Two guards keep it from hiding the wrong thing:
 *   - academic citations — `(Author, 2006)`, `(… et al., …)` — are not answers;
 *   - if the coaching tail itself contains a paren, the "last paren" we found is
 *     inside the coaching, not the answer, so we leave the line untouched.
 * Self-test checks with no answer paren ("close the book and write these from
 * memory") have nothing to hide and are left exactly as authored.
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

// Only reading surfaces use this pass. Flashcards use transformRecallChecks
// directly: their IDs depend on the exact front and back of each recall check.
export function transformChapterPrompts(md: string): string {
  return transformRecallChecks(md).replace(
    /^((?:> *)?)(\*\*Self-explanation prompt\.\*\* +)(.+)$/gm,
    (_, prefix: string, label: string, body: string) => prefix + label + splitReflection(body, prefix)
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
