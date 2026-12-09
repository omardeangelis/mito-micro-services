import { act, screen, waitFor } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { CustomerAssignmentForbidden } from "@mito/contract/errors"
import { customerOf } from "@/test/customers"
import {
  backendWith,
  fieldOf,
  focusStaysOn,
  open,
  operatorText,
  withContact,
} from "./customerPage"

// Anagrafica in its column (scheda-cliente-tre-colonne, T5): the operator
// and its actions come first, before «Nome», at every width (AC18, D7)

const before = (first: Element, second: Element) =>
  (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !==
  0

describe("Anagrafica, l'operatore in cima (AC18)", () => {
  it("in un cliente senza operatore «Operatore» e «Assegna a te» vengono prima del campo «Nome»", async () => {
    await open(
      backendWith({ customers: [customerOf({ operatorId: null })] }),
      "OPERATORE"
    )

    const assign = await screen.findByRole("button", { name: "Assegna a te" })
    const operator = operatorText()
    const name = fieldOf("Nome")
    expect(before(operator, name)).toBe(true)
    expect(before(assign, name)).toBe(true)
  })
})

describe("Anagrafica, le azioni dell'operatore", () => {
  it("senza azioni sotto il nome dell'operatore non resta un contenitore vuoto", async () => {
    await open(
      backendWith({ customers: [customerOf({ operatorId: 1 })] }),
      "OPERATORE"
    )

    const operator = operatorText()
    expect(operator).toHaveTextContent("Anna Verdi")
    expect(operator.nextElementSibling).toBeNull()
  })

  it("un'assegnazione rifiutata mostra il motivo e poi l'operatore attuale (AC33)", async () => {
    const backend = backendWith({
      customers: [customerOf({ operatorId: null })],
    })
    backend.state.assignError = new CustomerAssignmentForbidden()
    const { user } = await open(backend, "OPERATORE")

    await user.click(screen.getByRole("button", { name: "Assegna a te" }))

    expect(
      await screen.findByText("Non puoi cambiare l'operatore di questo cliente")
    ).toBeTruthy()
    await waitFor(() =>
      expect(operatorText()).toHaveTextContent("Non assegnato")
    )
  })

  it("con Esc il dialogo del passaggio di consegne si chiude e il focus torna al suo pulsante (AC34)", async () => {
    const { user } = await open(withContact())
    const button = screen.getByRole("button", { name: "Passaggio di consegne" })

    await user.click(button)
    await screen.findByRole("dialog", { name: "Passaggio di consegne" })
    await user.keyboard("{Escape}")

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await focusStaysOn(
      screen.getByRole("button", { name: "Passaggio di consegne" })
    )
  })
})

describe("Anagrafica accessibile (AC35)", () => {
  it("ogni campo ha come nome la sua etichetta: «Telefono» trova il campo del telefono", async () => {
    await open(backendWith())

    expect(await screen.findByLabelText("Telefono")).toBeInstanceOf(
      HTMLInputElement
    )
  })

  it.each(["Nome", "Cognome", "Email", "Telefono", "Reddito", "CAP"])(
    "«%s» ha come nome accessibile la sua etichetta",
    async (label) => {
      await open(backendWith())

      expect(await screen.findByLabelText(label)).toBeInstanceOf(
        HTMLInputElement
      )
    }
  )

  it("il pulsante per copiare il codice fiscale si chiama «Copia codice fiscale»", async () => {
    await open(
      backendWith({
        customers: [customerOf({ fiscalCode: "RSSMRA80A01H501U" })],
      })
    )

    expect(
      screen.getByRole("button", { name: "Copia codice fiscale" })
    ).toBeTruthy()
    expect(screen.queryByText("Toggle password visibility")).toBeNull()
  })

  it("la data di nascita è in italiano", async () => {
    await open(
      backendWith({
        customers: [
          customerOf({ birthdayDate: new Date("1980-01-01T12:00:00Z") }),
        ],
      })
    )

    expect(await screen.findByText("1 gennaio 1980")).toBeTruthy()
  })

  it("dopo «Salva» premuto da tastiera il focus resta sul titolo «Anagrafica»", async () => {
    const { user } = await open()
    await user.type(fieldOf("Email"), "x@example.com")
    const save = screen.getByRole("button", { name: "Salva" })
    save.focus()
    await user.keyboard("{Enter}")

    await screen.findByText("Cliente aggiornato con successo")
    await focusStaysOn(screen.getByRole("heading", { name: "Anagrafica" }))
  })

  it("dopo «Salva», se il bottone disabilitato ha perso il focus, il focus va sul titolo «Anagrafica» (AC34)", async () => {
    const backend = backendWith()
    let answer = () => undefined as void
    backend.state.updateGate = new Promise<void>((resolve) => {
      answer = resolve
    })
    const { user } = await open(backend)
    await user.type(fieldOf("Email"), "x@example.com")
    const save = screen.getByRole("button", { name: "Salva" })
    save.focus()
    await user.keyboard("{Enter}")
    // A browser drops the focus of a button that turns disabled: jsdom keeps
    // it, so the focus goes to an element that then leaves the page
    await waitFor(() => expect(save).toBeDisabled())
    act(() => {
      const gone = document.createElement("button")
      document.body.append(gone)
      gone.focus()
      gone.remove()
    })
    expect(document.activeElement).toBe(document.body)
    answer()

    await screen.findByText("Cliente aggiornato con successo")
    await focusStaysOn(screen.getByRole("heading", { name: "Anagrafica" }))
  })

  it("un campo cambiato mentre il salvataggio è in corso resta da salvare (AC32)", async () => {
    const backend = backendWith()
    let answer = () => undefined as void
    backend.state.updateGate = new Promise<void>((resolve) => {
      answer = resolve
    })
    const { user } = await open(backend)
    await user.type(fieldOf("Email"), "x@example.com")
    await user.click(screen.getByRole("button", { name: "Salva" }))
    await user.type(fieldOf("Telefono"), "9")
    answer()
    await screen.findByText("Cliente aggiornato con successo")

    expect(screen.getByRole("button", { name: "Salva" })).toBeEnabled()
    await user.click(screen.getByRole("button", { name: "Chiudi" }))
    expect(await screen.findByRole("alertdialog")).toBeVisible()
  })

  it("dopo «Assegna a te» il focus va sull'operatore e il nuovo operatore viene annunciato", async () => {
    const { user } = await open(
      backendWith({ customers: [customerOf({ operatorId: null })] }),
      "OPERATORE"
    )

    await user.click(
      await screen.findByRole("button", { name: "Assegna a te" })
    )

    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((status) => status.textContent === "Operatore: Ada Lovelace")
      ).toBe(true)
    )
    await focusStaysOn(operatorText())
  })

  it("un salvataggio fallito mostra il motivo, le modifiche restano e «Salva» resta attivo (AC33)", async () => {
    const backend = backendWith()
    backend.state.updateFails = true
    const { user } = await open(backend)

    await user.type(fieldOf("Email"), "x@example.com")
    await user.click(screen.getByRole("button", { name: "Salva" }))

    expect(
      await screen.findByText("Il servizio non risponde, riprova tra poco")
    ).toBeTruthy()
    expect(fieldOf("Email")).toHaveValue("mario@example.comx@example.com")
    expect(screen.getByRole("button", { name: "Salva" })).toBeEnabled()
  })

  it("con Esc il selettore «Provenienza» si chiude e il focus torna al suo pulsante (AC34)", async () => {
    const { user } = await open()
    const trigger = screen.getByRole("combobox", { name: "Provenienza" })

    await user.click(trigger)
    await screen.findByRole("listbox")
    await user.keyboard("{Escape}")

    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
    await focusStaysOn(screen.getByRole("combobox", { name: "Provenienza" }))
  })

  it("con Esc il calendario di «Data di nascita» si chiude e il focus torna al suo pulsante (AC34)", async () => {
    const { user } = await open()
    const trigger = screen.getByRole("button", { name: /Data di nascita/ })

    await user.click(trigger)
    await screen.findByRole("grid")
    await user.keyboard("{Escape}")

    await waitFor(() => expect(screen.queryByRole("grid")).toBeNull())
    await focusStaysOn(screen.getByRole("button", { name: /Data di nascita/ }))
  })
})

describe("Anagrafica, «Provenienza» (miglioria)", () => {
  it("il valore di «Provenienza» ha il testo intero nel suo title, anche quando è accorciato", async () => {
    await open(
      backendWith({ customers: [customerOf({ source: "post vendita" })] })
    )

    const value = await screen.findByText("post vendita", {
      selector: "span.truncate",
    })
    expect(value).toHaveAttribute("title", "post vendita")
  })
})
