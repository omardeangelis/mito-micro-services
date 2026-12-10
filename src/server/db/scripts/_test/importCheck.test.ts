import { describe, expect, test } from "vitest"
import { type Cells, classifyRows } from "@mito/domain/import/classify"
import { customerFields, practiceFields } from "@mito/domain/import/fields"
import { standardCells } from "@mito/domain/import/_test/cells"
import {
  type CheckedRun,
  type DbState,
  checkImport,
  fileFindings,
} from "../importCheck"

// The pure part of `pnpm import:check`: a completed Standard import, the
// database as it landed, and what the check says when something differs

const STARTED = new Date("2025-01-15T10:59:00.000Z")
const NOW = new Date("2025-01-15T11:00:00.000Z")
const FINISHED = new Date("2025-01-15T11:00:05.000Z")
const DURING = new Date("2025-01-15T11:00:01.000Z")
const BEFORE = new Date("2024-01-01T00:00:00.000Z")
const FILE_NAME = "0125_erogate.xlsx"

const numbered = (rows: Cells[]) =>
  rows.map((cells, index) => ({ row: index + 2, cells: standardCells(cells) }))

const run = (values: Partial<CheckedRun> = {}): CheckedRun => ({
  id: 7,
  status: "completed",
  format: "standard",
  fileName: FILE_NAME,
  startedAt: STARTED,
  claimedAt: NOW,
  finishedAt: FINISHED,
  failureReason: null,
  rowsTotal: 1,
  rowsDiscarded: 0,
  customersCreated: 1,
  customersUpdated: 0,
  practicesCreated: 1,
  practicesUpdated: 0,
  linksCreated: 1,
  ...values,
})

/** The database after the import of the rows, all new: as `applyImport` writes it. */
function landed(rows: Cells[]): DbState {
  const classified = classifyRows("standard", numbered(rows), NOW, FILE_NAME)
  const state: DbState = {
    customers: [],
    practices: [],
    links: [],
    lookalikes: [],
  }
  classified.forEach((row, index) => {
    if (row.kind !== "importable") return
    const id = `c${index}`
    if (!state.customers.some((c) => c.tempID === row.customer.tempID)) {
      state.customers.push({
        ...(Object.fromEntries(
          customerFields.map((f) => [f, row.customer[f] ?? null])
        ) as Record<(typeof customerFields)[number], unknown>),
        id,
        tempID: row.customer.tempID,
        fiscalCode: row.customer.fiscalCode ?? null,
        vatCode: row.customer.vatCode ?? null,
        operatorId: null,
        createdAt: DURING,
        lastImportUpdate: DURING,
      })
    }
    state.practices.push({
      ...(Object.fromEntries(
        practiceFields.map((f) => [f, row.practice[f] ?? null])
      ) as Record<(typeof practiceFields)[number], unknown>),
      productId: row.practice.productId ?? "01",
      praticaId: row.practice.praticaId,
      createdAt: DURING,
      rateTotali: row.practice.rateTotali,
    })
    state.links.push({
      customerId: state.customers.find((c) => c.tempID === row.customer.tempID)!
        .id,
      praticaId: row.practice.praticaId,
      role: row.role,
      operatorId: null,
    })
  })
  return state
}

const errors = (report: ReturnType<typeof checkImport>) =>
  report.findings.filter(({ level }) => level === "error")
const warnings = (report: ReturnType<typeof checkImport>) =>
  report.findings.filter(({ level }) => level === "warning")

describe("un import completato", () => {
  test("quello che il file dice c'è tutto: nessun errore", () => {
    const rows = [{}]

    const report = checkImport({
      run: run(),
      rows: numbered(rows),
      db: landed(rows),
    })

    expect(report.findings).toEqual([])
    expect(report.summary[0]).toContain("Import 7")
  })

  test("una pratica che manca è un errore con la sua riga", () => {
    const rows = [{}]
    const db = { ...landed(rows), practices: [], links: [] }

    const report = checkImport({ run: run(), rows: numbered(rows), db })

    expect(errors(report).map(({ message }) => message)).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          "pratiche nuove non create dall'import, righe 2"
        ),
      ])
    )
  })

  test("un importo diverso dal file è un errore che nomina la pratica e il campo", () => {
    const rows = [{}]
    const db = landed(rows)
    db.practices[0]!.importoFinanziato = "22.00"

    const report = checkImport({ run: run(), rows: numbered(rows), db })

    expect(errors(report)).toHaveLength(1)
    expect(errors(report)[0]?.message).toContain("000123 (importoFinanziato)")
  })

  test("le rate cambiate dal ricalcolo notturno sono un avviso, non un errore", () => {
    const rows = [{}]
    const db = landed(rows)
    db.practices[0]!.ratePagate = 12

    const report = checkImport({ run: run(), rows: numbered(rows), db })

    expect(errors(report)).toEqual([])
    expect(warnings(report)[0]?.message).toContain("000123 (ratePagate)")
  })

  test("i numeri dello storico diversi dal file ricontrollato sono un errore", () => {
    const rows = [{}]

    const report = checkImport({
      run: run({ practicesCreated: 2 }),
      rows: numbered(rows),
      db: landed(rows),
    })

    expect(errors(report)[0]?.message).toBe(
      "pratiche nuove: lo storico dice 2, il file ricontrollato 1"
    )
  })

  test("un cliente nuovo assegnato a un operatore è un errore (AC34)", () => {
    const rows = [{}]
    const db = landed(rows)
    db.customers[0]!.operatorId = 3

    const report = checkImport({ run: run(), rows: numbered(rows), db })

    expect(errors(report)[0]?.message).toContain("riga 2 (operatore)")
  })

  test("un cliente che c'era: aggiornato con l'ora dell'import e i valori del file", () => {
    const rows = [{}]
    const db = landed(rows)
    db.customers[0]!.createdAt = BEFORE
    db.customers[0]!.lastImportUpdate = NOW

    const report = checkImport({
      run: run({ customersCreated: 0, customersUpdated: 1 }),
      rows: numbered(rows),
      db,
    })

    expect(report.findings).toEqual([])
  })

  test("un cliente che c'era senza l'ora dell'import è un errore", () => {
    const rows = [{}]
    const db = landed(rows)
    db.customers[0]!.createdAt = BEFORE
    db.customers[0]!.lastImportUpdate = BEFORE

    const report = checkImport({
      run: run({ customersCreated: 0, customersUpdated: 1 }),
      rows: numbered(rows),
      db,
    })

    expect(errors(report)[0]?.message).toContain(
      "clienti che il file aggiorna non hanno l'ora di questo import"
    )
  })

  test("una pratica con due intestatari e clienti di due operatori dà due avvisi", () => {
    const rows = [{}]
    const db = landed(rows)
    db.links[0]!.operatorId = 1
    db.links.push({
      customerId: "other",
      praticaId: "000123",
      role: "Intestatario",
      operatorId: 2,
    })

    const report = checkImport({ run: run(), rows: numbered(rows), db })

    expect(warnings(report).map(({ message }) => message)).toEqual([
      "1 pratiche del file con più di un intestatario: 000123",
      "1 pratiche del file con clienti di operatori diversi: 000123",
    ])
  })

  test("una pratica del CRM con l'ID del file a meno degli zeri iniziali è un possibile doppione", () => {
    const rows = [{}]
    const db = landed(rows)
    db.lookalikes = [{ praticaId: "123", fileId: "000123" }]

    const report = checkImport({ run: run(), rows: numbered(rows), db })

    expect(warnings(report)[0]?.message).toContain('"123" ~ "000123"')
  })
})

describe("un import non completato", () => {
  test("fallito: il controllo dice il motivo e non controlla i dati", () => {
    const report = checkImport({
      run: run({ status: "failed", failureReason: "Riga 3: …" }),
      rows: numbered([{}]),
      db: { customers: [], practices: [], links: [], lookalikes: [] },
    })

    expect(report.summary).toContain("Motivo: Riga 3: …")
    expect(errors(report)).toHaveLength(1)
  })

  test("fallito ma con clienti o pratiche del file creati dopo il suo inizio: un errore in più", () => {
    const rows = [{}]

    const report = checkImport({
      run: run({ status: "failed" }),
      rows: numbered(rows),
      db: landed(rows),
    })

    expect(errors(report)).toHaveLength(2)
  })
})

describe("valori del file da controllare a mano", () => {
  test("date di testo GG/MM: quelle con il giorno fino a 12 sono lette con giorno e mese scambiati", () => {
    const findings = fileFindings(
      "standard",
      numbered([
        { DATA_LIQUIDAZIONE: "15/01/2024" },
        { DATA_LIQUIDAZIONE: "05/03/2024" },
        { DATA_LIQUIDAZIONE: "1/15/2024" },
      ])
    )

    expect(findings.map(({ level }) => level)).toEqual(["error"])
    expect(findings[0]?.message).toContain(
      "1 righe con giorno fino a 12 sono state lette con giorno e mese scambiati (righe 3)"
    )
  })

  test("le date di Excel, che arrivano come M/G/AAAA, non danno avvisi", () => {
    expect(
      fileFindings(
        "standard",
        numbered([
          { DATA_LIQUIDAZIONE: "1/15/2024" },
          { DATA_LIQUIDAZIONE: "3/5/2024" },
        ])
      )
    ).toEqual([])
  })

  test("un importo '1,234' è un avviso", () => {
    const findings = fileFindings(
      "standard",
      numbered([{ IMPORTO_RATA: "1,234" }])
    )

    expect(findings.map(({ level }) => level)).toEqual(["warning"])
    expect(findings[0]?.message).toContain('"IMPORTO_RATA"')
  })
})
