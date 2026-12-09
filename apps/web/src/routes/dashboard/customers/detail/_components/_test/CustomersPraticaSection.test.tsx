import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { customerOf, fakeCustomers } from "@/test/customers"
import { renderCustomers } from "../../../_test/page"
import { CustomerPraticaSection } from "../CustomersPraticaSection"

// Pratiche Cliente of the customer page (scheda-cliente-tre-colonne, T8):
// the list under 680 px of column and the table from 680 px are both in the
// DOM, a container query shows one of them

const PATH = "/dashboard/customers/customer-1"

const practice = {
  id: 1,
  praticaId: "0013120",
  productId: "01",
  state: "Liquidata",
  dataLiquidazione: new Date("2026-10-15T09:00:00Z"),
  customerRole: "Intestatario",
} as const

const open = (
  practices: (typeof practice)[] = [practice],
  activeTaskState: "caricato" | "chiamare" = "caricato"
) =>
  renderCustomers(
    PATH,
    fakeCustomers({
      customers: [customerOf()],
      practices: { "customer-1": practices },
    }),
    {
      ui: (
        <CustomerPraticaSection
          id="customer-1"
          activeTaskState={activeTaskState}
        />
      ),
      route: "/dashboard/customers/:id",
    }
  )

describe("Pratiche Cliente nella scheda (AC9, AC20)", () => {
  it("ogni pratica ha un link «Pratica 0013120» a /dashboard/pratiche/0013120, nella tabella e nell'elenco", async () => {
    open()

    const links = await screen.findAllByRole("link", {
      name: "Pratica 0013120",
    })
    expect(links).toHaveLength(2)
    for (const link of links)
      expect(link).toHaveAttribute("href", "/dashboard/pratiche/0013120")
  })

  it("senza pratiche ha il titolo «Pratiche Cliente», «Aggiungi Pratica» e il messaggio (AC9)", async () => {
    open([])

    // The title is there while the practices load (AC8): the message says
    // they arrived
    expect(
      await screen.findByText("Il Cliente non ha ancora nessuna pratica")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Pratiche Cliente" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Aggiungi Pratica" })
    ).toBeInTheDocument()
  })

  it("la seconda riga dell'elenco ha stato, liquidazione e ruolo", async () => {
    open()

    expect(
      await screen.findByText(
        "Liquidata · Liquidazione 15/10/2026 · Intestatario"
      )
    ).toBeInTheDocument()
  })

  it("il click sulla riga della tabella apre ancora la pratica", async () => {
    open()
    await screen.findAllByRole("link", { name: "Pratica 0013120" })
    const row = screen
      .getAllByRole("row")
      .find((candidate) => candidate.textContent?.includes("0013120"))!
    await userEvent.click(within(row).getByText("Intestatario"))

    expect(await screen.findByText("altra pagina")).toBeInTheDocument()
    expect(window.location.pathname).toBe("/dashboard/pratiche/0013120")
  })

  it("«Aggiungi Pratica» è disattivo con il contatto in «chiamare» (AC33)", async () => {
    open([practice], "chiamare")

    expect(
      await screen.findByRole("button", { name: "Aggiungi Pratica" })
    ).toBeDisabled()
  })

  it("«Aggiungi Pratica» è attivo con il contatto in «caricato» (AC33)", async () => {
    open([practice], "caricato")

    expect(
      await screen.findByRole("button", { name: "Aggiungi Pratica" })
    ).toBeEnabled()
  })
})
