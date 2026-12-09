import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ErrorPage } from "../ErrorPage"
import { type ErrorKind } from "../errorKind"

function setOnline(online: boolean) {
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    get: () => online,
  })
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  setOnline(false)
})
afterEach(() => {
  vi.useRealTimers()
  setOnline(true)
})

function renderPage(kind: ErrorKind) {
  const reload = vi.fn()
  render(
    <ErrorPage kind={kind} repeated={false} code="7F3A-2C91" reload={reload} />
  )
  return reload
}

const status = () => screen.getByRole("status")
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })

describe("offline (AC3, S6)", () => {
  it("does not reload while offline, keeps the focus and says the line again", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const reload = renderPage("offline")
    const retry = screen.getByRole("button", { name: "Riprova" })

    const before = status().textContent
    await user.click(retry)
    const once = status().textContent
    await user.click(retry)
    const twice = status().textContent

    expect(reload).not.toHaveBeenCalled()
    expect(retry).toHaveFocus()
    expect(retry).toBeEnabled()
    expect(once).not.toBe(before)
    expect(twice).not.toBe(once)
    expect(status()).toHaveTextContent(
      "Sei offline: riprovo appena torna la rete."
    )
  })

  it("reloads on Riprova when the network is back", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const reload = renderPage("offline")
    setOnline(true)

    await user.click(screen.getByRole("button", { name: "Riprova" }))

    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("shows no Home and no code", () => {
    renderPage("offline")

    expect(screen.queryByRole("link", { name: "Home" })).not.toBeInTheDocument()
    expect(screen.queryByText("7F3A-2C91")).not.toBeInTheDocument()
  })
})

describe("back online (AC4, S3)", () => {
  // A clock that moves only when the test moves it: the 300 ms are exact
  // even when a loaded run lets real time pass
  beforeEach(() => {
    vi.useRealTimers()
    vi.useFakeTimers()
  })

  it("says it is back online, then reloads after 300 ms", async () => {
    const reload = renderPage("offline")

    setOnline(true)
    act(() => {
      window.dispatchEvent(new Event("online"))
    })

    expect(status()).toHaveTextContent("Di nuovo online.")
    await advance(299)
    expect(reload).not.toHaveBeenCalled()
    await advance(1)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("reloads after 300 ms even when the page renders again in between", async () => {
    const first = vi.fn()
    const { rerender } = render(
      <ErrorPage kind="offline" repeated={false} reload={first} />
    )

    setOnline(true)
    act(() => {
      window.dispatchEvent(new Event("online"))
    })
    await advance(100)
    const second = vi.fn()
    rerender(<ErrorPage kind="offline" repeated={false} reload={second} />)
    await advance(200)

    expect(first.mock.calls.length + second.mock.calls.length).toBe(1)
  })

  it("does nothing on the online event outside S6", async () => {
    setOnline(true)
    const reload = renderPage("generic")

    act(() => {
      window.dispatchEvent(new Event("online"))
    })
    await advance(1_000)

    expect(status()).toHaveTextContent("Qualcosa si è inceppato.")
    expect(screen.queryByText("Di nuovo online.")).not.toBeInTheDocument()
    expect(reload).not.toHaveBeenCalled()
  })
})
