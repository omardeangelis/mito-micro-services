import { type ChatMessage } from "@mito/contract/chat"
import { type BlackListStatus, type Customer } from "@mito/contract/customer"
import { type Role, type TaskStatus } from "@mito/contract/schemas"
import { type CustomerAlert } from "@mito/contract/task"
import { ada } from "@/test/fakeBackend"
import {
  contactDetailOf,
  customerOf,
  operatorWithRole,
  taskOf,
} from "@/test/customers"

/**
 * The states of the prototype of the customer sheet in three columns
 * (brain/specs/crm/scheda-cliente-tre-colonne), each opened with
 * `/_dev/scheda-cliente/customer-1?state=<id>` on the real page. Everything is in memory: nothing reaches
 * a backend
 */
export const CUSTOMER_ID = "customer-1"

const me = { ...ada, name: "Laura", surname: "Conti" }

type StateConfig = {
  label: string
  role: Role
  blackListStatus: BlackListStatus
  /** The customer's name and surname */
  name?: { name: string | null; surname: string | null }
  /** The operator of the customer: the signed-in user (7) or another one */
  operatorId: number | null
  contact: "alert" | "no-alert" | "none"
  alertMessage?: string | null
  /** `past`: the deadline of the alert was yesterday at 09:00 local time */
  alertDeadline?: "past"
  practices: number
  notes: number | "none"
  /** The state of the active contact; `richiamare` when not set */
  taskState?: TaskStatus
  /** What the fake backend does wrong, for the error and waiting states */
  fault?: Fault
}

export type Fault =
  | "loading"
  | "missing"
  | "read-error"
  | "save-error"
  | "create-contact"
  | "send-note"
  | "authors"
  | "assign-forbidden"
  | "delete-note"
  | "chat-start"
  | "session-expired"
  | "offline"

export const STATES = {
  completo: {
    label: "Completo",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
  },
  blacklist: {
    label: "In blacklist",
    role: "OPERATORE",
    blackListStatus: "blacklisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
  },
  revisione: {
    label: "Blacklist in revisione",
    role: "OPERATORE",
    blackListStatus: "review",
    operatorId: 7,
    contact: "no-alert",
    practices: 1,
    notes: 2,
  },
  vuoto: {
    label: "Cliente nuovo, senza contatto, pratiche e note",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "none",
    practices: 0,
    notes: "none",
  },
  "altro-operatore": {
    label: "Cliente di un altro operatore, senza contatto",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 2,
    contact: "none",
    practices: 0,
    notes: 0,
  },
  admin: {
    label: "ADMIN",
    role: "ADMIN",
    blackListStatus: "whitelisted",
    operatorId: 2,
    contact: "alert",
    practices: 3,
    notes: 6,
  },
  "tante-note": {
    label: "Molte note",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 30,
  },
  "senza-nome": {
    label: "Cliente senza nome",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    name: { name: null, surname: null },
    operatorId: 7,
    contact: "no-alert",
    practices: 0,
    notes: 0,
  },
  caricamento: {
    label: "Caricamento",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    fault: "loading",
  },
  "non-trovato": {
    label: "Cliente che non esiste",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    fault: "missing",
  },
  "errore-lettura": {
    label: "Lettura fallita",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    fault: "read-error",
  },
  "senza-operatore": {
    label: "Cliente senza operatore",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: null,
    contact: "none",
    practices: 1,
    notes: 2,
  },
  "salvataggio-fallito": {
    label: "Salvataggio dell'anagrafica fallito",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    fault: "save-error",
  },
  "alert-senza-messaggio": {
    label: "Alert senza messaggio",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    alertMessage: null,
  },
  "crea-contatto-fallito": {
    label: "«Crea contatto» fallito",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "none",
    practices: 0,
    notes: 2,
    fault: "create-contact",
  },
  "contatto-caricato": {
    label: "Contatto in Pratica caricata",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    taskState: "caricato",
  },
  "nota-non-inviata": {
    label: "Nota non inviata",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    fault: "send-note",
  },
  "autori-non-letti": {
    label: "Autori delle note non letti",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    fault: "authors",
  },
  "alert-lungo": {
    label: "Alert con messaggio lungo",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    alertMessage:
      "Richiamare dopo l'invio della busta paga di novembre: la cliente ha chiesto di essere sentita dopo le 17, sul cellulare e non sul fisso, e vuole il preventivo con la rata a 84 mesi a confronto con quella a 120.",
  },
  "senza-alert": {
    label: "Contatto senza alert",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "no-alert",
    practices: 3,
    notes: 6,
  },
  "alert-scaduto": {
    label: "Alert scaduto ieri alle 09:00",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    alertDeadline: "past",
  },
  "nome-lungo": {
    label: "Nome e cognome molto lunghi",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    name: {
      name: "Maria Antonietta Benedetta",
      surname: "Di Castelnuovo Bevilacqua Santangelo",
    },
  },
  "senza-pratiche": {
    label: "Nessuna pratica",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 0,
    notes: 6,
  },
  "tante-pratiche": {
    label: "Molte pratiche",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 12,
    notes: 6,
  },
  "chat-vuota": {
    label: "Chat senza note",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 0,
  },
  "senza-chat": {
    label: "Cliente senza chat",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: "none",
  },
  "uscita-con-modifiche": {
    label: "Uscita con modifiche non salvate",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
  },
  "esc-in-campo": {
    label: "Esc in un campo",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
  },
  "rifiuto-assegnazione": {
    label: "«Assegna a te» rifiutato (cliente senza operatore)",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: null,
    contact: "none",
    practices: 0,
    notes: 0,
    fault: "assign-forbidden",
  },
  "nota-non-eliminata": {
    label: "Nota non eliminata",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    fault: "delete-note",
  },
  "chat-non-avviata": {
    label: "Chat non avviata",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "none",
    practices: 0,
    notes: "none",
    fault: "chat-start",
  },
  "sessione-scaduta": {
    label: "Sessione scaduta al salvataggio",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    fault: "session-expired",
  },
  offline: {
    label: "Senza rete",
    role: "OPERATORE",
    blackListStatus: "whitelisted",
    operatorId: 7,
    contact: "alert",
    practices: 3,
    notes: 6,
    fault: "offline",
  },
} satisfies Record<string, StateConfig>

export type StateId = keyof typeof STATES

export const isStateId = (value: string | null): value is StateId =>
  value !== null && value in STATES

const NOTE_TEXTS = [
  "Interessata a un prestito per la ristrutturazione. Chiede di essere richiamata dopo le 17.",
  "Non risponde. Lasciato messaggio in segreteria.",
  "Priorità alzata: offerta in scadenza a fine mese.",
  "Inviati i documenti per il preventivo, attende la busta paga di novembre.",
  "Ha richiamato lei: vuole sapere se può estinguere il finanziamento in corso.",
  "Fissato appuntamento in sede per giovedì alle 10.",
]

const PRODUCTS = ["01", "14", "05", "02"]
const PRACTICE_STATES = [
  "Liquidata",
  "Chiusa",
  "Rifiutata",
  "Rinunciata",
] as const
const ROLES = ["Intestatario", "Coobbligato", "Garante"] as const

/** What `fakeCustomers` and `fakeMe` start from, for a state */
export function stateData(id: StateId) {
  const config: StateConfig = STATES[id]
  const operators = [
    operatorWithRole(7, "Laura", "Conti"),
    operatorWithRole(2, "Paolo", "Riva"),
    operatorWithRole(3, "Sara", "Galli"),
  ]
  const hasChat = config.notes !== "none"
  const customer: Customer = customerOf({
    id: CUSTOMER_ID,
    name: config.name ? config.name.name : "Giulia",
    surname: config.name ? config.name.surname : "Ferri",
    fullName: config.name
      ? [config.name.name, config.name.surname].filter(Boolean).join(" ")
      : "Giulia Ferri",
    fiscalCode: "FRRGLI80A41L219X",
    email: "giulia.ferri@example.com",
    phoneNumber: "3471234567",
    address: "Via Roma 1",
    cap: "10121",
    comune: "Torino",
    provincia: "TO",
    sede: "Torino 3",
    reddito: "1850",
    occupazione: "Impiegata",
    ambitoLavorativo: "Privato",
    birthdayDate: new Date("1980-01-01T00:00:00Z"),
    blackListStatus: config.blackListStatus,
    operatorId: config.operatorId,
    chatId: hasChat ? 1 : null,
    source: "wave",
  })

  const now = Date.now()
  const day = 24 * 60 * 60 * 1000
  const alertId = 50
  const deadline =
    config.alertDeadline === "past"
      ? new Date(now - day)
      : new Date(now + 3 * day)
  if (config.alertDeadline === "past") deadline.setHours(9, 0, 0, 0)
  else deadline.setUTCHours(9, 0, 0, 0)
  const message =
    config.alertMessage !== undefined
      ? config.alertMessage
      : "Richiamare dopo l'invio della busta paga"
  const task =
    config.contact === "none"
      ? undefined
      : taskOf({
          id: 1000,
          customerId: CUSTOMER_ID,
          operatorId: config.operatorId,
          state: config.taskState ?? "richiamare",
          priority: 3,
          alertId: config.contact === "alert" ? alertId : null,
        })
  const operator =
    operators.find(({ id: operatorId }) => operatorId === config.operatorId) ??
    null
  const customerAlerts: CustomerAlert[] =
    config.contact === "alert"
      ? [
          {
            id: alertId,
            deadline,
            message,
            isResolved: false,
            updatedAt: new Date(now - day),
            resolvedByName: null,
            resolvedBySurname: null,
          },
        ]
      : []
  const contacts = task
    ? {
        [String(task.id)]: {
          ...contactDetailOf(
            task,
            customer,
            operator && {
              id: operator.id,
              name: operator.name,
              surname: operator.surname,
            }
          ),
          alert:
            config.contact === "alert"
              ? { id: alertId, deadline, message }
              : null,
        },
      }
    : {}

  const practices = Array.from({ length: config.practices }, (_, index) => ({
    id: index + 1,
    praticaId: String(13120 - index * 663).padStart(7, "0"),
    productId: PRODUCTS[index % PRODUCTS.length]!,
    state: PRACTICE_STATES[index % PRACTICE_STATES.length]!,
    dataLiquidazione: new Date(now - (index + 1) * 40 * day),
    customerRole: ROLES[index % ROLES.length]!,
  }))

  const noteCount = config.notes === "none" ? 0 : config.notes
  const notes: ChatMessage[] = Array.from(
    { length: noteCount },
    (_, index) => ({
      id: index + 1,
      operatorId: index % 3 === 2 ? 2 : 7,
      sendDate: new Date(now - (noteCount - index) * 7 * 60 * 60 * 1000),
      content: NOTE_TEXTS[index % NOTE_TEXTS.length]!,
    })
  )

  return {
    fault: config.fault,
    me: { operator: me, role: config.role },
    customers: {
      rows: [],
      operators,
      customers: [customer],
      tasks: task ? [task] : [],
      customerAlerts: { [CUSTOMER_ID]: customerAlerts },
      contacts,
      practices: { [CUSTOMER_ID]: practices },
      chats: (hasChat ? { 1: notes } : {}) as Record<number, ChatMessage[]>,
    },
  }
}
