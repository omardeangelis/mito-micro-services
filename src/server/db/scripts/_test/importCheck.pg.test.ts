import { gzipSync } from "node:zlib"
import { beforeAll, beforeEach } from "vitest"
import { describe, expect, it } from "@effect/vitest"
import { eq } from "drizzle-orm"
import { Effect, Exit, Layer } from "effect"
import { TestClock } from "effect/testing"
import { practices } from "@mito/db/schema/pratiche"
import { toFileBody } from "@mito/domain/import/payload"
import { planRows } from "@mito/domain/import/plan"
import { readImport } from "@mito/client/import/session"
import {
  type Row,
  standardFile,
  standardRow,
} from "@mito/client/import/_test/workbooks"
import { Db } from "@mito/server/effect/db"
import {
  ImportConfig,
  importSettings,
} from "@mito/server/services/import/config"
import { ImportQueue } from "@mito/server/services/import/queue"
import { executeImport, startImport } from "@mito/server/services/import/run"
import { createUpload } from "@mito/server/services/import/upload"
import { lookupExisting } from "@mito/server/services/import/lookup"
import {
  createCustomer,
  createOperator,
  createPractice,
  createUser,
} from "@/test/factories"
import {
  hasTestDatabase,
  migrateUpTo,
  pgClient,
  pgDb,
  resetDb,
} from "@/test/pg"
import { checkImport } from "../importCheck"
import { readRun, readState } from "../importCheckDb"

// `pnpm import:check` on a real Postgres: a Standard file imported as the app
// imports it (upload, start, run from the queue), then read back as the
// script reads it

const FILE_NAME = "0125_erogate.xlsx"
const CF_A = "RSSMRA80A01H501U"
const CF_B = "VRDLGU75B02F205X"

describe.skipIf(!hasTestDatabase)("verifica di un import su staging", () => {
  beforeAll(async () => {
    await migrateUpTo()
  })

  beforeEach(async () => {
    await resetDb()
  })

  const layer = () =>
    Layer.mergeAll(
      Db.layer,
      Layer.succeed(ImportConfig, importSettings),
      Layer.succeed(ImportQueue, {
        available: true,
        enqueue: () => Effect.void,
      })
    )

  const provide = <A, E>(
    program: Effect.Effect<A, E, Db | ImportConfig | ImportQueue>
  ) =>
    Effect.gen(function* () {
      // The import's clock is the real one: the database stamps the rows
      yield* TestClock.setTime(Date.now())
      const exit = yield* program.pipe(Effect.provide(layer()), Effect.exit)
      if (Exit.isFailure(exit)) throw new Error(String(exit.cause))
      return exit.value
    })

  /** The file through the page (preview) and the backend (start, run). */
  const importFile = (bytes: ArrayBuffer, adminId: string) =>
    Effect.gen(function* () {
      const read = readImport(bytes, FILE_NAME, new Date())
      if (!read.ok) throw new Error(read.message)
      const crm = yield* provide(lookupExisting(read.keys))
      const preview = planRows(read.session.classified, crm)
      const uploadId = yield* provide(
        createUpload({
          createdBy: adminId,
          fileName: FILE_NAME,
          format: read.session.format,
          parts: 1,
          data: gzipSync(
            JSON.stringify(toFileBody(read.session.columns, read.session.rows))
          ),
        })
      )
      const { runId } = yield* provide(
        startImport({
          uploadId,
          expected: preview.expected,
          startedBy: adminId,
        })
      )
      expect(yield* provide(executeImport(runId))).toBe("completed")
      return runId
    })

  /** What the script does with the file and the import's id. */
  const check = (bytes: ArrayBuffer, runId: number) =>
    Effect.promise(() =>
      pgClient.begin(
        "isolation level repeatable read read only",
        async (tx) => {
          const run = (await readRun(tx, runId))!
          const read = readImport(bytes, run.fileName, run.claimedAt!)
          if (!read.ok) throw new Error(read.message)
          const db = await readState(tx, read.keys)
          return checkImport({ run, rows: read.session.rows, db })
        }
      )
    )

  const errors = (report: Awaited<Effect.Success<ReturnType<typeof check>>>) =>
    report.findings.filter(({ level }) => level === "error")

  const file = () => {
    const rows: Row[] = [
      // A customer of the CRM, with the fiscal code in lower case
      standardRow({ CODICE_FISCALE_CLI: CF_A.toLowerCase(), PRODOTTO: null }),
      // A new customer with two practices, one of another operator's customer
      standardRow({
        PRATICA: "000124",
        CLIENTE: "5002",
        CODICE_FISCALE_CLI: CF_B,
        IMPORTO_FINANZIATO: "3.000,50",
      }),
      standardRow({
        PRATICA: "000125",
        CLIENTE: "5002",
        CODICE_FISCALE_CLI: CF_B,
      }),
      // Discarded: no practice ID
      standardRow({ PRATICA: null }),
    ]
    return standardFile(...rows)
  }

  const seed = Effect.gen(function* () {
    const admin = yield* Effect.promise(() => createUser({ role: "ADMIN" }))
    const operator = yield* Effect.promise(() => createOperator())
    const existing = yield* Effect.promise(() =>
      createCustomer({ tempID: "5001", fiscalCode: CF_A })
    )
    yield* Effect.promise(() =>
      createPractice({
        customerId: existing.id,
        praticaId: "000123",
        productId: "05",
      })
    )
    const other = yield* Effect.promise(() =>
      createCustomer({ tempID: "4000", operatorId: operator.id })
    )
    yield* Effect.promise(() =>
      createPractice({ customerId: other.id, praticaId: "000125" })
    )
    yield* Effect.promise(() =>
      createPractice({ customerId: other.id, praticaId: "124" })
    )
    return admin
  })

  it.effect(
    "un import appena fatto: nessun errore, gli avvisi sui dati veri",
    () =>
      Effect.gen(function* () {
        const admin = yield* seed
        const bytes = file()
        const runId = yield* importFile(bytes, admin.id)

        const report = yield* check(bytes, runId)

        expect(errors(report)).toEqual([])
        expect(report.findings.map(({ message }) => message)).toEqual([
          "1 pratiche del file con più di un intestatario: 000125",
          '1 pratiche del CRM con l\'ID di una del file a meno di spazi o zeri iniziali (possibili doppioni): "124" ~ "000124"',
        ])
        expect(report.summary[1]).toBe(
          "File ricontrollato: 4 righe, 3 importabili, 0 solo cliente, 1 scartate"
        )
      })
  )

  it.effect("un importo cambiato dopo l'import è un errore", () =>
    Effect.gen(function* () {
      const admin = yield* seed
      const bytes = file()
      const runId = yield* importFile(bytes, admin.id)
      yield* Effect.promise(() =>
        pgDb
          .update(practices)
          .set({ importoFinanziato: "300050" })
          .where(eq(practices.praticaId, "000124"))
      )

      const report = yield* check(bytes, runId)

      expect(errors(report).map(({ message }) => message)).toEqual([
        "1 pratiche con valori diversi dal file (o cambiati dopo l'import): 000124 (importoFinanziato)",
      ])
    })
  )

  it.effect("il controllo non scrive: la transazione è di sola lettura", () =>
    Effect.gen(function* () {
      const failed = yield* Effect.promise(() =>
        pgClient
          .begin(
            "isolation level repeatable read read only",
            (tx) => tx`UPDATE ${tx("mito-deutsche_practices")} SET region = 'X'`
          )
          .then(
            () => undefined,
            (error: { code?: string }) => error.code
          )
      )

      // read_only_sql_transaction
      expect(failed).toBe("25006")
    })
  )
})
