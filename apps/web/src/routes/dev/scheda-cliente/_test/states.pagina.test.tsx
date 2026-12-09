import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { openState } from "./openState"

describe("gli stati di caricamento e di non trovato sulla pagina vera", () => {
  it("non-trovato: mostra «Cliente non trovato»", async () => {
    await openState("non-trovato")
    expect(await screen.findByText("Cliente non trovato")).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Torna a Clienti" })
    ).toBeInTheDocument()
  })

  it("caricamento: mostra «Chiudi» e nessun titolo con il nome del cliente", async () => {
    await openState("caricamento")
    expect(
      await screen.findByRole("button", { name: "Chiudi" })
    ).toBeInTheDocument()
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull()
  })
})
