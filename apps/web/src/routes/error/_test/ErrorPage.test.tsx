import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ErrorPage } from "../ErrorPage"
import { type ErrorKind } from "../errorKind"

const CODE = "7F3A-2C91"

function renderPage(
  kind: ErrorKind,
  options: { repeated?: boolean; code?: string } = {}
) {
  const reload = vi.fn()
  const view = render(
    <ErrorPage
      kind={kind}
      repeated={options.repeated ?? false}
      code={options.code}
      reload={reload}
    />
  )
  return { reload, ...view }
}

const status = () => screen.getByRole("status")

describe("ErrorPage", () => {
  it("shows only Home, to /dashboard, when the page is forbidden (S9)", () => {
    renderPage("forbidden", { code: CODE })

    expect(status()).toHaveTextContent("Non hai accesso a questa pagina.")
    const links = screen.getAllByRole("link")
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAccessibleName("Home")
    expect(links[0]).toHaveAttribute("href", "/dashboard")
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(screen.queryByText(CODE)).not.toBeInTheDocument()
  })

  it("names the page with its title, first, and focuses it (AC3, AC9)", () => {
    renderPage("generic")

    const title = screen.getByRole("heading", { level: 1 })
    expect(title).toHaveAccessibleName("Qualcosa si è inceppato")
    expect(title).toHaveFocus()
    expect(document.title).toBe("Qualcosa si è inceppato · Mito CRM")
  })

  it("has the line and the actions of each kind (AC3, AC5)", () => {
    const cases: [ErrorKind, string, string, string[], string[]][] = [
      [
        "generic",
        "Qualcosa si è inceppato",
        "Qualcosa si è inceppato.",
        ["Riprova"],
        ["Home"],
      ],
      [
        "unavailable",
        "Servizio non raggiungibile",
        "Il servizio non risponde.",
        ["Riprova"],
        ["Home"],
      ],
      [
        "offline",
        "Sei offline",
        "Sei offline: riprovo appena torna la rete.",
        ["Riprova"],
        [],
      ],
      [
        "newVersion",
        "Nuova versione disponibile",
        "C'è una versione nuova.",
        ["Aggiorna"],
        ["Home"],
      ],
      ["session", "Sessione scaduta", "La sessione è scaduta.", [], ["Accedi"]],
    ]
    for (const [kind, title, line, buttons, links] of cases) {
      const { unmount } = renderPage(kind)

      expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName(
        title
      )
      expect(status()).toHaveTextContent(line)
      const main = screen.getByRole("main")
      expect(
        within(main)
          .queryAllByRole("button")
          .map((button) => button.textContent?.trim())
      ).toEqual(buttons)
      expect(
        within(main)
          .queryAllByRole("link")
          .map((link) => link.textContent?.trim())
      ).toEqual(links)
      unmount()
    }
  })

  it("sends Accedi to /login (AC5)", () => {
    renderPage("session")

    expect(screen.getByRole("link", { name: "Accedi" })).toHaveAttribute(
      "href",
      "/login"
    )
  })

  it("shows the code in S1 and S5, never in S6, S7, S8 (AC6)", () => {
    for (const kind of ["generic", "unavailable"] as const) {
      const { unmount } = renderPage(kind, { code: CODE })
      expect(screen.getByText(CODE)).toBeInTheDocument()
      unmount()
    }
    for (const kind of ["offline", "newVersion", "session"] as const) {
      const { unmount } = renderPage(kind, { code: CODE })
      expect(screen.queryByText(CODE)).not.toBeInTheDocument()
      unmount()
    }
  })

  it("turns into S4 when the error repeats, with or without a code (AC4)", () => {
    const withCode = renderPage("newVersion", { repeated: true, code: CODE })
    expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName(
      "L'errore continua"
    )
    expect(status()).toHaveTextContent(
      "Non si risolve: manda il codice all'assistenza."
    )
    expect(screen.getByRole("button", { name: "Riprova" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument()
    expect(screen.getByText(CODE)).toBeInTheDocument()
    withCode.unmount()

    renderPage("generic", { repeated: true })
    expect(status()).toHaveTextContent("Non si risolve: avvisa l'assistenza.")
  })

  it("reloads once on a double click of Riprova, and disables it (AC4, S2)", async () => {
    const user = userEvent.setup()
    const { reload } = renderPage("generic")

    const retry = screen.getByRole("button", { name: "Riprova" })
    await user.dblClick(retry)

    expect(reload).toHaveBeenCalledTimes(1)
    expect(retry).toBeDisabled()
  })

  it("reloads on Aggiorna (AC3, S7)", async () => {
    const user = userEvent.setup()
    const { reload } = renderPage("newVersion")

    await user.click(screen.getByRole("button", { name: "Aggiorna" }))

    expect(reload).toHaveBeenCalledTimes(1)
  })
})
