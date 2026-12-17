"use client"

import Link from "next/link"
import { MessageSquare } from "lucide-react"
import { trackEvent } from "@/lib/analytics"

/**
 * Footer feedback link for the public marketing site. The in-app
 * FeedbackWidget posts to an auth-gated route, so public visitors route to
 * /contact instead. Fires `feedback_click` so we can see how many visitors
 * reach for it.
 */
export default function MarketingFeedbackButton() {
  return (
    <Link
      href="/contact?topic=feedback"
      onClick={() => trackEvent("feedback_click", { surface: "marketing" })}
      className="inline-flex min-h-11 items-center gap-2 px-2 text-[13px] text-[color:var(--public-accent,#C9A84C)] hover:underline"
      aria-label="Send feedback"
    >
      <MessageSquare className="w-3.5 h-3.5" />
      Feedback
    </Link>
  )
}
