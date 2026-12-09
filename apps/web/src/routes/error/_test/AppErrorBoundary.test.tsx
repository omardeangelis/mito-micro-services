import * as Sentry from "@sentry/react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { initInMemorySentry } from "@/test/sentry"
import { AppErrorBoundary } from "../AppErrorBoundary"
import { STREAK_KEY } from "../retryStreak"

let events: Sentry.ErrorEvent[] = []

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  events = initInMemorySentry()
})
afterEach(async () => {
  await Sentry.close()
  sessionStorage.clear()
})

function Broken(): never {
  throw new Error("outside the routes")
}

function renderBoundary() {
  const reload = vi.fn()
  render(
    <AppErrorBoundary reload={reload}>
      <Broken />
    </AppErrorBoundary>
  )
  return reload
}

describe("AppErrorBoundary", () => {
  it("shows Ops with the code of the event, outside the router (AC1, AC6)", async () => {
    renderBoundary()

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Qualcosa si è inceppato",
      })
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/dashboard"
    )
    await Sentry.flush()
    const code = events.find(
      (event) => event.exception?.values?.[0]?.value === "outside the routes"
    )?.tags?.error_code
    expect(code).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/)
    expect(
      await screen.findByRole("button", { name: String(code) })
    ).toBeInTheDocument()
  })

  it("reloads on Riprova instead of rendering the same tree again (AC4)", async () => {
    const user = userEvent.setup()
    const reload = renderBoundary()

    await user.click(await screen.findByRole("button", { name: "Riprova" }))

    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("counts its failures like the routes: S4 on the second load (AC4)", async () => {
    sessionStorage.setItem(
      STREAK_KEY,
      JSON.stringify({
        url: window.location.pathname + window.location.search,
        count: 1,
        loadId: performance.timeOrigin - 1,
      })
    )

    renderBoundary()

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "L'errore continua",
      })
    ).toBeInTheDocument()
  })
})
