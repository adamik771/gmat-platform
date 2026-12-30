import { Children, type ReactNode } from "react"
import { ChevronDown, Lightbulb } from "lucide-react"
import { REVEAL_SENTINEL } from "@/lib/recall-reveal"

// Keep the original markdown children, including math, code and emphasis.
export function renderChapterAnswer(children: ReactNode) {
  const parts = Children.toArray(children)
  const first = parts[0]
  if (typeof first !== "string" || !first.startsWith(REVEAL_SENTINEL)) return null
  const text = first.slice(REVEAL_SENTINEL.length)
  const hint = text.startsWith("Hint: ")
  parts[0] = hint ? text.slice(6) : text
  return (
    <details className="group/reveal my-3 font-sans not-italic text-left">
      <summary
        className="flex w-fit max-w-full min-h-11 cursor-pointer list-none items-center gap-2 rounded-md border px-3.5 py-2 text-[15px] font-semibold leading-snug focus-visible:outline-2 focus-visible:outline-offset-4 [&::-webkit-details-marker]:hidden hover:underline"
        style={{
          color: "var(--read-gold, var(--public-accent, #c9a84c))",
          backgroundColor: "var(--read-gold-soft, var(--public-tint, #c9a84c1a))",
          borderColor: "currentColor",
        }}
      >
        <Lightbulb size={18} aria-hidden />
        <span className="group-open/reveal:hidden">{hint ? "Show hint" : "Reveal answer"}</span>
        <span className="hidden group-open/reveal:inline">{hint ? "Hide hint" : "Hide answer"}</span>
        <ChevronDown size={17} aria-hidden className="group-open/reveal:rotate-180" />
      </summary>
      <div
        className="mt-3 border-l-[3px] rounded-r-md px-4 py-3 text-[17px] leading-[1.7] [overflow-wrap:anywhere]"
        style={{
          color: "var(--read-text, var(--public-ink, #f0f0f0))",
          backgroundColor: "var(--read-bg-elevated, var(--public-tint, #c9a84c1a))",
          borderColor: "var(--read-success, var(--public-success, #3ecf8e))",
        }}
      >
        <span className="block mb-1 text-sm font-semibold" style={{ color: "var(--read-success, var(--public-success, #3ecf8e))" }}>
          {hint ? "Hint" : "Answer"}
        </span>
        {parts}
      </div>
    </details>
  )
}
