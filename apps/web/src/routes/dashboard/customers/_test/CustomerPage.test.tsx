import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import { type Role } from "@mito/contract/schemas"
import {
  ContactAlreadyActive,
  ContactForbidden,
  CustomerUnassigned,
} from "@mito/contract/errors"
import { clearUnsentNotes } from "@/components/custom/notes/unsentNote"
import { ada } from "@/test/api"
import { contactDetailOf, customerOf, taskOf } from "@/test/customers"
import { expectToastLasts } from "@/test/toast"
import { Component as CustomerPage } from "../CustomerPage"
import { renderCustomers } from "./page"
import {
  backendWith,
  fieldOf,
  focusStaysOn,
  open,
  operatorText,
  PATH,
  withContact,
} from "./customerPage"

// The customer sheet on a backend in memory, as the tests of
// `customers/[id]` of the Next.js app: the master data, the active contact,
// "Crea contatto", the handover, "Assegna a te", the practices and the notes

describe("CustomerPage, la scheda", () => {
  it("mostra l'anagrafica, l'operatore e le pratiche del cliente", async () => {
    const { backend } = await open()

    expect(fieldOf("Nome")).toHaveValue("Mario")
    expect(fieldOf("Email")).toHaveValue("mario@example.com")
    expect(operatorText()).toHaveTextContent("Ada Lovelace")
    expect(
      await screen.findByText("Il Cliente non ha ancora nessuna pratica")
    ).toBeTruthy()
    // No active contact: the practice waits for one in caricato or erogata
    expect(
      screen.getByRole("button", { name: "Aggiungi Pratica" })
    ).toBeDisabled()
    // Without an active contact: "Crea contatto", and no contact read (AC66)
    expect(screen.getByRole("button", { name: "Crea contatto" })).toBeTruthy()
    expect(screen.queryByRole("link", { name: "Gestisci contatto" })).toBeNull()
    expect(backend.state.contactReads).toEqual([])
  })

  it("un cliente che non esiste mostra «Cliente non trovato» con il link «Torna a Clienti» (AC30)", async () => {
    renderCustomers(PATH, backendWith({ customers: [] }), {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })

    expect(await screen.findByText("Cliente non trovato")).toBeTruthy()
    expect(
      screen.getByRole("link", { name: "Torna a Clienti" })
    ).toHaveAttribute("href", "/dashboard/customers")
    expect(screen.queryByText("errore della rotta")).toBeNull()
  })

  it("le pratiche del cliente aprono la loro pagina", async () => {
    const { user } = await open(
      backendWith({
        practices: {
          "customer-1": [
            {
              id: 1001,
              praticaId: "P-1",
              productId: "01",
              state: "Liquidata",
              dataLiquidazione: new Date("2026-03-01T10:00:00Z"),
              customerRole: "Intestatario",
            },
          ],
        },
      })
    )

    // The list and the table are both in the DOM, a container query shows
    // one of them (scheda-cliente-tre-colonne, D12): the first link opens it
    await user.click(
      (await screen.findAllByRole("link", { name: "Pratica P-1" }))[0]!
    )

    expect(await screen.findByText("altra pagina")).toBeTruthy()
    expect(window.location.pathname).toBe("/dashboard/pratiche/P-1")
  })

  it("chiudere la scheda senza una pagina prima porta alla lista", async () => {
    const { user } = await open()

    await user.keyboard("{Escape}")

    expect(await screen.findByText("altra pagina")).toBeTruthy()
    expect(window.location.pathname).toBe("/dashboard/customers")
  })
})

describe("CustomerPage, il contatto attivo", () => {
  it("mostra il riepilogo del contatto attivo letto dal suo dettaglio, con il link per gestirlo (AC64)", async () => {
    const { backend } = await open(withContact("caricato"))

    const link = await screen.findByRole("link", { name: "Gestisci contatto" })
    expect(link.getAttribute("href")).toContain("/dashboard/contatti/1000")
    expect(backend.state.contactReads).toEqual(["1000"])
    expect(screen.getByText("Nessun alert")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Crea contatto" })).toBeNull()
    // A contact in caricato lets the practice in
    expect(
      await screen.findByRole("button", { name: "Aggiungi Pratica" })
    ).toBeEnabled()
  })

  it("'Crea contatto' crea il contatto e al suo posto mostra il riepilogo", async () => {
    const { user, backend } = await open()

    await user.click(screen.getByRole("button", { name: "Crea contatto" }))

    expect(
      await screen.findByRole("link", { name: "Gestisci contatto" })
    ).toBeTruthy()
    expect(backend.state.createdContacts).toEqual([
      { customerId: "customer-1", source: "detail" },
    ])
    expect(screen.queryByRole("button", { name: "Crea contatto" })).toBeNull()
  })

  it("con un alert aperto il riepilogo e il passaggio di consegne dicono la scadenza", async () => {
    const customer = customerOf()
    const task = taskOf({ alertId: 4 })
    const deadline = new Date("2026-11-05T09:00:00Z")
    const { user } = await open(
      backendWith({
        customers: [customer],
        tasks: [task],
        customerAlerts: {
          "customer-1": [
            {
              id: 4,
              deadline,
              message: null,
              isResolved: false,
              updatedAt: deadline,
              resolvedByName: null,
              resolvedBySurname: null,
            },
          ],
        },
        contacts: {
          [String(task.id)]: {
            ...contactDetailOf(task, customer, null),
            alert: { id: 4, deadline, message: null },
          },
        },
      })
    )

    expect(screen.getByText("5/11/2026")).toBeTruthy()
    await user.click(
      screen.getByRole("button", { name: "Passaggio di consegne" })
    )
    expect(
      await screen.findByRole("dialog", { name: "Passaggio di consegne" })
    ).toHaveTextContent("prossimo alert")
  })

  it("'Crea contatto' resta in attesa finché il riepilogo prende il suo posto, poi il focus va a 'Gestisci contatto'", async () => {
    const backend = backendWith()
    const { user } = await open(backend)
    // The detail of the new contact answers after the active contact, as
    // the sheet reads them one after the other
    backend.state.contactGate = new Promise((resolve) =>
      setTimeout(resolve, 50)
    )
    const button = screen.getByRole("button", { name: "Crea contatto" })
    // Every state of the button, until it leaves the page
    const states: string[] = []
    const observer = new MutationObserver(() =>
      states.push(
        button.isConnected ? String(button.getAttribute("aria-busy")) : "gone"
      )
    )
    observer.observe(document.body, {
      attributes: true,
      childList: true,
      subtree: true,
    })

    await user.click(button)
    const link = await screen.findByRole("link", { name: "Gestisci contatto" })
    observer.disconnect()

    expect(states).toContain("true")
    const fromClick = states.slice(states.indexOf("true"))
    expect(fromClick).not.toContain("false")
    expect(fromClick).toContain("gone")
    await focusStaysOn(link)
  })

  it("se un collega l'ha creato nel frattempo il toast lo dice, si vede il suo contatto e il focus va lì (AC67)", async () => {
    const backend = backendWith()
    const { user } = await open(backend)
    // The colleague's contact, created after the page was read
    const customer = customerOf()
    const task = taskOf()
    backend.state.tasks.push(task)
    backend.state.contacts[String(task.id)] = contactDetailOf(task, customer, {
      id: 1,
      name: "Anna",
      surname: "Verdi",
    })
    backend.state.createContactError = new ContactAlreadyActive({
      activeTaskId: task.id,
    })

    await user.click(screen.getByRole("button", { name: "Crea contatto" }))

    expect(
      await screen.findByText("Questo cliente ha già un contatto attivo")
    ).toBeTruthy()
    const link = await screen.findByRole("link", { name: "Gestisci contatto" })
    await focusStaysOn(link)
    expect(backend.state.createdContacts).toEqual([])
  })

  it("con un altro errore la card resta, e il focus con lei", async () => {
    const backend = backendWith()
    backend.state.createContactError = new CustomerUnassigned()
    const { user } = await open(backend)
    const button = screen.getByRole("button", { name: "Crea contatto" })

    await user.click(button)

    expect(await screen.findByText("Cliente non assegnato")).toBeTruthy()
    await waitFor(() => expect(button).not.toHaveAttribute("aria-busy", "true"))
    expect(screen.queryByRole("link", { name: "Gestisci contatto" })).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it("se intanto l'operatore è passato a un altro campo, 'Gestisci contatto' non gli prende il focus", async () => {
    const backend = backendWith()
    let answer = () => undefined as void
    backend.state.createContactGate = new Promise<void>((resolve) => {
      answer = resolve
    })
    const { user } = await open(backend)

    await user.click(screen.getByRole("button", { name: "Crea contatto" }))
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Crea contatto" })
      ).toHaveAttribute("aria-busy", "true")
    )
    const email = fieldOf("Email")
    act(() => email.focus())
    answer()

    await screen.findByRole("link", { name: "Gestisci contatto" })
    // The time the observer of the focus would have to move it
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(document.activeElement).toBe(email)
  })

  it("se il backend rifiuta 'Crea contatto' il toast dice perché", async () => {
    const backend = backendWith()
    backend.state.createContactError = new ContactForbidden({
      assignee: "Anna Verdi",
    })
    const { user } = await open(backend, "OPERATORE")

    await user.click(screen.getByRole("button", { name: "Crea contatto" }))

    expect(
      await screen.findByText(
        "Non puoi modificare questo contatto: è assegnato a Anna Verdi"
      )
    ).toBeTruthy()
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Crea contatto" })
      ).not.toHaveAttribute("aria-busy", "true")
    )
  })

  it("'Crea contatto' non c'è per l'operatore di un cliente non suo (AC66), che legge «Il cliente non ha un contatto attivo» (AC11 di scheda-cliente-tre-colonne)", async () => {
    await open(
      backendWith({ customers: [customerOf({ operatorId: 1 })] }),
      "OPERATORE"
    )

    expect(screen.queryByRole("button", { name: "Crea contatto" })).toBeNull()
    expect(
      screen.getByText("Il cliente non ha un contatto attivo")
    ).toBeInTheDocument()
  })

  it.each([
    ["l'operatore del cliente", "OPERATORE"],
    ["un amministratore", "ADMIN"],
  ] as const)("%s vede 'Crea contatto' (AC66)", async (_who, role) => {
    await open(backendWith(), role)

    expect(screen.getByRole("button", { name: "Crea contatto" })).toBeTruthy()
  })
})

describe("CustomerPage, l'anagrafica", () => {
  it("salva l'anagrafica cambiata: i campi vuoti restano, il toast lo conferma", async () => {
    const { user, backend } = await open()
    const save = screen.getByRole("button", { name: "Salva" })
    expect(save).toBeDisabled()

    await user.clear(fieldOf("Email"))
    await user.type(fieldOf("Email"), "rossi@example.com")
    await user.type(screen.getByLabelText("Reddito"), "25000,5")
    await user.click(save)

    expect(
      await screen.findByText("Cliente aggiornato con successo")
    ).toBeTruthy()
    // AC13: the toast of the saved form lasts 1 s
    await expectToastLasts("Cliente aggiornato con successo", 1000)
    expect(backend.state.updated).toHaveLength(1)
    const [{ id, profile }] = backend.state.updated as [
      (typeof backend.state.updated)[number],
    ]
    expect(id).toBe("customer-1")
    expect(profile).toMatchObject({
      name: "Mario",
      email: "rossi@example.com",
      reddito: "25000.5",
      source: "inbound",
      birthdayDate: null,
    })
    // The empty fields keep their value, as `cleanObject` did
    expect(profile).not.toHaveProperty("address")
    await waitFor(() => expect(save).toBeDisabled())
  })

  it("un reddito che non è un numero non si salva", async () => {
    const { user, backend } = await open()

    await user.type(screen.getByLabelText("Reddito"), "tanti")
    await user.click(screen.getByRole("button", { name: "Salva" }))

    expect(
      await screen.findByText("Il reddito deve essere un numero valido")
    ).toBeTruthy()
    expect(backend.state.updated).toEqual([])
  })
})

describe("CustomerPage, l'operatore del cliente", () => {
  it("il passaggio di consegne passa il cliente e il contatto al nuovo operatore", async () => {
    const { user, backend } = await open(withContact())

    await user.click(
      screen.getByRole("button", { name: "Passaggio di consegne" })
    )
    const dialog = await screen.findByRole("dialog", {
      name: "Passaggio di consegne",
    })
    expect(dialog).toHaveTextContent("Anche il contatto attivo (Da chiamare")
    await user.click(
      within(dialog).getByRole("combobox", { name: "Nuovo operatore" })
    )
    await user.click(await screen.findByRole("option", { name: "Anna Verdi" }))
    await user.click(
      within(dialog).getByRole("button", { name: "Passa le consegne" })
    )

    await waitFor(() => expect(operatorText()).toHaveTextContent("Anna Verdi"))
    expect(backend.state.handovers).toEqual([
      { id: "customer-1", toOperatorId: 1 },
    ])
  })

  it("'Assegna a te' prende un cliente senza operatore", async () => {
    const { user, backend } = await open(
      backendWith({ customers: [customerOf({ operatorId: null })] }),
      "OPERATORE"
    )
    expect(operatorText()).toHaveTextContent("Non assegnato")

    await user.click(screen.getByRole("button", { name: "Assegna a te" }))

    await waitFor(() =>
      expect(operatorText()).toHaveTextContent("Ada Lovelace")
    )
    expect(backend.state.selfAssigned).toEqual(["customer-1"])
    expect(screen.queryByRole("button", { name: "Assegna a te" })).toBeNull()
  })
})

describe("CustomerPage, le note", () => {
  const note = (id: number) => ({
    id,
    content: `Nota ${id}`,
    sendDate: new Date("2026-10-15T09:00:00Z"),
    operatorId: ada.id,
  })

  it("senza chat la scheda offre 'Avvia una chat'", async () => {
    await open()

    expect(
      await screen.findByRole("button", { name: "Avvia una chat" })
    ).toBeTruthy()
  })

  it("con la chat mostra le ultime 5 note, o le ultime `limit` dell'indirizzo", async () => {
    const backend = backendWith({
      customers: [customerOf({ chatId: 3 })],
      chats: { 3: Array.from({ length: 12 }, (_, index) => note(index + 1)) },
    })
    await open(backend, "ADMIN", `${PATH}?limit=10`)

    expect(await screen.findByText("10 / 12")).toBeTruthy()
    expect(screen.getByText("Nota 3")).toBeTruthy()
    expect(screen.queryByText("Nota 2")).toBeNull()
    expect(backend.state.chatReads).toEqual([{ id: 3, limit: 10 }])
  })

  it("un limit non valido nell'indirizzo è ignorato: le note partono da 5", async () => {
    const backend = backendWith({
      customers: [customerOf({ chatId: 3 })],
      chats: { 3: Array.from({ length: 12 }, (_, index) => note(index + 1)) },
    })
    await open(backend, "ADMIN", `${PATH}?limit=0x10`)

    expect(await screen.findByText("5 / 12")).toBeTruthy()
    expect(backend.state.chatReads).toEqual([{ id: 3, limit: 5 }])
  })
})

describe("CustomerPage, la pagina intera (scheda-cliente-tre-colonne)", () => {
  it("si apre senza pannello, con il focus sul titolo «Cognome Nome» (AC1, AC3, AC7)", async () => {
    await open()

    expect(screen.queryByRole("dialog")).toBeNull()
    const title = screen.getByRole("heading", { level: 1, name: "Rossi Mario" })
    await waitFor(() => expect(document.activeElement).toBe(title))
  })

  it("passando a un altro cliente con la pagina montata, il focus va sul titolo del nuovo cliente (miglioria)", async () => {
    const { router } = renderCustomers(
      PATH,
      backendWith({
        customers: [
          customerOf(),
          customerOf({ id: "customer-2", surname: "Bianchi", name: "Lia" }),
        ],
      }),
      { ui: <CustomerPage />, route: "/dashboard/customers/:id" }
    )
    const first = await screen.findByRole("heading", {
      level: 1,
      name: "Rossi Mario",
    })
    await waitFor(() => expect(document.activeElement).toBe(first))
    act(() => (document.activeElement as HTMLElement).blur())

    await act(() => router.navigate("/dashboard/customers/customer-2"))

    const second = await screen.findByRole("heading", {
      level: 1,
      name: "Bianchi Lia",
    })
    await waitFor(() => expect(document.activeElement).toBe(second))
    act(() => (document.activeElement as HTMLElement).blur())

    // Back to a customer already read: no skeleton in between
    await act(() => router.navigate(PATH))

    const again = await screen.findByRole("heading", {
      level: 1,
      name: "Rossi Mario",
    })
    await waitFor(() => expect(document.activeElement).toBe(again))
  })

  it("un cliente in blacklist ha accanto al titolo il badge «In blacklist» con il testo visibile (AC22)", async () => {
    await open(
      backendWith({
        customers: [customerOf({ blackListStatus: "blacklisted" })],
      })
    )

    expect(screen.getByText("In blacklist")).toBeVisible()
  })

  it("senza nome né cognome il titolo è «Cliente senza nome»; dopo il salvataggio mostra il cognome nuovo (AC3)", async () => {
    const { user } = await open(
      backendWith({ customers: [customerOf({ name: null, surname: null })] })
    )
    expect(
      screen.getByRole("heading", { level: 1, name: "Cliente senza nome" })
    ).toBeVisible()

    await user.type(fieldOf("Cognome"), "Bianchi")
    await user.click(screen.getByRole("button", { name: "Salva" }))

    expect(
      await screen.findByRole("heading", { level: 1, name: "Bianchi" })
    ).toBeVisible()
  })

  it("il badge «Blacklist in revisione» ha il testo come nome; un cliente in whitelist non ha badge (AC23, AC24)", async () => {
    await open(
      backendWith({ customers: [customerOf({ blackListStatus: "review" })] })
    )
    const badge = screen.getByText("Blacklist in revisione")
    expect(badge).toBeVisible()
    expect(badge.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true")
    expect(screen.queryByText("In blacklist")).toBeNull()
  })

  it("un cliente in whitelist non ha badge accanto al titolo (AC24)", async () => {
    await open()
    expect(screen.queryByText("In blacklist")).toBeNull()
    expect(screen.queryByText("Blacklist in revisione")).toBeNull()
  })

  it("Esc con il focus in un campo resta sulla scheda (AC5)", async () => {
    const { user } = await open()
    await user.click(fieldOf("Telefono"))
    await user.keyboard("{Escape}")
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.queryByText("altra pagina")).toBeNull()
    expect(screen.getByRole("heading", { level: 1 })).toBeVisible()
  })

  it("Esc con il focus sul titolo torna alla lista Clienti (AC5)", async () => {
    const { user } = await open()
    const title = screen.getByRole("heading", { level: 1 })
    await waitFor(() => expect(document.activeElement).toBe(title))
    await user.keyboard("{Escape}")
    expect(await screen.findByText("altra pagina")).toBeVisible()
  })

  it("«Chiudi» torna alla lista Clienti (AC5)", async () => {
    const { user } = await open()
    await user.click(screen.getByRole("button", { name: "Chiudi" }))
    expect(await screen.findByText("altra pagina")).toBeVisible()
  })

  it("Esc con il dialog del passaggio di consegne aperto chiude solo il dialog (AC5)", async () => {
    const { user } = await open(withContact())
    await user.click(
      await screen.findByRole("button", { name: "Passaggio di consegne" })
    )
    await screen.findByRole("dialog", { name: "Passaggio di consegne" })

    await user.keyboard("{Escape}")

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.queryByText("altra pagina")).toBeNull()
    expect(screen.getByRole("heading", { level: 1 })).toBeVisible()
  })

  it("«Clienti» porta alla lista con i filtri di partenza, o a /dashboard/customers (AC4)", async () => {
    const { user } = await open()
    expect(screen.getByRole("link", { name: "Clienti" })).toHaveAttribute(
      "href",
      "/dashboard/customers"
    )
    await user.click(screen.getByRole("link", { name: "Clienti" }))
    expect(await screen.findByText("altra pagina")).toBeVisible()
  })

  it("«Clienti» con lo stato della lista porta a quell'indirizzo (AC4)", async () => {
    const { router } = renderCustomers(PATH, backendWith(), {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })
    await screen.findByRole("button", { name: "Salva" })
    await act(() =>
      router.navigate(PATH, {
        state: { list: "/dashboard/customers?page=2" },
      })
    )
    expect(screen.getByRole("link", { name: "Clienti" })).toHaveAttribute(
      "href",
      "/dashboard/customers?page=2"
    )
  })

  it("«Clienti» tiene lo stato della lista anche dopo «Carica altri messaggi» (AC4)", async () => {
    onTestFinished(() => sessionStorage.clear())
    const backend = backendWith({
      customers: [customerOf({ chatId: 3 })],
      chats: {
        3: Array.from({ length: 8 }, (_, index) => ({
          id: index + 1,
          content: `Nota ${index + 1}`,
          sendDate: new Date("2026-10-15T09:00:00Z"),
          operatorId: ada.id,
        })),
      },
    })
    const { router } = renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })
    await screen.findByRole("button", { name: "Salva" })
    await act(() =>
      router.navigate(PATH, {
        state: { list: "/dashboard/customers?page=2" },
      })
    )

    await userEvent.click(
      await screen.findByRole("button", { name: "Carica altri messaggi" })
    )

    expect(await screen.findByText("8 / 8")).toBeTruthy()
    expect(screen.getByRole("link", { name: "Clienti" })).toHaveAttribute(
      "href",
      "/dashboard/customers?page=2"
    )
  })

  it("«Aggiungi Pratica» porta con sé la lista da cui l'utente era venuto (AC4)", async () => {
    const { router } = renderCustomers(PATH, withContact("caricato"), {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })
    await screen.findByRole("button", { name: "Salva" })
    await act(() =>
      router.navigate(PATH, {
        state: { list: "/dashboard/customers?page=7" },
      })
    )

    await userEvent.click(
      await screen.findByRole("button", { name: "Aggiungi Pratica" })
    )

    await screen.findByText("altra pagina")
    expect(router.state.location.pathname).toBe(`${PATH}/connect`)
    expect(router.state.location.state).toEqual({
      list: "/dashboard/customers?page=7",
    })
  })

  it("dopo «Carica altri messaggi», un'altra pagina e indietro, «Clienti» tiene la lista (AC4)", async () => {
    const backend = backendWith({
      customers: [customerOf({ chatId: 3 })],
      chats: {
        3: Array.from({ length: 8 }, (_, index) => ({
          id: index + 1,
          content: `Nota ${index + 1}`,
          sendDate: new Date("2026-10-15T09:00:00Z"),
          operatorId: ada.id,
        })),
      },
    })
    const { router } = renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })
    await screen.findByRole("button", { name: "Salva" })
    await act(() =>
      router.navigate(PATH, {
        state: { list: "/dashboard/customers?page=2" },
      })
    )
    await userEvent.click(
      await screen.findByRole("button", { name: "Carica altri messaggi" })
    )
    await screen.findByText("8 / 8")

    await act(() => router.navigate("/dashboard/pratiche/9"))
    await screen.findByText("altra pagina")
    await act(() => router.navigate(-1))

    expect(
      await screen.findByRole("link", { name: "Clienti" })
    ).toHaveAttribute("href", "/dashboard/customers?page=2")
  })

  it("tornando al cliente da un'altra pagina, senza lo stato della lista, «Clienti» porta a /dashboard/customers (AC4)", async () => {
    onTestFinished(() => sessionStorage.clear())
    const { router } = renderCustomers(PATH, backendWith(), {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })
    await screen.findByRole("button", { name: "Salva" })
    await act(() =>
      router.navigate(PATH, {
        state: { list: "/dashboard/customers?page=2" },
      })
    )
    await act(() => router.navigate("/dashboard/contatti"))
    await screen.findByText("altra pagina")
    await act(() => router.navigate(PATH))

    expect(
      await screen.findByRole("link", { name: "Clienti" })
    ).toHaveAttribute("href", "/dashboard/customers")
  })

  it("con la memoria della scheda del browser bloccata la pagina si apre, e «Clienti» porta alla lista (AC4)", async () => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError")
    }
    const get = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(blocked)
    const set = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(blocked)
    onTestFinished(() => {
      get.mockRestore()
      set.mockRestore()
    })
    const { router } = renderCustomers(PATH, backendWith(), {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })
    await screen.findByRole("button", { name: "Salva" })
    await act(() =>
      router.navigate(PATH, {
        state: { list: "/dashboard/customers?page=2" },
      })
    )

    expect(screen.getByRole("link", { name: "Clienti" })).toHaveAttribute(
      "href",
      "/dashboard/customers?page=2"
    )
    expect(screen.queryByText("errore della rotta")).toBeNull()
  })

  it.each<Role>(["ADMIN", "OPERATORE"])(
    "%s vede le stesse sezioni (AC25)",
    async (role) => {
      await open(backendWith(), role)
      expect(screen.getByText("Anagrafica")).toBeVisible()
    }
  )
})

describe("CustomerPage, le colonne (scheda-cliente-tre-colonne)", () => {
  it("ha tre zone con nome, «Anagrafica», «Stato del cliente e pratiche» e «Note», in quest'ordine (AC12, AC35)", async () => {
    await open()

    expect(
      screen
        .getAllByRole("region")
        .map((region) => region.getAttribute("aria-label"))
        .filter((name) =>
          ["Anagrafica", "Stato del cliente e pratiche", "Note"].includes(
            name ?? ""
          )
        )
    ).toEqual(["Anagrafica", "Stato del cliente e pratiche", "Note"])
  })

  it("mette le sezioni una sotto l'altra, nell'ordine «Anagrafica», «Stato del cliente», «Pratiche Cliente», «Note» (AC8, AC15)", async () => {
    await open(withContact())

    // The title of «Pratiche Cliente» and of the empty practices, and the
    // title of «Note» (or its «Avvia una chat»), are other tasks' to settle:
    // the sections are found by what each one holds
    const sections = [
      screen.getByRole("heading", { name: "Anagrafica" }),
      screen.getByRole("heading", { name: "Stato del cliente" }),
      await screen.findByText("Il Cliente non ha ancora nessuna pratica"),
      screen.getByRole("region", { name: "Note" }),
    ]
    sections.slice(1).forEach((section, index) => {
      expect(
        sections[index]!.compareDocumentPosition(section) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    })
  })
})

describe("CustomerPage, il caricamento e la lettura che fallisce", () => {
  it("mentre la scheda carica mostra «Clienti» e «Chiudi», e «Chiudi» lascia la pagina (AC29)", async () => {
    const backend = backendWith({ customers: [customerOf()] })
    backend.state.customerGate = new Promise(() => undefined)
    const user = userEvent.setup()
    renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })

    expect(
      await screen.findByRole("button", { name: "Chiudi" })
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Clienti" })).toHaveAttribute(
      "href",
      "/dashboard/customers"
    )
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull()

    await user.click(screen.getByRole("button", { name: "Chiudi" }))
    expect(await screen.findByText("altra pagina")).toBeVisible()
  })

  it("mentre la scheda carica, i quattro titoli delle sezioni ci sono già, senza i loro contenuti (miglioria)", async () => {
    const backend = backendWith({ customers: [customerOf()] })
    backend.state.customerGate = new Promise(() => undefined)
    renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })

    await screen.findByRole("button", { name: "Chiudi" })
    for (const name of [
      "Anagrafica",
      "Stato del cliente",
      "Pratiche Cliente",
      "Note",
    ])
      expect(screen.getByRole("heading", { level: 2, name })).toBeVisible()
    expect(screen.queryByRole("button", { name: "Salva" })).toBeNull()
  })

  it("mentre la scheda carica Esc lascia la pagina (AC29)", async () => {
    const backend = backendWith({ customers: [customerOf()] })
    backend.state.customerGate = new Promise(() => undefined)
    const user = userEvent.setup()
    renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })

    await screen.findByRole("button", { name: "Chiudi" })
    await user.keyboard("{Escape}")
    expect(await screen.findByText("altra pagina")).toBeVisible()
  })

  it("una lettura della scheda che fallisce mostra la pagina d'errore (AC31)", async () => {
    const backend = backendWith({ customers: [customerOf()] })
    Object.defineProperty(backend.state, "customerGate", {
      get: () => Promise.reject(new Error("down")),
      set: () => undefined,
    })
    renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })

    expect(await screen.findByText("errore della rotta")).toBeVisible()
    expect(screen.queryByText("Cliente non trovato")).toBeNull()
  })

  it("finché gli operatori non arrivano la pagina resta nel suo caricamento: nessuna sezione compare senza Anagrafica (AC8, AC29)", async () => {
    const backend = backendWith({ customers: [customerOf()] })
    let answer = () => undefined as void
    backend.state.operatorsGate = new Promise<void>((resolve) => {
      answer = resolve
    })
    renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })
    // The customer and its contact are read, the operators are not: the
    // skeleton has the titles of the sections, not their contents
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull()
    expect(screen.queryByRole("button", { name: "Salva" })).toBeNull()

    answer()

    expect(
      await screen.findByRole("heading", { level: 1, name: "Rossi Mario" })
    ).toBeVisible()

    expect(
      await screen.findByRole("heading", { level: 2, name: "Anagrafica" })
    ).toBeVisible()
    expect(
      screen.getByRole("heading", { level: 2, name: "Stato del cliente" })
    ).toBeVisible()
  })

  it("mentre le note caricano, il titolo «Note» c'è già (AC8)", async () => {
    const backend = backendWith({
      customers: [customerOf({ chatId: 3 })],
      chats: { 3: [] },
    })
    backend.state.chatGate = new Promise(() => undefined)
    renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })

    await screen.findByRole("button", { name: "Salva" })
    expect(
      screen.getByRole("heading", { level: 2, name: "Note" })
    ).toBeVisible()
  })

  it("una lettura delle pratiche che fallisce mostra la pagina d'errore (AC31)", async () => {
    const backend = backendWith({ customers: [customerOf()] })
    Object.defineProperty(backend.state, "practicesGate", {
      get: () => Promise.reject(new Error("down")),
      set: () => undefined,
    })
    renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })

    expect(await screen.findByText("errore della rotta")).toBeVisible()
  })

  it("una lettura degli operatori che fallisce mostra la pagina d'errore (AC31)", async () => {
    const backend = backendWith({ customers: [customerOf()] })
    Object.defineProperty(backend.state, "operatorsGate", {
      get: () => Promise.reject(new Error("down")),
      set: () => undefined,
    })
    renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })

    expect(await screen.findByText("errore della rotta")).toBeVisible()
  })

  it("finché le pratiche non arrivano la pagina resta nel suo caricamento, poi le quattro sezioni compaiono insieme (AC8, AC29)", async () => {
    const backend = backendWith({ customers: [customerOf()] })
    let answer = () => undefined as void
    backend.state.practicesGate = new Promise<void>((resolve) => {
      answer = resolve
    })
    renderCustomers(PATH, backend, {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })
    await new Promise((resolve) => setTimeout(resolve, 100))
    // The skeleton has the titles of the sections, not their contents
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull()
    expect(screen.queryByRole("button", { name: "Salva" })).toBeNull()

    answer()

    expect(
      await screen.findByRole("heading", { level: 1, name: "Rossi Mario" })
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Salva" })).toBeVisible()
    for (const name of [
      "Anagrafica",
      "Stato del cliente",
      "Pratiche Cliente",
      /^Note/,
    ])
      expect(
        await screen.findByRole("heading", { level: 2, name })
      ).toBeVisible()
  })

  it("dopo aver cambiato «Telefono», «Chiudi» apre «Hai modifiche non salvate in Anagrafica» con il focus su «Resta sulla scheda», e l'URL non cambia", async () => {
    const { user } = await open(backendWith())

    const phone = fieldOf("Telefono")
    await user.clear(phone)
    await user.type(phone, "3330000000")
    await user.click(screen.getByRole("button", { name: "Chiudi" }))

    const dialog = await screen.findByRole("alertdialog", {
      name: "Hai modifiche non salvate in Anagrafica",
    })
    expect(
      within(dialog).getByRole("button", { name: "Resta sulla scheda" })
    ).toHaveFocus()
    expect(window.location.pathname).toBe(PATH)
    expect(screen.queryByText("altra pagina")).toBeNull()
  })

  const exitDialog = (name = "Hai modifiche non salvate in Anagrafica") =>
    screen.findByRole("alertdialog", { name })

  /** Opens the page and changes «Telefono» */
  const openChanged = async (backend = backendWith()) => {
    const opened = await open(backend)
    const phone = fieldOf("Telefono")
    await opened.user.clear(phone)
    await opened.user.type(phone, "3330000000")
    return opened
  }

  const noteField = () =>
    screen.findByPlaceholderText<HTMLTextAreaElement>(
      "Scrivi qua il tuo messaggio"
    )

  /** The customer with a chat of `count` notes */
  const withChat = (count = 2) =>
    backendWith({
      customers: [customerOf({ chatId: 3 })],
      chats: {
        3: Array.from({ length: count }, (_, index) => ({
          id: index + 1,
          content: `Nota ${index + 1}`,
          sendDate: new Date("2026-10-15T09:00:00Z"),
          operatorId: ada.id,
        })),
      },
    })

  it("«Resta sulla scheda» chiude la conferma, resta sulla scheda e riporta il focus su «Chiudi»", async () => {
    const { user } = await openChanged()
    const close = screen.getByRole("button", { name: "Chiudi" })
    await user.click(close)

    const dialog = await exitDialog()
    await user.click(
      within(dialog).getByRole("button", { name: "Resta sulla scheda" })
    )

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    await focusStaysOn(close)
    expect(window.location.pathname).toBe(PATH)
    expect(fieldOf("Telefono")).toHaveValue("3330000000")
    expect(screen.queryByText("altra pagina")).toBeNull()
  })

  it("una seconda uscita con la conferma aperta non sposta il ritorno: «Resta» riporta il focus su «Chiudi» (AC34)", async () => {
    const user = userEvent.setup()
    const { router } = renderCustomers(PATH, backendWith(), {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })
    await screen.findByRole("button", { name: "Salva" })
    await user.clear(fieldOf("Telefono"))
    await user.type(fieldOf("Telefono"), "3330000000")
    const close = screen.getByRole("button", { name: "Chiudi" })
    await user.click(close)
    await exitDialog()

    // As the browser's back while the confirmation waits for an answer
    await act(() => router.navigate("/dashboard/customers"))
    await user.click(screen.getByRole("button", { name: "Resta sulla scheda" }))

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    await focusStaysOn(close)
    expect(window.location.pathname).toBe(PATH)
  })

  it("se il salvataggio in corso riesce con la conferma aperta, non resta niente da perdere: la scheda esce (AC32)", async () => {
    const backend = backendWith()
    let answer = () => undefined as void
    backend.state.updateGate = new Promise<void>((resolve) => {
      answer = resolve
    })
    const { user } = await openChanged(backend)
    await user.click(screen.getByRole("button", { name: "Salva" }))
    await user.click(screen.getByRole("button", { name: "Chiudi" }))
    await exitDialog("Salvataggio in corso")

    answer()

    expect(await screen.findByText("altra pagina")).toBeVisible()
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("con il salvataggio in corso la conferma dice che sta salvando, non che le modifiche andranno perse (miglioria)", async () => {
    const backend = backendWith()
    let answer = () => undefined as void
    backend.state.updateGate = new Promise<void>((resolve) => {
      answer = resolve
    })
    const { user } = await openChanged(backend)
    await user.click(screen.getByRole("button", { name: "Salva" }))
    await user.click(screen.getByRole("button", { name: "Chiudi" }))

    const dialog = await exitDialog("Salvataggio in corso")
    expect(dialog).toHaveAccessibleDescription(
      "Le modifiche di Anagrafica si stanno salvando: la scheda esce da sola appena sono salvate."
    )
    expect(
      within(dialog).getByRole("button", { name: "Esci subito" })
    ).toBeVisible()
    expect(within(dialog).queryByText(/andranno perse/)).toBeNull()

    answer()

    expect(await screen.findByText("altra pagina")).toBeVisible()
  })

  it("un campo cambiato dopo «Salva» resta da salvare: finito il salvataggio la conferma torna a dire che andrà perso (miglioria)", async () => {
    const backend = backendWith()
    let answer = () => undefined as void
    backend.state.updateGate = new Promise<void>((resolve) => {
      answer = resolve
    })
    const { user } = await openChanged(backend)
    await user.click(screen.getByRole("button", { name: "Salva" }))
    await user.type(fieldOf("Telefono"), "1")
    await user.click(screen.getByRole("button", { name: "Chiudi" }))
    await exitDialog("Salvataggio in corso")

    answer()

    const dialog = await exitDialog()
    expect(dialog).toHaveAccessibleDescription(
      "Se esci, le modifiche di Anagrafica andranno perse."
    )
    expect(screen.queryByText("altra pagina")).toBeNull()
  })

  it("due uscite fermate una dopo l'altra: ognuna riporta il focus dove era (AC34)", async () => {
    const { user } = await openChanged()
    const close = screen.getByRole("button", { name: "Chiudi" })
    const list = screen.getByRole("link", { name: "Clienti" })
    await user.click(close)
    await exitDialog()
    await user.click(screen.getByRole("button", { name: "Resta sulla scheda" }))
    await focusStaysOn(close)

    await user.click(list)
    await exitDialog()
    await user.click(screen.getByRole("button", { name: "Resta sulla scheda" }))

    await focusStaysOn(list)
  })

  it("Esc nella conferma resta sulla scheda, con il focus su «Chiudi»", async () => {
    const { user } = await openChanged()
    const close = screen.getByRole("button", { name: "Chiudi" })
    await user.click(close)
    await exitDialog()

    await user.keyboard("{Escape}")

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    await focusStaysOn(close)
    expect(window.location.pathname).toBe(PATH)
    expect(screen.queryByText("altra pagina")).toBeNull()
  })

  it("«Esci senza salvare» lascia la scheda", async () => {
    const { user, backend } = await openChanged()
    await user.click(screen.getByRole("button", { name: "Chiudi" }))

    const dialog = await exitDialog()
    await user.click(
      within(dialog).getByRole("button", { name: "Esci senza salvare" })
    )

    expect(await screen.findByText("altra pagina")).toBeVisible()
    expect(window.location.pathname).toBe("/dashboard/customers")
    expect(backend.state.updated).toEqual([])
  })

  it("senza modifiche «Chiudi» esce subito", async () => {
    const { user } = await open()

    await user.click(screen.getByRole("button", { name: "Chiudi" }))

    expect(await screen.findByText("altra pagina")).toBeVisible()
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("con modifiche anche «Clienti» chiede conferma, e «Resta» riporta il focus sul link", async () => {
    const { user } = await openChanged()
    const list = screen.getByRole("link", { name: "Clienti" })
    await user.click(list)

    const dialog = await exitDialog()
    await user.click(
      within(dialog).getByRole("button", { name: "Resta sulla scheda" })
    )
    await focusStaysOn(list)
    expect(window.location.pathname).toBe(PATH)
  })

  it.each([
    ["«Gestisci contatto»", "link", "Gestisci contatto"],
    ["«Aggiungi Pratica»", "button", "Aggiungi Pratica"],
  ] as const)(
    "con modifiche anche %s chiede conferma",
    async (_what, role, name) => {
      const { user } = await openChanged(withContact("caricato"))

      await user.click(await screen.findByRole(role, { name }))

      expect(await exitDialog()).toBeInTheDocument()
      expect(window.location.pathname).toBe(PATH)
    }
  )

  it("dopo un «Salva» riuscito «Chiudi» esce subito", async () => {
    const { user, backend } = await openChanged()
    const save = screen.getByRole("button", { name: "Salva" })
    await user.click(save)
    await waitFor(() => expect(backend.state.updated).toHaveLength(1))
    await waitFor(() => expect(save).toBeDisabled())

    await user.click(screen.getByRole("button", { name: "Chiudi" }))

    expect(await screen.findByText("altra pagina")).toBeVisible()
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("Esc nel campo «Telefono» con una modifica non apre la conferma e non lascia la scheda (AC5)", async () => {
    const { user } = await openChanged()

    await user.keyboard("{Escape}")

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(window.location.pathname).toBe(PATH)
    expect(fieldOf("Telefono")).toHaveFocus()
  })

  it("Esc fuori dai campi con una modifica chiede conferma", async () => {
    const { user } = await openChanged()
    const title = screen.getByRole("heading", { level: 1 })
    act(() => title.focus())

    await user.keyboard("{Escape}")

    expect(await exitDialog()).toBeInTheDocument()
    expect(window.location.pathname).toBe(PATH)
  })

  it("una nota scritta e non inviata, poi «Clienti»: «Hai una nota non inviata»", async () => {
    onTestFinished(clearUnsentNotes)
    const { user } = await open(withChat())

    await user.type(await noteField(), "Richiamare domani")
    await user.click(screen.getByRole("link", { name: "Clienti" }))

    const dialog = await exitDialog("Hai una nota non inviata")
    expect(
      within(dialog).getByRole("button", { name: "Resta sulla scheda" })
    ).toHaveFocus()
    expect(window.location.pathname).toBe(PATH)
  })

  it("il testo di una nota il cui invio è fallito resta, e non chiede conferma (AC21)", async () => {
    onTestFinished(clearUnsentNotes)
    const backend = withChat()
    backend.state.holdNotes = true
    const { user } = await open(backend)

    await user.type(await noteField(), "Richiamare domani")
    await user.click(screen.getByRole("button", { name: "Commenta" }))
    await waitFor(() => expect(backend.state.sends).toHaveLength(1))
    act(() => backend.state.sends[0]!.answer("down"))
    expect(await screen.findByText("Nota non inviata, riprova")).toBeVisible()
    expect(await noteField()).toHaveValue("Richiamare domani")

    await user.click(screen.getByRole("link", { name: "Clienti" }))

    expect(await screen.findByText("altra pagina")).toBeVisible()
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("se l'invio di una nota fallisce con la conferma aperta, la scheda esce e un avviso dice dove ritrovarla (miglioria)", async () => {
    onTestFinished(clearUnsentNotes)
    const backend = withChat()
    backend.state.holdNotes = true
    const { user } = await open(backend)

    await user.type(await noteField(), "Richiamare domani")
    await user.click(screen.getByRole("button", { name: "Commenta" }))
    await waitFor(() => expect(backend.state.sends).toHaveLength(1))
    await user.type(await noteField(), "e poi")
    await user.click(screen.getByRole("link", { name: "Clienti" }))
    await exitDialog("Hai una nota non inviata")

    act(() => backend.state.sends[0]!.answer("down"))

    expect(await screen.findByText("altra pagina")).toBeVisible()
    expect(
      await screen.findByText("Nota non inviata, la ritrovi nella scheda")
    ).toBeVisible()
  })

  it("«Carica altri messaggi» con una modifica non chiede conferma: cambia solo l'indirizzo", async () => {
    const { user } = await openChanged(withChat(8))

    await user.click(
      await screen.findByRole("button", { name: "Carica altri messaggi" })
    )

    expect(await screen.findByText("8 / 8")).toBeTruthy()
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(fieldOf("Telefono")).toHaveValue("3330000000")
  })

  it("il tasto indietro del browser con modifiche chiede conferma, e dopo «Esci senza salvare» torna alla pagina di prima (AC6)", async () => {
    const user = userEvent.setup()
    const { router } = renderCustomers("/dashboard/customers", backendWith(), {
      ui: <CustomerPage />,
      route: "/dashboard/customers/:id",
    })
    await screen.findByText("altra pagina")
    await act(() => router.navigate(PATH))
    await screen.findByRole("button", { name: "Salva" })
    await user.clear(fieldOf("Telefono"))
    await user.type(fieldOf("Telefono"), "3330000000")

    act(() => window.history.back())

    const dialog = await exitDialog()
    expect(window.location.pathname).toBe(PATH)
    await user.click(
      within(dialog).getByRole("button", { name: "Esci senza salvare" })
    )
    expect(await screen.findByText("altra pagina")).toBeVisible()
    expect(window.location.pathname).toBe("/dashboard/customers")
  })

  it("ricaricare o chiudere la scheda del browser con modifiche mostra l'avviso del browser, senza modifiche no", async () => {
    const unload = () => {
      const event = new Event("beforeunload", { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    const { user } = await open()
    expect(unload()).toBe(false)

    await user.type(fieldOf("Telefono"), "1")

    expect(unload()).toBe(true)
  })
})
