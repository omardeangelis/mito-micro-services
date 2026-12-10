import { type Cells, classifyRows } from "@mito/domain/import/classify"
import {
  type CustomerField,
  type PracticeField,
  customerFields,
  practiceFields,
} from "@mito/domain/import/fields"
import { type ImportFormat } from "@mito/domain/import/formats"
import {
  type CrmState,
  type ImportPlan,
  planRows,
} from "@mito/domain/import/plan"
import { cleanObject } from "@mito/domain/utils/object"

// The check of an import on staging (`pnpm import:check`, spec
// import-pratiche, dati reali): the file read again as the import read it,
// planned on the CRM as it was before the import, and every write of the plan
// looked for in the database. Pure: `importCheckDb.ts` reads the database,
// `runImportCheck.ts` reads the file and prints. It names rows, practice IDs
// and customer ids, never a name or a fiscal code

/** The row of the import in `import_run`. */
export type CheckedRun = {
  id: number
  status: "running" | "completed" | "failed" | "interrupted"
  format: ImportFormat
  fileName: string
  startedAt: Date
  claimedAt: Date | null
  finishedAt: Date | null
  failureReason: string | null
  rowsTotal: number
  rowsDiscarded: number
  customersCreated: number | null
  customersUpdated: number | null
  practicesCreated: number | null
  practicesUpdated: number | null
  linksCreated: number | null
}

export type DbCustomer = {
  id: string
  tempID: string
  fiscalCode: string | null
  vatCode: string | null
  operatorId: number | null
  createdAt: Date
  lastImportUpdate: Date
} & Record<CustomerField, unknown>

export type DbPractice = {
  praticaId: string
  createdAt: Date
  rateTotali: number
} & Record<PracticeField, unknown>

export type DbLink = {
  customerId: string
  praticaId: string
  role: string | null
  /** The operator of the linked customer */
  operatorId: number | null
}

/** What the database holds now for the file's codes. */
export type DbState = {
  /** The customers the import's lookup reads for the file, by `id` */
  customers: DbCustomer[]
  /** The file's practices that exist */
  practices: DbPractice[]
  /** Every link of those practices */
  links: DbLink[]
  /** Practices of the CRM whose ID is one of the file's but for blanks or leading zeros */
  lookalikes: { praticaId: string; fileId: string }[]
}

export type Finding = { level: "error" | "warning"; message: string }

export type CheckReport = {
  summary: string[]
  findings: Finding[]
}

export type CheckInput = {
  run: CheckedRun
  /** The rows of the file that aren't blank, as `readImport` gives them */
  rows: readonly { row: number; cells: Cells }[]
  db: DbState
}

/** How many examples a finding lists at most. */
const EXAMPLES = 10

const examples = (items: readonly (string | number)[]) =>
  items.length > EXAMPLES
    ? `${items.slice(0, EXAMPLES).join(", ")} e altri ${items.length - EXAMPLES}`
    : items.join(", ")

/** The amounts, compared as numbers: the database gives "2200.00". */
const decimalFields = new Set<string>([
  "importoFinanziato",
  "importoErogato",
  "importoRata",
  "debitoResiduo",
  "importoRichiesto",
  "tassoPratica",
  "reddito",
])

/**
 * The fields of a practice that move after the import without anyone
 * touching it: the nightly recalculation of the rates. A difference is a
 * warning.
 */
const recomputedFields = new Set<string>([
  "ratePagate",
  "debitoResiduo",
  "state",
])

const normalize = (field: string, value: unknown) => {
  if (value === null || value === undefined || value === "") return null
  if (value instanceof Date) return value.getTime()
  if (decimalFields.has(field)) {
    const number = Number(value)
    return Number.isFinite(number) ? number : String(value)
  }
  if (typeof value === "string") return value.trim()
  return value
}

/** The fields of `expected` whose value the database doesn't have. */
function differences(
  expected: Record<string, unknown>,
  actual: Record<string, unknown>,
  fields: readonly string[]
) {
  return fields.filter(
    (field) =>
      normalize(field, expected[field]) !== normalize(field, actual[field])
  )
}

/** The clocks of the server and of the database may differ by this much. */
const CLOCK_SKEW_MS = 5_000

/**
 * When the import's transaction started, by the database's clock: the
 * `created_at` of every customer and practice it created, the same for all of
 * them (CURRENT_TIMESTAMP). The one most rows of the file share between the
 * start and the end of the import; none if it created nothing.
 */
function transactionTime(run: CheckedRun, db: DbState) {
  if (!run.finishedAt) return undefined
  if ((run.customersCreated ?? 0) + (run.practicesCreated ?? 0) === 0) {
    return undefined
  }
  const from = run.startedAt.getTime() - CLOCK_SKEW_MS
  const to = run.finishedAt.getTime() + CLOCK_SKEW_MS
  const counts = new Map<number, number>()
  for (const { createdAt } of [...db.customers, ...db.practices]) {
    const time = createdAt.getTime()
    if (time >= from && time <= to)
      counts.set(time, (counts.get(time) ?? 0) + 1)
  }
  let found: number | undefined
  for (const [time, count] of counts) {
    if (found === undefined || count > counts.get(found)!) found = time
  }
  return found
}

/** Whether a row was created by the import (`transactionTime`). */
type CreatedByRun = (date: Date) => boolean

const createdBy = (run: CheckedRun, db: DbState): CreatedByRun => {
  const time = transactionTime(run, db)
  return (date) => time !== undefined && date.getTime() === time
}

/** By `id`, in the order of its characters, as the import's lookup sorts. */
const byId = (a: { id: string }, b: { id: string }) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0

/**
 * The CRM as the import found it: without the customers and practices it
 * created, and their links. A link it made between a customer and a practice
 * that both existed can't be told apart.
 */
export function stateBefore(db: DbState, created: CreatedByRun): CrmState {
  const customersCreated = new Set(
    db.customers.filter((c) => created(c.createdAt)).map((c) => c.id)
  )
  const practicesCreated = new Set(
    db.practices.filter((p) => created(p.createdAt)).map((p) => p.praticaId)
  )
  return {
    customers: db.customers
      .filter(({ id }) => !customersCreated.has(id))
      .map(({ id, fiscalCode, vatCode, tempID }) => ({
        id,
        fiscalCode,
        vatCode,
        tempID,
      }))
      .sort(byId),
    praticaIds: db.practices
      .map(({ praticaId }) => praticaId)
      .filter((id) => !practicesCreated.has(id)),
    links: db.links
      .filter(
        (link) =>
          !customersCreated.has(link.customerId) &&
          !practicesCreated.has(link.praticaId)
      )
      .map(({ customerId, praticaId }) => ({ customerId, praticaId })),
  }
}

/** The values a set of updates writes on each customer, the later on top. */
function customerWrites(plan: ImportPlan) {
  const writes = new Map<string, Record<string, unknown>>()
  for (const { customer, ids } of plan.customerUpdates) {
    const values = cleanObject(
      Object.fromEntries(customerFields.map((f) => [f, customer[f]]))
    )
    for (const id of ids) writes.set(id, { ...writes.get(id), ...values })
  }
  return writes
}

function countFindings(run: CheckedRun, plan: ImportPlan): Finding[] {
  const findings: Finding[] = []
  const pairs: [string, number | null, number][] = [
    ["righe del file", run.rowsTotal, plan.counts.rows],
    ["righe scartate", run.rowsDiscarded, plan.counts.discarded],
    ["clienti nuovi", run.customersCreated, plan.counts.customersNew],
    ["clienti aggiornati", run.customersUpdated, plan.counts.customersToUpdate],
    ["pratiche nuove", run.practicesCreated, plan.counts.practicesNew],
    [
      "pratiche aggiornate",
      run.practicesUpdated,
      plan.counts.practicesToUpdate,
    ],
  ]
  for (const [what, stored, file] of pairs) {
    if (stored !== file) {
      findings.push({
        level: "error",
        message: `${what}: lo storico dice ${stored ?? "nulla"}, il file ricontrollato ${file}`,
      })
    }
  }
  const links = run.linksCreated ?? 0
  if (links < plan.counts.linksNew) {
    findings.push({
      level: "error",
      message: `legami nuovi: lo storico dice ${links}, il file ricontrollato ${plan.counts.linksNew}`,
    })
  } else if (links > plan.counts.linksNew) {
    findings.push({
      level: "warning",
      message: `legami nuovi: lo storico dice ${links}, il file ricontrollato almeno ${plan.counts.linksNew} (un legame fra un cliente e una pratica che esistevano già non si distingue dopo l'import)`,
    })
  }
  return findings
}

function customerFindings(
  run: CheckedRun,
  plan: ImportPlan,
  db: DbState,
  created: CreatedByRun
): Finding[] {
  const findings: Finding[] = []
  const byCode = new Map(db.customers.map((c) => [c.tempID, c]))
  const byIdMap = new Map(db.customers.map((c) => [c.id, c]))

  const missing: number[] = []
  const wrong: string[] = []
  plan.customersNew.forEach((customer, index) => {
    const row = plan.newRows.customers[index]!
    const found = byCode.get(customer.tempID)
    if (!found || !created(found.createdAt)) {
      missing.push(row)
      return
    }
    const fields = differences(customer, found, customerFields)
    if (found.operatorId !== null) fields.push("operatore")
    if (fields.length > 0) wrong.push(`riga ${row} (${fields.join(", ")})`)
  })
  if (missing.length > 0) {
    findings.push({
      level: "error",
      message: `${missing.length} clienti nuovi non creati dall'import, righe ${examples(missing)}`,
    })
  }
  if (wrong.length > 0) {
    findings.push({
      level: "error",
      message: `${wrong.length} clienti nuovi con valori diversi dal file: ${examples(wrong)}`,
    })
  }

  const notUpdated: string[] = []
  const later: string[] = []
  const differ: string[] = []
  const now = run.claimedAt?.getTime()
  for (const [id, values] of customerWrites(plan)) {
    const found = byIdMap.get(id)
    if (!found) {
      notUpdated.push(id)
      continue
    }
    if (found.lastImportUpdate.getTime() !== now) {
      if (found.lastImportUpdate.getTime() > (now ?? 0)) later.push(id)
      else notUpdated.push(id)
      continue
    }
    const fields = differences(values, found, Object.keys(values))
    if (fields.length > 0) differ.push(`${id} (${fields.join(", ")})`)
  }
  if (notUpdated.length > 0) {
    findings.push({
      level: "error",
      message: `${notUpdated.length} clienti che il file aggiorna non hanno l'ora di questo import: ${examples(notUpdated)}`,
    })
  }
  if (later.length > 0) {
    findings.push({
      level: "warning",
      message: `${later.length} clienti aggiornati da un import successivo, non controllati: ${examples(later)}`,
    })
  }
  if (differ.length > 0) {
    findings.push({
      level: "error",
      message: `${differ.length} clienti aggiornati con valori diversi dal file (o cambiati dopo l'import): ${examples(differ)}`,
    })
  }
  return findings
}

function practiceFindings(
  plan: ImportPlan,
  db: DbState,
  created: CreatedByRun
): Finding[] {
  const findings: Finding[] = []
  const byId = new Map(db.practices.map((p) => [p.praticaId, p]))
  const fieldsOf = (fields: string[]) => ({
    stored: fields.filter((f) => !recomputedFields.has(f)),
    recomputed: fields.filter((f) => recomputedFields.has(f)),
  })

  const missing: number[] = []
  const wrong: string[] = []
  const moved: string[] = []
  plan.practicesNew.forEach((practice, index) => {
    const row = plan.newRows.practices[index]!
    const found = byId.get(practice.praticaId)
    if (!found || !created(found.createdAt)) {
      missing.push(row)
      return
    }
    const { stored, recomputed } = fieldsOf(
      differences(practice, found, [...practiceFields, "rateTotali"])
    )
    if (stored.length > 0) {
      wrong.push(`${practice.praticaId} (${stored.join(", ")})`)
    }
    if (recomputed.length > 0) {
      moved.push(`${practice.praticaId} (${recomputed.join(", ")})`)
    }
  })

  const later: string[] = []
  const absent: string[] = []
  for (const practice of plan.practiceUpdates) {
    const found = byId.get(practice.praticaId)
    if (!found) {
      absent.push(practice.praticaId)
      continue
    }
    const values = cleanObject(
      Object.fromEntries(practiceFields.map((f) => [f, practice[f]]))
    )
    if (normalize("fileName", found.fileName) !== practice.fileName) {
      later.push(practice.praticaId)
      continue
    }
    const { stored, recomputed } = fieldsOf(
      differences(values, found, Object.keys(values))
    )
    if (stored.length > 0) {
      wrong.push(`${practice.praticaId} (${stored.join(", ")})`)
    }
    if (recomputed.length > 0) {
      moved.push(`${practice.praticaId} (${recomputed.join(", ")})`)
    }
  }

  if (missing.length > 0) {
    findings.push({
      level: "error",
      message: `${missing.length} pratiche nuove non create dall'import, righe ${examples(missing)}`,
    })
  }
  if (absent.length > 0) {
    findings.push({
      level: "error",
      message: `${absent.length} pratiche da aggiornare non ci sono più: ${examples(absent)}`,
    })
  }
  if (wrong.length > 0) {
    findings.push({
      level: "error",
      message: `${wrong.length} pratiche con valori diversi dal file (o cambiati dopo l'import): ${examples(wrong)}`,
    })
  }
  if (moved.length > 0) {
    findings.push({
      level: "warning",
      message: `${moved.length} pratiche con rate, debito o stato diversi dal calcolo del giorno dell'import (il ricalcolo notturno li cambia): ${examples(moved)}`,
    })
  }
  if (later.length > 0) {
    findings.push({
      level: "warning",
      message: `${later.length} pratiche con il nome di un altro file (aggiornate dopo da un altro import), non controllate: ${examples(later)}`,
    })
  }
  return findings
}

function linkFindings(plan: ImportPlan, db: DbState): Finding[] {
  const byCode = new Map(db.customers.map((c) => [c.tempID, c.id]))
  const links = new Map(
    db.links.map((link) => [`${link.customerId}|${link.praticaId}`, link])
  )
  const missing: string[] = []
  const role: string[] = []
  for (const link of plan.linksNew) {
    const customerId =
      "id" in link.customer
        ? link.customer.id
        : byCode.get(plan.customersNew[link.customer.newCustomer]!.tempID)
    const found = customerId
      ? links.get(`${customerId}|${link.praticaId}`)
      : undefined
    if (!found) missing.push(link.praticaId)
    else if (found.role !== link.role) role.push(link.praticaId)
  }
  const findings: Finding[] = []
  if (missing.length > 0) {
    findings.push({
      level: "error",
      message: `${missing.length} legami cliente-pratica del file mancanti, pratiche ${examples(missing)}`,
    })
  }
  if (role.length > 0) {
    findings.push({
      level: "error",
      message: `${role.length} legami con un ruolo diverso dal file, pratiche ${examples(role)}`,
    })
  }
  return findings
}

/**
 * What the CRM holds that the client's data can make wrong without breaking
 * the import: practices with more holders or with customers of more operators,
 * customers that share a fiscal code, practice IDs that differ by a zero.
 */
function dataFindings(db: DbState, praticaIds: ReadonlySet<string>): Finding[] {
  const findings: Finding[] = []
  const byPractice = new Map<string, DbLink[]>()
  for (const link of db.links) {
    if (!praticaIds.has(link.praticaId)) continue
    byPractice.set(link.praticaId, [
      ...(byPractice.get(link.praticaId) ?? []),
      link,
    ])
  }
  const holders: string[] = []
  const operators: string[] = []
  for (const [praticaId, links] of byPractice) {
    if (links.filter((l) => l.role === "Intestatario").length > 1) {
      holders.push(praticaId)
    }
    const assigned = new Set(
      links.map((l) => l.operatorId).filter((id) => id !== null)
    )
    if (assigned.size > 1) operators.push(praticaId)
  }
  if (holders.length > 0) {
    findings.push({
      level: "warning",
      message: `${holders.length} pratiche del file con più di un intestatario: ${examples(holders)}`,
    })
  }
  if (operators.length > 0) {
    findings.push({
      level: "warning",
      message: `${operators.length} pratiche del file con clienti di operatori diversi: ${examples(operators)}`,
    })
  }

  const byFiscalCode = new Map<string, string[]>()
  for (const customer of db.customers) {
    if (!customer.fiscalCode) continue
    const code = customer.fiscalCode.trim().toUpperCase()
    byFiscalCode.set(code, [...(byFiscalCode.get(code) ?? []), customer.id])
  }
  const shared = [...byFiscalCode.values()].filter((ids) => ids.length > 1)
  if (shared.length > 0) {
    findings.push({
      level: "warning",
      message: `${shared.length} codici fiscali del file su più clienti del CRM (clienti ${examples(shared.map((ids) => ids.join("+")))})`,
    })
  }

  if (db.lookalikes.length > 0) {
    findings.push({
      level: "warning",
      message: `${db.lookalikes.length} pratiche del CRM con l'ID di una del file a meno di spazi o zeri iniziali (possibili doppioni): ${examples(db.lookalikes.map(({ praticaId, fileId }) => `"${praticaId}" ~ "${fileId}"`))}`,
    })
  }
  return findings
}

/** The columns of the dates of each layout. */
const dateColumns: Record<ImportFormat, readonly string[]> = {
  standard: ["DATA_LIQUIDAZIONE", "DATA_CARICAMENTO"],
  wave: ["Data Erogazione", "Data Estinzione", "Data di Nascita"],
}

const amountColumns: Record<ImportFormat, readonly string[]> = {
  standard: ["IMPORTO_FINANZIATO", "IMPORTO_NETTO_EROGATO", "IMPORTO_RATA"],
  wave: [
    "Importo Finanziato",
    "Importo Rata",
    "Importo Richiesto",
    "Tasso Pratica",
    "Reddito",
  ],
}

/**
 * The values of the file the import reads one way and a person may have
 * written the other: dates as text in GG/MM/AAAA (the import reads text dates
 * as MM/GG, so "05/03/2024" is 3 May; a date cell of Excel is read right
 * whatever its format), amounts with one separator and three digits after it
 * ("1,234" is 1234 for the import).
 */
export function fileFindings(
  format: ImportFormat,
  rows: readonly { row: number; cells: Cells }[]
): Finding[] {
  const findings: Finding[] = []
  for (const column of dateColumns[format]) {
    const dayFirst: number[] = []
    const ambiguous: number[] = []
    for (const { row, cells } of rows) {
      const value = cells[column]
      if (typeof value !== "string") continue
      const match = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\s*$/.exec(value)
      if (!match) continue
      const [first, second] = [Number(match[1]), Number(match[2])]
      if (first > 12) dayFirst.push(row)
      else if (second <= 12 && first !== second) ambiguous.push(row)
    }
    if (dayFirst.length > 0) {
      findings.push({
        level: ambiguous.length > 0 ? "error" : "warning",
        message: `"${column}": ${dayFirst.length} date scritte come testo GG/MM/AAAA (righe ${examples(dayFirst)}). L'import legge le date di testo come MM/GG: ${ambiguous.length} righe con giorno fino a 12 sono state lette con giorno e mese scambiati (righe ${examples(ambiguous)}), le altre scartate`,
      })
    }
  }
  for (const column of amountColumns[format]) {
    const ambiguous: number[] = []
    for (const { row, cells } of rows) {
      const value = cells[column]
      if (typeof value !== "string") continue
      if (/^\s*\d{1,3}[.,]\d{3}\s*$/.test(value)) ambiguous.push(row)
    }
    if (ambiguous.length > 0) {
      findings.push({
        level: "warning",
        message: `"${column}": ${ambiguous.length} importi come "1,234" o "1.234", che possono essere migliaia o decimali (righe ${examples(ambiguous)}): controllali`,
      })
    }
  }
  return findings
}

/** The check of a completed import against its file and the database. */
export function checkImport({ run, rows, db }: CheckInput): CheckReport {
  const summary = [
    `Import ${run.id}: ${run.fileName}, formato ${run.format}, stato ${run.status}`,
  ]
  if (run.status !== "completed") {
    const written = [
      ...db.customers.filter(
        (c) => c.createdAt.getTime() >= run.startedAt.getTime()
      ),
      ...db.practices.filter(
        (p) => p.createdAt.getTime() >= run.startedAt.getTime()
      ),
    ]
    return {
      summary: [...summary, `Motivo: ${run.failureReason ?? "nessuno"}`],
      findings: [
        {
          level: run.status === "running" ? "warning" : "error",
          message: `L'import non è completato (${run.status}): il controllo dei dati non si fa`,
        },
        ...(written.length > 0
          ? [
              {
                level: "error" as const,
                message: `${written.length} clienti o pratiche del file creati dopo l'inizio dell'import, che non ha scritto nulla: controlla chi li ha creati`,
              },
            ]
          : []),
      ],
    }
  }

  const now = run.claimedAt ?? run.startedAt
  const created = createdBy(run, db)
  const classified = classifyRows(run.format, rows, now, run.fileName)
  const plan = planRows(classified, stateBefore(db, created))
  summary.push(
    `File ricontrollato: ${plan.counts.rows} righe, ${plan.counts.importable} importabili, ${plan.counts.customerOnly} solo cliente, ${plan.counts.discarded} scartate`,
    `Storico: ${run.customersCreated ?? 0} clienti nuovi, ${run.customersUpdated ?? 0} aggiornati, ${run.practicesCreated ?? 0} pratiche nuove, ${run.practicesUpdated ?? 0} aggiornate, ${run.linksCreated ?? 0} legami nuovi`
  )
  const praticaIds = new Set([
    ...plan.practicesNew.map((p) => p.praticaId),
    ...plan.practiceUpdates.map((p) => p.praticaId),
  ])
  return {
    summary,
    findings: [
      ...countFindings(run, plan),
      ...customerFindings(run, plan, db, created),
      ...practiceFindings(plan, db, created),
      ...linkFindings(plan, db),
      ...dataFindings(db, praticaIds),
      ...fileFindings(run.format, rows),
    ],
  }
}
