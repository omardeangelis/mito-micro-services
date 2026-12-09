import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CustomerContactSummary } from "../CustomerContactSummary"

// The box of the open alert in Stato del cliente (scheda-cliente-tre-colonne,
// AC17, D11): day and time in Rome, «· scaduto» when the deadline has passed
// at opening, the message under it

const contact = {
  id: 321,
  state: "richiamare" as const,
  priority: 120,
  operator: { id: 9, name: "Giulia", surname: "Bianchi" },
}

const show = (alert: { deadline: Date; message: string | null } | null) =>
  render(
    <MemoryRouter>
      <CustomerContactSummary
        customerId="customer-1"
        contact={contact}
        alert={alert}
      />
    </MemoryRouter>
  )

beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-09T10:00:00Z"))
})

afterEach(() => {
  vi.useRealTimers()
})

describe("il riquadro dell'alert (AC17)", () => {
  it("un alert scaduto ieri alle 9:00 dice «Alert di martedì 8 dicembre alle ore 09:00 · scaduto» e il messaggio", () => {
    show({
      deadline: new Date("2026-12-08T08:00:00Z"),
      message: "Richiamare dopo le 18",
    })

    expect(
      screen.getByText("Alert di martedì 8 dicembre alle ore 09:00 · scaduto")
    ).toBeInTheDocument()
    expect(screen.getByText("Richiamare dopo le 18")).toBeInTheDocument()
  })

  it("un alert futuro non ha «· scaduto»", () => {
    show({ deadline: new Date("2026-12-10T14:30:00Z"), message: null })

    expect(
      screen.getByText("Alert di giovedì 10 dicembre alle ore 15:30")
    ).toBeInTheDocument()
  })

  it("a mezzanotte e mezza di Roma l'alert è già del giorno dopo", () => {
    show({ deadline: new Date("2026-12-09T23:30:00Z"), message: null })

    expect(
      screen.getByText("Alert di giovedì 10 dicembre alle ore 00:30")
    ).toBeInTheDocument()
  })

  it("nel giorno del cambio all'ora legale l'ora è quella di Roma", () => {
    show({ deadline: new Date("2026-03-29T10:00:00Z"), message: null })

    expect(
      screen.getByText("Alert di domenica 29 marzo alle ore 12:00 · scaduto")
    ).toBeInTheDocument()
  })

  it("«· scaduto» si decide all'apertura: non compare se la scadenza passa con la scheda aperta", () => {
    const deadline = new Date("2026-12-09T10:01:00Z")
    const view = show({ deadline, message: null })
    vi.setSystemTime(new Date("2026-12-09T10:05:00Z"))
    view.rerender(
      <MemoryRouter>
        <CustomerContactSummary
          customerId="customer-1"
          contact={contact}
          alert={{ deadline, message: null }}
        />
      </MemoryRouter>
    )

    expect(
      screen.getByText("Alert di mercoledì 9 dicembre alle ore 11:01")
    ).toBeInTheDocument()
  })

  it("senza alert non c'è il riquadro", () => {
    show(null)

    expect(screen.queryByText(/^Alert di /)).toBeNull()
  })
})
