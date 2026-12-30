import fs from "node:fs"
import path from "node:path"
import { parse as parseYaml } from "yaml"
import type { Difficulty, QuestionType, Section } from "@/types"
import type { ChartSpec } from "./chart-spec"
import { chapterChallenges, retiredChallenges } from "./chapter-challenges.ts"
import { practiceOrder, previousDeck } from "./question-revisions.ts"
import {
  TEST_CAPS,
  COMING_SOON_CHAPTERS,
  OMITTED_CHAPTERS,
  resolveChapterAssignment,
} from "./practice-tests-map.ts"

// Base directory for all markdown content
const CONTENT_ROOT = path.join(process.cwd(), "src", "content")

// ---------- Types for parsed content ----------

export interface ParsedFrontmatter {
  [key: string]: string
}

export type HintLevel = "nudge" | "strategy" | "setup"

export interface ParsedHint {
  level: HintLevel
  text: string
}

export interface ParsedQuestion {
  id: string
  /** An optional transfer exercise, not part of any fixed drill or graded set. */
  challengeFor?: string
  number: number
  section: Section
  topic: string
  subtopic: string
  difficulty: Difficulty
  type: QuestionType
  prompt: string
  /** Shared passage / set / tab context for grouped questions (RC passages, MSR sets). */
  context?: string
  /** Slug of the source markdown file (e.g. "reading-comprehension"). */
  setSlug: string
  options: string[]
  correctAnswer: number
  correctAnswerLetter: string
  explanation: string
  /** Optional progressive hints in order: nudge → strategy → setup. When
   *  present, the session runner exposes a "Hint" button that reveals one
   *  level at a time. Empty when no hints are authored. */
  hints: ParsedHint[]
  rawBody: string
  /** Two-Part Analysis: column headers (the two "roles"). Present only for TPA questions. */
  twoPartColumns?: string[]
  /** Two-Part Analysis: the correct row index for each column. Same length as twoPartColumns. */
  twoPartCorrectAnswers?: number[]
  /** Graphics Interpretation: structured chart spec parsed from a fenced
   *  chart JSON block. Present only for migrated GI questions; rendered by
   *  QuestionChart instead of a prose description. */
  chartSpec?: ChartSpec
  // ---------- Standardized 6-section explanation fields ----------
  // Present in bulk-rewritten questions (QUESTION_TAXONOMY format). Optional
  // because legacy questions and grouped passages may not carry them yet.
  /** One-line strategic move — the fastest GMAT-strategic approach. */
  fastestPath?: string
  /** Per-choice trap analysis. Keys are A-F (TPA has a 6th row); correct slot is omitted. */
  mistakeAnalysis?: Partial<Record<"A" | "B" | "C" | "D" | "E" | "F", string>>
  /** Named primary trap pattern this question deploys. */
  commonTrap?: string
  /** Generalizable lesson — what the student should take away. */
  takeaway?: string
  /** Slug of the primary reading chapter that teaches this skill. */
  relatedReading?: string
  // ---------- Curriculum-aligned taxonomy fields (optional) ----------
  // Present only in curriculum-aligned files (`questions/curriculum/*.md`).
  /** Reading subchapter address, e.g. "q1.1.method". */
  subchapter?: string
  /** Specific skill the question trains, kebab-case slug. */
  skill?: string
  /** Trap-type slug from the curriculum's trap inventory. */
  trapType?: string
  /** Target solving time for an elite scorer (seconds). */
  estTimeSeconds?: number
  /** Reading-chapter slugs the student should already know. */
  prerequisite?: string[]
}

export interface ParsedLesson {
  slug: string
  module: number
  title: string
  description: string
  section: Section | "General"
  duration: number
  content: string
}

export interface ParsedGuide {
  slug: string
  title: string
  description: string
  section: Section | "General"
  type: string
  content: string
}

// ---------- Frontmatter parser (no dependencies) ----------

function parseFrontmatter(raw: string): { frontmatter: ParsedFrontmatter; body: string } {
  if (!raw.startsWith("---")) {
    return { frontmatter: {}, body: raw }
  }

  const closeIndex = raw.indexOf("\n---", 3)
  if (closeIndex === -1) {
    return { frontmatter: {}, body: raw }
  }

  const headerBlock = raw.slice(3, closeIndex).trim()
  const body = raw.slice(closeIndex + 4).replace(/^\n+/, "")

  const frontmatter: ParsedFrontmatter = {}
  for (const line of headerBlock.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const colonIndex = trimmed.indexOf(":")
    if (colonIndex === -1) continue
    const key = trimmed.slice(0, colonIndex).trim()
    const value = trimmed.slice(colonIndex + 1).trim().replace(/^["']|["']$/g, "")
    frontmatter[key] = value
  }

  return { frontmatter, body }
}

// ---------- Utility ----------

function sectionFromString(value: string | undefined): Section {
  if (value === "Quant" || value === "Verbal" || value === "DI") return value
  return "Quant"
}

function difficultyFromString(value: string | undefined): Difficulty {
  const normalized = (value ?? "").trim().toLowerCase()
  if (normalized === "easy" || normalized === "beginner") return "Beginner"
  // Canonical content vocabulary is Easy / Medium / Hard, but a few questions
  // were authored with top-tier aliases ("Challenge") or a between-tier label
  // ("Medium-Hard"). Without these cases they fall through to the Intermediate
  // default below, silently downgrading the bank's hardest items — which
  // mis-stratifies the per-chapter practice-test difficulty mixes, the mock
  // target-tier pools, and per-difficulty timing analytics. Map any
  // harder-than-medium label up to Advanced.
  if (
    normalized === "hard" ||
    normalized === "advanced" ||
    normalized === "challenge" ||
    normalized === "medium-hard" ||
    normalized === "medium hard"
  ) {
    return "Advanced"
  }
  return "Intermediate"
}

function questionTypeFromString(value: string | undefined): QuestionType {
  const allowed: QuestionType[] = [
    "Problem Solving",
    "Data Sufficiency",
    "Critical Reasoning",
    "Reading Comprehension",
    "Data Insights",
    "Multi-Source Reasoning",
    "Table Analysis",
    "Graphics Interpretation",
    "Two-Part Analysis",
  ]
  if (value && (allowed as string[]).includes(value)) return value as QuestionType
  return "Problem Solving"
}

function letterToIndex(letter: string): number {
  const code = letter.trim().toUpperCase().charCodeAt(0)
  return Math.max(0, code - 65) // A=0, B=1, ...
}

// ---------- Question parser ----------

/**
 * Questions inside a file are separated by `---` lines and start with `## Qn`.
 * Each question block contains:
 *   **difficulty:** Medium
 *   **type:** Problem Solving
 *   **topic:** Linear Equations
 *
 *   <prompt text...>
 *
 *   - A) option
 *   - B) option
 *   ...
 *
 *   **answer:** B
 *   **explanation:** <text>
 */
function parseQuestionBlock(
  block: string,
  section: Section,
  topLevelTopic: string,
  fileSlug: string,
  context: string | undefined
): ParsedQuestion | null {
  // Match both "## Q1" and "### Q1" (nested inside passage/set headers).
  // Consume the full header line so any trailing text like "(Set 1 — Tech
  // Company Revenue)" is dropped rather than leaking into the prompt.
  const headerMatch = block.match(/^#{2,3}\s+Q(\d+)[^\n]*/m)
  if (!headerMatch) return null
  const questionNumber = parseInt(headerMatch[1], 10)

  // Field keys come in two flavors. SINGLE-LINE keys are structural fields
  // that can appear *before* the prompt — table-analysis is "prompt-first",
  // with difficulty/type/topic ahead of the prompt — so capturing them across
  // lines would let `**topic:**` swallow the prompt and options. MULTI-LINE
  // keys are the rich explanation fields, always authored at the tail after
  // the options; they may span paragraphs, lists, and tables so an explanation
  // can render as real markdown. For all-single-line content the two passes
  // produce exactly the same result as the previous single-line parser.
  const SINGLE_LINE_KEYS =
    "difficulty|type|topic|answer|hint_nudge|hint_strategy|hint_setup|related_reading|subchapter|skill|trap_type|est_time_seconds|prerequisite"
  const MULTI_LINE_KEYS = "explanation|fastest_path|common_trap|takeaway|mistake_[a-z]"
  const ALL_KEYS = `${SINGLE_LINE_KEYS}|${MULTI_LINE_KEYS}`
  const meta: Record<string, string> = {}
  // Single-line fields: value is the remainder of the line (original behavior).
  const singleLineRegex = new RegExp(
    `\\*\\*(${SINGLE_LINE_KEYS}):\\*\\*\\s*([^\\n]*)`,
    "gi"
  )
  for (const match of block.matchAll(singleLineRegex)) {
    const key = match[1].toLowerCase()
    if (!meta[key]) meta[key] = match[2].trim()
  }
  // Multi-line fields: capture lazily up to the next `**field:**` marker at the
  // start of a line, or the end of the block. First occurrence wins.
  const multiLineRegex = new RegExp(
    `\\*\\*(${MULTI_LINE_KEYS}):\\*\\*[ \\t]*([\\s\\S]*?)\\s*(?=\\n\\*\\*(?:${ALL_KEYS}):\\*\\*|$)`,
    "gi"
  )
  for (const match of block.matchAll(multiLineRegex)) {
    const key = match[1].toLowerCase()
    if (!meta[key]) meta[key] = match[2].trim()
  }
  // Progressive hints — optional. Authors can add any subset of
  // `**hint_nudge:**`, `**hint_strategy:**`, `**hint_setup:**` to a
  // question. Order is fixed (nudge → strategy → setup) so the UI
  // always reveals the smallest useful push first.
  const hints: ParsedHint[] = []
  for (const level of ["nudge", "strategy", "setup"] as const) {
    const text = meta[`hint_${level}`]
    if (text && text.length > 0) hints.push({ level, text })
  }

  // Standardized 6-section explanation fields — optional. Authored on a
  // per-question basis; surfaced through ParsedQuestion so analytics
  // (diagnostic report, error-log) can render structured feedback
  // without re-parsing the markdown.
  const mistakeAnalysis: Partial<Record<"A" | "B" | "C" | "D" | "E" | "F", string>> = {}
  for (const letter of ["a", "b", "c", "d", "e", "f"] as const) {
    const text = meta[`mistake_${letter}`]
    if (text && text.length > 0) {
      mistakeAnalysis[letter.toUpperCase() as "A" | "B" | "C" | "D" | "E" | "F"] = text
    }
  }
  const hasMistakeAnalysis = Object.keys(mistakeAnalysis).length > 0

  // Curriculum taxonomy fields — optional, present only on curriculum-
  // aligned questions. `prerequisite` is comma-separated; we split it
  // here so consumers see a string[] consistently. `est_time_seconds`
  // gets coerced to a positive integer; falsey values stay undefined.
  const prerequisiteRaw = meta.prerequisite
  const prerequisite =
    prerequisiteRaw && prerequisiteRaw.length > 0
      ? prerequisiteRaw.split(",").map((s) => s.trim()).filter(Boolean)
      : undefined
  const estTimeSecondsRaw = meta.est_time_seconds
  const estTimeSecondsParsed = estTimeSecondsRaw
    ? parseInt(estTimeSecondsRaw, 10)
    : NaN
  const estTimeSeconds =
    Number.isFinite(estTimeSecondsParsed) && estTimeSecondsParsed > 0
      ? estTimeSecondsParsed
      : undefined

  // Options (lines starting with "- A)" through "- E)")
  const optionRegex = /^-\s+([A-E])\)\s*(.+)$/gm
  const options: string[] = []
  for (const match of block.matchAll(optionRegex)) {
    options.push(match[2].trim())
  }

  // Build prompt: everything between the header + meta and the first option,
  // dropping the meta lines themselves. Works for both "meta-first" blocks
  // (## Qn → meta → prompt → options) and "prompt-first" blocks like
  // table-analysis (## Qn → prose/table → meta → prompt → options).
  //
  // The prompt must ALSO stop at the first tail field. Questions without
  // "- A)" option lines (Two-Part Analysis — options come from the pipe
  // table) otherwise extend the prompt to the end of the block, and the
  // line-level filter below only drops the MARKER lines of multi-paragraph
  // fields — every 95-question TPA prompt was shipping its full worked
  // explanation and the answer-announcing sentence to students before they
  // answered.
  const firstOptionIdx = block.search(/^-\s+[A-E]\)/m)
  const firstTailFieldIdx = block.search(
    /^\*\*(?:answer|explanation|fastest_path|common_trap|takeaway|mistake_[a-z]|hint_nudge|hint_strategy|hint_setup|related_reading):\*\*/im
  )
  const candidateEnds = [firstOptionIdx, firstTailFieldIdx].filter((i) => i !== -1)
  const promptEndIdx = candidateEnds.length > 0 ? Math.min(...candidateEnds) : block.length
  const bodyAfterHeader = block.slice(headerMatch.index! + headerMatch[0].length, promptEndIdx)
  const promptLines = bodyAfterHeader
    .split("\n")
    .filter(
      (line) =>
        !/^\*\*(difficulty|type|topic|answer|explanation|hint_nudge|hint_strategy|hint_setup|fastest_path|common_trap|takeaway|related_reading|mistake_[a-z]|subchapter|skill|trap_type|est_time_seconds|prerequisite)/i.test(
          line.trim()
        )
    )
  let prompt = promptLines.join("\n").replace(/^\n+/, "").replace(/\n+$/, "").trim()

  // Continued questions in flat Table-Analysis / Graphics-Interpretation sets
  // open with a pointer line such as "Same table as Q1." / "Same graph as Q3."
  // / "Same scatter plot as Q5." Those questions inherit the shared table or
  // chart through `context` (assembled in parseQuestionFile), so the pointer is
  // redundant on screen — strip it so only the question-specific text remains.
  // Guarded by `context` so it never touches a standalone or lead question; the
  // "Same … as Q<n>" shape doesn't occur in RC/MSR prompts that also carry
  // context.
  if (context) {
    prompt = prompt
      .replace(/^\s*Same\s+[^\n]*?\bas\s+Q\d+\b[^\n]*(?:\n+|$)/i, "")
      .trim()
  }

  // ---------- Graphics Interpretation chart block ----------
  // GI questions carry their chart as a fenced ```chart JSON block. Parse it
  // into a ChartSpec and strip it from the prompt so QuestionChart renders
  // the graphic instead of leaving raw JSON in the question text.
  let chartSpec: ChartSpec | undefined
  const chartMatch = prompt.match(/```chart\s*\n([\s\S]*?)\n```/)
  if (chartMatch) {
    try {
      const parsed = JSON.parse(chartMatch[1]) as Partial<ChartSpec>
      if (
        parsed &&
        typeof parsed.type === "string" &&
        Array.isArray(parsed.data) &&
        parsed.data.length > 0
      ) {
        chartSpec = parsed as ChartSpec
      }
    } catch {
      // Malformed chart JSON — leave chartSpec undefined; the rest of the
      // prompt still renders so the question isn't lost.
    }
    prompt = prompt.replace(chartMatch[0], "").replace(/\n{3,}/g, "\n\n").trim()
  }

  // "Continued" GI questions carry the set's chart in their shared CONTEXT
  // (the lead question's body), not their own prompt. Extract it the same
  // way: strip the fence from the context — it used to render as a
  // multi-thousand-pixel raw-JSON strip in every runner — and adopt the
  // parsed spec when this question has no chart of its own.
  if (context) {
    const ctxChartMatch = context.match(/```chart\s*\n([\s\S]*?)\n```/)
    if (ctxChartMatch) {
      if (!chartSpec) {
        try {
          const parsed = JSON.parse(ctxChartMatch[1]) as Partial<ChartSpec>
          if (
            parsed &&
            typeof parsed.type === "string" &&
            Array.isArray(parsed.data) &&
            parsed.data.length > 0
          ) {
            chartSpec = parsed as ChartSpec
          }
        } catch {
          // Malformed chart JSON — leave chartSpec undefined.
        }
      }
      context = context
        .replace(ctxChartMatch[0], "")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
      if (context.length === 0) context = undefined
    }
  }

  // ---------- Two-Part Analysis table detection ----------
  // TPA questions have a pipe table in the prompt instead of - A) through - E)
  // options. When detected, we parse the table into structured data, strip it
  // from the prompt, and set `options` to the row labels so the question passes
  // the "playable" filter in the session page.
  let twoPartColumns: string[] | undefined
  let twoPartCorrectAnswers: number[] | undefined

  if (options.length === 0) {
    const tableLines = prompt.match(/^\s*\|.+\|$/gm)
    if (tableLines && tableLines.length >= 3) {
      const splitRow = (line: string) =>
        line.split("|").map((s) => s.trim()).slice(1, -1)

      const headerCells = splitRow(tableLines[0])
      // tableLines[1] is the separator row (---|---|---)
      const dataRows = tableLines.slice(2).map(splitRow)

      const cols = headerCells.slice(1).filter((c) => c.length > 0)
      const rows = dataRows.map((cells) => cells[0]).filter((r) => r.length > 0)

      if (cols.length >= 2 && rows.length >= 2) {
        twoPartColumns = cols

        // Strip the pipe table from the prompt so the UI renders it as a
        // custom interactive grid instead of inline markdown.
        let strippedPrompt = prompt
        for (const line of tableLines) {
          strippedPrompt = strippedPrompt.replace(line, "")
        }
        prompt = strippedPrompt.replace(/\n{3,}/g, "\n\n").trim()

        // Set options to the row labels so the question is "playable".
        options.push(...rows)

        // Parse the answer string to find the correct row index for each column.
        // Answer format: "Key1 = Value1, Key2 = Value2" or "Key1 = Value1; Key2 = Value2".
        // Split on ";" or on a "," that begins a new "key = value" pair. The
        // lookahead `[^,]*=` matches when the next comma-delimited segment
        // contains "=", which (a) splits even when the key starts with a digit
        // (e.g. "70% solution = 4") and (b) does NOT split inside values that
        // carry their own commas (e.g. "$60,000", whose inner segment "000" has
        // no "=" before the next comma).
        const answerRaw = meta.answer ?? ""
        const answerParts = answerRaw.split(/;\s*|,\s*(?=[^,]*=)/)
        const correctIndices: number[] = []
        for (const part of answerParts) {
          const eqIdx = part.indexOf("=")
          if (eqIdx === -1) continue
          const value = part.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "")
          const normalizedValue = value.toLowerCase()
          // Prefer an exact (normalized) row match. Only fall back to prefix
          // matching when no row equals the value, so that a value like "55"
          // resolves to the row "55" rather than the row "5" (whose prefix it
          // shares); likewise "4,000" must not collapse onto "4".
          let rowIdx = rows.findIndex((row) => row.toLowerCase() === normalizedValue)
          if (rowIdx === -1) {
            rowIdx = rows.findIndex((row) => {
              const normalizedRow = row.toLowerCase()
              return normalizedRow.startsWith(normalizedValue) || normalizedValue.startsWith(normalizedRow)
            })
          }
          if (rowIdx !== -1) correctIndices.push(rowIdx)
        }
        twoPartCorrectAnswers =
          correctIndices.length === cols.length ? correctIndices : undefined
      }
    }
  }

  const answerLetter = (meta.answer ?? "A").trim().toUpperCase().charAt(0)

  // On the GMAT Focus Edition, Data Sufficiency lives ONLY in Data Insights.
  // Some quant technique banks (backsolving, number-properties, …) author
  // DS-format drills, and inheriting the file's `section: Quant` leaked them
  // into every Quant-only pool (test builder, quant mock sections, error-log
  // section filter). The question's own type wins over the file frontmatter.
  const questionType = questionTypeFromString(meta.type)
  const effectiveSection: Section =
    questionType === "Data Sufficiency" ? "DI" : section

  return {
    id: `${fileSlug}-q${questionNumber}`,
    number: questionNumber,
    section: effectiveSection,
    topic: topLevelTopic,
    subtopic: meta.topic ?? topLevelTopic,
    difficulty: difficultyFromString(meta.difficulty),
    type: questionType,
    prompt,
    context,
    setSlug: fileSlug,
    options,
    correctAnswer: twoPartCorrectAnswers ? -1 : letterToIndex(answerLetter),
    correctAnswerLetter: twoPartCorrectAnswers ? "" : answerLetter,
    explanation: meta.explanation ?? "",
    hints,
    rawBody: block.trim(),
    twoPartColumns,
    twoPartCorrectAnswers,
    chartSpec,
    fastestPath: meta.fastest_path || undefined,
    mistakeAnalysis: hasMistakeAnalysis ? mistakeAnalysis : undefined,
    commonTrap: meta.common_trap || undefined,
    takeaway: meta.takeaway || undefined,
    relatedReading: meta.related_reading || undefined,
    subchapter: meta.subchapter || undefined,
    skill: meta.skill || undefined,
    trapType: meta.trap_type || undefined,
    estTimeSeconds,
    prerequisite,
  }
}

/**
 * Extract the shared reference material from the *lead* question of a flat
 * `## Qn (Set N — Title)` set (Table Analysis, Graphics Interpretation). In
 * these files the lead question carries the table or chart description inline,
 * sitting between the `## Qn` header line and the first `**field:**` metadata
 * marker. The "continued" questions in the same set only say "Same table as
 * Q1." and have no data of their own, so they inherit this block as `context`.
 *
 * Returns the trimmed reference (description + any pipe table), or undefined
 * when nothing precedes the metadata.
 */
function extractFlatSetReference(block: string): string | undefined {
  const headerMatch = block.match(/^##\s+Q\d+[^\n]*/m)
  if (!headerMatch) return undefined
  const afterHeader = block.slice(headerMatch.index! + headerMatch[0].length)
  // The reference ends at the first metadata field. `difficulty`/`type`/`topic`
  // always lead the metadata block in these files; matching any structural key
  // keeps this robust if the order ever changes.
  const metaMatch = afterHeader.match(
    /^\*\*(?:difficulty|type|topic|answer):\*\*/im
  )
  const ref = (metaMatch ? afterHeader.slice(0, metaMatch.index) : afterHeader).trim()
  return ref.length > 0 ? ref : undefined
}

/**
 * Split a question chunk into one sub-block per `## Qn` / `### Qn` header.
 *
 * Questions are normally `---`-separated, and `parseQuestionBlock` only reads
 * the *first* header in whatever it's handed. So if a file is missing the `---`
 * between two adjacent questions, both land in the same chunk and the second is
 * silently dropped — while the first absorbs the second's options and
 * explanation (e.g. a 5-option question rendering with 10 options A–E twice).
 *
 * This is the structural backstop against that: by cutting on each header line
 * we guarantee every authored question is parsed even when its separator is
 * missing, instead of failing silently. Any preamble before the first header
 * (already-stripped group context, or a flat-set's inline table) stays with the
 * first sub-block. With 0 or 1 header the input is returned unchanged, so this
 * is a no-op for correctly-separated content.
 */
function splitOnQuestionHeaders(text: string): string[] {
  const headerIndices: number[] = []
  for (const match of text.matchAll(/^#{2,3}\s+Q\d+[^\n]*$/gm)) {
    headerIndices.push(match.index!)
  }
  if (headerIndices.length <= 1) return [text]
  const parts: string[] = []
  for (let i = 0; i < headerIndices.length; i++) {
    const start = i === 0 ? 0 : headerIndices[i]
    const end = i + 1 < headerIndices.length ? headerIndices[i + 1] : text.length
    parts.push(text.slice(start, end))
  }
  return parts
}

function parseQuestionFile(filePath: string): ParsedQuestion[] {
  // Normalize CRLF → LF so the `\n---\n` splitter and header regexes work
  // regardless of how a content file was saved/uploaded.
  const raw = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n")
  const { frontmatter, body } = parseFrontmatter(raw)
  const section = sectionFromString(frontmatter.section)
  const topic = frontmatter.topic ?? "General"
  const fileSlug = path.basename(filePath, ".md")

  // Split body by horizontal rules that separate questions
  const blocks = body.split(/\n---+\n/)
  const parsed: ParsedQuestion[] = []
  // Running context for grouped questions (RC passages, MSR sets). Reset each
  // time we hit a new `## Passage N:` or `## Set N:` header; carried forward
  // to every `### Qn` block until the next header.
  let currentContext: string | undefined = undefined
  // Running shared reference for flat `## Qn (Set N — Title)` sets (TA, GI).
  // Set when a lead question is seen; consumed by the set's "continued"
  // questions. Kept separate from `currentContext` (grouped RC/MSR) because the
  // two formats never co-occur in one file but the parser is shared.
  let flatSetReference: string | undefined = undefined
  for (const block of blocks) {
    // If this block opens a new group, capture the context prose (everything
    // before the first `### Qn` in the block) and reset the running context.
    const groupHeaderMatch = block.match(/^##\s+(?:Passage|Set)\s+[^\n]+/m)
    if (groupHeaderMatch) {
      const firstQuestionInBlock = block.search(/^###\s+Q\d+/m)
      currentContext = (firstQuestionInBlock === -1 ? block : block.slice(0, firstQuestionInBlock)).trim()
    }

    if (!/^#{2,3}\s+Q\d+/m.test(block)) continue

    // Flat "## Qn (Set N — Title[, continued])" sets used by Table Analysis and
    // Graphics Interpretation. Accepts both numbered ("Set 1 — …") and
    // unnumbered ("Set — …") headers. The lead question holds the table/chart
    // inline (it renders everywhere, including the tutor, which only sees the
    // prompt); each continued question inherits that reference as `context`.
    let contextForBlock = currentContext
    const flatSetMatch = block.match(/^##\s+Q\d+\s*\(Set\b(.*)\)/m)
    if (flatSetMatch) {
      if (/continued/i.test(flatSetMatch[1])) {
        // Continued questions authored since 2026-06 re-inline the set's
        // exhibit in their own body (self-contained by design, so a question
        // renders correctly wherever the test dealer places it). Inheriting
        // the lead's reference on top of that rendered the same table twice
        // in one view — so only inherit when the block carries no exhibit of
        // its own.
        contextForBlock = extractFlatSetReference(block)
          ? undefined
          : flatSetReference
      } else {
        flatSetReference = extractFlatSetReference(block)
        contextForBlock = undefined
      }
    } else if (!groupHeaderMatch) {
      // A standalone `## Qn` (no Set marker) ends any running flat-set
      // reference so it can't leak into later unrelated standalone questions.
      flatSetReference = undefined
    }

    // For grouped formats, strip the context prefix so parseQuestionBlock sees
    // only the question. For simple `## Qn` blocks, the block is unchanged.
    const questionOnly = (() => {
      if (!groupHeaderMatch) return block
      const firstQuestionIdx = block.search(/^###\s+Q\d+/m)
      return firstQuestionIdx === -1 ? block : block.slice(firstQuestionIdx)
    })()

    // Parse each header-delimited sub-block. Normally there is exactly one, so
    // this is identical to parsing `questionOnly` directly; the split only
    // matters when a `---` separator is missing, recovering the would-be-dropped
    // question instead of merging it into its predecessor.
    for (const sub of splitOnQuestionHeaders(questionOnly)) {
      const question = parseQuestionBlock(sub, section, topic, fileSlug, contextForBlock)
      if (question) parsed.push(question)
    }
  }
  return parsed
}

// ---------- Public loaders ----------

// Module-level memo: the question bank (~1,900 items across the markdown
// files) is parsed once per process and reused. Several pages and the adaptive
// engine call getAllQuestions()/getQuestionsByIds() many times per render;
// without this, each call re-read and re-regex-parsed every file. Content is
// filesystem-static at runtime (same tradeoff as practiceChapterGroupsCache:
// editing a question .md in dev needs a server restart to take effect).
let allQuestionsCache: ParsedQuestion[] | null = null

export function getAllQuestions(): ParsedQuestion[] {
  if (allQuestionsCache) return allQuestionsCache
  const questionsDir = path.join(CONTENT_ROOT, "questions")
  if (!fs.existsSync(questionsDir)) return []

  const results: ParsedQuestion[] = []
  for (const sectionDir of fs.readdirSync(questionsDir)) {
    const sectionPath = path.join(questionsDir, sectionDir)
    if (!fs.statSync(sectionPath).isDirectory()) continue
    for (const file of fs.readdirSync(sectionPath)) {
      if (!file.endsWith(".md")) continue
      results.push(...parseQuestionFile(path.join(sectionPath, file)))
    }
  }
  results.push(...chapterChallenges)
  allQuestionsCache = results
  return results
}

let historyQuestions: ParsedQuestion[] | undefined

/** Old prompts and answer keys are for explicit lookups, never new pools. */
export function getQuestionsForHistory(): ParsedQuestion[] {
  if (historyQuestions) return historyQuestions
  const dir = path.join(CONTENT_ROOT, "retired-questions")
  const archived = fs.readdirSync(dir)
    .filter(file => file.endsWith(".md"))
    .flatMap(file => parseQuestionFile(path.join(dir, file)))
  historyQuestions = [...getAllQuestions(), ...archived, ...retiredChallenges]
  return historyQuestions
}

export function getQuestionsBySection(section: Section): ParsedQuestion[] {
  return getAllQuestions().filter((question) => !question.challengeFor && question.section === section)
}

export function getQuestionsByTopic(topic: string): ParsedQuestion[] {
  return getAllQuestions().filter(
    (question) => question.topic.toLowerCase() === topic.toLowerCase() ||
      question.subtopic.toLowerCase() === topic.toLowerCase()
  )
}

export function getQuestionsByDifficulty(difficulty: Difficulty): ParsedQuestion[] {
  return getAllQuestions().filter((question) => question.difficulty === difficulty)
}

export function getQuestionsBySetSlug(slug: string): ParsedQuestion[] {
  // DS-format items inside quant technique banks parse as section DI (see
  // parseQuestionBlock), but a topic drill serves its whole bank file — so a
  // Quant-branded drill would still deal DS. On GMAT Focus, DS lives only in
  // Data Insights: the DS bank's own drill is the only set that serves it.
  // Those items stay reachable via the DI test-builder pool, DI mocks, the
  // review queue, and the error log.
  return getAllQuestions().filter(
    (question) =>
      !question.challengeFor &&
      question.setSlug === slug &&
      (question.type !== "Data Sufficiency" || slug === "data-sufficiency")
  )
}

/**
 * Resolve a list of question ids to full ParsedQuestion records, preserving
 * the input order. Ids that don't resolve are silently skipped — caller is
 * expected to handle the possibly-shorter output (e.g. the /practice/session/custom
 * route falls back to an empty state).
 */
export function getQuestionsByIds(ids: readonly string[]): ParsedQuestion[] {
  if (ids.length === 0) return []
  const byId = new Map<string, ParsedQuestion>()
  for (const q of getQuestionsForHistory()) byId.set(q.id, q)
  const out: ParsedQuestion[] = []
  for (const id of ids) {
    const q = byId.get(id)
    if (q) out.push(q)
  }
  return out
}

export function getAllLessons(): ParsedLesson[] {
  const lessonsDir = path.join(CONTENT_ROOT, "lessons")
  if (!fs.existsSync(lessonsDir)) return []

  const lessons: ParsedLesson[] = []
  for (const file of fs.readdirSync(lessonsDir)) {
    if (!file.endsWith(".md")) continue
    const raw = fs.readFileSync(path.join(lessonsDir, file), "utf8")
    const { frontmatter, body } = parseFrontmatter(raw)
    const sectionRaw = frontmatter.section ?? "General"
    const section: Section | "General" =
      sectionRaw === "Quant" || sectionRaw === "Verbal" || sectionRaw === "DI" ? sectionRaw : "General"
    lessons.push({
      slug: path.basename(file, ".md"),
      module: parseInt(frontmatter.module ?? "0", 10),
      title: frontmatter.title ?? "Untitled",
      description: frontmatter.description ?? "",
      section,
      duration: parseInt(frontmatter.duration ?? "0", 10),
      content: body,
    })
  }
  return lessons.sort((a, b) => a.module - b.module)
}

export function getLessonBySlug(slug: string): ParsedLesson | null {
  return getAllLessons().find((lesson) => lesson.slug === slug) ?? null
}

export function getLessonByModule(moduleNumber: number): ParsedLesson | null {
  return getAllLessons().find((lesson) => lesson.module === moduleNumber) ?? null
}

export function getAllGuides(): ParsedGuide[] {
  const guidesDir = path.join(CONTENT_ROOT, "guides")
  if (!fs.existsSync(guidesDir)) return []

  const guides: ParsedGuide[] = []
  for (const file of fs.readdirSync(guidesDir)) {
    if (!file.endsWith(".md")) continue
    const raw = fs.readFileSync(path.join(guidesDir, file), "utf8")
    const { frontmatter, body } = parseFrontmatter(raw)
    const sectionRaw = frontmatter.section ?? "General"
    const section: Section | "General" =
      sectionRaw === "Quant" || sectionRaw === "Verbal" || sectionRaw === "DI" ? sectionRaw : "General"
    guides.push({
      slug: path.basename(file, ".md"),
      title: frontmatter.title ?? "Untitled",
      description: frontmatter.description ?? "",
      section,
      type: frontmatter.type ?? "reference",
      content: body,
    })
  }
  return guides
}

export function getGuideBySlug(slug: string): ParsedGuide | null {
  return getAllGuides().find((guide) => guide.slug === slug) ?? null
}

// ---------- Stats helpers ----------

export interface QuestionSetSummary {
  slug: string
  section: Section
  topic: string
  count: number
}

/**
 * Groups all parsed questions by their source file, returning one summary per
 * markdown file (slug, section, topic, and question count). Useful for the
 * practice page, which lists one card per available question set.
 */
export function getQuestionSets(): QuestionSetSummary[] {
  const bySlug = new Map<string, QuestionSetSummary>()
  for (const question of getAllQuestions()) {
    if (question.challengeFor) continue
    const slug = question.id.replace(/-q\d+$/, "")
    const existing = bySlug.get(slug)
    if (existing) {
      existing.count++
    } else {
      bySlug.set(slug, {
        slug,
        section: question.section,
        topic: question.topic,
        count: 1,
      })
    }
  }
  const sectionOrder: Record<Section, number> = { Quant: 0, Verbal: 1, DI: 2 }
  return Array.from(bySlug.values()).sort((a, b) => {
    if (a.section !== b.section) return sectionOrder[a.section] - sectionOrder[b.section]
    return a.topic.localeCompare(b.topic)
  })
}

export interface ContentStats {
  totalQuestions: number
  totalLessons: number
  totalGuides: number
  byQuestionSection: Record<Section, number>
  byQuestionDifficulty: Record<Difficulty, number>
}

// ---------- Chapters (structured content with embedded micro-quizzes) ----------

/**
 * A single section inside a chapter. Sections render sequentially in the
 * chapter reader; micro-quiz breaks ("check_question_ids") interrupt the
 * reading flow to test the concept just taught.
 *
 * Types:
 *   - `pretest`   — questions shown BEFORE any reading (pretesting effect)
 *   - `reading`   — prose with an optional micro-quiz at the end
 *   - `summary`   — end-of-chapter recap, no questions
 */
export interface ChapterSection {
  id: string
  type: "pretest" | "reading" | "summary"
  title: string
  intro?: string
  body: string
  checkQuestionIds: string[]
  pretestQuestionIds: string[]
}

export interface ChapterProblemSet {
  difficulty: "easy" | "medium" | "hard"
  /** Map from target GMAT total → accuracy threshold (%). */
  targetAccuracyByScore: Record<string, number>
  questionIds: string[]
  /** Only for restoring unfinished runs created before an editorial pin swap. */
  previousQuestionIds?: string[]
}

/** Planning allowance, not measured student time. Work through examples at
 * about 100 words/min, then solve and review each inline check (~2 + 1 min).
 * Graded sets and the optional challenge have separate practice blocks. */
export function chapterStudyMinutes(
  sections: ChapterSection[],
  progress?: {
    sectionsRead?: Record<string, boolean>
    questions?: Record<string, { submitted?: boolean }>
  },
  pace?: { reading: number; check: number }
) {
  let words = 0
  const pending = new Set<string>()
  for (const s of sections) {
    if (progress?.sectionsRead?.[s.id]) continue
    words += ((s.intro ?? "") + " " + s.body).match(/\S+/g)?.length ?? 0
    for (const id of [...s.pretestQuestionIds, ...s.checkQuestionIds]) {
      if (!progress?.questions?.[id]?.submitted) pending.add(id)
    }
  }
  if (!words && !pending.size) return 0
  const minutes = words / 100 * (pace?.reading ?? 1) + pending.size * 3 * (pace?.check ?? 1)
  return Math.max(15, 5 * Math.ceil(minutes / 5))
}

export interface ParsedChapter {
  slug: string
  title: string
  /** "General" is reserved for the cross-section welcome chapter at the top
   *  of the guided path; everything else is a real exam section. */
  section: Section | "General"
  /** Keep the original density classification independent of time spent on checks. */
  editorialMinutes: number
  estimatedMinutes: number
  /** Approximate reading length in pages, derived from the section word count
   *  (~400 words/page). Shown in the UI instead of a time estimate so students
   *  read at their own pace rather than racing an implied clock. */
  estimatedPages: number
  prerequisites: string[]
  summary?: string
  sections: ChapterSection[]
  problemSets: ChapterProblemSet[]
}

interface ChapterFrontmatter {
  slug: string
  title: string
  section: Section | "General"
  estimated_minutes: number
  prerequisites?: string[]
  summary?: string
  sections: Array<{
    id: string
    type: "pretest" | "reading" | "summary"
    title: string
    intro?: string
    check_question_ids?: string[]
    pretest_question_ids?: string[]
  }>
  problem_sets: {
    easy?: RawProblemSet
    medium?: RawProblemSet
    hard?: RawProblemSet
  }
}

interface RawProblemSet {
  target_accuracy_by_score: Record<string, number>
  question_ids: string[]
  previous_question_ids?: string[]
}

/**
 * Parse a chapter markdown file. Format:
 *
 *   ---
 *   <YAML frontmatter with nested sections + problem_sets>
 *   ---
 *
 *   ## @section-id
 *   (markdown reading body for that section)
 *
 *   ## @next-section-id
 *   ...
 *
 * Bodies are matched to the frontmatter's `sections` array by `id`. Sections
 * without a matching body block (e.g., pretest sections that are pure
 * question lists) get an empty body.
 */
function parseChapterFile(filepath: string): ParsedChapter | null {
  const raw = fs.readFileSync(filepath, "utf8")
  const fmMatch = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/)
  if (!fmMatch) return null

  let fm: ChapterFrontmatter
  try {
    fm = parseYaml(fmMatch[1]) as ChapterFrontmatter
  } catch {
    return null
  }

  const bodyRaw = fmMatch[2]

  // Split body on `## @<section-id>` headers.
  const sectionRegex = /^##\s*@([a-z0-9-]+)\s*$/gm
  const bodyByid = new Map<string, string>()
  const matches = [...bodyRaw.matchAll(sectionRegex)]
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]
    const id = m[1]
    const start = m.index! + m[0].length
    const end = i + 1 < matches.length ? matches[i + 1].index! : bodyRaw.length
    bodyByid.set(id, bodyRaw.slice(start, end).trim())
  }

  const sections: ChapterSection[] = (fm.sections ?? []).map((s) => ({
    id: s.id,
    type: s.type,
    title: s.title,
    intro: s.intro,
    body: bodyByid.get(s.id) ?? "",
    checkQuestionIds: s.check_question_ids ?? [],
    pretestQuestionIds: s.pretest_question_ids ?? [],
  }))

  const problemSets: ChapterProblemSet[] = (
    ["easy", "medium", "hard"] as const
  )
    .filter((d) => fm.problem_sets?.[d])
    .map((d) => ({
      difficulty: d,
      targetAccuracyByScore: fm.problem_sets![d]!.target_accuracy_by_score,
      questionIds: fm.problem_sets![d]!.question_ids,
      previousQuestionIds: fm.problem_sets![d]!.previous_question_ids ??
        previousDeck(fm.problem_sets![d]!.question_ids),
    }))

  // Reading length in pages from the section prose (~400 words/page), so the UI
  // can show "~N pages" rather than a time estimate that pressures students.
  const wordCount = sections.reduce(
    (sum, s) => sum + (s.body ? s.body.trim().split(/\s+/).filter(Boolean).length : 0),
    0
  )
  const estimatedPages = Math.max(1, Math.round(wordCount / 400))

  return {
    slug: fm.slug,
    title: fm.title,
    section: fm.section,
    editorialMinutes: fm.estimated_minutes,
    estimatedMinutes: chapterStudyMinutes(sections),
    estimatedPages,
    prerequisites: fm.prerequisites ?? [],
    summary: fm.summary,
    sections,
    problemSets,
  }
}

// Recommended cross-section learning path. Eases students in from the
// simplest foundations (signed numbers, fractions, the strategy methods),
// then rotates Quant -> Verbal -> DI so every section is built in parallel,
// progressing easy -> hard within each section, with the advanced and
// timing chapters last. This is the single source of truth for global
// chapter order: it drives the guided-path chapters page, per-chapter
// practice grouping, and chapter prev/next navigation. Any chapter not
// listed here falls to the end (alphabetical) so new files never disappear.
//
// The cross-section weave is proportional (Quant:Verbal:DI ~ 29:20:6), so
// every section runs the full length of the path instead of one clumping at
// the end (previously the 8 RC chapters + late CR walled up as ~13 Verbal
// chapters in a row once Quant/DI were exhausted). Within each section the
// easy->hard sequence is preserved; only the interleaving across sections is
// tuned. When adding chapters, keep all three streams spread to the end --
// don't append a section's new chapters as a trailing block.
const CHAPTER_PATH_ORDER: string[] = [
  "gmat-welcome",
  "quant-section-intro",
  "quant-05-order-and-signed-numbers",
  "verbal-section-intro",
  "verbal-01-foundations",
  "quant-06-fractions-decimals",
  "quant-07-gcf-lcm-units-digits",
  "verbal-02-cr-argument-structure",
  "quant-01-backsolving",
  "verbal-03-cr-assumption",
  "quant-02-plugging-in-numbers",
  "verbal-04-cr-strengthen",
  "di-section-intro",
  "di-foundations",
  "quant-03-estimation",
  "quant-04-answer-choice-tactics",
  "verbal-05-cr-weaken",
  "quant-08-even-odd-integer-properties",
  "verbal-06-cr-inference",
  "quant-09-divisibility-factors",
  "quant-10-primes-remainders",
  "verbal-07-cr-evaluate",
  "data-sufficiency",
  "quant-11-exponent-rules",
  "verbal-08-cr-flaw",
  "quant-12-roots-radicals",
  "quant-13-linear-equations-systems",
  "verbal-09-cr-paradox",
  "quant-14-quadratics-factoring",
  "verbal-10-cr-boldface",
  "table-analysis",
  "quant-15-inequalities-absolute-value",
  "verbal-11-cr-complete",
  "quant-16-functions-sequences",
  "quant-17-translating-word-problems",
  "verbal-12-cr-answer-traps",
  "quant-18-ratios-proportions",
  "verbal-13-rc-reading-process",
  "graphics-interpretation",
  "quant-19-percents",
  "quant-20-mixtures-weighted-averages",
  "verbal-14-rc-main-idea",
  "quant-21-rate-time-distance",
  "verbal-15-rc-detail",
  "quant-22-work-rate",
  "quant-23-statistics",
  "verbal-16-rc-inference",
  "two-part-analysis",
  "quant-28-classic-word-problems",
  "verbal-17-rc-application",
  "quant-29-sets-venn",
  "verbal-18-rc-function",
  "quant-24-counting-basics",
  "quant-25-permutations-combinations",
  "verbal-19-rc-attitude",
  "multi-source-reasoning",
  "quant-26-restrictions-advanced-counting",
  "verbal-20-rc-answer-traps",
  "quant-27-probability",
  "quant-30-timing",
  "verbal-21-mixed-timing",
  "di-timing-mixed",
]
const CHAPTER_PATH_RANK = new Map(
  CHAPTER_PATH_ORDER.map((slug, i) => [slug, i])
)

// Module-level memo (see getAllQuestions above for the rationale): the 62
// chapter files are read + YAML-parsed once per process. getAllChapters() was
// being called several times per render on pages like the dashboard.
let allChaptersCache: ParsedChapter[] | null = null

export function getAllChapters(): ParsedChapter[] {
  if (allChaptersCache) return allChaptersCache
  const chaptersDir = path.join(CONTENT_ROOT, "chapters")
  if (!fs.existsSync(chaptersDir)) return []
  const out: ParsedChapter[] = []
  for (const file of fs.readdirSync(chaptersDir).sort()) {
    if (!file.endsWith(".md")) continue
    const chapter = parseChapterFile(path.join(chaptersDir, file))
    if (chapter) out.push(chapter)
  }
  const sorted = out.sort((a, b) => {
    const ra = CHAPTER_PATH_RANK.get(a.slug) ?? Number.MAX_SAFE_INTEGER
    const rb = CHAPTER_PATH_RANK.get(b.slug) ?? Number.MAX_SAFE_INTEGER
    return ra !== rb ? ra - rb : a.slug.localeCompare(b.slug)
  })
  allChaptersCache = sorted
  return sorted
}

export function getChapterBySlug(slug: string): ParsedChapter | null {
  return getAllChapters().find((c) => c.slug === slug) ?? null
}

// ---------- Per-chapter practice tests ----------

export interface PracticeTest {
  /** Self-describing session slug, e.g. "ch-quant-08-even-odd-integer-properties-t1". */
  id: string
  /** Display label, e.g. "Test 1". */
  label: string
  questionIds: string[]
  count: number
  difficultyMix: { easy: number; medium: number; hard: number }
  estimatedMinutes: number
}

export interface PracticeChapterGroup {
  chapterSlug: string
  chapterTitle: string
  section: Section
  /** Global chapter order (index in getAllChapters) for stable display order. */
  order: number
  tests: PracticeTest[]
  /** True for in-scope content chapters with no question bank yet (RC, MSR). */
  comingSoon: boolean
}

const DIFFICULTY_RANK: Record<Difficulty, number> = {
  Beginner: 0,
  Intermediate: 1,
  Advanced: 2,
}
const CHAPTER_TEST_SLUG_RE = /^ch-(.+)-t(\d+)$/

/**
 * Chapter tests are calibration sets, not an exhaustive second copy of a
 * topic drill. The historical DS bank is C-heavy, so dealing every eligible
 * item straight through made "both statements together" the key on most of
 * the first two tests. Draw a 30-item ladder in A-E rotation instead, aiming
 * for ten per tier and filling a thin tier from the adjacent harder pools.
 * The full bank remains available in the Data Sufficiency topic drill.
 */
function selectDataSufficiencyCalibrationPool(
  pool: readonly ParsedQuestion[]
): ParsedQuestion[] {
  const letters = ["A", "B", "C", "D", "E"]
  const difficulties = ["Beginner", "Intermediate", "Advanced"] as const
  const available = new Map(
    difficulties.map((difficulty) => [
      difficulty,
      pool.filter(
        (q) => q.type === "Data Sufficiency" && q.difficulty === difficulty
      ).length,
    ])
  )
  const targets = new Map(
    difficulties.map((difficulty) => [
      difficulty,
      Math.min(10, available.get(difficulty) ?? 0),
    ])
  )
  let deficit = 30 - [...targets.values()].reduce((sum, count) => sum + count, 0)
  const fillOrder = ["Intermediate", "Advanced", "Beginner"] as const
  while (deficit > 0) {
    let filled = false
    for (const difficulty of fillOrder) {
      const target = targets.get(difficulty) ?? 0
      if (target >= (available.get(difficulty) ?? 0)) continue
      targets.set(difficulty, target + 1)
      deficit -= 1
      filled = true
      if (deficit === 0) break
    }
    if (!filled) break
  }

  const selected: ParsedQuestion[] = []
  const globalAnswerCounts = new Map(letters.map((letter) => [letter, 0]))
  for (const difficulty of difficulties) {
    const buckets = new Map(
      letters.map((letter) => [
        letter,
        pool.filter(
          (q) =>
            q.type === "Data Sufficiency" &&
            q.difficulty === difficulty &&
            q.correctAnswerLetter === letter
        ),
      ])
    )
    let cursor = 0
    while (
      selected.filter((q) => q.difficulty === difficulty).length <
        (targets.get(difficulty) ?? 0) &&
      [...buckets.values()].some((bucket) => bucket.length > 0)
    ) {
      let picked = false
      const availableLetters = letters.filter(
        (letter) => (buckets.get(letter)?.length ?? 0) > 0
      )
      const minimumCount = Math.min(
        ...availableLetters.map((letter) => globalAnswerCounts.get(letter) ?? 0)
      )
      for (let step = 0; step < letters.length; step++) {
        const index = (cursor + step) % letters.length
        const letter = letters[index]
        if ((globalAnswerCounts.get(letter) ?? 0) !== minimumCount) continue
        const next = buckets.get(letter)?.shift()
        if (!next) continue
        selected.push(next)
        globalAnswerCounts.set(letter, (globalAnswerCounts.get(letter) ?? 0) + 1)
        cursor = (index + 1) % letters.length
        picked = true
        break
      }
      if (!picked) break
    }
  }
  return selected
}

function estimatePracticeMinutes(questions: ParsedQuestion[]): number {
  const seconds = questions.reduce((sum, q) => sum + (q.estTimeSeconds ?? 90), 0)
  return Math.max(1, Math.ceil(seconds / 60))
}

let practiceChapterGroupsCache: PracticeChapterGroup[] | null = null

/**
 * Build the per-chapter practice tests for the Practice page.
 *
 * Each in-scope chapter's questions are gathered (problem_sets pins first, then
 * keyword routing by subtopic via practice-tests-map), ordered easy->hard, and
 * dealt round-robin into N tests sized by the section cap (Quant 18, Verbal/DI
 * 10). N grows as the bank grows. Chapters with no bank yet but listed in
 * COMING_SOON_CHAPTERS are emitted with `comingSoon: true` and no tests;
 * method/foundations/timing chapters are omitted entirely.
 */
export function getPracticeChapterGroups(): PracticeChapterGroup[] {
  if (practiceChapterGroupsCache) return practiceChapterGroupsCache

  const chapters = getAllChapters()
  // Keep numbered practice tests and their in-progress question order stable.
  const questions = getAllQuestions().filter(q => !q.challengeFor)
  const chapterExists = new Set(chapters.map((c) => c.slug))
  const sectionBySlug = new Map(chapters.map((c) => [c.slug, c.section]))

  // 1. Pins from problem_sets win (curated seed). First chapter wins on conflict.
  const pin = new Map<string, string>()
  for (const ch of chapters) {
    for (const ps of ch.problemSets) {
      for (const qid of ps.questionIds) {
        if (!pin.has(qid)) pin.set(qid, ch.slug)
      }
    }
  }

  // Questions embedded in ANY chapter's reader (pretest, recall checks,
  // problem sets) are teaching material the student has just worked through —
  // dealing them into the practice tests made a chapter's Test 1 open with the
  // very question the student answered minutes earlier at the end of the
  // reading (the pretest/problem-set questions skew easy, and Test 1 is the
  // easiest slice). Keep them out of the test pools; they stay reachable in
  // the reader and the topic drills.
  const readerEmbedded = new Set<string>()
  for (const ch of chapters) {
    for (const ps of ch.problemSets)
      for (const qid of ps.questionIds) readerEmbedded.add(qid)
    for (const sec of ch.sections) {
      for (const qid of sec.pretestQuestionIds) readerEmbedded.add(qid)
      for (const qid of sec.checkQuestionIds) readerEmbedded.add(qid)
    }
  }

  // 2. Assign each question to exactly one chapter.
  const isHidden = (slug: string) =>
    OMITTED_CHAPTERS.has(slug) || COMING_SOON_CHAPTERS.has(slug)
  const assigned = new Map<string, ParsedQuestion[]>()
  for (const q of questions) {
    let chapterSlug = pin.get(q.id) ?? null
    // Ignore a pin to a hidden chapter so the sampler question routes to its
    // real topic chapter instead of being stranded.
    if (chapterSlug && isHidden(chapterSlug)) chapterSlug = null
    if (!chapterSlug) chapterSlug = resolveChapterAssignment(q.setSlug, q.subtopic).chapter
    if (!chapterSlug || !chapterExists.has(chapterSlug) || isHidden(chapterSlug)) continue
    // DS questions authored in quant technique banks resolve to Quant chapters
    // via BANK_RULES. On GMAT Focus, DS belongs only to DI surfaces: route all
    // of them to the dedicated DS chapter instead of leaking them into Quant
    // or silently stranding valid DI material.
    if (q.type === "Data Sufficiency" && sectionBySlug.get(chapterSlug) !== "DI") {
      chapterSlug = "data-sufficiency"
    }
    const list = assigned.get(chapterSlug)
    if (list) list.push(q)
    else assigned.set(chapterSlug, [q])
  }

  // 3. Build groups in chapter (file) order.
  const groups: PracticeChapterGroup[] = []
  chapters.forEach((chRaw, order) => {
    if (OMITTED_CHAPTERS.has(chRaw.slug)) return
    // The welcome chapter ("General") is always omitted above; everything that
    // reaches the allocator is a real exam-section chapter.
    if (chRaw.section === "General") return
    const ch = chRaw as ParsedChapter & { section: Section }
    const pool = assigned.get(ch.slug) ?? []
    if (pool.length === 0) {
      if (COMING_SOON_CHAPTERS.has(ch.slug)) {
        groups.push({
          chapterSlug: ch.slug,
          chapterTitle: ch.title,
          section: ch.section,
          order,
          tests: [],
          comingSoon: true,
        })
      }
      return
    }

    // Drop reader-embedded questions from the test pool — unless the chapter
    // is so small that excluding them would gut its tests, in which case keep
    // everything (a thin test beats no test).
    const MIN_TEST_POOL = 4
    const fresh = pool.filter((q) => !readerEmbedded.has(q.id))
    const eligiblePool = fresh.length >= MIN_TEST_POOL ? fresh : pool
    const testPool =
      ch.slug === "data-sufficiency"
        ? selectDataSufficiencyCalibrationPool(eligiblePool)
        : eligiblePool

    // Order easy->hard; stable tiebreak by source file + question number.
    const sorted = [...testPool].sort((a, b) => {
      const d = DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty]
      if (d !== 0) return d
      // The DS calibration selector already establishes an A-E rotation
      // inside each tier. Preserve that stable order instead of restoring
      // source-file order and clustering C keys again.
      if (ch.slug === "data-sufficiency") return 0
      if (a.setSlug !== b.setSlug) return a.setSlug.localeCompare(b.setSlug)
      return practiceOrder(a) - practiceOrder(b)
    })

    // Choose N so no test exceeds the cap; prefer fewer, fuller tests.
    // DS uses three compact ten-question calibration sets so each can carry
    // a meaningful spread of logical outcomes. A 15-item slice would merge
    // tiers and recreate the C-heavy pattern this calibrated pool prevents.
    const cap = ch.slug === "data-sufficiency" ? 10 : TEST_CAPS[ch.section]
    let n = Math.max(1, Math.round(sorted.length / cap))
    while (Math.ceil(sorted.length / n) > cap) n++

    // Deal the difficulty-sorted pool into the n tests. Two strategies:
    //   - Quant & DI: contiguous slices, so the tests form a difficulty LADDER —
    //     Test 1 holds the chapter's easiest questions, the last test the
    //     hardest, and each test still ascends easy->hard inside.
    //   - Verbal: round-robin, so every test is a balanced easy->hard mix.
    const buckets: ParsedQuestion[][] = Array.from({ length: n }, () => [])
    if (ch.section !== "Verbal") {
      // Even contiguous chunking: the first (length % n) chunks get one extra,
      // so sizes differ by at most 1 and none exceeds the cap.
      const base = Math.floor(sorted.length / n)
      const remainder = sorted.length % n
      let cursor = 0
      for (let b = 0; b < n; b++) {
        const size = base + (b < remainder ? 1 : 0)
        buckets[b] = sorted.slice(cursor, cursor + size)
        cursor += size
      }
    } else {
      sorted.forEach((q, i) => buckets[i % n].push(q))
    }

    const tests: PracticeTest[] = buckets.map((bucket, i) => {
      const test = [...bucket].sort(
        (a, b) => DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty]
      )
      const mix = { easy: 0, medium: 0, hard: 0 }
      for (const q of test) {
        if (q.difficulty === "Beginner") mix.easy++
        else if (q.difficulty === "Advanced") mix.hard++
        else mix.medium++
      }
      return {
        id: `ch-${ch.slug}-t${i + 1}`,
        label: `Test ${i + 1}`,
        questionIds: test.map((q) => q.id),
        count: test.length,
        difficultyMix: mix,
        estimatedMinutes: estimatePracticeMinutes(test),
      }
    })

    groups.push({
      chapterSlug: ch.slug,
      chapterTitle: ch.title,
      section: ch.section,
      order,
      tests,
      comingSoon: false,
    })
  })

  practiceChapterGroupsCache = groups
  return groups
}

/** Parse a chapter-test slug `ch-<chapterSlug>-t<n>` -> { chapterSlug, testIndex (1-based) }, or null. */
export function parseChapterTestSlug(
  slug: string
): { chapterSlug: string; testIndex: number } | null {
  const m = slug.match(CHAPTER_TEST_SLUG_RE)
  if (!m) return null
  const testIndex = parseInt(m[2], 10)
  if (!Number.isFinite(testIndex) || testIndex < 1) return null
  return { chapterSlug: m[1], testIndex }
}

/** Resolve a chapter-test slug to its test (with questionIds), or null. */
export function getChapterTest(slug: string): PracticeTest | null {
  const parsed = parseChapterTestSlug(slug)
  if (!parsed) return null
  const group = getPracticeChapterGroups().find(
    (g) => g.chapterSlug === parsed.chapterSlug
  )
  return group?.tests[parsed.testIndex - 1] ?? null
}

/**
 * Given a user's target GMAT score and a problem set's
 * `targetAccuracyByScore` map, return the right accuracy threshold.
 * The map is keyed by tier boundaries (e.g. "605", "645", "685", "725"):
 * a user with target 675 falls into the 645 tier. When target is null,
 * use the most lenient tier (the lowest key).
 */
export function resolveAccuracyTarget(
  targetAccuracyByScore: Record<string, number>,
  targetScore: number | null
): number {
  const tiers = Object.keys(targetAccuracyByScore)
    .map(Number)
    .sort((a, b) => a - b)
  if (tiers.length === 0) return 70 // generic fallback
  if (targetScore === null) return targetAccuracyByScore[String(tiers[0])]
  // Pick the highest tier the targetScore is ≥.
  let matched = tiers[0]
  for (const t of tiers) {
    if (targetScore >= t) matched = t
  }
  return targetAccuracyByScore[String(matched)]
}

export function getContentStats(): ContentStats {
  const questions = getAllQuestions()
  const lessons = getAllLessons()
  const guides = getAllGuides()

  const bySection: Record<Section, number> = { Quant: 0, Verbal: 0, DI: 0 }
  const byDifficulty: Record<Difficulty, number> = { Beginner: 0, Intermediate: 0, Advanced: 0 }
  for (const question of questions) {
    bySection[question.section] = (bySection[question.section] ?? 0) + 1
    byDifficulty[question.difficulty] = (byDifficulty[question.difficulty] ?? 0) + 1
  }

  return {
    totalQuestions: questions.length,
    totalLessons: lessons.length,
    totalGuides: guides.length,
    byQuestionSection: bySection,
    byQuestionDifficulty: byDifficulty,
  }
}
