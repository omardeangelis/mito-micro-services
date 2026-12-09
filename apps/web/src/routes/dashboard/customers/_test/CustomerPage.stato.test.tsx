import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { ContactAlreadyActive } from "@mito/contract/errors"
import { contactDetailOf, customerOf, taskOf } from "@/test/customers"
import { backendWith, focusStaysOn, open } from "./customerPage"

// «Stato del cliente» without a contact, and what follows «Crea contatto»
// (scheda-cliente-tre-colonne: AC11, AC19, AC34)

describe("CustomerPage, Stato del cliente", () => {
  it("chi non può creare il contatto legge «Il cliente non ha un contatto attivo», senza pulsanti (AC11)", async () => {
    // Ada is an operator, the customer is Anna's
    await open(
      backendWith({ customers: [customerOf({ operatorId: 1 })] }),
      "OPERATORE"
    )

    const zone = screen.getByRole("region", {
      name: "Stato del cliente e pratiche",
    })
    expect(
      within(zone).getByRole("heading", { name: "Stato del cliente" })
    ).toBeTruthy()
    expect(
      within(zone).getByText("Il cliente non ha un contatto attivo")
    ).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Crea contatto" })).toBeNull()
    expect(screen.queryByRole("link", { name: "Gestisci contatto" })).toBeNull()
  })

  it("dopo «Crea contatto» il focus va su «Gestisci contatto» e si sente «Contatto creato» (AC34)", async () => {
    const { user } = await open()

    await user.click(screen.getByRole("button", { name: "Crea contatto" }))

    const link = await screen.findByRole("link", { name: "Gestisci contatto" })
    await focusStaysOn(link)
    // The page has more than one live region: the one that says it is a status
    const said = await screen.findByText("Contatto creato", {
      selector: '[role="status"] p',
    })
    expect(said.closest('[role="status"]')).toBeTruthy()
  })

  it("se un collega l'ha già creato, l'avviso c'è, il suo riepilogo prende il posto e il focus va su «Gestisci contatto» (AC19)", async () => {
    const backend = backendWith()
    const { user } = await open(backend)
    const task = taskOf()
    backend.state.tasks.push(task)
    backend.state.contacts[String(task.id)] = contactDetailOf(
      task,
      customerOf(),
      { id: 1, name: "Anna", surname: "Verdi" }
    )
    backend.state.createContactError = new ContactAlreadyActive({
      activeTaskId: task.id,
    })

    await user.click(screen.getByRole("button", { name: "Crea contatto" }))

    expect(
      await screen.findByText("Questo cliente ha già un contatto attivo")
    ).toBeTruthy()
    const link = await screen.findByRole("link", { name: "Gestisci contatto" })
    await focusStaysOn(link)
    expect(screen.queryByRole("button", { name: "Crea contatto" })).toBeNull()
  })

  it("dopo «Assegna a te» «Crea contatto» si raggiunge con il Tab dalla zona (AC34)", async () => {
    const { user } = await open(
      backendWith({ customers: [customerOf({ operatorId: null })] }),
      "OPERATORE"
    )
    await user.click(screen.getByRole("button", { name: "Assegna a te" }))
    const create = await screen.findByRole("button", { name: "Crea contatto" })

    screen.getByRole("region", { name: "Stato del cliente e pratiche" }).focus()
    await user.tab()

    expect(document.activeElement).toBe(create)
  })
})
