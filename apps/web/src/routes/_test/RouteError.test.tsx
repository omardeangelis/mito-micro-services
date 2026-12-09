import { NotAdmin } from "@mito/contract/errors"
import * as Sentry from "@sentry/react"
import { act, render, screen, waitFor } from "@testing-library/react"
import { createMemoryRouter, RouterProvider } from "react-router"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { STREAK_KEY } from "@/routes/error/retryStreak"
import { RouteError } from "@/routes/RouteError"
import { initInMemorySentry } from "@/test/sentry"

let events: Sentry.ErrorEvent[] = []

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  events = initInMemorySentry()
})
afterEach(async () => {
  await Sentry.close()
  sessionStorage.clear()
})

/** A route that throws `error` while it renders, under RouteError */
function openFailing(error: unknown) {
  function Broken(): never {
    throw error
  }
  const reload = vi.fn()
  const router = createMemoryRouter([
    {
      path: "/",
      element: <Broken />,
      errorElement: <RouteError reload={reload} />,
    },
  ])
  render(<RouterProvider router={router} />)
  return reload
}

describe("RouteError", () => {
  it("shows Ops with the code of the event it reports to Sentry (AC1, AC6)", async () => {
    openFailing(new Error("render failed"))

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Qualcosa si è inceppato",
      })
    ).toHaveFocus()
    await Sentry.flush()
    const reported = events.find(
      (event) => event.exception?.values?.[0]?.value === "render failed"
    )
    const code = reported?.tags?.error_code
    expect(code).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/)
    expect(
      await screen.findByRole("button", { name: String(code) })
    ).toBeInTheDocument()
  })

  it("shows the page reserved to the admins as forbidden (S9)", async () => {
    openFailing(new NotAdmin())

    expect(
      await screen.findByText("Non hai accesso a questa pagina.")
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Riprova" })
    ).not.toBeInTheDocument()
  })

  it("opens straight on S4 when the same address failed on the load before (AC4)", async () => {
    sessionStorage.setItem(
      STREAK_KEY,
      JSON.stringify({ url: "/", count: 1, loadId: performance.timeOrigin - 1 })
    )

    openFailing(new Error("render failed"))

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "L'errore continua",
      })
    ).toHaveFocus()
    expect(
      screen.queryByText("Qualcosa si è inceppato.")
    ).not.toBeInTheDocument()
  })

  it("reloads on Riprova (AC4)", async () => {
    const reload = openFailing(new Error("render failed"))

    ;(await screen.findByRole("button", { name: "Riprova" })).click()

    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
  })

  it("shows the code of the event it sent when the same error comes back (AC6)", async () => {
    // A failed query stays in the cache: Back and Forward throw the same object
    const failure = new Error("cached failure")
    function Broken(): never {
      throw failure
    }
    const router = createMemoryRouter(
      [
        {
          path: "/",
          errorElement: <RouteError reload={vi.fn()} />,
          children: [
            { path: "a", element: <p>pagina a</p> },
            { path: "b", element: <Broken /> },
          ],
        },
      ],
      { initialEntries: ["/a"] }
    )
    render(<RouterProvider router={router} />)
    await act(() => router.navigate("/b"))
    await screen.findByRole("button", { name: /^[0-9A-F]{4}-[0-9A-F]{4}$/ })

    await act(() => router.navigate(-1))
    await screen.findByText("pagina a")
    await act(() => router.navigate(1))
    const shown = (
      await screen.findByRole("button", { name: /^[0-9A-F]{4}-[0-9A-F]{4}$/ })
    ).textContent

    await Sentry.flush()
    const sent = events
      .filter(
        (event) => event.exception?.values?.[0]?.value === "cached failure"
      )
      .map((event) => event.tags?.error_code)
    expect(sent).toContain(shown)
  })
})
