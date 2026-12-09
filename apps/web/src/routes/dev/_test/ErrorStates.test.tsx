import { act, screen, waitFor } from "@testing-library/react"
import { createMemoryRouter, RouterProvider } from "react-router"
import { describe, expect, it } from "vitest"
import { routes } from "@/router"
import { fakeMe, renderWithApi } from "@/test/api"

// The page of the states of the error page (D12 of its plan): the real
// ErrorPage in every state of STATES.md, for the browser checks

function open(state: string) {
  const backend = fakeMe({})
  const router = createMemoryRouter(routes, {
    initialEntries: [`/_dev/pagina-errore?state=${state}`],
  })
  renderWithApi(<RouterProvider router={router} />, backend)
}

const title = (name: string) => screen.findByRole("heading", { level: 1, name })

describe("/_dev/pagina-errore", () => {
  it.each([
    ["S1", "Qualcosa si è inceppato"],
    ["S4", "L'errore continua"],
    ["S5", "Servizio non raggiungibile"],
    ["S6", "Sei offline"],
    ["S7", "Nuova versione disponibile"],
    ["S8", "Sessione scaduta"],
    ["S9", "Accesso negato"],
  ])("draws %s", async (state, name) => {
    open(state)

    expect(await title(name)).toBeInTheDocument()
  })

  it("draws S2 with Riprova in progress", async () => {
    open("S2")

    await title("Qualcosa si è inceppato")
    expect(screen.getByRole("button", { name: "Riprova" })).toBeDisabled()
  })

  it("shows the fake code where the state has one", async () => {
    open("S4")

    await title("L'errore continua")
    expect(
      screen.getByRole("button", { name: /7F3A-2C91/ })
    ).toBeInTheDocument()
  })

  it("reaches S3 from S6 when the network comes back", async () => {
    open("S6")

    await title("Sei offline")
    // The title of the document comes from an effect of the same commit as
    // the listener of `online`: once it is set, the listener is there
    await waitFor(() => expect(document.title).toBe("Sei offline · Mito CRM"))
    act(() => {
      window.dispatchEvent(new Event("online"))
    })

    expect(await screen.findByText("Di nuovo online.")).toBeInTheDocument()
  })
})
