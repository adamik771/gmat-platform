"use client"

import Link from "next/link"
import { Children, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import {
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Award,
  BookOpen,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  FlaskConical,
  Lightbulb,
  Maximize2,
  Minimize2,
  Sparkles,
  X,
} from "lucide-react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import rehypeCaretSup from "@/lib/rehype-caret-sup"
import { REVEAL_SENTINEL, transformRecallChecks } from "@/lib/recall-reveal"
import { mergeProgress, progressContentSig } from "@/lib/chapter-progress-merge"
import { resolveGradedSetRun, resultMatchesCurrentSet, type GradedSetRun } from "@/lib/chapter-set-version"
import { selectChapterCoachingState } from "@/lib/chapter-coaching"
import { cn } from "@/lib/utils"
import MixedReviewCard from "@/components/shared/MixedReviewCard"
import QuestionFeedbackBar from "@/components/beta/QuestionFeedbackBar"
import DataInsightsCalculator from "@/components/shared/DataInsightsCalculator"
import QuestionChart from "@/components/shared/QuestionChart"
import SortableMarkdownTable from "@/components/shared/SortableMarkdownTable"
import MultiSourceTabs from "@/components/shared/MultiSourceTabs"
import type { ChartSpec } from "@/lib/chart-spec"
import ReaderThemeToggle, { useReadingTheme } from "@/components/shared/ReaderThemeToggle"
import ChapterSidebarNav from "./ChapterSidebarNav"
import ChapterRightPanel from "./ChapterRightPanel"
import ChapterMobileTOC from "./ChapterMobileTOC"
import styles from "./ChapterReader.module.css"
import type { Difficulty, Section } from "@/types"

/**
 * Client-safe copy of the same helper in `src/lib/content.ts`. Can't
 * import from content.ts here because that module touches `node:fs`
 * and can't cross the server-client boundary.
 */
function resolveAccuracyTarget(
  targetAccuracyByScore: Record<string, number>,
  targetScore: number | null
): number {
  const tiers = Object.keys(targetAccuracyByScore)
    .map(Number)
    .sort((a, b) => a - b)
  if (tiers.length === 0) return 70
  if (targetScore === null) return targetAccuracyByScore[String(tiers[0])]
  let matched = tiers[0]
  for (const t of tiers) {
    if (targetScore >= t) matched = t
  }
  return targetAccuracyByScore[String(matched)]
}

export interface ReaderQuestion {
  id: string
  section: Section
  topic: string
  subtopic: string
  difficulty: Difficulty
  type: string
  prompt: string
  options: string[]
  correctAnswer: number
  correctAnswerLetter: string
  explanation: string
  /** Shared passage / set / source text (RC passages, MSR sets). Rendered above
   *  the prompt so a question about "the passage" actually shows the passage. */
  context?: string
  /** Graphics Interpretation: structured chart rendered by QuestionChart.
   *  Without it a GI question's "the graph shows..." had no graph. */
  chartSpec?: ChartSpec
  /** Two-Part Analysis: column headers (the two "roles"). Present only for TPA
   *  questions — `options` then holds the row labels, `correctAnswer` is -1. */
  twoPartColumns?: string[]
  /** Two-Part Analysis: the correct row index per column. Same length as twoPartColumns. */
  twoPartCorrectAnswers?: number[]
}

export interface ReaderSection {
  id: string
  type: "pretest" | "reading" | "summary"
  title: string
  intro?: string
  body: string
  pretestQuestions: ReaderQuestion[]
  checkQuestions: ReaderQuestion[]
}

export interface ReaderProblemSet {
  difficulty: "easy" | "medium" | "hard"
  targetAccuracyByScore: Record<string, number>
  questions: ReaderQuestion[]
  previousQuestions?: ReaderQuestion[]
}

type Confidence = "low" | "med" | "high"

interface QuestionProgress {
  /** Index the user picked (0-based). null = not yet answered. */
  selected: number | null
  /** Submitted and revealed the answer. */
  submitted: boolean
  confidence: Confidence | null
  /** Free-text self-explanation (generation effect). Optional. */
  selfExplanation: string
  /** Whether the user asked to skip / continue without answering. */
  skipped?: boolean
  /** Two-Part Analysis: one row selection per column (parallel to
   *  twoPartColumns). Single-select questions never set it; `selected`
   *  stays null for TPA. */
  twoPartSelections?: (number | null)[]
}

interface ChapterProgress {
  /** Map of section id → whether the reading was marked read. */
  sectionsRead: Record<string, boolean>
  /** Map of question id → per-question state. */
  questions: Record<string, QuestionProgress>
  /** Difficulty → { correct, total, at } for end-of-chapter problem set
   *  attempts. `at` (finish epoch ms) lets the cross-device merge prefer
   *  the newer retake; legacy entries without it fall back to more-total. */
  problemSetResults: Record<
    "easy" | "medium" | "hard",
    {
      correct: number
      total: number
      questionIds?: string[]
      at?: number
      attempts?: number
      lifetimeCorrect?: number
      lifetimeTotal?: number
      history?: Array<{
        id: string
        correct: number
        total: number
        at: number
        questionIds?: string[]
      }>
    } | undefined
  >
  /** Difficulty → mid-set progress for a graded run the student left before
   *  finishing (idx = next question, answers = graded so far). Lets a
   *  student resume instead of silently losing the run; cleared on finish.
   *  `at` (checkpoint epoch ms) lets the merge drop checkpoints that
   *  predate the set's recorded finish (zombie-resume fix). */
  problemSetRuns?: Partial<
    Record<
      "easy" | "medium" | "hard",
      GradedSetRun
    >
  >
  /** Free-text per-section notes the student writes while reading. Keyed
   *  by section id; empty entries are pruned by the UI. */
  notes?: Record<string, string>
  /** Last time the student touched this chapter (ms epoch). Powers the
   *  "Resume" widget on the dashboard — picks the chapter with the
   *  highest lastSeenAt across all chapter_progress entries. */
  lastSeenAt?: number
  /** First time the student touched this chapter (ms epoch), set once. The
   *  spaced-review engine anchors drill + recall-checkpoint scheduling on this
   *  "concept install date". */
  firstSeenAt?: number
  questionExposures?: Record<string, number>
}

const EMPTY_PROGRESS: ChapterProgress = {
  sectionsRead: {},
  questions: {},
  problemSetResults: {
    easy: undefined,
    medium: undefined,
    hard: undefined,
  },
}

/** localStorage key for this chapter's progress. Client-only.
 *  Scoped by user id so a shared browser doesn't bleed one account's progress
 *  into another's (and so the merge-on-load doesn't push it to the server). */
function storageKey(userId: string | null, slug: string) {
  return `chapter-progress:${userId ?? "anon"}:${slug}`
}

/** Safe-read from localStorage. Returns EMPTY_PROGRESS during SSR or on bad JSON. */
function loadProgress(userId: string | null, slug: string): ChapterProgress {
  if (typeof window === "undefined") return EMPTY_PROGRESS
  try {
    const raw = window.localStorage.getItem(storageKey(userId, slug))
    if (!raw) return EMPTY_PROGRESS
    const parsed = JSON.parse(raw) as ChapterProgress
    // Defensive: backfill missing keys if the shape evolves.
    return {
      sectionsRead: parsed.sectionsRead ?? {},
      questions: parsed.questions ?? {},
      problemSetResults: parsed.problemSetResults ?? EMPTY_PROGRESS.problemSetResults,
      problemSetRuns: parsed.problemSetRuns ?? {},
      notes: parsed.notes ?? {},
      lastSeenAt: parsed.lastSeenAt,
      firstSeenAt: parsed.firstSeenAt,
      questionExposures: parsed.questionExposures ?? {},
    }
  } catch {
    return EMPTY_PROGRESS
  }
}

function saveProgress(userId: string | null, slug: string, progress: ChapterProgress) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(storageKey(userId, slug), JSON.stringify(progress))
  } catch {
    // Quota exceeded or private mode — silently ignore; progress just doesn't persist.
  }
}

/**
 * Shape-defensive merge of a serialized `initialProgress` from the server
 * with the EMPTY_PROGRESS template, so stale user_metadata from a prior
 * chapter-progress schema still renders without crashing.
 */
function normalizeServerProgress(input: unknown): ChapterProgress {
  if (!input || typeof input !== "object") return EMPTY_PROGRESS
  const source = input as Partial<ChapterProgress>
  return {
    sectionsRead: source.sectionsRead ?? {},
    questions: source.questions ?? {},
    problemSetResults: source.problemSetResults ?? EMPTY_PROGRESS.problemSetResults,
    problemSetRuns: source.problemSetRuns ?? {},
    notes: source.notes ?? {},
    lastSeenAt: source.lastSeenAt,
    firstSeenAt: source.firstSeenAt,
    questionExposures: source.questionExposures ?? {},
  }
}

/**
 * POST to /api/chapter-progress. Returns whether the write actually
 * landed (network AND status) so the caller can surface a sync indicator
 * and retry — a 401/500 counted as success here used to silently diverge
 * the reader from every server-rendered surface.
 *
 * `keepalive` lets the pagehide/unmount flush outlive the page; without
 * it the browser could abort the final push on tab close. (keepalive
 * bodies cap at ~64KB — a chapter entry is a few KB.)
 */
async function pushProgress(
  slug: string,
  progress: ChapterProgress
): Promise<boolean> {
  if (typeof window === "undefined") return false
  try {
    const res = await fetch("/api/chapter-progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, progress }),
      keepalive: true,
    })
    return res.ok
  } catch {
    return false
  }
}

// ----- Shared markdown styling for reading bodies -----

// Detects worked-solution paragraphs and re-renders them vertically.
//
// Two patterns trigger a vertical layout:
//   1. Arrow chains — "X → Y → Z" with 2+ standalone "→" text nodes.
//   2. Math-heavy multi-sentence paragraphs — "Add: A, so B. Subtract: C,
//      so D." with 3+ inline elements (code pills, strong, em) and a
//      sentence boundary inside the prose.
//
// The arrow check fires first for pure chain paragraphs. The sentence
// check catches the broader "worked solution" pattern Adam flagged.
function splitParagraph(children: ReactNode): ReactNode[][] | null {
  const arr = Children.toArray(children)

  const arrowGroups = splitArrowChain(arr)
  if (arrowGroups) return arrowGroups

  const sentenceGroups = splitWorkedSolution(arr)
  if (sentenceGroups) return sentenceGroups

  return null
}

function splitArrowChain(arr: ReactNode[]): ReactNode[][] | null {
  const arrowIdxs: number[] = []
  for (let i = 0; i < arr.length; i++) {
    const c = arr[i]
    if (typeof c === "string" && /^\s*→\s*$/.test(c)) {
      arrowIdxs.push(i)
    }
  }
  if (arrowIdxs.length < 2) return null

  const groups: ReactNode[][] = []
  let start = 0
  for (const idx of arrowIdxs) {
    groups.push(arr.slice(start, idx))
    start = idx + 1
  }
  groups.push(arr.slice(start))
  return groups
}

// Splits a paragraph at ". " sentence boundaries (period + space + capital
// letter) only if the paragraph carries 3+ inline elements — the signature
// of a worked solution rather than ordinary prose.
function splitWorkedSolution(arr: ReactNode[]): ReactNode[][] | null {
  const inlineElementCount = arr.filter((c) => typeof c !== "string").length
  if (inlineElementCount < 3) return null

  const groups: ReactNode[][] = [[]]
  for (const c of arr) {
    if (typeof c === "string") {
      // Split AFTER ". " using lookbehind, so the period stays with the
      // previous chunk. Lookahead requires the next char to be a capital
      // letter — keeps "Mr. Smith" / "e.g." / "Q.E.D." from triggering.
      const parts = c.split(/(?<=\. )(?=[A-Z])/g)
      groups[groups.length - 1].push(parts[0])
      for (let i = 1; i < parts.length; i++) {
        groups.push([parts[i]])
      }
    } else {
      groups[groups.length - 1].push(c)
    }
  }
  if (groups.length < 2) return null
  // Only verticalize if at least one resulting group still carries an
  // inline element — otherwise the split is between trailing prose and
  // not a real solution chain.
  const groupsWithInline = groups.filter((g) =>
    g.some((c) => typeof c !== "string")
  )
  if (groupsWithInline.length < 2) return null
  return groups
}

function ArrowChainBlock({ steps }: { steps: ReactNode[][] }) {
  return (
    <div
      className="my-5 pl-4 border-l-2 space-y-2 text-[17px] leading-[1.75]"
      style={{
        color: "var(--read-text-body)",
        borderColor: "var(--read-gold-soft)",
      }}
    >
      {steps.map((step, i) => (
        <div key={i}>{step}</div>
      ))}
    </div>
  )
}

// ---------- Authored callout detection ----------
//
// When a chapter author writes a paragraph that opens with a known bold
// label like "**Trap to watch.**" or "**Mental model.**", we elevate
// the whole paragraph into a styled callout block. Lets authors mark
// pedagogical patterns with a tiny syntactic convention rather than a
// custom markdown extension.

type CalloutKind = "trap" | "mental-model" | "tip" | "takeaway" | "example"

interface CalloutMeta {
  label: string
  border: string
  bg: string
  iconColor: string
  Icon: typeof Lightbulb
}

const CALLOUT_META: Record<CalloutKind, CalloutMeta> = {
  trap: {
    label: "Trap",
    border: "rgba(255,153,51,0.45)",
    bg: "rgba(255,153,51,0.06)",
    iconColor: "#FF9933",
    Icon: AlertTriangle,
  },
  "mental-model": {
    label: "Mental model",
    border: "var(--read-gold-strong)",
    bg: "var(--read-gold-soft)",
    iconColor: "var(--read-gold)",
    Icon: BrainCircuit,
  },
  tip: {
    label: "Pro tip",
    border: "rgba(95,168,255,0.45)",
    bg: "rgba(95,168,255,0.06)",
    iconColor: "#5FA8FF",
    Icon: Lightbulb,
  },
  takeaway: {
    label: "Takeaway",
    border: "rgba(62,207,142,0.4)",
    bg: "rgba(62,207,142,0.06)",
    iconColor: "#3ECF8E",
    Icon: CheckCircle2,
  },
  example: {
    label: "Worked example",
    border: "rgba(176,136,255,0.4)",
    bg: "rgba(176,136,255,0.06)",
    iconColor: "#B088FF",
    Icon: Sparkles,
  },
}

// Patterns that flip a bold-led paragraph into a callout. The match is
// case-insensitive; trailing punctuation in the bold prefix (period,
// colon) is stripped before testing. Only standalone callout-flavored
// labels fire — bare "Example." / "Step 1." / "Why this matters." stay
// inline so the existing chapter prose isn't over-formatted.
const CALLOUT_PATTERNS: Array<[RegExp, CalloutKind]> = [
  [/^(trap to watch|common trap|trap pattern|trap)$/i, "trap"],
  [/^(mental model|the mental model|core idea)$/i, "mental-model"],
  [/^(pro tip|high.?scorer note|elite tip|speed tip)$/i, "tip"],
  [/^(key takeaway|takeaway)$/i, "takeaway"],
  [/^(worked example|illustrated example)$/i, "example"],
]

/** True iff `node` is a `<strong>` React element wrapping a single text
 *  child — the markdown-rendered shape of "**Bold prefix.**". */
function getStrongText(node: ReactNode): string | null {
  if (
    typeof node !== "object" ||
    node === null ||
    !("type" in node) ||
    !("props" in node)
  ) {
    return null
  }
  // Strong override returns a <strong> element; ReactMarkdown also calls
  // through our component map. Type comparison via element name fails
  // because the component is our function — match by the rendered
  // children shape: a function whose first arg has children string.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const props = (node as any).props
  // Some renderers nest the text inside a wrapping element; only accept
  // the simple case where children is a single string.
  if (typeof props?.children !== "string") return null
  // Heuristic: our `strong` override component sets a known className
  // that includes "font-semibold". Use that as the type marker.
  const className = props?.className ?? ""
  if (!className.includes("font-semibold")) return null
  return props.children as string
}

function detectCallout(
  children: ReactNode
): { kind: CalloutKind; rest: ReactNode[] } | null {
  const arr = Children.toArray(children)
  if (arr.length === 0) return null
  const text = getStrongText(arr[0])
  if (!text) return null
  // Strip trailing period / colon for pattern matching.
  const stripped = text.trim().replace(/[.:]+$/, "").trim()
  for (const [pattern, kind] of CALLOUT_PATTERNS) {
    if (pattern.test(stripped)) {
      // Drop the bold prefix and the leading separator (" ", ". ", ": ").
      const remaining = arr.slice(1)
      if (remaining.length > 0 && typeof remaining[0] === "string") {
        remaining[0] = (remaining[0] as string).replace(/^[\s.:—–-]+/, "")
      }
      return { kind, rest: remaining }
    }
  }
  return null
}

function CalloutBlock({
  kind,
  children,
}: {
  kind: CalloutKind
  children: ReactNode
}) {
  const meta = CALLOUT_META[kind]
  const Icon = meta.Icon
  return (
    <aside
      className="my-6 rounded-xl border p-5"
      style={{ borderColor: meta.border, backgroundColor: meta.bg }}
    >
      <div className="flex items-center gap-2 mb-2.5">
        <Icon
          className="w-3.5 h-3.5 flex-shrink-0"
          style={{ color: meta.iconColor }}
          aria-hidden
        />
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.22em]"
          style={{ color: meta.iconColor }}
        >
          {meta.label}
        </p>
      </div>
      <div
        className="text-[15px] leading-[1.75]"
        style={{ color: "var(--read-text-body)" }}
      >
        {children}
      </div>
    </aside>
  )
}

// ---------- Recall-check answer reveal ----------
//
// Recall checks are authored inline as `> **Recall check.** Q (A) {coaching}`.
// Showing the answer next to the question defeats retrieval practice (the whole
// point is to answer from memory first), so at render time we split off the
// parenthetical answer and hide it behind a "Reveal answer" toggle; any coaching
// that followed the answer stays visible with the question. See
// `transformRecallChecks` for which parenthetical counts as the answer (and the
// citation / list-label guards). Self-tests with no answer paren are left inline.

/** A paragraph the preprocess marked as a hidden recall-check answer. Strips
 *  the sentinel and returns the answer nodes for the reveal toggle. */
function detectReveal(children: ReactNode): ReactNode[] | null {
  const arr = Children.toArray(children)
  const first = arr[0]
  if (typeof first !== "string" || !first.startsWith(REVEAL_SENTINEL)) return null
  const rest = [...arr]
  rest[0] = first.slice(REVEAL_SENTINEL.length)
  return rest
}

function RevealBlock({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false)
  if (shown) {
    return (
      <div
        className="mt-2 text-[15px] leading-[1.75] not-italic"
        style={{ color: "var(--read-text-body)" }}
      >
        {children}
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={() => setShown(true)}
      className="mt-2 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] not-italic transition-opacity hover:opacity-80"
      style={{ borderColor: "var(--read-gold-strong)", color: "var(--read-gold)" }}
    >
      Reveal answer
    </button>
  )
}

const mdComponents: Components = {
  p: ({ children, ...rest }) => {
    const reveal = detectReveal(children)
    if (reveal) {
      return <RevealBlock>{reveal}</RevealBlock>
    }
    const callout = detectCallout(children)
    if (callout) {
      return <CalloutBlock kind={callout.kind}>{callout.rest}</CalloutBlock>
    }
    const groups = splitParagraph(children)
    if (groups) return <ArrowChainBlock steps={groups} />
    return (
      <p
        {...rest}
        className="text-[17px] leading-[1.75] my-5 first:mt-0 last:mb-0"
        style={{ color: "var(--read-text-body)" }}
      >
        {children}
      </p>
    )
  },
  h2: (p) => <h2 {...p} className="font-display text-2xl font-semibold tracking-[-0.01em] mt-10 mb-4 first:mt-0" style={{ color: "var(--read-text)" }} />,
  h3: (p) => <h3 {...p} className="font-display text-lg font-semibold tracking-tight mt-8 mb-2" style={{ color: "var(--read-text)" }} />,
  ul: (p) => <ul {...p} className="list-disc pl-6 my-5 space-y-2 text-[17px] leading-[1.75]" style={{ color: "var(--read-text-body)" }} />,
  ol: (p) => <ol {...p} className="list-decimal pl-6 my-5 space-y-2 text-[17px] leading-[1.75]" style={{ color: "var(--read-text-body)" }} />,
  li: (p) => <li {...p} className="leading-[1.75]" style={{ color: "var(--read-text-body)" }} />,
  strong: (p) => <strong {...p} className="font-semibold" style={{ color: "var(--read-text)" }} />,
  em: (p) => <em {...p} className="font-display-italic" style={{ color: "var(--read-gold)" }} />,
  blockquote: ({ children, ...rest }) => {
    // Auto-upgrade: when a blockquote contains exactly one paragraph and
    // that paragraph already rendered as a CalloutBlock (because the
    // child <p> override detected a callout-led bold prefix), unwrap and
    // return the callout — the blockquote chrome would just double-frame
    // the callout. Lets authors keep the existing `> **Trap to watch.**`
    // markdown form and still get the new colored callout treatment.
    const arr = Children.toArray(children).filter(
      (c) => !(typeof c === "string" && c.trim().length === 0)
    )
    if (arr.length === 1) {
      const only = arr[0]
      if (
        typeof only === "object" &&
        only !== null &&
        "type" in only &&
        only.type === CalloutBlock
      ) {
        return only
      }
    }
    return (
      <blockquote
        {...rest}
        className="my-6 border-l-2 pl-5 font-display-italic text-[15px] leading-[1.75]"
        style={{ borderColor: "var(--read-gold)", color: "var(--read-text-body)" }}
      >
        {children}
      </blockquote>
    )
  },
  code: ({ className, ...p }) => {
    const isBlock = className?.startsWith("language-")
    if (isBlock) {
      return <code {...p} className="font-mono text-xs whitespace-pre-wrap" style={{ color: "var(--read-text)" }} />
    }
    return (
      <code
        {...p}
        className="font-mono text-[13px] px-1.5 py-0.5 rounded"
        style={{ color: "var(--read-gold)", backgroundColor: "var(--read-gold-soft)" }}
      />
    )
  },
  pre: (p) => (
    <pre
      {...p}
      className="my-5 p-4 rounded-lg border overflow-x-auto"
      style={{ backgroundColor: "var(--read-bg-inset)", borderColor: "var(--read-border)" }}
    />
  ),
  table: (p) => (
    <SortableMarkdownTable variant="reader">
      {p.children}
    </SortableMarkdownTable>
  ),
  thead: (p) => <thead {...p} style={{ backgroundColor: "var(--read-bg-inset)" }} />,
  th: (p) => (
    <th
      {...p}
      className="text-left py-2 px-3 text-xs font-semibold uppercase tracking-wide border-b"
      style={{ color: "var(--read-text-muted)", borderColor: "var(--read-border-strong)" }}
    />
  ),
  td: (p) => (
    <td
      {...p}
      className="py-2 px-3 text-[14px] border-b"
      style={{ color: "var(--read-text-body)", borderColor: "var(--read-border)" }}
    />
  ),
  hr: () => <hr className="my-8 border-0 border-t" style={{ borderColor: "var(--read-border-strong)" }} />,
}

const sortableQuestionMdComponents: Components = {
  ...mdComponents,
  table: (p) => (
    <SortableMarkdownTable sortable variant="reader">
      {p.children}
    </SortableMarkdownTable>
  ),
}

// ===== Focus-mode store =====
// Persisted in localStorage and read via useSyncExternalStore so the
// hydration step doesn't trigger setState-in-effect (which would be a
// cascading-render anti-pattern). The store is process-scoped — every
// ChapterReader instance reads the same value.
const FOCUS_KEY = "chapter-focus-mode"
let focusSnapshot: boolean | null = null
const focusSubscribers = new Set<() => void>()

function readFocus(): boolean {
  if (typeof window === "undefined") return false
  try {
    return window.localStorage.getItem(FOCUS_KEY) === "true"
  } catch {
    return false
  }
}

function focusSubscribe(cb: () => void): () => void {
  focusSubscribers.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key !== FOCUS_KEY) return
    focusSnapshot = readFocus()
    for (const s of focusSubscribers) s()
  }
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage)
  }
  return () => {
    focusSubscribers.delete(cb)
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage)
    }
  }
}

function focusGetSnapshot(): boolean {
  if (focusSnapshot === null) focusSnapshot = readFocus()
  return focusSnapshot
}

function focusGetServerSnapshot(): boolean {
  return false
}

function setFocusModeStore(next: boolean) {
  focusSnapshot = next
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(FOCUS_KEY, next ? "true" : "false")
    } catch {
      // ignore
    }
  }
  for (const s of focusSubscribers) s()
}

export default function ChapterReader({
  slug,
  title,
  section,
  estimatedPages,
  summary,
  sections,
  problemSets,
  challenge,
  targetScore,
  initialProgress,
  initialProgressErrored,
  weakestSection,
  firstPracticeTestSlug,
  prevChapter,
  nextChapter,
  userId,
}: {
  slug: string
  title: string
  section: Section | "General"
  estimatedPages: number
  summary: string | null
  sections: ReaderSection[]
  problemSets: ReaderProblemSet[]
  challenge?: ReaderQuestion
  targetScore: number | null
  initialProgress?: unknown
  /** True when the server-side progress read FAILED (vs. genuinely
   *  absent). This mount then hydrates from a possibly-empty snapshot and
   *  must not push — its first write would wholesale-replace this
   *  chapter's real server progress. */
  initialProgressErrored?: boolean
  /** Adjacent chapters in guided-path order, for the end-of-chapter
   *  "Previous / Next chapter" navigation. Null at the path ends. */
  prevChapter?: { slug: string; title: string } | null
  nextChapter?: { slug: string; title: string } | null
  /** Signed-in user id — scopes the localStorage progress cache per account. */
  userId?: string | null
  /** Session slug of this chapter's first practice test (`ch-<slug>-t1`), or
   *  null when the chapter has no bank yet. Drives the "Practice" CTA; null
   *  falls back to the /practice hub so the link never 404s. */
  firstPracticeTestSlug?: string | null
  /** Server-derived hint for returning students with practice history:
   *  the section in this chapter where their accuracy is meaningfully
   *  below the chapter's section-average. Null when the data is too
   *  sparse / balanced to surface a useful recommendation. */
  weakestSection?: {
    id: string
    title: string
    accuracyPct: number
    attempts: number
  } | null
}) {
  // The chapter's anchor concept for the reference rail: its authored
  // "Mental model." callout, else a trimmed summary. No per-chapter work.
  const bigIdea = useMemo(() => {
    const body = sections.map((s) => s.body || "").join("\n")
    const mm = body.match(/\*\*Mental model\.?\*\*\s*([^\n]+)/i)
    let raw = (mm ? mm[1] : summary) || ""
    raw = raw.replace(/\*\*/g, "").replace(/\*/g, "").replace(/`/g, "").trim()
    if (!raw) return null
    if (raw.length > 240) {
      const cut = raw.slice(0, 240)
      const stop = Math.max(
        cut.lastIndexOf(". "),
        cut.lastIndexOf("— "),
        cut.lastIndexOf("? "),
      )
      raw = (stop > 120 ? cut.slice(0, stop + 1) : cut).trim()
      if (!/[.!?…]$/.test(raw)) raw += "…"
    }
    return raw
  }, [sections, summary])

  // Hydrate progress from localStorage after mount. SSR renders an empty
  // state (every question pristine, no sections marked read), then the
  // client useEffect fills it in with whichever source is more complete.
  // Avoids a hydration mismatch by never touching browser APIs during SSR.
  const [progress, setProgress] = useState<ChapterProgress>(EMPTY_PROGRESS)
  const [hydrated, setHydrated] = useState(false)
  const [theme, setTheme] = useReadingTheme()
  // Focus mode — collapses the 3-col grid (sidebar nav + right panel)
  // and centers the reading column for distraction-free study sessions.
  // Persisted in localStorage so the choice survives reloads.
  // Focus mode lives in the module-level store above so the hydration
  // step doesn't trigger setState-in-effect. localStorage is the durable
  // backing; useSyncExternalStore subscribes us to it.
  const focusMode = useSyncExternalStore(
    focusSubscribe,
    focusGetSnapshot,
    focusGetServerSnapshot
  )
  function toggleFocusMode() {
    setFocusModeStore(!focusMode)
  }
  // Sync-failure indicator: localStorage remains the on-device source of
  // truth, but the student deserves to KNOW the server copy is behind
  // (it feeds /chapters, the dashboard, and other devices). Retries on
  // the next update and when the browser comes back online.
  const [syncFailed, setSyncFailed] = useState(false)
  const [retryingSync, setRetryingSync] = useState(false)
  const retryInFlight = useRef(false)

  // When the page's own progress read failed, this mount must not push:
  // it hydrated from a possibly-empty snapshot, and its first push would
  // wholesale-replace this chapter's real server progress.
  const pushSuppressed = initialProgressErrored === true

  const pushNow = useCallback(
    async (next: ChapterProgress) => {
      if (pushSuppressed) {
        setSyncFailed(true)
        return
      }
      const ok = await pushProgress(slug, next)
      setSyncFailed(!ok)
    },
    [slug, pushSuppressed]
  )

  useEffect(() => {
    const local = loadProgress(userId ?? null, slug)
    const server = normalizeServerProgress(initialProgress)
    // Union both sources so nothing is lost: a graded set saved locally but not
    // yet synced to the server, or progress from another device, both survive.
    // (The old "pick the bigger snapshot" heuristic discarded the other side and
    // never counted problemSetResults, so a just-finished test could vanish.)
    const merged = mergeProgress(local, server)
    // Reads localStorage (browser-only) — required to run in the effect
    // rather than during render to avoid SSR hydration mismatch.
    setProgress(merged)
    setHydrated(true)
    // Heal drift: persist the union locally, and push to the server only when
    // the union adds something the server didn't already have (so this doesn't
    // write on every open) — this makes a locally-saved-but-unsynced result stick.
    saveProgress(userId ?? null, slug, merged)
    if (progressContentSig(merged) !== progressContentSig(server)) {
      void pushNow(merged)
    }
  }, [slug, initialProgress, userId, pushNow])

  // Debounce server pushes so free-text self-explanation typing doesn't
  // hammer the API once per keystroke. 800ms covers a typical typing burst
  // without making the cross-device sync feel laggy.
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const queueServerPush = useCallback(
    (next: ChapterProgress) => {
      if (pushTimer.current) clearTimeout(pushTimer.current)
      pushTimer.current = setTimeout(() => {
        void pushNow(next)
      }, 800)
    },
    [pushNow]
  )

  const update = useCallback(
    (
      updater: (prev: ChapterProgress) => ChapterProgress,
      opts: { immediate?: boolean } = {}
    ) => {
      setProgress((prev) => {
        const next: ChapterProgress = {
          ...updater(prev),
          // Stamp every progress modification with the current timestamp.
          // Powers the "Resume" widget on the dashboard, which picks the
          // chapter with the highest lastSeenAt across all chapter_progress
          // entries to surface "continue where you left off."
          lastSeenAt: Date.now(),
          // Install date — set once on the first write. Anchors the
          // spaced-review drill/checkpoint schedule.
          firstSeenAt: prev.firstSeenAt ?? Date.now(),
        }
        saveProgress(userId ?? null, slug, next)
        // Milestones (section read, problem-set checkpoint/finish, question
        // submit) push immediately: App Router renders a navigation's
        // destination BEFORE unmounting this page, so a debounced push
        // landed after /chapters had already read the old state — the core
        // "finish section → list still shows old %" gesture. Free-text
        // keeps the debounce.
        if (opts.immediate) {
          if (pushTimer.current) {
            clearTimeout(pushTimer.current)
            pushTimer.current = null
          }
          void pushNow(next)
        } else {
          queueServerPush(next)
        }
        return next
      })
    },
    [slug, queueServerPush, pushNow, userId]
  )

  // Flush a pending debounced push when the tab is hidden or the user
  // navigates away — otherwise the last ~800ms of edits could be lost on
  // navigation.
  //
  // The latest snapshot lives in a ref, NOT in the effect deps: with
  // `progress` in the deps array, every update ran the previous effect's
  // cleanup, which cancelled the freshly-queued push and re-sent the OLD
  // closure value — the server copy was permanently one action behind, and
  // a single-action visit synced nothing at all (beta: chapter % stuck at
  // 0 on every server-rendered surface).
  const progressRef = useRef(progress)
  useEffect(() => {
    progressRef.current = progress
  }, [progress])

  // Come-back-online retry for a failed sync.
  useEffect(() => {
    if (!syncFailed) return
    const onOnline = () => void pushNow(progressRef.current)
    window.addEventListener("online", onOnline)
    return () => window.removeEventListener("online", onOnline)
  }, [syncFailed, pushNow])

  useEffect(() => {
    function flushIfPending() {
      if (pushTimer.current) {
        clearTimeout(pushTimer.current)
        pushTimer.current = null
        // Module fn on purpose (keepalive matters here; a setState after
        // unmount would be moot). Still respects push suppression.
        if (!pushSuppressed) void pushProgress(slug, progressRef.current)
      }
    }
    window.addEventListener("pagehide", flushIfPending)
    return () => {
      window.removeEventListener("pagehide", flushIfPending)
      flushIfPending()
    }
  }, [slug, pushSuppressed])

  // Readings-only — THE shared completion rule (isChapterRead). The reader
  // used to count pretest + summary cards in its %, so 60 of 62 chapters
  // showed 50-83% here at the exact moment /chapters, the dashboard, and
  // the study plan called them complete — and the completion card (the
  // only prev/next-chapter navigation) never unlocked. Pretest and
  // summary stay visible as TOC check-ins; they just don't gate.
  const readingSections = sections.filter((s) => s.type === "reading")
  const totalSections = readingSections.length
  const completedSections = readingSections.filter(
    (s) => progress.sectionsRead[s.id]
  ).length
  const percentComplete =
    totalSections > 0
      ? Math.round((completedSections / totalSections) * 100)
      : 0

  return (
    <div
      className="reader-themed space-y-10 rounded-2xl p-4 sm:p-6 -m-4 sm:-m-6"
      data-reading-theme={theme}
      style={{ backgroundColor: "var(--read-bg)", color: "var(--read-text)" }}
    >
      {/* Header */}
      <div
        className="relative overflow-hidden rounded-2xl border px-6 py-10 sm:px-10 sm:py-12"
        style={{ borderColor: "var(--read-border)", backgroundColor: "var(--read-bg-inset)" }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse 80% 60% at 50% -10%, var(--read-gold-soft) 0%, transparent 60%)",
          }}
          aria-hidden
        />
        <div
          className="absolute inset-0 pointer-events-none bg-grain opacity-[0.025] mix-blend-overlay"
          aria-hidden
        />
        <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
          {section === "DI" && (
            <DataInsightsCalculator compact tone="reader" />
          )}
          <button
            type="button"
            onClick={toggleFocusMode}
            aria-label={focusMode ? "Exit focus mode" : "Enter focus mode"}
            title={focusMode ? "Exit focus mode" : "Enter focus mode"}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-all duration-150 hover:scale-[1.04] active:scale-[0.96]"
            style={{
              borderColor: focusMode
                ? "var(--read-gold-strong)"
                : "var(--read-border-strong)",
              backgroundColor: focusMode
                ? "var(--read-gold-soft)"
                : "var(--read-bg-elevated)",
              color: focusMode
                ? "var(--read-gold)"
                : "var(--read-text-muted)",
            }}
          >
            {focusMode ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
          <ReaderThemeToggle theme={theme} onChange={setTheme} />
        </div>
        <div className="relative">
          <div className="flex flex-wrap items-center gap-3 mb-5">
            <span
              className="text-[10px] font-semibold uppercase tracking-[0.22em]"
              style={{ color: "var(--read-gold)" }}
            >
              {section} · Chapter
            </span>
            <span
              className="h-px w-8"
              style={{
                background:
                  "linear-gradient(to right, var(--read-gold-strong), transparent)",
              }}
              aria-hidden
            />
            <span
              className="flex items-center gap-1.5 text-[11px] tracking-wide"
              style={{ color: "var(--read-text-faint)" }}
            >
              <BookOpen className="w-3 h-3" />
              {estimatedPages} pages
              {totalSections > 0 && (
                <span style={{ color: "var(--read-text-faint)" }}>
                  {" "}· {totalSections} sections
                </span>
              )}
            </span>
          </div>
          <h1
            className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.02em] leading-[1.05]"
            style={{ color: "var(--read-text)" }}
          >
            {title}
          </h1>
          {summary && (
            <p
              className="text-[16px] sm:text-[17px] mt-5 leading-[1.75] max-w-2xl"
              style={{ color: "var(--read-text-body)" }}
            >
              {summary}
            </p>
          )}
          {/* Hero CTA — Start / Continue / Problem sets / Review.
              The label + scroll target depend on chapter progress. */}
          {hydrated && sections.length > 0 && (
            <HeroCta
              completedSections={completedSections}
              totalSections={totalSections}
              firstSectionId={sections[0].id}
              firstUnreadId={
                sections.find((s) => !progress.sectionsRead[s.id])?.id ?? null
              }
              hasProblemSets={problemSets.length > 0}
              hasProblemSetAttempts={hasAnyProblemSetResult(progress)}
            />
          )}
          {/* Weakest-section hint — server-derived from practice_attempts.
              Renders only when the student has enough data and one section
              is meaningfully below the chapter's average. Secondary to the
              primary CTA above; preserves the decisive "what to do next"
              while giving returning students a smart re-entry point. */}
          {weakestSection && (
            <a
              href={`#${weakestSection.id}`}
              onClick={(e) => {
                e.preventDefault()
                const el = document.getElementById(weakestSection.id)
                if (!el) return
                el.scrollIntoView({ behavior: "smooth", block: "start" })
                if (typeof window !== "undefined") {
                  window.history.replaceState(null, "", `#${weakestSection.id}`)
                }
              }}
              className="group inline-flex items-start gap-2 mt-4 max-w-xl text-[13px] leading-snug px-3.5 py-2.5 rounded-lg border transition-colors"
              style={{
                borderColor: "var(--read-border-strong)",
                color: "var(--read-text-body)",
                backgroundColor: "var(--read-bg-elevated)",
              }}
            >
              <BrainCircuit
                className="w-4 h-4 mt-0.5 flex-shrink-0"
                style={{ color: "var(--read-gold)" }}
                aria-hidden
              />
              <span>
                Practice data suggests your weakest section here:{" "}
                <span
                  className="font-semibold underline underline-offset-2"
                  style={{ color: "var(--read-text)" }}
                >
                  {weakestSection.title}
                </span>{" "}
                <span style={{ color: "var(--read-text-muted)" }}>
                  ({weakestSection.accuracyPct}% on {weakestSection.attempts}{" "}
                  attempt{weakestSection.attempts === 1 ? "" : "s"})
                </span>{" "}
                — jump there.
              </span>
            </a>
          )}
        </div>
      </div>

      {/* Inline progress bar — shown on smaller screens where the
          sticky sidebar isn't visible. Hidden on lg+ since the rail
          carries the same data. Also gated to once the student has
          read at least one section. */}
      {completedSections > 0 && (
        <div className="lg:hidden">
          <div
            className="flex items-center justify-between text-[11px] uppercase tracking-[0.18em] font-semibold mb-2.5"
            style={{ color: "var(--read-text-faint)" }}
          >
            <span>
              {completedSections} of {totalSections} readings complete
            </span>
            <span
              className="font-display tabular-nums normal-case tracking-normal text-[13px]"
              style={{ color: "var(--read-text-body)" }}
            >
              {percentComplete}%
            </span>
          </div>
          <div
            className="h-1.5 rounded-full overflow-hidden"
            style={{ backgroundColor: "var(--read-bg-inset)" }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${percentComplete}%`,
                backgroundColor: "var(--read-gold)",
              }}
            />
          </div>
        </div>
      )}

      {/* Do not promise local persistence: browser storage may be unavailable. */}
      {syncFailed && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-lg border text-[12px]"
          style={{
            borderColor: "rgba(201,168,76,0.3)",
            backgroundColor: "rgba(201,168,76,0.06)",
            color: "var(--read-text-body)",
          }}
        >
          <span aria-hidden style={{ color: "var(--read-gold)" }}>
            ●
          </span>
          <span className="min-w-0 flex-1">{pushSuppressed
            ? "Couldn't load your saved progress. Sync is paused to protect your existing history. Reload before continuing."
            : "Progress hasn't synced to your account. Keep this page open and retry."}</span>
          {!pushSuppressed && (
            <button
              type="button"
              disabled={retryingSync}
              onClick={async () => {
                if (retryInFlight.current) return
                retryInFlight.current = true
                setRetryingSync(true)
                if (pushTimer.current) {
                  clearTimeout(pushTimer.current)
                  pushTimer.current = null
                }
                try { await pushNow(progressRef.current) }
                finally { retryInFlight.current = false; setRetryingSync(false) }
              }}
              className="shrink-0 rounded border px-3 py-1.5 font-semibold disabled:opacity-50"
              style={{ borderColor: "var(--read-border)", color: "var(--read-text-body)" }}
            >
              {retryingSync ? "Retrying..." : "Retry sync"}
            </button>
          )}
        </div>
      )}

      {/* Three-column reading layout on lg+:
            left rail  — sticky chapter contents nav
            center     — the section cards + end-of-chapter problem sets
            right rail — sticky learning panel (progress + next action)
          On <lg this collapses to a single column (the center). */}
      {(() => {
        const sidebarItems = sections.map((s) => ({
          id: s.id,
          type: s.type,
          title: s.title,
          read: !!progress.sectionsRead[s.id],
        }))
        const nextUnread = sections.find((s) => !progress.sectionsRead[s.id])
        return (
          <div
            className={
              focusMode
                ? "max-w-4xl mx-auto"
                : styles.columns
            }
          >
            {!focusMode && (
              <aside className="hidden lg:block sticky top-6 self-start">
                <ChapterSidebarNav
                  sections={sidebarItems}
                  hasChallenge={hydrated && !!challenge && problemSets.length > 0}
                  hasProblemSets={problemSets.length > 0}
                  problemSetsAnchorId="chapter-problem-sets"
                />
              </aside>
            )}

            {!focusMode && (
              <ChapterMobileTOC
                sections={sidebarItems}
                hasChallenge={hydrated && !!challenge && problemSets.length > 0}
                hasProblemSets={problemSets.length > 0}
                problemSetsAnchorId="chapter-problem-sets"
              />
            )}

            <div className="space-y-10 min-w-0">
              {sections.map((s, i) => {
                const next = sections[i + 1] ?? null
                return (
                  <SectionCard
                    key={s.id}
                    section={s}
                    hydrated={hydrated}
                    progress={progress}
                    update={update}
                    nextSectionId={next?.id ?? null}
                    nextSectionTitle={next?.title ?? null}
                    hasProblemSets={problemSets.length > 0}
                  />
                )
              })}

              {problemSets.length > 0 && (
                <div id="chapter-problem-sets" className="scroll-mt-6">
                  <ProblemSetsBlock
                    slug={slug}
                    sets={problemSets}
                    targetScore={targetScore}
                    progress={progress}
                    update={update}
                  />
                </div>
              )}

              {hydrated && challenge && problemSets.length > 0 && (
                <section id="chapter-challenge" className="scroll-mt-20 space-y-3">
                  <h2 className="font-display text-2xl font-semibold" style={{ color: "var(--read-text)" }}>
                    Chapter challenge
                  </h2>
                  <p className="text-sm leading-relaxed" style={{ color: "var(--read-text-muted)" }}>
                    Try this without your notes. Before checking, explain why the closest
                    alternative fails. This optional question does not change your graded set scores.
                  </p>
                  <InlineQuestion
                    key={challenge.id}
                    question={challenge}
                    label="Independent practice"
                    progress={progress}
                    update={update}
                  />
                </section>
              )}

              {hydrated &&
                completedSections === totalSections &&
                totalSections > 0 && (
                  <ChapterCompletionCard
                    section={section}
                    title={title}
                    totalSections={totalSections}
                    problemSetCount={problemSets.length}
                    challengePending={!!challenge && !progress.questions[challenge.id]?.submitted}
                    problemSetResults={progress.problemSetResults}
                    sets={problemSets}
                    targetScore={targetScore}
                    firstPracticeTestSlug={firstPracticeTestSlug ?? null}
                    prevChapter={prevChapter ?? null}
                    nextChapter={nextChapter ?? null}
                  />
                )}
            </div>

            {!focusMode && (
              <aside className="hidden lg:block sticky top-6 self-start">
                <ChapterRightPanel
                  section={section}
                  estimatedPages={estimatedPages}
                  totalSections={totalSections}
                  completedSections={completedSections}
                  hasProblemSets={problemSets.length > 0}
                  nextUnreadTitle={nextUnread?.title ?? null}
                  nextUnreadAnchorId={nextUnread?.id ?? null}
                  bigIdea={bigIdea}
                  firstPracticeTestSlug={firstPracticeTestSlug ?? null}
                />
              </aside>
            )}
          </div>
        )
      })()}
    </div>
  )
}

// ---------- Hero CTA + completion card ----------

/**
 * Decisive call-to-action below the chapter summary. Label + scroll
 * target adapt to chapter progress so the student always sees a single
 * confident "what to do next" rather than a stack of options.
 */
function HeroCta({
  completedSections,
  totalSections,
  firstSectionId,
  firstUnreadId,
  hasProblemSets,
  hasProblemSetAttempts,
}: {
  completedSections: number
  totalSections: number
  firstSectionId: string
  firstUnreadId: string | null
  hasProblemSets: boolean
  hasProblemSetAttempts: boolean
}) {
  const allSectionsRead = completedSections >= totalSections && totalSections > 0
  let label: string
  let href: string

  if (completedSections === 0) {
    label = "Start chapter"
    href = `#${firstSectionId}`
  } else if (allSectionsRead && hasProblemSets && !hasProblemSetAttempts) {
    label = "Try the problem sets"
    href = "#chapter-problem-sets"
  } else if (allSectionsRead) {
    label = "Review chapter"
    href = `#${firstSectionId}`
  } else {
    label = "Continue chapter"
    href = `#${firstUnreadId ?? firstSectionId}`
  }

  function handleClick(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault()
    const targetId = href.startsWith("#") ? href.slice(1) : href
    const el = document.getElementById(targetId)
    if (!el) return
    el.scrollIntoView({ behavior: "smooth", block: "start" })
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", href)
    }
  }

  return (
    <a
      href={href}
      onClick={handleClick}
      className="inline-flex items-center gap-2 mt-7 px-5 py-2.5 rounded-lg text-[13px] font-semibold transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0"
      style={{
        backgroundColor: "var(--read-gold)",
        color: "var(--read-bg-inset)",
        boxShadow:
          "0 4px 14px -4px rgba(201,168,76,0.45), 0 0 0 1px rgba(201,168,76,0.3)",
      }}
    >
      {label}
      <ArrowRight className="w-3.5 h-3.5" aria-hidden />
    </a>
  )
}

/**
 * Completion block surfaced at the bottom of the chapter once every
 * section has been read. Shows per-difficulty problem-set scores against
 * the student's accuracy target, plus adaptive coaching copy and CTAs.
 */
function ChapterCompletionCard({
  section,
  title,
  totalSections,
  problemSetCount,
  challengePending,
  problemSetResults,
  sets,
  targetScore,
  firstPracticeTestSlug,
  prevChapter,
  nextChapter,
}: {
  section: Section | "General"
  title: string
  totalSections: number
  problemSetCount: number
  challengePending: boolean
  problemSetResults: ChapterProgress["problemSetResults"]
  sets: ReaderProblemSet[]
  targetScore: number | null
  firstPracticeTestSlug: string | null
  prevChapter: { slug: string; title: string } | null
  nextChapter: { slug: string; title: string } | null
}) {
  // Deep-link to this chapter's first practice test; fall back to the
  // Practice hub when the chapter has no bank yet (so the CTA never 404s).
  const practiceHref = firstPracticeTestSlug
    ? `/practice/session/${firstPracticeTestSlug}`
    : "/practice"
  const hasProblemSets = problemSetCount > 0

  // Build a score row per difficulty that exists in this chapter.
  const setMap = new Map(sets.map((s) => [s.difficulty, s]))
  type ScoreRow = {
    difficulty: "easy" | "medium" | "hard"
    accuracy: number | null
    target: number
    metTarget: boolean | null
  }
  const scoreRows: ScoreRow[] = (["easy", "medium", "hard"] as const)
    .filter((d) => setMap.has(d))
    .map((d) => {
      const result = problemSetResults[d]
      const ps = setMap.get(d)!
      const target = resolveAccuracyTarget(ps.targetAccuracyByScore, targetScore)
      const accuracy =
        result && result.total > 0
          ? Math.round((result.correct / result.total) * 100)
          : null
      return {
        difficulty: d,
        accuracy,
        target,
        metTarget: accuracy !== null ? accuracy >= target : null,
      }
    })

  const attemptedRows = scoreRows.filter((r) => r.accuracy !== null)
  const attemptedProblemSetCount = attemptedRows.length
  const nextSet = scoreRows.find(r => r.accuracy === null)
  const allSetsDone = hasProblemSets && !nextSet
  const noneAttempted = hasProblemSets && attemptedProblemSetCount === 0
  const belowTargetRows = attemptedRows.filter((r) => r.metTarget === false)
  const suggestChallenge = allSetsDone && !belowTargetRows.length && challengePending
  const reviewSets = !!nextSet || belowTargetRows.length > 0

  // Coaching copy keyed to problem-set performance. The state is chosen by a
  // pure, tested helper so the "no problem sets / no matching rows" cases resolve
  // to a safe generic message instead of reducing an empty array — the bug that
  // crashed the completion card for the welcome + section-intro chapters.
  const coachingState = selectChapterCoachingState({
    hasProblemSets,
    noneAttempted,
    attemptedCount: attemptedRows.length,
    belowTargetCount: belowTargetRows.length,
  })
  let coachingCopy: React.ReactNode
  if (coachingState === "none_attempted") {
    coachingCopy = (
      <>
        Start with the {nextSet?.difficulty} set. Solve it without looking back
        at the worked examples, then compare your approach with the solutions.
      </>
    )
  } else if (coachingState === "all_above_target" && nextSet) {
    coachingCopy = <>You met the target on the sets you tried. Next, try the {nextSet.difficulty} set without notes.</>
  } else if (suggestChallenge) {
    coachingCopy = <>You met every set target. Try the chapter challenge and choose the method yourself.</>
  } else if (coachingState === "all_above_target") {
    coachingCopy = (
      <>
        You met every set target. Try a timed set next, then review any
        question where you guessed or spent longer than you intended.
      </>
    )
  } else if (coachingState === "has_weakest") {
    const weakest = belowTargetRows.reduce((previous, r) =>
      r.target - (r.accuracy ?? 0) > previous.target - (previous.accuracy ?? 0) ? r : previous
    )
    const gap = weakest.target - (weakest.accuracy ?? 0)
    coachingCopy = (
      <>
        The {weakest.difficulty} set is {gap} percentage {gap === 1 ? "point" : "points"} below target.
        Rework one missed question before reading its solution. Identify the
        first step where your approach differed.
      </>
    )
  } else {
    coachingCopy = (
      <>
        Chapter complete. Keep the momentum going — move on to the next
        chapter in your path, or put these ideas under time pressure with a
        practice set.
      </>
    )
  }

  return (
    <div
      className="relative overflow-hidden rounded-2xl border px-7 sm:px-10 py-9 sm:py-11"
      style={{
        backgroundColor: "var(--read-bg-elevated)",
        borderColor: "var(--read-gold-strong)",
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% -10%, var(--read-gold-soft) 0%, transparent 60%)",
        }}
        aria-hidden
      />
      <div className="relative">
        <div className="flex items-center gap-2.5 mb-4">
          <CheckCircle2
            className="w-5 h-5"
            style={{ color: "var(--read-success)" }}
          />
          <p
            className="text-[10px] font-semibold uppercase tracking-[0.22em]"
            style={{ color: "var(--read-gold)" }}
          >
            {nextSet ? "Reading complete" : "Chapter complete"}
          </p>
        </div>
        <h2
          className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.01em] leading-[1.15]"
          style={{ color: "var(--read-text)" }}
        >
          {title}
        </h2>
        <p
          className="text-[13px] mt-3 leading-[1.6]"
          style={{ color: "var(--read-text-muted)" }}
        >
          {totalSections} section{totalSections === 1 ? "" : "s"} read
          {hasProblemSets
            ? noneAttempted
              ? ` · ${problemSetCount} graded problem set${
                  problemSetCount === 1 ? "" : "s"
                } waiting`
              : allSetsDone
              ? ` · all ${problemSetCount} graded problem set${
                  problemSetCount === 1 ? "" : "s"
                } attempted`
              : ` · ${attemptedProblemSetCount} of ${problemSetCount} graded problem sets attempted`
            : ""}
        </p>

        {/* Per-difficulty score grid — only visible when at least one set has been attempted */}
        {hasProblemSets && attemptedRows.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-3">
            {scoreRows.map(({ difficulty, accuracy, target, metTarget }) => (
              <div
                key={difficulty}
                className="flex flex-col gap-1.5 px-4 py-3 rounded-xl border min-w-[88px]"
                style={{
                  backgroundColor: "var(--read-bg-inset)",
                  borderColor:
                    metTarget === true
                      ? "rgba(62,207,142,0.22)"
                      : metTarget === false
                      ? "rgba(255,68,68,0.18)"
                      : "var(--read-border)",
                }}
              >
                <span
                  className="text-[10px] uppercase tracking-[0.18em] font-semibold"
                  style={{ color: "var(--read-text-faint)" }}
                >
                  {difficulty}
                </span>
                {accuracy !== null ? (
                  <>
                    <span
                      className="text-[22px] font-semibold leading-none tracking-tight tabular-nums"
                      style={{
                        color:
                          metTarget === true
                            ? "var(--read-success)"
                            : metTarget === false
                            ? "#E07070"
                            : "var(--read-text)",
                      }}
                    >
                      {accuracy}%
                    </span>
                    <span
                      className="text-[11px] leading-none"
                      style={{ color: "var(--read-text-faint)" }}
                    >
                      target {target}%{metTarget === true ? " ✓" : ""}
                    </span>
                  </>
                ) : (
                  <span
                    className="text-[20px] font-semibold leading-none"
                    style={{ color: "var(--read-text-faint)" }}
                  >
                    —
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        <p
          className="text-[14px] mt-5 leading-[1.6] max-w-xl"
          style={{ color: "var(--read-text-body)" }}
        >
          {coachingCopy}
        </p>

        <div className="flex flex-wrap gap-3 mt-6">
          {reviewSets || suggestChallenge ? (
            <a
              href={suggestChallenge ? "#chapter-challenge" : "#chapter-problem-sets"}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-[13px] font-semibold transition-all duration-200 hover:-translate-y-0.5"
              style={{
                backgroundColor: "var(--read-gold)",
                color: "var(--read-bg-inset)",
              }}
            >
              {suggestChallenge ? "Try the chapter challenge" : belowTargetRows.length
                ? "Review problem sets" : noneAttempted ? "Try the problem sets" : "Continue problem sets"}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            </a>
          ) : (
            <Link
              href={practiceHref}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-[13px] font-semibold transition-all duration-200 hover:-translate-y-0.5"
              style={{
                backgroundColor: "var(--read-gold)",
                color: "var(--read-bg-inset)",
              }}
            >
              {section === "General" ? "Start practicing" : `Practice ${section}`}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            </Link>
          )}
          <Link
            href="/review/all"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-[13px] font-semibold border transition-colors"
            style={{
              borderColor: "var(--read-border-strong)",
              color: "var(--read-text)",
              backgroundColor: "transparent",
            }}
          >
            Review queue
          </Link>
          <Link
            href="/chapters"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-[13px] font-semibold transition-colors"
            style={{ color: "var(--read-text-muted)" }}
          >
            All chapters
          </Link>
        </div>

        {(prevChapter || nextChapter) && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 mt-6 pt-5"
            style={{ borderTop: "1px solid var(--read-border)" }}
          >
            {prevChapter ? (
              <Link
                href={`/chapters/${prevChapter.slug}`}
                className="inline-flex items-center gap-2 text-[13px] font-medium transition-opacity hover:opacity-80"
                style={{ color: "var(--read-text-muted)" }}
              >
                <ArrowLeft className="w-3.5 h-3.5 flex-shrink-0" aria-hidden />
                <span className="truncate max-w-[42vw] sm:max-w-xs">
                  Previous: {prevChapter.title}
                </span>
              </Link>
            ) : (
              <span aria-hidden />
            )}
            {nextChapter && (
              <Link
                href={`/chapters/${nextChapter.slug}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-[13px] font-semibold border transition-all duration-200 hover:-translate-y-0.5"
                style={{
                  borderColor: "var(--read-gold)",
                  color: "var(--read-gold)",
                  backgroundColor: "transparent",
                }}
              >
                <span className="truncate max-w-[52vw] sm:max-w-sm">
                  Next chapter: {nextChapter.title}
                </span>
                <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" aria-hidden />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ---------- Section notes ----------

/**
 * Inline note-taking block at the bottom of each section card. Notes
 * persist to ChapterProgress.notes (keyed by section id) and ride the
 * existing localStorage + debounced server-push pipeline. Collapsed by
 * default so the reading flow stays clean; the "Add note" affordance
 * expands the editor on click and stays expanded if the note is non-empty.
 */
function SectionNotes({
  sectionId,
  notes,
  update,
}: {
  sectionId: string
  notes: Record<string, string>
  update: (
    u: (prev: ChapterProgress) => ChapterProgress,
    opts?: { immediate?: boolean }
  ) => void
}) {
  const value = notes[sectionId] ?? ""
  const hasNote = value.trim().length > 0
  const [open, setOpen] = useState(hasNote)

  function setNote(next: string) {
    update((prev) => ({
      ...prev,
      notes: { ...(prev.notes ?? {}), [sectionId]: next },
    }))
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] font-semibold transition-colors"
        style={{ color: "var(--read-text-faint)" }}
      >
        <Lightbulb className="w-3 h-3" />
        Add a note
      </button>
    )
  }

  return (
    <div
      className="rounded-xl border p-4"
      style={{
        borderColor: "var(--read-border)",
        backgroundColor: "var(--read-bg-inset)",
      }}
    >
      <div className="flex items-center justify-between mb-2">
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.22em]"
          style={{ color: "var(--read-gold)" }}
        >
          Your note
        </p>
        {!hasNote && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-[10px] uppercase tracking-[0.18em]"
            style={{ color: "var(--read-text-faint)" }}
          >
            Cancel
          </button>
        )}
      </div>
      <textarea
        value={value}
        onChange={(e) => setNote(e.target.value)}
        placeholder="What clicked? Where did you struggle? Notes save automatically."
        rows={3}
        className="w-full bg-transparent border-0 outline-none resize-y text-[16px] leading-[1.6]"
        style={{ color: "var(--read-text-body)" }}
      />
    </div>
  )
}

// ---------- Section card ----------

function SectionCard({
  section: s,
  hydrated,
  progress,
  update,
  nextSectionId,
  nextSectionTitle,
  hasProblemSets,
}: {
  section: ReaderSection
  hydrated: boolean
  progress: ChapterProgress
  update: (
    u: (prev: ChapterProgress) => ChapterProgress,
    opts?: { immediate?: boolean }
  ) => void
  nextSectionId: string | null
  nextSectionTitle: string | null
  hasProblemSets: boolean
}) {
  const read = !!progress.sectionsRead[s.id]

  // Where the "Continue" CTA sends the student once this section is read:
  // the next section if there is one, otherwise the problem sets (the
  // natural next step after the last reading section). Null only on the
  // final section of a chapter with no problem sets — nothing follows.
  const continueTarget = nextSectionId
    ? { id: nextSectionId, label: nextSectionTitle ?? "the next section" }
    : hasProblemSets
      ? { id: "chapter-problem-sets", label: "the problem sets" }
      : null

  function handleContinue(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault()
    if (!continueTarget) return
    const el = document.getElementById(continueTarget.id)
    if (!el) return
    el.scrollIntoView({ behavior: "smooth", block: "start" })
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${continueTarget.id}`)
    }
  }

  const icon =
    s.type === "pretest" ? (
      <FlaskConical className="w-5 h-5" style={{ color: "var(--read-gold)" }} />
    ) : s.type === "summary" ? (
      <Award className="w-5 h-5" style={{ color: "var(--read-gold)" }} />
    ) : (
      <BookOpen className="w-5 h-5" style={{ color: "var(--read-gold)" }} />
    )

  return (
    <article
      id={s.id}
      className={cn(styles.part, "rounded-2xl border transition-colors scroll-mt-6")}
      style={{
        backgroundColor: "var(--read-bg-elevated)",
        borderColor: read ? "var(--read-border)" : "var(--read-border-strong)",
      }}
    >
      <header
        className="flex items-start gap-4 px-6 sm:px-8 py-6 border-b"
        style={{ borderColor: "var(--read-border)" }}
      >
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5"
          style={{ backgroundColor: "var(--read-gold-soft)" }}
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <p
            className="text-[10px] font-semibold uppercase tracking-[0.22em]"
            style={{ color: "var(--read-gold)" }}
          >
            {s.type === "pretest"
              ? "Pretest"
              : s.type === "summary"
              ? "Summary"
              : "Reading"}
          </p>
          <h2
            className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.01em] mt-1 leading-[1.2]"
            style={{ color: "var(--read-text)" }}
          >
            {s.title}
          </h2>
        </div>
        {hydrated && read && (
          <span
            className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.22em] flex-shrink-0 mt-1"
            style={{ color: "var(--read-success)" }}
          >
            <CheckCircle2 className="w-3 h-3" />
            Read
          </span>
        )}
      </header>

      <div className="px-6 sm:px-8 py-7 space-y-6">
        {s.intro && (
          <div
            className={cn(styles.intro, "p-5 rounded-xl border text-[14px] leading-[1.75]")}
            style={{
              borderColor: "var(--read-gold-strong)",
              backgroundColor: "var(--read-gold-soft)",
              color: "var(--read-text-body)",
            }}
          >
            <div className="flex items-start gap-3">
              <Sparkles
                className="w-4 h-4 flex-shrink-0 mt-1"
                style={{ color: "var(--read-gold)" }}
              />
              <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeCaretSup]} components={mdComponents}>
                {s.intro}
              </ReactMarkdown>
            </div>
          </div>
        )}

        {s.pretestQuestions.map((q) => (
          <InlineQuestion
            key={q.id}
            question={q}
            label="Pretest"
            progress={progress}
            update={update}
          />
        ))}

        {s.body && (
          <div className="prose-chapter prose-chapter-dropcap">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeCaretSup]} components={mdComponents}>
              {transformRecallChecks(s.body)}
            </ReactMarkdown>
          </div>
        )}

        {s.checkQuestions.length > 0 && (
          <div className="pt-2 space-y-5">
            <div className="flex items-center gap-3">
              <p
                className="text-[10px] font-semibold uppercase tracking-[0.22em]"
                style={{ color: "var(--read-gold)" }}
              >
                Recall Check
              </p>
              <span
                className="h-px flex-1"
                style={{
                  background:
                    "linear-gradient(to right, var(--read-gold-strong), transparent)",
                }}
                aria-hidden
              />
            </div>
            {s.checkQuestions.map((q) => (
              <InlineQuestion
                key={q.id}
                question={q}
                label="Check your understanding"
                progress={progress}
                update={update}
              />
            ))}
          </div>
        )}

        {hydrated && (
          <SectionNotes
            sectionId={s.id}
            notes={progress.notes ?? {}}
            update={update}
          />
        )}

        {!read && hydrated && (
          <button
            onClick={() =>
              update(
                (prev) => ({
                  ...prev,
                  sectionsRead: { ...prev.sectionsRead, [s.id]: true },
                }),
                { immediate: true }
              )
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold tracking-tight hover:opacity-90 hover:scale-[1.02] transition-all duration-200"
            style={{ backgroundColor: "var(--read-gold)", color: "var(--read-bg-inset)" }}
          >
            <Check className="w-3.5 h-3.5" />
            Mark section complete
          </button>
        )}

        {/* Once read, replace the dead-end button with a forward CTA so the
            student keeps moving through the chapter instead of navigating
            back to the table of contents by hand. */}
        {read && hydrated && continueTarget && (
          <div className="flex items-center gap-3 flex-wrap">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em]"
              style={{ color: "var(--read-success)" }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Section complete
            </span>
            <a
              href={`#${continueTarget.id}`}
              onClick={handleContinue}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold tracking-tight hover:opacity-90 hover:scale-[1.02] transition-all duration-200"
              style={{ backgroundColor: "var(--read-gold)", color: "var(--read-bg-inset)" }}
            >
              Continue to {continueTarget.label}
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    </article>
  )
}

// ---------- Inline question (pretest or check-your-understanding) ----------

/**
 * Renders a question's shared passage / set / source text above its prompt.
 * RC questions (and MSR sets) ask about "the passage" — without this block the
 * question is unanswerable. Styled as a distinct inset panel.
 */
function PassageContext({
  text,
  sortableTables = false,
  questionType,
}: {
  text: string
  sortableTables?: boolean
  questionType: string
}) {
  if (questionType === "Multi-Source Reasoning") {
    return <MultiSourceTabs context={text} variant="reader" />
  }

  return (
    <div
      className="rounded-xl border px-4 py-3.5"
      style={{
        borderColor: "var(--read-border)",
        backgroundColor: "var(--read-bg-inset)",
      }}
    >
      <p
        className="text-[10px] font-semibold uppercase tracking-[0.18em] mb-2"
        style={{ color: "var(--read-text-faint)" }}
      >
        Passage
      </p>
      <div
        className="text-[14px] leading-relaxed space-y-3"
        style={{ color: "var(--read-text-body)" }}
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeCaretSup]}
          components={sortableTables ? sortableQuestionMdComponents : mdComponents}
        >
          {text}
        </ReactMarkdown>
      </div>
    </div>
  )
}

/** Grades a reader question. TPA is correct only when every column's row
 *  selection matches; single-select falls back to the picked index. Mirrors
 *  SessionClient's isAnswerCorrect so the two surfaces never disagree. */
function isReaderAnswerCorrect(
  q: ReaderQuestion,
  selected: number | null,
  twoPartSelections: (number | null)[] | undefined
): boolean {
  if (q.twoPartCorrectAnswers && twoPartSelections) {
    return q.twoPartCorrectAnswers.every((ans, i) => twoPartSelections[i] === ans)
  }
  return selected === q.correctAnswer
}

/** Two-Part Analysis answer grid — one selection per column. Reader-themed
 *  sibling of SessionClient's TwoPartGrid (CSS vars instead of fixed hex so
 *  it follows the reading-theme toggle). */
function ReaderTwoPartGrid({
  question: q,
  selections,
  submitted,
  onSelect,
}: {
  question: ReaderQuestion
  selections: (number | null)[]
  submitted: boolean
  onSelect: (colIdx: number, rowIdx: number) => void
}) {
  const cols = q.twoPartColumns ?? []
  const rows = q.options
  const correctAnswers = q.twoPartCorrectAnswers

  return (
    <div
      className="overflow-x-auto rounded-lg border"
      style={{ borderColor: "var(--read-border-strong)" }}
    >
      <table className="w-full border-collapse text-sm">
        <thead style={{ backgroundColor: "var(--read-bg-elevated)" }}>
          <tr>
            <th
              className="text-left py-3 px-4 border-b w-1/2"
              style={{ borderColor: "var(--read-border)" }}
            />
            {cols.map((col) => (
              <th
                key={col}
                className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wide border-b"
                style={{ color: "var(--read-gold)", borderColor: "var(--read-border)" }}
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr
              key={ri}
              className="border-b"
              style={{ borderColor: "var(--read-border)" }}
            >
              <td
                className="py-3 px-4 text-[13px]"
                style={{ color: "var(--read-text-body)" }}
              >
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeCaretSup]}
                  components={mdComponents}
                >
                  {row}
                </ReactMarkdown>
              </td>
              {cols.map((_, ci) => {
                const isSelected = selections[ci] === ri
                const isCorrectCell = correctAnswers?.[ci] === ri

                let borderColor = "var(--read-border-strong)"
                let backgroundColor = "transparent"
                if (submitted && isSelected && isCorrectCell) {
                  borderColor = "var(--read-success)"
                  backgroundColor = "var(--read-success-soft)"
                } else if (submitted && isSelected) {
                  borderColor = "var(--read-error)"
                  backgroundColor = "var(--read-error-soft)"
                } else if (submitted && isCorrectCell) {
                  borderColor = "var(--read-success)"
                } else if (isSelected) {
                  borderColor = "var(--read-gold-strong)"
                  backgroundColor = "var(--read-gold-soft)"
                }

                // Accessible name carries both axes + outcome (same
                // pattern as the practice runner's TPA grid).
                const rowText = row.replace(/\*\*/g, "").replace(/\s+/g, " ").trim()
                const outcome = submitted
                  ? isCorrectCell
                    ? " — correct answer"
                    : isSelected
                    ? " — your selection, incorrect"
                    : ""
                  : ""
                return (
                  <td key={ci} className="py-3 px-4 text-center">
                    <button
                      type="button"
                      onClick={() => onSelect(ci, ri)}
                      disabled={submitted}
                      aria-label={`${cols[ci]}: ${rowText}${outcome}`}
                      aria-pressed={isSelected}
                      className="w-6 h-6 rounded-full border-2 mx-auto flex items-center justify-center transition-colors disabled:cursor-default tpa-radio"
                      style={{ borderColor, backgroundColor }}
                    >
                      {isSelected && (
                        <div
                          className="w-2.5 h-2.5 rounded-full"
                          style={{
                            backgroundColor: submitted
                              ? isCorrectCell
                                ? "var(--read-success)"
                                : "var(--read-error)"
                              : "var(--read-gold)",
                          }}
                        />
                      )}
                      {submitted && isCorrectCell && !isSelected && (
                        <Check
                          className="w-3 h-3"
                          style={{ color: "var(--read-success)" }}
                        />
                      )}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function InlineQuestion({
  question: q,
  label,
  progress,
  update,
}: {
  question: ReaderQuestion
  label: string
  progress: ChapterProgress
  update: (
    u: (prev: ChapterProgress) => ChapterProgress,
    opts?: { immediate?: boolean }
  ) => void
}) {
  // Memoized so `state`'s identity is stable across renders when the
  // underlying progress entry hasn't changed. Without this, every
  // render produced a new object literal, defeating the useCallback on
  // `patch` (lint flagged it as react-hooks/exhaustive-deps).
  const state: QuestionProgress = useMemo(
    () =>
      progress.questions[q.id] ?? {
        selected: null,
        submitted: false,
        confidence: null,
        selfExplanation: "",
      },
    [progress.questions, q.id]
  )

  // Local draft for the self-explanation textarea. Writing every
  // keystroke into chapter-level progress re-rendered EVERY section's
  // markdown per character (~27ms/keystroke on the largest chapters,
  // multiples of that on mobile). The draft commits on blur and submit.
  const [draftExplanation, setDraftExplanation] = useState(
    state.selfExplanation
  )
  // Commit the draft into chapter progress (localStorage + queued push).
  // Runs on blur AND on tab-hide: without the pagehide path, text typed
  // and never blurred (Cmd+W with focus still in the box) was lost —
  // pre-draft every keystroke persisted.
  // Latest draft/stored/update in refs so the tab-hide listener
  // (registered once) reads current values without re-subscribing on
  // every keystroke. Writes happen in an effect, not during render.
  const draftRef = useRef(draftExplanation)
  const storedRef = useRef(state.selfExplanation)
  const updateRef = useRef(update)
  useEffect(() => {
    draftRef.current = draftExplanation
    storedRef.current = state.selfExplanation
    updateRef.current = update
  }, [draftExplanation, state.selfExplanation, update])

  // Render-time resync when the stored value changes underneath
  // (cross-device hydrate) and the student isn't mid-edit — same
  // prev-state pattern as SaveForReviewButton.
  const [prevStoredExplanation, setPrevStoredExplanation] = useState(
    state.selfExplanation
  )
  if (prevStoredExplanation !== state.selfExplanation) {
    setPrevStoredExplanation(state.selfExplanation)
    if (draftExplanation === "" && state.selfExplanation !== "") {
      setDraftExplanation(state.selfExplanation)
    }
  }

  const patch = useCallback(
    (fields: Partial<QuestionProgress>) => {
      // A submit is a milestone (push straight away); selections and
      // self-explanation typing stay on the debounce.
      update(
        (prev) => ({
          ...prev,
          questions: {
            ...prev.questions,
            [q.id]: { ...state, ...fields },
          },
          ...(fields.submitted === true || fields.skipped === true ? {
            questionExposures: { ...prev.questionExposures, [q.id]: Date.now() },
          } : {}),
        }),
        { immediate: fields.submitted === true }
      )
    },
    [q.id, state, update]
  )

  /** Persist the draft into chapter progress. Called on blur, on submit,
   *  and on tab-hide — without the last one, text typed and never
   *  blurred (Cmd+W with focus still in the box) was silently lost. */
  const commitDraft = useCallback(() => {
    if (draftRef.current === storedRef.current) return
    updateRef.current((prev) => ({
      ...prev,
      questions: {
        ...prev.questions,
        [q.id]: {
          ...(prev.questions[q.id] ?? state),
          selfExplanation: draftRef.current,
        },
      },
    }))
  }, [q.id, state])
  useEffect(() => {
    const onHide = () => commitDraft()
    window.addEventListener("pagehide", onHide)
    document.addEventListener("visibilitychange", onHide)
    return () => {
      window.removeEventListener("pagehide", onHide)
      document.removeEventListener("visibilitychange", onHide)
      commitDraft()
    }
  }, [commitDraft])

  const isTwoPart = !!q.twoPartColumns?.length
  // Normalize to one slot per column so a partially-answered TPA (or a stale
  // save with a different column count) renders without index drift.
  const twoPartSelections = isTwoPart
    ? q.twoPartColumns!.map((_, i) => state.twoPartSelections?.[i] ?? null)
    : undefined
  const hasAnswer = isTwoPart
    ? twoPartSelections!.every((s) => s !== null)
    : state.selected !== null
  const canSubmit = hasAnswer && !state.submitted && state.confidence !== null
  const isCorrect = isReaderAnswerCorrect(q, state.selected, twoPartSelections)

  return (
    <div
      className={cn(styles.question, "rounded-xl border overflow-hidden")}
      style={{
        borderColor: state.submitted
          ? isCorrect
            ? "var(--read-success-soft)"
            : "var(--read-error-soft)"
          : "var(--read-border-strong)",
        backgroundColor: "var(--read-bg-inset)",
      }}
    >
      <div
        className="px-5 py-4 border-b flex items-center gap-2.5"
        style={{ borderColor: "var(--read-border)" }}
      >
        <BrainCircuit className="w-3.5 h-3.5" style={{ color: "var(--read-gold)" }} />
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.22em]"
          style={{ color: "var(--read-gold)" }}
        >
          {label}
        </p>
        <span
          className="text-[10px] ml-auto tracking-wide"
          style={{ color: "var(--read-text-faint)" }}
        >
          {q.subtopic} · {q.difficulty}
        </span>
      </div>

      <div className="px-5 py-5 space-y-4">
        {q.context && (
          <PassageContext
            text={q.context}
            sortableTables={q.type === "Table Analysis"}
            questionType={q.type}
          />
        )}
        {/* Graphics Interpretation: the chart the prompt refers to. Without
            this the reader showed "the graph shows..." with no graph. */}
        {q.chartSpec && <QuestionChart spec={q.chartSpec} />}
        <div>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeCaretSup]}
            components={
              q.type === "Table Analysis" ? sortableQuestionMdComponents : mdComponents
            }
          >
            {q.prompt}
          </ReactMarkdown>
        </div>

        {/* Answer input — TPA selection grid, or the single-select options list */}
        {isTwoPart ? (
          <ReaderTwoPartGrid
            question={q}
            selections={twoPartSelections!}
            submitted={state.submitted}
            onSelect={(ci, ri) => {
              if (state.submitted) return
              const next = [...twoPartSelections!]
              next[ci] = ri
              patch({ twoPartSelections: next })
            }}
          />
        ) : (
        <div className="space-y-2">
          {q.options.map((opt, idx) => {
            const isChosen = state.selected === idx
            const isCorrectOpt = q.correctAnswer === idx
            const showResult = state.submitted
            const border = showResult
              ? isCorrectOpt
                ? "var(--read-success)"
                : isChosen
                ? "var(--read-error)"
                : "var(--read-border)"
              : isChosen
              ? "var(--read-gold-strong)"
              : "var(--read-border-strong)"
            const bg = showResult
              ? isCorrectOpt
                ? "var(--read-success-soft)"
                : isChosen
                ? "var(--read-error-soft)"
                : "var(--read-bg-elevated)"
              : isChosen
              ? "var(--read-gold-soft)"
              : "var(--read-bg-elevated)"
            return (
              <button
                key={idx}
                type="button"
                onClick={() => !state.submitted && patch({ selected: idx })}
                disabled={state.submitted}
                className="w-full flex items-start gap-3 p-3 rounded-lg border text-left transition-colors disabled:cursor-default"
                style={{ borderColor: border, backgroundColor: bg }}
              >
                <span
                  className="inline-flex items-center justify-center w-6 h-6 rounded text-xs font-semibold flex-shrink-0"
                  style={{
                    backgroundColor: showResult
                      ? isCorrectOpt
                        ? "var(--read-success)"
                        : isChosen
                        ? "var(--read-error)"
                        : "var(--read-border)"
                      : isChosen
                      ? "var(--read-gold)"
                      : "var(--read-border)",
                    color:
                      showResult && (isCorrectOpt || isChosen)
                        ? "var(--read-bg-inset)"
                        : isChosen
                        ? "var(--read-bg-inset)"
                        : "var(--read-text-muted)",
                  }}
                >
                  {String.fromCharCode(65 + idx)}
                </span>
                <div className="flex-1 min-w-0 text-[14px]" style={{ color: "var(--read-text-body)" }}>
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeCaretSup]}
                    components={mdComponents}
                  >
                    {opt}
                  </ReactMarkdown>
                </div>
              </button>
            )
          })}
        </div>
        )}

        {/* Confidence + self-explanation (pre-submit only) */}
        {!state.submitted && hasAnswer && (
          <div
            className="pt-4 space-y-4 border-t"
            style={{ borderColor: "var(--read-border)" }}
          >
            <div>
              <p
                className="text-[10px] font-semibold uppercase tracking-[0.22em] mb-2.5"
                style={{ color: "var(--read-gold)" }}
              >
                How confident are you?
              </p>
              <div className="flex gap-2">
                {(["low", "med", "high"] as const).map((c) => {
                  const active = state.confidence === c
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => patch({ confidence: c })}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-medium tracking-tight border transition-colors"
                      style={{
                        borderColor: active
                          ? "var(--read-gold-strong)"
                          : "var(--read-border-strong)",
                        color: active
                          ? "var(--read-gold)"
                          : "var(--read-text-muted)",
                        backgroundColor: active
                          ? "var(--read-gold-soft)"
                          : "transparent",
                      }}
                    >
                      {c === "low" ? "Low" : c === "med" ? "Medium" : "High"}
                    </button>
                  )
                })}
              </div>
            </div>
            <div>
              <p
                className="text-[10px] font-semibold uppercase tracking-[0.22em] mb-2.5"
                style={{ color: "var(--read-gold)" }}
              >
                In one sentence, why?{" "}
                <span
                  className="font-display-italic normal-case tracking-normal"
                  style={{ color: "var(--read-text-faint)" }}
                >
                  (optional — but saying it cements it)
                </span>
              </p>
              <textarea
                value={draftExplanation}
                onChange={(e) => setDraftExplanation(e.target.value)}
                onBlur={commitDraft}
                rows={2}
                placeholder="e.g., Order matters here because president ≠ VP, so I used P(n, k)"
                className="w-full border rounded-xl p-3 text-[16px] leading-[1.6] focus:outline-none focus:ring-2 resize-none transition-all"
                style={{
                  backgroundColor: "var(--read-bg-elevated)",
                  borderColor: "var(--read-border-strong)",
                  color: "var(--read-text-body)",
                }}
              />
            </div>
            <button
              onClick={() =>
                patch({ submitted: true, selfExplanation: draftExplanation })
              }
              disabled={!canSubmit}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold tracking-tight hover:opacity-90 hover:scale-[1.02] transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:scale-100"
              style={{ backgroundColor: "var(--read-gold)", color: "var(--read-bg-inset)" }}
            >
              Submit
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Explanation (post-submit) */}
        {state.submitted && (
          <PostSubmitReveal question={q} state={state} />
        )}
      </div>
    </div>
  )
}

function PostSubmitReveal({
  question,
  state,
}: {
  question: ReaderQuestion
  state: QuestionProgress
}) {
  const isCorrect = isReaderAnswerCorrect(
    question,
    state.selected,
    state.twoPartSelections
  )
  const [showExplanation, setShowExplanation] = useState(!isCorrect)

  // Calibration hint — compare confidence vs correctness.
  const calibrationLabel =
    state.confidence === "high" && !isCorrect
      ? "Confidence was High but missed — slow down on this pattern next time."
      : state.confidence === "low" && isCorrect
      ? "Confidence was Low but you nailed it — don't second-guess; your instinct was right."
      : state.confidence === "med" && !isCorrect
      ? "Medium confidence, wrong answer — this is the sweet spot for error-log notes."
      : null

  return (
    <div
      className="pt-4 border-t space-y-3"
      style={{ borderColor: "var(--read-border)" }}
    >
      <div
        className="flex items-start gap-3 p-3 rounded-lg text-[13px]"
        style={{
          backgroundColor: isCorrect
            ? "var(--read-success-soft)"
            : "var(--read-error-soft)",
          color: isCorrect ? "var(--read-success)" : "var(--read-error)",
        }}
      >
        {isCorrect ? (
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
        ) : (
          <X className="w-4 h-4 flex-shrink-0 mt-0.5" />
        )}
        <div>
          <p className="font-semibold">
            {isCorrect
              ? "Correct."
              : question.correctAnswerLetter
              ? `Incorrect. The answer is ${question.correctAnswerLetter}.`
              : "Incorrect. The correct selections are marked in the grid above."}
          </p>
          {calibrationLabel && (
            <p className="text-[12px] mt-1 opacity-90">{calibrationLabel}</p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowExplanation((s) => !s)}
        className="inline-flex items-center gap-1.5 text-xs transition-colors"
        style={{ color: "var(--read-text-muted)" }}
      >
        <Lightbulb className="w-3.5 h-3.5" />
        {showExplanation ? "Hide" : "Show"} explanation
        <ChevronDown
          className={cn(
            "w-3 h-3 transition-transform",
            showExplanation && "rotate-180"
          )}
        />
      </button>

      {showExplanation && (
        <div
          className="p-4 rounded-lg border"
          style={{
            backgroundColor: "var(--read-bg-elevated)",
            borderColor: "var(--read-border)",
          }}
        >
          {!isCorrect && state.selected !== null && (
            <div
              className="flex items-center gap-2.5 text-[11px] mb-4 pb-3 border-b"
              style={{ borderColor: "var(--read-border)" }}
            >
              <span style={{ color: "var(--read-error)" }}>
                You chose {String.fromCharCode(65 + state.selected)}
              </span>
              <span style={{ color: "var(--read-text-faint)" }}>&middot;</span>
              <span style={{ color: "var(--read-success)" }}>
                Correct: {question.correctAnswerLetter}
              </span>
            </div>
          )}
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeCaretSup]} components={mdComponents}>
            {question.explanation}
          </ReactMarkdown>
          <QuestionFeedbackBar key={question.id} questionId={question.id} variant="explanation" />
          {state.selfExplanation.trim() && (
            <div
              className="mt-4 pt-4 border-t"
              style={{ borderColor: "var(--read-border)" }}
            >
              <p
                className="text-[10px] font-semibold uppercase tracking-widest mb-1.5"
                style={{ color: "var(--read-text-faint)" }}
              >
                Your pre-submit plan
              </p>
              <p
                className="text-[13px] italic"
                style={{ color: "var(--read-text-body)" }}
              >
                &ldquo;{state.selfExplanation.trim()}&rdquo;
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ---------- End-of-chapter problem sets ----------

function ProblemSetsBlock({
  slug,
  sets,
  targetScore,
  progress,
  update,
}: {
  slug: string
  sets: ReaderProblemSet[]
  targetScore: number | null
  progress: ChapterProgress
  update: (
    u: (prev: ChapterProgress) => ChapterProgress,
    opts?: { immediate?: boolean }
  ) => void
}) {
  const readySets = useMemo(
    () => sets.filter((s) => s.questions.length > 0),
    [sets]
  )
  if (readySets.length === 0) return null

  return (
    <section
      className="rounded-2xl border"
      style={{
        backgroundColor: "var(--read-bg-elevated)",
        borderColor: "var(--read-border-strong)",
      }}
    >
      <div
        className="px-6 sm:px-8 py-6 border-b"
        style={{ borderColor: "var(--read-border)" }}
      >
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.22em]"
          style={{ color: "var(--read-gold)" }}
        >
          End of Chapter
        </p>
        <h2
          className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.01em] mt-1.5 leading-[1.1]"
          style={{ color: "var(--read-text)" }}
        >
          Graded problem{" "}
          <span className="font-display-italic" style={{ color: "var(--read-gold)" }}>
            sets.
          </span>
        </h2>
        <p
          className="text-[14px] mt-3 leading-[1.75]"
          style={{ color: "var(--read-text-body)" }}
        >
          These are practice checkpoints. Targets are study guidelines, not a
          validated conversion to an official GMAT score.
        </p>
      </div>

      <div className="px-6 sm:px-8 py-6 grid sm:grid-cols-3 gap-4">
        {readySets.map((set) => (
          <ProblemSetCard
            key={set.difficulty}
            slug={slug}
            set={set}
            targetScore={targetScore}
            progress={progress}
            update={update}
          />
        ))}
      </div>

      {/* Interleaved mixed review — the next-step drill once the student
          has run at least one problem set. Pulls from current chapter +
          past completed chapters + recent misses + review queue. */}
      <div
        className="px-6 sm:px-8 py-6 border-t"
        style={{ borderColor: "var(--read-border)" }}
      >
        <MixedReviewCard
          chapterSlug={slug}
          unlocked={hasAnyProblemSetResult(progress)}
          variant="chapter"
        />
      </div>
    </section>
  )
}

function hasAnyProblemSetResult(progress: ChapterProgress): boolean {
  const r = progress.problemSetResults
  if (!r) return false
  return (["easy", "medium", "hard"] as const).some((d) => {
    const entry = r[d]
    return !!entry && entry.total > 0
  })
}

function ProblemSetCard({
  slug,
  set,
  targetScore,
  progress,
  update,
}: {
  slug: string
  set: ReaderProblemSet
  targetScore: number | null
  progress: ChapterProgress
  update: (
    u: (prev: ChapterProgress) => ChapterProgress,
    opts?: { immediate?: boolean }
  ) => void
}) {
  const [activeRun, setActiveRun] = useState<{ set: ReaderProblemSet; run?: GradedSetRun } | null>(null)
  const result = progress.problemSetResults[set.difficulty]
  const run = progress.problemSetRuns?.[set.difficulty]
  const restored = resolveGradedSetRun(set.questions, set.previousQuestions, run)
  const resumable = restored?.run ?? null
  const runnerSet = restored ? { ...set, questions: restored.questions } : set
  // Freeze the deck when opening: the final checkpoint must not switch an
  // older in-flight set to the new content before its result is saved.
  const runningSet = activeRun?.set ?? set
  const currentResult = resultMatchesCurrentSet(set.questions, set.previousQuestions, result)
  const targetPct = resolveAccuracyTarget(set.targetAccuracyByScore, targetScore)
  const achievedPct =
    result && result.total > 0
      ? Math.round((result.correct / result.total) * 100)
      : null
  const passedTarget = currentResult && achievedPct !== null && achievedPct >= targetPct

  const colorVar =
    passedTarget === true
      ? "var(--read-success)"
      : achievedPct !== null && currentResult
      ? "var(--read-error)"
      : "var(--read-gold)"

  return (
    <>
      <button
        type="button"
        onClick={() => setActiveRun({ set: runnerSet, run: resumable ?? undefined })}
        className="group p-5 rounded-2xl border text-left transition-all duration-300 hover:-translate-y-0.5"
        style={{
          borderColor: "var(--read-border-strong)",
          backgroundColor: "var(--read-bg-inset)",
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <p
            className="text-[10px] font-semibold uppercase tracking-[0.22em]"
            style={{ color: colorVar }}
          >
            {set.difficulty}
          </p>
          {resumable ? (
            <span
              className="text-[10px] px-2 py-0.5 rounded font-semibold uppercase tracking-[0.18em]"
              style={{
                backgroundColor: "var(--read-gold-soft)",
                color: "var(--read-gold)",
              }}
            >
              Resume{restored?.previousVersion ? " previous set" : ""} · Q{resumable.idx + 1}
            </span>
          ) : (
            achievedPct !== null && (
              <span
                className="text-[10px] px-2 py-0.5 rounded font-semibold uppercase tracking-[0.18em]"
                style={{
                  backgroundColor: !currentResult ? "var(--read-gold-soft)" : passedTarget
                    ? "var(--read-success-soft)"
                    : "var(--read-error-soft)",
                  color: !currentResult ? "var(--read-gold)" : passedTarget ? "var(--read-success)" : "var(--read-error)",
                }}
              >
                {!currentResult ? "Previous set" : passedTarget ? "Passed" : "Retake"}
              </span>
            )
          )}
        </div>
        <p
          className="font-display text-base font-semibold tracking-tight"
          style={{ color: "var(--read-text)" }}
        >
          {set.questions.length} question{set.questions.length === 1 ? "" : "s"}
        </p>
        <div
          className="mt-4 h-1.5 rounded-full overflow-hidden"
          style={{ backgroundColor: "var(--read-border)" }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${achievedPct ?? 0}%`,
              backgroundColor: colorVar,
            }}
          />
        </div>
        <div
          className="mt-2.5 flex items-center justify-between text-[11px] tabular-nums"
          style={{ color: "var(--read-text-faint)" }}
        >
          <span>
            {achievedPct === null
              ? `Goal: ${targetPct}%`
              : !currentResult ? `Previous set: ${achievedPct}%` : `You: ${achievedPct}% · Goal: ${targetPct}%`}
          </span>
        </div>
      </button>

      {activeRun && (
        <ProblemSetRunner
          slug={slug}
          set={runningSet}
          targetPct={targetPct}
          initialRun={activeRun.run}
          onClose={() => setActiveRun(null)}
          onEncounter={(questionId) => update((prev) => ({
            ...prev,
            questionExposures: { ...prev.questionExposures, [questionId]: Date.now() },
          }), { immediate: true })}
          onProgress={(idx, answers) =>
            // `at` lets the merge tell a live checkpoint from the stale
            // leftovers of an already-finished run (zombie-resume fix).
            update(
              (prev) => ({
                ...prev,
                problemSetRuns: {
                  ...prev.problemSetRuns,
                  [set.difficulty]: { idx, answers, at: Date.now(), questionIds: runningSet.questions.map((q) => q.id) },
                },
                questionExposures: {
                  ...prev.questionExposures,
                  [runningSet.questions[idx - 1].id]: Date.now(),
                },
              }),
              { immediate: true }
            )
          }
          onFinish={(correct, total) => {
            const finishedAt = Date.now()
            const attemptId =
              typeof crypto !== "undefined" && "randomUUID" in crypto
                ? crypto.randomUUID()
                : `${finishedAt}-${Math.random().toString(36).slice(2)}`
            update(
              (prev) => {
                const prior = prev.problemSetResults[set.difficulty]
                const priorHistory =
                  prior?.history ??
                  (prior?.total
                    ? [
                        {
                          id: `legacy:${slug}:${set.difficulty}:${prior.at ?? "unknown"}:${prior.correct}:${prior.total}`,
                          correct: prior.correct,
                          total: prior.total,
                          at: prior.at ?? 0,
                          ...(prior.questionIds ? { questionIds: prior.questionIds } : {}),
                        },
                      ]
                    : [])
                return {
                  ...prev,
                  problemSetResults: {
                    ...prev.problemSetResults,
                    [set.difficulty]: {
                      correct,
                      total,
                      at: finishedAt,
                      questionIds: runningSet.questions.map((q) => q.id),
                      attempts: (prior?.attempts ?? (prior?.total ? 1 : 0)) + 1,
                      lifetimeCorrect:
                        (prior?.lifetimeCorrect ?? prior?.correct ?? 0) + correct,
                      lifetimeTotal:
                        (prior?.lifetimeTotal ?? prior?.total ?? 0) + total,
                      history: [
                        ...priorHistory,
                        { id: attemptId, correct, total, at: finishedAt, questionIds: runningSet.questions.map((q) => q.id) },
                      ].slice(-100),
                    },
                  },
                  // The run is complete — drop the mid-set checkpoint.
                  problemSetRuns: {
                    ...prev.problemSetRuns,
                    [set.difficulty]: undefined,
                  },
                }
              },
              { immediate: true }
            )
          }}
        />
      )}
    </>
  )
}

function ProblemSetRunner({
  set,
  targetPct,
  initialRun,
  onClose,
  onEncounter,
  onProgress,
  onFinish,
}: {
  slug: string
  set: ReaderProblemSet
  targetPct: number
  /** Mid-set checkpoint from a previous run the student left unfinished —
   *  resume there instead of restarting (progress used to be silently lost). */
  initialRun?: GradedSetRun
  onClose: () => void
  onEncounter: (questionId: string) => void
  /** Checkpoint after each graded question so leaving mid-set can resume. */
  onProgress: (idx: number, answers: boolean[]) => void
  onFinish: (correct: number, total: number) => void
}) {
  // Only trust a checkpoint that is internally consistent and still matches
  // this set's length (the set composition can change between deploys).
  const resume =
    initialRun &&
    initialRun.answers.length === initialRun.idx &&
    initialRun.idx > 0 &&
    initialRun.idx < set.questions.length
      ? initialRun
      : null
  const [idx, setIdx] = useState(resume?.idx ?? 0)
  const [selected, setSelected] = useState<number | null>(null)
  // Two-Part Analysis: one row selection per column. Reset to [] on advance;
  // the normalization below pads it back out to one null per column.
  const [twoPartSelected, setTwoPartSelected] = useState<(number | null)[]>([])
  const [submitted, setSubmitted] = useState(false)
  const [answers, setAnswers] = useState<boolean[]>(resume?.answers ?? [])
  const [done, setDone] = useState(false)

  // Dialog semantics: Escape closes (an intentional gesture — the
  // per-question checkpoint bounds the loss to the in-flight selection),
  // body scroll locks, initial focus lands on the close button and
  // returns to the trigger on close. Same proven pattern as
  // ChapterMobileTOC. The backdrop deliberately does NOT close — a
  // stray click mid-set used to abandon the run.
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = previousOverflow
      trigger?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const current = set.questions[idx]
  const isTwoPart = !!current.twoPartColumns?.length
  const twoSel = isTwoPart
    ? current.twoPartColumns!.map((_, i) => twoPartSelected[i] ?? null)
    : undefined
  const hasAnswer = isTwoPart
    ? twoSel!.every((s) => s !== null)
    : selected !== null

  function submit() {
    if (!hasAnswer) return
    onEncounter(current.id)
    setSubmitted(true)
  }
  function next() {
    const isCorrect = isReaderAnswerCorrect(current, selected, twoSel)
    const nextAnswers = [...answers, isCorrect]
    setAnswers(nextAnswers)
    if (idx + 1 >= set.questions.length) {
      const correctCount = nextAnswers.filter(Boolean).length
      onFinish(correctCount, set.questions.length)
      setDone(true)
      return
    }
    onProgress(idx + 1, nextAnswers)
    setIdx(idx + 1)
    setSelected(null)
    setTwoPartSelected([])
    setSubmitted(false)
  }

  // Modal-ish overlay. No portal — just a fixed position card.
  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto"
      style={{ backgroundColor: "rgba(0,0,0,0.75)" }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${set.difficulty} problem set`}
        className="w-full max-w-2xl my-8 mx-4 rounded-2xl border"
        style={{
          backgroundColor: "var(--read-bg-elevated)",
          borderColor: "var(--read-border-strong)",
        }}
      >
        <div
          className="flex items-center justify-between px-6 py-5 border-b"
          style={{ borderColor: "var(--read-border)" }}
        >
          <div>
            <p
              className="text-[10px] font-semibold uppercase tracking-[0.22em]"
              style={{ color: "var(--read-gold)" }}
            >
              {set.difficulty} set
            </p>
            <p
              className="font-display text-base font-semibold tracking-tight mt-1 tabular-nums"
              style={{ color: "var(--read-text)" }}
            >
              {done
                ? "Set complete"
                : `Question ${idx + 1} of ${set.questions.length}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!done && current.section === "DI" && (
              <DataInsightsCalculator compact tone="reader" />
            )}
            <button
              ref={closeButtonRef}
              onClick={onClose}
              aria-label="Close problem set"
              className="p-1.5 rounded transition-colors"
              style={{ color: "var(--read-text-faint)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {done ? (
          <RunnerResults
            answers={answers}
            total={set.questions.length}
            targetPct={targetPct}
            onClose={onClose}
          />
        ) : (
          <div className="px-6 py-6 space-y-4">
            {current.context && (
              <PassageContext
                text={current.context}
                sortableTables={current.type === "Table Analysis"}
                questionType={current.type}
              />
            )}
            {current.chartSpec && <QuestionChart spec={current.chartSpec} />}
            <div>
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeCaretSup]}
                components={
                  current.type === "Table Analysis"
                    ? sortableQuestionMdComponents
                    : mdComponents
                }
              >
                {current.prompt}
              </ReactMarkdown>
            </div>
            {isTwoPart ? (
              <ReaderTwoPartGrid
                question={current}
                selections={twoSel!}
                submitted={submitted}
                onSelect={(ci, ri) => {
                  if (submitted) return
                  const next = [...twoSel!]
                  next[ci] = ri
                  setTwoPartSelected(next)
                }}
              />
            ) : (
            <div className="space-y-2">
              {current.options.map((opt, i) => {
                const chosen = selected === i
                const isCorrect = current.correctAnswer === i
                const border = submitted
                  ? isCorrect
                    ? "var(--read-success)"
                    : chosen
                    ? "var(--read-error)"
                    : "var(--read-border)"
                  : chosen
                  ? "var(--read-gold-strong)"
                  : "var(--read-border-strong)"
                const bg = submitted
                  ? isCorrect
                    ? "var(--read-success-soft)"
                    : chosen
                    ? "var(--read-error-soft)"
                    : "var(--read-bg-inset)"
                  : chosen
                  ? "var(--read-gold-soft)"
                  : "var(--read-bg-inset)"
                return (
                  <button
                    key={i}
                    onClick={() => !submitted && setSelected(i)}
                    disabled={submitted}
                    className="w-full flex items-start gap-3 p-3 rounded-lg border text-left transition-colors disabled:cursor-default"
                    style={{ borderColor: border, backgroundColor: bg }}
                  >
                    <span
                      className="inline-flex items-center justify-center w-6 h-6 rounded text-xs font-semibold flex-shrink-0"
                      style={{
                        backgroundColor: submitted
                          ? isCorrect
                            ? "var(--read-success)"
                            : chosen
                            ? "var(--read-error)"
                            : "var(--read-border)"
                          : chosen
                          ? "var(--read-gold)"
                          : "var(--read-border)",
                        color:
                          submitted && (isCorrect || chosen)
                            ? "var(--read-bg-inset)"
                            : chosen
                            ? "var(--read-bg-inset)"
                            : "var(--read-text-muted)",
                      }}
                    >
                      {String.fromCharCode(65 + i)}
                    </span>
                    <div className="flex-1 min-w-0 text-[14px]" style={{ color: "var(--read-text-body)" }}>
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeCaretSup]}
                        components={mdComponents}
                      >
                        {opt}
                      </ReactMarkdown>
                    </div>
                  </button>
                )
              })}
            </div>
            )}

            {submitted && (
              <div
                className="p-3 rounded-lg border"
                style={{
                  backgroundColor: "var(--read-bg-inset)",
                  borderColor: "var(--read-border)",
                }}
              >
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeCaretSup]}
                  components={mdComponents}
                >
                  {current.explanation}
                </ReactMarkdown>
                <QuestionFeedbackBar key={current.id} questionId={current.id} variant="explanation" />
              </div>
            )}

            <div className="flex justify-end gap-2">
              {!submitted ? (
                <button
                  onClick={submit}
                  disabled={!hasAnswer}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold tracking-tight hover:opacity-90 hover:scale-[1.02] transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:scale-100"
                  style={{ backgroundColor: "var(--read-gold)", color: "var(--read-bg-inset)" }}
                >
                  Submit
                </button>
              ) : (
                <button
                  onClick={next}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold tracking-tight hover:opacity-90 hover:scale-[1.02] transition-all duration-200"
                  style={{ backgroundColor: "var(--read-gold)", color: "var(--read-bg-inset)" }}
                >
                  {idx + 1 >= set.questions.length ? "Finish" : "Next"}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function RunnerResults({
  answers,
  total,
  targetPct,
  onClose,
}: {
  answers: boolean[]
  total: number
  targetPct: number
  onClose: () => void
}) {
  const correct = answers.filter(Boolean).length
  const pct = Math.round((correct / total) * 100)
  const passed = pct >= targetPct
  return (
    <div className="px-6 py-10 text-center space-y-6">
      <div
        className="mx-auto w-16 h-16 rounded-full flex items-center justify-center"
        style={{
          backgroundColor: passed ? "var(--read-success-soft)" : "var(--read-error-soft)",
        }}
      >
        {passed ? (
          <Award className="w-8 h-8" style={{ color: "var(--read-success)" }} />
        ) : (
          <BrainCircuit className="w-8 h-8" style={{ color: "var(--read-error)" }} />
        )}
      </div>
      <div>
        <p
          className="font-display text-5xl font-semibold tabular-nums tracking-tight"
          style={{ color: "var(--read-text)" }}
        >
          {pct}%
        </p>
        <p
          className="text-[13px] mt-2 tabular-nums"
          style={{ color: "var(--read-text-muted)" }}
        >
          {correct} / {total} correct
        </p>
      </div>
      <p
        className="text-[14px] leading-relaxed max-w-sm mx-auto"
        style={{ color: passed ? "var(--read-success)" : "var(--read-error)" }}
      >
        {passed
          ? `Nice — you beat your target of ${targetPct}%.`
          : `Target was ${targetPct}%. Review the chapter and retake when you're ready.`}
      </p>
      <button
        onClick={onClose}
        className="px-5 py-2.5 rounded-xl text-xs font-semibold tracking-tight hover:opacity-90 hover:scale-[1.02] transition-all duration-200"
        style={{ backgroundColor: "var(--read-gold)", color: "var(--read-bg-inset)" }}
      >
        Close
      </button>
    </div>
  )
}
