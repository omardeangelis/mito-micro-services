import { beforeAll, beforeEach } from "vitest"
import { describe, expect, it } from "@effect/vitest"
import { asc, eq } from "drizzle-orm"
import { Effect, Exit, Layer } from "effect"
import { TestClock } from "effect/testing"
import { customers } from "@mito/db/schema/customers"
import { practices } from "@mito/db/schema/pratiche"
import { customerToPratica } from "@mito/db/schema/relations/customerToPratica"
import { type Cells, classifyRows } from "@mito/domain/import/classify"
import { groupRows, lookupKeys } from "@mito/domain/import/group"
import { planRows } from "@mito/domain/import/plan"
import { standardCells } from "@mito/domain/import/_test/cells"
import { Db, transaction } from "../../../effect/db"
import { applyImport } from "../apply"
import { ImportConfig, importSettings } from "../config"
import { lookupExisting } from "../lookup"
import { migrateUpTo, resetDb, testDb } from "@/test/db"
import {
  createCustomer,
  createOperator,
  createPractice,
} from "@/test/factories"

// The import of a Standard file, the practices that aren't of a Wave (the
// "pratiche erogate" of the client's system), on the data the CRM already
// has: what the client's files hold and the datasets of development don't

const NOW = new Date("2025-01-15T11:00:00.000Z")
const FILE_NAME = "0125_erogate.xlsx"
const CF = "RSSMRA80A01H501U"

beforeAll(async () => {
  await migrateUpTo()
})

beforeEach(async () => {
  await resetDb()
})

const numbered = (rows: Cells[]) =>
  rows.map((cells, index) => ({ row: index + 2, cells: standardCells(cells) }))

const withDb = <A, E>(program: Effect.Effect<A, E, Db | ImportConfig>) =>
  program.pipe(
    Effect.provide(
      Layer.merge(Db.layer, Layer.succeed(ImportConfig, importSettings))
    ),
    Effect.exit
  )

const value = <A, E>(exit: Exit.Exit<A, E>) => {
  if (Exit.isFailure(exit)) throw new Error(`failed: ${String(exit.cause)}`)
  return exit.value
}

/** The preview, then the import of the rows it gives, as the page does. */
const importRows = (rows: Cells[]) =>
  Effect.gen(function* () {
    const classified = classifyRows("standard", numbered(rows), NOW, FILE_NAME)
    const crm = value(
      yield* withDb(lookupExisting(lookupKeys(groupRows(classified))))
    )
    const plan = planRows(classified, crm)
    yield* TestClock.setTime(Date.now())
    const counts = value(
      yield* withDb(
        transaction(
          applyImport({
            format: "standard",
            fileName: FILE_NAME,
            rows: numbered(rows),
            expected: plan.expected,
            now: NOW,
            deadline: Date.now() + 60_000,
          })
        )
      )
    )
    return { plan, counts }
  })

const practice = async (praticaId: string) => {
  const [row] = await testDb
    .select()
    .from(practices)
    .where(eq(practices.praticaId, praticaId))
  return row
}

const linksOf = (praticaId: string) =>
  testDb
    .select({
      customerId: customerToPratica.customerId,
      role: customerToPratica.customerRole,
    })
    .from(customerToPratica)
    .where(eq(customerToPratica.praticaId, praticaId))
    .orderBy(asc(customerToPratica.customerId))

describe("import Standard sui dati che il CRM ha già", () => {
  it.effect(
    "una pratica che esiste, con PRODOTTO vuoto nel file, tiene il suo prodotto (AC36)",
    () =>
      Effect.gen(function* () {
        const customer = yield* Effect.promise(() =>
          createCustomer({ tempID: "5001", fiscalCode: CF })
        )
        yield* Effect.promise(() =>
          createPractice({
            customerId: customer.id,
            praticaId: "000123",
            productId: "05",
          })
        )

        const { counts } = yield* importRows([{ PRODOTTO: null }])

        expect(counts.practicesUpdated).toBe(1)
        expect(yield* Effect.promise(() => practice("000123"))).toMatchObject({
          productId: "05",
          importoFinanziato: "2200.00",
        })
      })
  )

  it.effect("una pratica nuova con PRODOTTO vuoto ha il prodotto 01", () =>
    Effect.gen(function* () {
      yield* importRows([{ PRODOTTO: null }])

      expect((yield* Effect.promise(() => practice("000123")))?.productId).toBe(
        "01"
      )
    })
  )

  it.effect(
    "un cliente con il codice fiscale in minuscolo e con spazi nel file è quello del CRM: aggiornato, non creato",
    () =>
      Effect.gen(function* () {
        const existing = yield* Effect.promise(() =>
          createCustomer({ tempID: "5001", fiscalCode: CF })
        )

        const { plan, counts } = yield* importRows([
          { CODICE_FISCALE_CLI: " rssmra80a01h501u " },
        ])

        expect(plan.counts.discarded).toBe(0)
        expect(counts).toMatchObject({
          customersCreated: 0,
          customersUpdated: 1,
          linksCreated: 1,
        })
        expect(
          yield* Effect.promise(() => testDb.select().from(customers))
        ).toHaveLength(1)
        expect(yield* Effect.promise(() => linksOf("000123"))).toEqual([
          { customerId: existing.id, role: "Intestatario" },
        ])
      })
  )

  it.effect(
    "un ID pratica con spazi nel file aggiorna la pratica che esiste, senza crearne una nuova",
    () =>
      Effect.gen(function* () {
        const customer = yield* Effect.promise(() =>
          createCustomer({ tempID: "5001", fiscalCode: CF })
        )
        yield* Effect.promise(() =>
          createPractice({ customerId: customer.id, praticaId: "000123" })
        )

        const { counts } = yield* importRows([{ PRATICA: " 000123 " }])

        expect(counts).toMatchObject({
          practicesCreated: 0,
          practicesUpdated: 1,
          linksCreated: 0,
        })
        expect(
          yield* Effect.promise(() => testDb.select().from(practices))
        ).toHaveLength(1)
      })
  )

  it.effect(
    "una pratica di un cliente di un altro operatore, nel file con un altro cliente: il legame di prima resta, l'operatore non cambia, si aggiunge il nuovo",
    () =>
      Effect.gen(function* () {
        const operator = yield* Effect.promise(() => createOperator())
        const owner = yield* Effect.promise(() =>
          createCustomer({
            tempID: "4000",
            fiscalCode: "VRDLGU75B02F205X",
            operatorId: operator.id,
          })
        )
        yield* Effect.promise(() =>
          createPractice({ customerId: owner.id, praticaId: "000123" })
        )

        const { counts } = yield* importRows([{}])

        expect(counts).toMatchObject({
          customersCreated: 1,
          practicesUpdated: 1,
          linksCreated: 1,
        })
        const [ownerAfter] = yield* Effect.promise(() =>
          testDb.select().from(customers).where(eq(customers.id, owner.id))
        )
        expect(ownerAfter?.operatorId).toBe(operator.id)
        const links = yield* Effect.promise(() => linksOf("000123"))
        expect(links).toHaveLength(2)
        expect(links.every(({ role }) => role === "Intestatario")).toBe(true)
      })
  )

  it.effect(
    "lo stesso file importato due volte: la seconda non crea nulla (AC24)",
    () =>
      Effect.gen(function* () {
        const rows: Cells[] = [
          {},
          { PRATICA: "000124", IMPORTO_FINANZIATO: "3.000,00" },
          {
            PRATICA: "000125",
            CLIENTE: "5002",
            CODICE_FISCALE_CLI: "01234567890",
          },
        ]
        yield* importRows(rows)

        const { counts } = yield* importRows(rows)

        expect(counts).toMatchObject({
          customersCreated: 0,
          practicesCreated: 0,
          linksCreated: 0,
          practicesUpdated: 3,
        })
        expect(
          (yield* Effect.promise(() => practice("000124")))?.importoFinanziato
        ).toBe("3000.00")
      })
  )
})
