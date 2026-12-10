// `pnpm import:check <file> <import id> <dsn>`: checks a completed import
// against its file (importCheck.ts). The database is only read, in a
// read-only transaction, and only on this machine: Cloud SQL through its Auth
// Proxy on 127.0.0.1, or `mito_local`. The password, if not in the DSN, comes
// from PGPASSWORD. No env file is read. Prints the summary and the findings,
// and exits 1 if any is an error
import { readFile } from "node:fs/promises"
import path from "node:path"
import postgres from "postgres"
import { localConnection } from "@mito/db/localDsn"
import { readImport } from "@mito/client/import/session"
import { checkImport } from "./importCheck"
import { readRun, readState } from "./importCheckDb"

const usage =
  "Uso: pnpm import:check <file .xlsx/.xls/.csv> <id dell'import> <postgres://utente@127.0.0.1:porta/database>"

const [file, idText, dsn] = process.argv.slice(2)
const id = Number(idText)
if (!file || !dsn || !Number.isInteger(id) || id <= 0) {
  console.error(usage)
  process.exit(1)
}

const connection = localConnection(dsn)
const sql = postgres({
  ...connection,
  password: connection.password || process.env.PGPASSWORD,
  max: 1,
  onnotice: () => undefined,
  // Every transaction of the session is read-only
  connection: { default_transaction_read_only: true },
})

try {
  const bytes = await readFile(file)
  const report = await sql.begin(
    "isolation level repeatable read read only",
    async (tx) => {
      const run = await readRun(tx, id)
      if (!run) throw new Error(`L'import ${id} non esiste`)
      if (path.basename(file) !== run.fileName) {
        console.warn(
          `Attenzione: il file si chiama "${path.basename(file)}", l'import "${run.fileName}"`
        )
      }
      const read = readImport(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        ),
        run.fileName,
        run.claimedAt ?? run.startedAt
      )
      if (!read.ok) throw new Error(`Il file non si legge: ${read.message}`)
      if (read.session.format !== run.format) {
        throw new Error(
          `Il file è ${read.session.format}, l'import ${run.format}: non è il suo file`
        )
      }
      const db = await readState(tx, read.keys)
      return checkImport({ run, rows: read.session.rows, db })
    }
  )

  for (const line of report.summary) console.log(line)
  const errors = report.findings.filter(({ level }) => level === "error")
  const warnings = report.findings.filter(({ level }) => level === "warning")
  for (const { message } of errors) console.log(`ERRORE: ${message}`)
  for (const { message } of warnings) console.log(`Attenzione: ${message}`)
  console.log(
    errors.length === 0
      ? `Esito: nessuna differenza fra il file e il database (${warnings.length} avvisi)`
      : `Esito: ${errors.length} errori, ${warnings.length} avvisi`
  )
  if (errors.length > 0) process.exitCode = 1
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await sql.end()
}
