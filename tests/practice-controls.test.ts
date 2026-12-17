import { Children, createElement, isValidElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import AppError from "@/app/(app)/error"
import FeedbackWidget from "@/components/beta/FeedbackWidget"
import Footer from "@/components/shared/Footer"

vi.mock("next/navigation", () => ({ usePathname: () => "/practice/session/algebra" }))

describe("practice recovery and feedback controls", () => {
  it("connects Try again to the framework's server-segment retry", () => {
    const retry = vi.fn()
    const boundary = AppError({ error: new Error("unavailable"), retry })
    const children = Children.toArray(boundary.props.children as ReactNode)
    const button = children.find(child => isValidElement(child) && child.type === "button")
    if (!isValidElement<{ onClick: () => void }>(button)) throw new Error("Retry button missing")
    button.props.onClick()
    expect(retry).toHaveBeenCalledOnce()
  })

  it("keeps the student launcher in flow and the closed panel out of the way", () => {
    const html = renderToStaticMarkup(createElement(FeedbackWidget))
    expect(html).toContain('aria-label="Send feedback"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toMatch(/\bfixed\b|<textarea/)
  })

  it("keeps public feedback reachable in the footer without a floating link", () => {
    const html = renderToStaticMarkup(createElement(Footer))
    const link = html.match(/<a [^>]*aria-label="Send feedback"[^>]*>/)?.[0]
    expect(link).toContain('href="/contact?topic=feedback"')
    expect(link).not.toMatch(/\bfixed\b/)
  })
})
