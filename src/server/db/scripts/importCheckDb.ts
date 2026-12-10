import type postgres from "postgres"
import { getTableColumns, getTableName } from "drizzle-orm"
import { customers } from "@mito/db/schema/customers"
import { importRun } from "@mito/db/schema/importRun"
import { practices } from "@mito/db/schema/pratiche"
import { customerToPratica } from "@mito/db/schema/relations/customerToPratica"
import { customerFields, practiceFields } from "@mito/domain/import/fields"
import { type LookupKeys } from "@mito/domain/import/payload"
import {
  type CheckedRun,
  type DbCustomer,
  type DbLink,
  type DbPractice,
  type DbState,
} from "./importCheck"

// What `pnpm import:check` reads of the database, with SELECTs only, inside
// the read-only transaction `runImportCheck.ts` opens: the row of the import,
// and what the import's lookup reads for the file's codes
// (packages/server/src/services/import/lookup.ts), as it is now

type Sql = postgres.Sql | postgres.TransactionSql

/**
 * The columns of the fields of a table, and a function that names a row's
 * values by field.
 */
const columnsOf = (table: object, fields: readonly string[]) => {
  const columns = getTableColumns(table as never) as Record<
    string,
    { name: string; columnType?: string }
  >
  const names = fields.map((field) => columns[field]!.name)
  const byField = <T>(row: Record<string, unknown>) =>
    Object.fromEntries(
      fields.map((field, index) => [
        field,
        asDate(columns[field]!, row[names[index]!]),
      ])
    ) as T
  return { names, byField }
}

/**
 * A timestamp as a `Date`: a client that Drizzle has wrapped gives it as the
 * text of Postgres ("2025-01-15 11:00:00.123+00").
 */
const asDate = (column: { columnType?: string }, value: unknown) => {
  if (column.columnType !== "PgTimestamp" || typeof value !== "string") {
    return value
  }
  return new Date(value.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"))
}

const CUSTOMER = getTableName(customers)
const PRACTICE = getTableName(practices)
const LINK = getTableName(customerToPratica)
const RUN = getTableName(importRun)

const runFields = [
  "id",
  "status",
  "format",
  "fileName",
  "startedAt",
  "claimedAt",
  "finishedAt",
  "failureReason",
  "rowsTotal",
  "rowsDiscarded",
  "customersCreated",
  "customersUpdated",
  "practicesCreated",
  "practicesUpdated",
  "linksCreated",
] as const

const runColumns = columnsOf(importRun, runFields)

export async function readRun(
  sql: Sql,
  id: number
): Promise<CheckedRun | undefined> {
  const [run] = await sql`
    SELECT ${sql(runColumns.names)} FROM ${sql(RUN)} WHERE id = ${id}`
  return run && runColumns.byField<CheckedRun>(run)
}

const customerColumns = [
  "id",
  "tempID",
  "operatorId",
  "createdAt",
  "lastImportUpdate",
  ...customerFields,
]
const customerSelect = columnsOf(customers, customerColumns)

const customersWith = async (
  sql: Sql,
  codes: { fiscalCodes: string[]; vatCodes: string[]; customerCodes: string[] }
): Promise<DbCustomer[]> => {
  if (
    codes.fiscalCodes.length +
      codes.vatCodes.length +
      codes.customerCodes.length ===
    0
  ) {
    return []
  }
  const rows = await sql`
    SELECT ${sql(customerSelect.names)}
    FROM ${sql(CUSTOMER)}
    WHERE fiscal_code = ANY(${codes.fiscalCodes}::text[])
       OR vat_code = ANY(${codes.vatCodes}::text[])
       OR temp_id = ANY(${codes.customerCodes}::text[])`
  return rows.map((row) => customerSelect.byField<DbCustomer>(row))
}

const practiceSelect = columnsOf(practices, [
  "praticaId",
  "createdAt",
  "rateTotali",
  ...practiceFields,
])

/**
 * What the database holds now for the file's codes: the customers as the
 * import's lookup reads them (with those that share the VAT number of one a
 * row recognizes), the practices, all their links with the operator of the
 * linked customer, and the practices whose ID differs from one of the file
 * only by blanks or leading zeros.
 */
export async function readState(sql: Sql, keys: LookupKeys): Promise<DbState> {
  const found = await customersWith(sql, {
    fiscalCodes: keys.fiscalCodes,
    vatCodes: keys.vatCodes,
    customerCodes: keys.customerCodes,
  })
  const fiscalCodes = new Set(keys.fiscalCodes)
  const vatCodes = new Set(keys.vatCodes)
  const moreVatCodes = [
    ...new Set(
      found
        .filter((c) =>
          c.fiscalCode
            ? fiscalCodes.has(c.fiscalCode)
            : !!c.vatCode && vatCodes.has(c.vatCode)
        )
        .map((c) => c.vatCode)
        .filter((code): code is string => !!code && !vatCodes.has(code))
    ),
  ]
  const more = await customersWith(sql, {
    fiscalCodes: [],
    vatCodes: moreVatCodes,
    customerCodes: [],
  })
  const byId = new Map([...found, ...more].map((c) => [c.id, c]))

  const practiceRows = keys.praticaIds.length
    ? (
        await sql`
          SELECT ${sql(practiceSelect.names)}
          FROM ${sql(PRACTICE)}
          WHERE pratica_id = ANY(${keys.praticaIds}::text[])`
      ).map((row) => practiceSelect.byField<DbPractice>(row))
    : []
  const links = practiceRows.length
    ? await sql<DbLink[]>`
        SELECT l.customer_id AS "customerId", l.pratica_id AS "praticaId",
               l.customer_role AS role, c.operator_id AS "operatorId"
        FROM ${sql(LINK)} l
        JOIN ${sql(CUSTOMER)} c ON c.id = l.customer_id
        WHERE l.pratica_id = ANY(${practiceRows.map((p) => p.praticaId)}::text[])`
    : []

  const stripped = keys.praticaIds.map((id) => id.trim().replace(/^0+/, ""))
  const lookalikes = keys.praticaIds.length
    ? await sql<{ praticaId: string; fileId: string }[]>`
        SELECT p.pratica_id AS "praticaId", f.id AS "fileId"
        FROM ${sql(PRACTICE)} p
        JOIN unnest(${keys.praticaIds}::text[], ${stripped}::text[]) AS f(id, stripped)
          ON ltrim(btrim(p.pratica_id), '0') = f.stripped
        WHERE p.pratica_id <> f.id`
    : []

  return {
    customers: [...byId.values()].map((c) => ({
      ...c,
      // char(16): the database pads it
      fiscalCode: c.fiscalCode?.trim() ?? null,
    })),
    practices: practiceRows,
    links,
    lookalikes,
  }
}
