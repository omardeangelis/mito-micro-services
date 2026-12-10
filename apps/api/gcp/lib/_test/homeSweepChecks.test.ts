import { describe, expect, it } from "vitest"
import { type TeamDay, type TeamDetail } from "@mito/contract/home"
import {
  DEFAULT_DAYS,
  type SweepReport,
  formatReport,
  groupFindings,
  latestWavesIssues,
  myCallbacksIssues,
  myDayIssues,
  personIssues,
  readSummary,
  slowestReads,
  sweepArgs,
  sweepFailed,
  sweepInstants,
  teamIssues,
  valueIssues,
} from "../homeSweepChecks"

// The pure parts of the crash sweep of the homes (home-sweep.ts)

const LOCAL = "postgres://postgres:local@127.0.0.1:54329/mito_local"

describe("sweepArgs", () => {
  it("senza argomenti legge il database locale per 14 giorni", () => {
    expect(sweepArgs([], LOCAL)).toEqual({
      dsn: LOCAL,
      days: DEFAULT_DAYS,
      timeoutMs: 30_000,
      slowest: 15,
    })
  })

  it("prende il DSN e le opzioni in qualunque ordine", () => {
    expect(
      sweepArgs(
        [
          "--days",
          "30",
          "postgres://mito_app@127.0.0.1:54330/mito",
          "--timeout-ms",
          "5000",
          "--slowest",
          "5",
        ],
        LOCAL
      )
    ).toEqual({
      dsn: "postgres://mito_app@127.0.0.1:54330/mito",
      days: 30,
      timeoutMs: 5000,
      slowest: 5,
    })
  })

  it.each([
    [["--days"], "--days vuole un intero positivo"],
    [["--days", "0"], "--days vuole un intero positivo"],
    [["--days", "-3"], "--days vuole un intero positivo"],
    [["--days", "2.5"], "--days vuole un intero positivo"],
    [["--write"], "opzione sconosciuta: --write"],
    [["a", "b"], "un solo DSN: b è di troppo"],
  ])("rifiuta %j", (argv, reason) => {
    expect(sweepArgs(argv, LOCAL)).toBe(reason)
  })
})

describe("sweepInstants", () => {
  it("dà i giorni passati alle 19 di Roma e oggi all'istante, dal più vecchio", () => {
    const now = new Date("2026-12-10T09:30:00.000Z")
    expect(sweepInstants(now, 3)).toEqual([
      { day: "2026-12-08", at: new Date("2026-12-08T18:00:00.000Z") },
      { day: "2026-12-09", at: new Date("2026-12-09T18:00:00.000Z") },
      { day: "2026-12-10", at: now },
    ])
  })

  it("al cambio d'ora le 19 restano le 19 di Roma", () => {
    // 29 March 2026, from UTC+1 to UTC+2; 25 October, back to UTC+1
    expect(sweepInstants(new Date("2026-03-30T08:00:00.000Z"), 2)[0]).toEqual({
      day: "2026-03-29",
      at: new Date("2026-03-29T17:00:00.000Z"),
    })
    expect(sweepInstants(new Date("2026-10-26T08:00:00.000Z"), 2)[0]).toEqual({
      day: "2026-10-25",
      at: new Date("2026-10-25T18:00:00.000Z"),
    })
  })

  it("con un giorno legge solo adesso; subito dopo la mezzanotte di Roma è già il giorno nuovo", () => {
    const now = new Date("2026-12-09T23:00:30.000Z")
    expect(sweepInstants(now, 1)).toEqual([{ day: "2026-12-10", at: now }])
  })
})

describe("valueIssues", () => {
  it("non trova niente in una risposta normale", () => {
    expect(
      valueIssues({
        today: "2026-12-10",
        rows: [{ calls: 0, at: new Date("2026-12-10T09:00:00.000Z") }],
        name: "--",
        message: null,
        open: true,
      })
    ).toEqual([])
  })

  it("trova NaN, infiniti, negativi, date non valide e giorni assurdi, con il percorso", () => {
    expect(
      valueIssues({
        calls: Number.NaN,
        rate: Number.POSITIVE_INFINITY,
        members: [{ toCall: -1, lastCallAt: new Date(Number.NaN) }],
        rows: [
          {
            dueDay: "24-11-05",
            deadline: new Date("0024-11-05T09:00:00.000Z"),
          },
        ],
        deadline: "2999-12-31",
      })
    ).toEqual([
      "calls è NaN",
      "rate è Infinity",
      "members[0].toCall è negativo (-1)",
      "members[0].lastCallAt è una data non valida",
      "rows[0].dueDay non è un giorno YYYY-MM-DD («24-11-05»)",
      "rows[0].deadline è fuori dagli anni 2000–2100 (0024-11-05T09:00:00.000Z)",
      "deadline è fuori dagli anni 2000–2100 (2999-12-31)",
    ])
  })

  it("legge come giorni solo le chiavi dei giorni", () => {
    expect(valueIssues({ name: "24-11-05", message: "ieri" })).toEqual([])
  })
})

const member = (
  values: Partial<TeamDetail["members"][number]> = {}
): TeamDetail["members"][number] => ({
  operatorId: 7,
  userId: "u7",
  name: "Ada",
  role: "OPERATORE",
  calls: 0,
  answered: 0,
  appointments: 0,
  lastCallAt: null,
  inactiveDays: null,
  toCall: 0,
  neverCalled: 0,
  overdue: { total: 0, oldestDays: null, rows: [] },
  todayCalls: [],
  ...values,
})

const NOW = new Date("2026-12-10T09:00:00.000Z")

const call = (id: number) => ({
  id,
  at: NOW,
  taskId: null,
  name: null,
  outcome: "non risponde" as const,
  message: null,
})

describe("teamIssues", () => {
  const day = (values: Partial<TeamDay> = {}): TeamDay => ({
    calls: 0,
    answered: 0,
    appointments: 0,
    called: 0,
    members: 1,
    ...values,
  })

  it("non trova niente in un team coerente, senza chiamate", () => {
    expect(
      teamIssues(day(), { now: NOW, today: "2026-12-10", members: [member()] })
    ).toEqual([])
  })

  it("trova il team che non è la somma delle persone e le persone incoerenti", () => {
    const detail: TeamDetail = {
      now: NOW,
      today: "2026-12-10",
      members: [
        member({
          calls: 1,
          answered: 2,
          appointments: 3,
          todayCalls: [call(1), call(2)],
          toCall: 1,
          neverCalled: 2,
          overdue: { total: 7, oldestDays: null, rows: [] },
          inactiveDays: 3,
          lastCallAt: new Date(NOW.getTime() + 1),
        }),
      ],
    }
    expect(teamIssues(day({ calls: 2, called: 2 }), detail)).toEqual([
      "Chiamate oggi: 2 hanno chiamato su 1 persone",
      "Chiamate oggi dice calls 2, Dettaglio giornaliero somma 1",
      "Chiamate oggi dice answered 0, Dettaglio giornaliero somma 2",
      "Chiamate oggi dice appointments 0, Dettaglio giornaliero somma 3",
      "persona 7: risposte (2) più delle chiamate (1)",
      "persona 7: appuntamenti (3) più delle risposte (2)",
      "persona 7: tasso di risposta 2, fuori da 0–100%",
      "persona 7: tasso di appuntamento 1.5, fuori da 0–100%",
      "persona 7: 1 chiamate, 2 righe in «Chiamate di oggi»",
      "persona 7: 2 mai chiamati su 1 da chiamare",
      "persona 7: 0 righe di arretrati su 7",
      "persona 7: 7 arretrati, il più vecchio da null",
      "persona 7: inattivo da 3 giorni",
      "persona 7: ultima chiamata dopo l'istante della lettura",
    ])
  })
})

describe("le altre letture", () => {
  it("Il mio oggi deve contare le righe di Fatti oggi", () => {
    expect(myDayIssues({ calls: 2, answered: 0, appointments: 0 }, [])).toEqual(
      ["Il mio oggi conta 2 chiamate, Fatti oggi ne elenca 0"]
    )
  })

  it("la vista dell'admin e quella della persona devono dare gli stessi numeri", () => {
    expect(
      personIssues(member({ calls: 3, answered: 1 }), {
        calls: 3,
        answered: 2,
        appointments: 0,
      })
    ).toEqual([
      "persona 7: answered 1 nel Dettaglio giornaliero, 2 nel suo Il mio oggi",
    ])
  })

  it("un richiamo non scade dopo oggi né ha un ritardo negativo", () => {
    expect(
      myCallbacksIssues(
        [
          {
            alertId: 1,
            taskId: 1,
            customerId: "c",
            name: null,
            surname: null,
            phoneNumber: null,
            message: null,
            deadline: NOW,
            dueDay: "2026-12-11",
            daysLate: -1,
            state: null,
            triedAt: null,
          },
        ],
        "2026-12-10"
      )
    ).toEqual([
      "richiamo 0 (alert 1): scade il 2026-12-11, dopo oggi (2026-12-10)",
      "richiamo 0 (alert 1): daysLate -1",
    ])
  })

  it("le parti di una Wave sommano i suoi clienti", () => {
    expect(
      latestWavesIssues({
        today: "2026-12-10",
        unassignedDistinct: 5,
        neverCalledDistinct: 0,
        rows: [
          {
            runId: 3,
            name: "NOV",
            importedAt: NOW,
            deadline: null,
            status: "unconfirmed",
            customers: 10,
            parts: {
              unassigned: 2,
              neverCalled: 1,
              calledNoOutcome: 1,
              worked: 1,
              noContact: 1,
            },
            people: [],
          },
        ],
      })
    ).toEqual([
      "Wave 3: le parti sommano 6, i clienti sono 10",
      "Ultimi import: 5 clienti distinti senza operatore, 2 nelle righe",
    ])
  })
})

describe("il resoconto", () => {
  const timings = [
    { read: "getMyDay", input: "persona 1", ms: 5, bytes: 40 },
    {
      read: "getTeamDetail",
      input: "2026-12-10 10:00",
      ms: 900,
      bytes: 52_000,
    },
    { read: "getMyDay", input: "persona 2", ms: 12, bytes: 44 },
    { read: "getMyDay", input: "persona 3", ms: 8, bytes: 41 },
  ]

  it("mette prima le letture più lente", () => {
    expect(slowestReads(timings, 2).map(({ ms }) => ms)).toEqual([900, 12])
  })

  it("riassume ogni lettura, la più lenta per prima", () => {
    expect(readSummary(timings)).toEqual([
      {
        read: "getTeamDetail",
        count: 1,
        median: 900,
        p95: 900,
        max: 900,
        maxBytes: 52_000,
      },
      { read: "getMyDay", count: 3, median: 8, p95: 12, max: 12, maxBytes: 44 },
    ])
  })

  it("raccoglie lo stesso rilievo su più input una volta sola", () => {
    expect(
      groupFindings([
        {
          read: "getMyCallbacks",
          input: "persona 1, 2026-12-08",
          message: "x",
        },
        {
          read: "getMyCallbacks",
          input: "persona 1, 2026-12-09",
          message: "x",
        },
        {
          read: "getMyCallbacks",
          input: "persona 2, 2026-12-09",
          message: "y",
        },
      ])
    ).toEqual([
      {
        read: "getMyCallbacks",
        input: "persona 1, 2026-12-08",
        message: "x",
        times: 2,
      },
      {
        read: "getMyCallbacks",
        input: "persona 2, 2026-12-09",
        message: "y",
        times: 1,
      },
    ])
  })

  const report = (values: Partial<SweepReport> = {}): SweepReport => ({
    target: "127.0.0.1:54330/mito (mito_app)",
    instants: [
      { day: "2026-12-09", at: new Date("2026-12-09T18:00:00.000Z") },
      { day: "2026-12-10", at: NOW },
    ],
    people: 2,
    waves: 1,
    data: [
      { label: "contatti attivi senza cliente", count: 0 },
      { label: "Wave completate senza scadenza", count: 3 },
    ],
    timings,
    errors: [],
    issues: [],
    slowest: 2,
    ...values,
  })

  it("senza errori né valori impossibili dice OK", () => {
    const text = formatReport(report())
    expect(sweepFailed(report())).toBe(false)
    expect(text).toContain(
      "2 giorni (2026-12-09 → 2026-12-10), 2 persone del team, 1 Wave completate, 4 letture"
    )
    expect(text).toContain("  - 3 Wave completate senza scadenza")
    expect(text).not.toContain("contatti attivi senza cliente")
    expect(text).toContain(
      "    900 ms    50.8 kB  getTeamDetail  2026-12-10 10:00"
    )
    expect(text.split("\n").at(-1)).toBe(
      "ESITO: OK, nessun errore e nessun valore impossibile"
    )
  })

  it("con un errore lo dice con il suo input, e fallisce", () => {
    const failing = report({
      errors: [
        {
          read: "getTeamDetail",
          input: "2026-12-10 10:00",
          message:
            "DbError 57014: canceling statement due to statement timeout",
        },
      ],
    })
    const text = formatReport(failing)
    expect(sweepFailed(failing)).toBe(true)
    expect(text).toContain(
      "  - getTeamDetail (2026-12-10 10:00): DbError 57014: canceling statement due to statement timeout"
    )
    expect(text.split("\n").at(-1)).toBe(
      "ESITO: PROBLEMI, 1 errori e 0 valori impossibili"
    )
  })
})
