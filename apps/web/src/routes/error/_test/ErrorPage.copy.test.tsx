import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ErrorPage } from "../ErrorPage"

const CODE = "7F3A-2C91"

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  vi.useRealTimers()
})

/** userEvent installs its own clipboard: ours goes in after it */
function setup(writeText: (text: string) => Promise<void>) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  })
  return user
}

function renderPage(options: { repeated?: boolean } = {}) {
  return render(
    <ErrorPage
      kind="generic"
      repeated={options.repeated ?? false}
      code={CODE}
      reload={vi.fn()}
    />
  )
}

const codeButton = () => screen.getByRole("button", { name: new RegExp(CODE) })

describe("copying the code (AC8)", () => {
  it("names the button with the code it shows", () => {
    renderPage()

    expect(codeButton()).toHaveTextContent(CODE)
  })

  it("copies the code and says so for 1.6 s, when the copy works", async () => {
    const writeText = vi.fn(() => Promise.resolve())
    const user = setup(writeText)
    renderPage()

    await user.click(codeButton())

    expect(writeText).toHaveBeenCalledWith(CODE)
    expect(screen.getByText("Codice copiato")).toBeInTheDocument()
    expect(codeButton()).toHaveTextContent(CODE)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_600)
    })
    expect(screen.queryByText("Codice copiato")).not.toBeInTheDocument()
  })

  it("drops the check of a copy that worked, when the next one fails", async () => {
    const writeText = vi
      .fn<(text: string) => Promise<void>>()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("denied"))
    const user = setup(writeText)
    renderPage()

    await user.click(codeButton())
    expect(screen.getByText("Codice copiato")).toBeInTheDocument()
    await user.click(codeButton())

    expect(screen.queryByText("Codice copiato")).not.toBeInTheDocument()
    expect(window.getSelection()?.toString()).toBe(CODE)
  })

  it("says nothing and selects the code, when the copy fails", async () => {
    const user = setup(() => Promise.reject(new Error("denied")))
    renderPage()

    await user.click(codeButton())

    expect(screen.queryByText("Codice copiato")).not.toBeInTheDocument()
    expect(window.getSelection()?.toString()).toBe(CODE)
  })
})

describe("the order of the Tab (AC9)", () => {
  it("goes through the actions, then the code", async () => {
    const user = setup(() => Promise.resolve())
    for (const repeated of [false, true]) {
      const { unmount } = renderPage({ repeated })

      await user.tab()
      expect(screen.getByRole("button", { name: "Riprova" })).toHaveFocus()
      await user.tab()
      expect(screen.getByRole("link", { name: "Home" })).toHaveFocus()
      await user.tab()
      expect(codeButton()).toHaveFocus()
      unmount()
    }
  })
})
