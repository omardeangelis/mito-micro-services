import { drizzle } from "drizzle-orm/postgres-js"
import type postgres from "postgres"
import { describe, expect, it } from "vitest"
import {
  accounts,
  sessions,
  users,
  verificationTokens,
} from "@mito/db/schema/users"
import {
  authAccounts,
  authSessions,
  authVerifications,
} from "@mito/db/schema/auth"
import { chat, messages } from "@mito/db/schema/chat"
import { customers } from "@mito/db/schema/customers"
import { importUpload, importUploadPart } from "@mito/db/schema/importRun"
import { operators } from "@mito/db/schema/operators"
import { practices } from "@mito/db/schema/pratiche"
import { customerToPratica } from "@mito/db/schema/relations/customerToPratica"
import { createHashForCustomer } from "@mito/domain/utils/customerHash"
import { alert, task } from "@mito/db/schema/task"
import { fiscalCodeRegex } from "@mito/domain/constants/regex"
import {
  extraDatabase,
  hasTestDatabase,
  migrateExtra,
  reconnect,
} from "@/test/pg"
import {
  classifiedColumns,
  databaseColumns,
  PRELUDE_SQL,
  sanitizeDatabase,
  sanitizeSql,
  snapshotSql,
  verificationSql,
} from "../sanitize"

const FUTURE = new Date("2030-01-01T00:00:00Z")

type Customer = {
  id: string
  fullname: string | null
  name: string | null
  surname: string | null
  fiscal_code: string | null
  vat_code: string | null
  email: string | null
  phone_number: string | null
  address: string | null
  comune: string | null
  reddito: string | null
  temp_id: string
  unique_hash: string
  birthday_date: Date | null
}

const REAL: Omit<
  Customer,
  "temp_id" | "unique_hash" | "birthday_date" | "reddito"
>[] = [
  {
    id: "c1",
    fullname: "MARIO ROSSI",
    name: "MARIO",
    surname: "ROSSI",
    fiscal_code: "RSSMRA80A01H501U",
    vat_code: null,
    email: "mario.rossi@gmail.com",
    phone_number: "3331234567",
    address: "Via Garibaldi 12",
    comune: "Roma",
  },
  {
    id: "c2",
    fullname: "Anna Rossi",
    name: "Anna",
    // Trimmed: the same pseudonym as c1's
    surname: "ROSSI ",
    fiscal_code: "RSSNNA85M41F205X",
    vat_code: "01234567890",
    email: "anna@rossi.it",
    phone_number: "+39 06 1234567",
    address: "Piazza Duomo 1",
    comune: "Milano",
  },
  {
    // Only a full name, and empty values: nothing to hide in those
    id: "c3",
    fullname: "Giuseppe Verdi",
    name: null,
    surname: "",
    fiscal_code: null,
    vat_code: null,
    email: "",
    phone_number: null,
    address: " ",
    comune: null,
  },
]

// The lender's codes: mixed case and accented, and a pair ('Bb', 'CH') that
// a classification by collation (en_US, where 'b' sorts between 'A' and 'Z')
// would map to the same pseudonym
const TEMP_IDS = ["Bb", "CH", "Àndg-b12"]
// Consecutive practice numbers
const PRACTICE_IDS = ["P-1001", "P-1002", "P-1003", "P-1004", "P-1005"]

/** A migrated database with personal data, credentials and an import upload. */
async function seeded() {
  const database = await extraDatabase()
  await migrateExtra(database.client)
  const db = drizzle(database.client)
  await db.insert(users).values([
    { id: "u1", email: "leonardo@dbmito.it", name: "Leonardo", role: "ADMIN" },
    { id: "u2", email: "omar@dbmito.it", name: "Omar", role: "OPERATORE" },
  ])
  const [operator] = await db
    .insert(operators)
    .values([{ userId: "u1", name: "Leonardo", surname: "Staff" }])
    .returning({ id: operators.id })
  await db.insert(accounts).values({
    userId: "u1",
    type: "oauth",
    provider: "azure-ad",
    providerAccountId: "sub-1",
    access_token: "at",
    refresh_token: "rt",
    id_token: "it",
    session_state: "ss",
    token_type: "Bearer",
  })
  await db
    .insert(sessions)
    .values({ sessionToken: "st", userId: "u1", expires: FUTURE })
  await db
    .insert(verificationTokens)
    .values({ identifier: "omar@dbmito.it", token: "vt", expires: FUTURE })
  await db.insert(authAccounts).values({
    id: "a1",
    accountId: "oid-1",
    providerId: "microsoft",
    userId: "u1",
    password: "hash",
    idToken: "it",
  })
  await db
    .insert(authSessions)
    .values({ id: "s1", token: "t1", userId: "u2", expiresAt: FUTURE })
  await db.insert(authVerifications).values({
    id: "v1",
    identifier: "omar@dbmito.it",
    value: "link",
    expiresAt: FUTURE,
  })
  const [conversation] = await db
    .insert(chat)
    .values({})
    .returning({ id: chat.id })
  await db.insert(customers).values(
    REAL.map((c, i) => ({
      id: c.id,
      fullName: c.fullname,
      name: c.name,
      surname: c.surname,
      fiscalCode: c.fiscal_code,
      vatCode: c.vat_code,
      email: c.email,
      phoneNumber: c.phone_number,
      address: c.address,
      comune: c.comune,
      reddito: "25000.50",
      birthdayDate: new Date(`198${i}-01-01T09:30:00Z`),
      tempID: TEMP_IDS[i]!,
      // The import's hash for c1 and c2, another for c3 (a customer created
      // by hand gets a nanoid)
      uniqueHash:
        i < 2
          ? createHashForCustomer({ id: c.id, tempID: TEMP_IDS[i]! })
          : `H${i}`,
      source: "inbound" as const,
      chatId: conversation!.id,
    }))
  )
  await db.insert(practices).values(
    PRACTICE_IDS.map((praticaId) => ({
      praticaId,
      importoFinanziato: "10000",
      importoErogato: "9000",
      rateTotali: 60,
      importoRata: "180",
      ratePagate: 12,
      dataLiquidazione: new Date("2024-05-01T00:00:00Z"),
      state: "Liquidata" as const,
    }))
  )
  await db.insert(customerToPratica).values([
    { customerId: "c1", praticaId: "P-1001", customerRole: "Intestatario" },
    { customerId: "c2", praticaId: "P-1001", customerRole: "Coobbligato" },
    { customerId: "c2", praticaId: "P-1002", customerRole: "Intestatario" },
  ])
  await db.insert(messages).values({
    operatorId: operator!.id,
    chatId: conversation!.id,
    content: "Il signor Rossi richiama dopo le 18 al 3331234567",
  })
  const [contact] = await db
    .insert(task)
    .values({ customerId: "c1", operatorId: operator!.id })
    .returning({ id: task.id })
  await db.insert(alert).values({
    taskId: contact!.id,
    deadline: FUTURE,
    message: "Richiamare Mario sul fisso",
  })
  const [upload] = await db
    .insert(importUpload)
    .values({
      createdBy: "u1",
      fileName: "wave.xlsx",
      format: "wave",
      parts: 1,
    })
    .returning({ id: importUpload.id })
  await db.insert(importUploadPart).values({
    uploadId: upload!.id,
    part: 0,
    data: new Uint8Array([1, 2, 3]),
  })
  return database
}

/** A copy of `source` (its client closed meanwhile, as Postgres wants). */
async function copyOf(source: Awaited<ReturnType<typeof seeded>>) {
  await source.client.end()
  const copy = await extraDatabase({ template: source.name })
  reconnect(source)
  return copy
}

const customerRows = (sql: postgres.Sql) =>
  sql<Customer[]>`
    SELECT id, fullname, name, surname, fiscal_code, vat_code, email,
      phone_number, address, comune, reddito::text AS reddito, temp_id,
      unique_hash, birthday_date
    FROM "mito-deutsche_customers" ORDER BY id`

const practiceLinks = (sql: postgres.Sql) =>
  sql<{ customer_id: string; pratica_id: string }[]>`
    SELECT customer_id, pratica_id FROM customers_to_pratiche
    ORDER BY customer_id, customer_role`

const count = async (sql: postgres.Sql, table: string) => {
  const [row] = await sql.unsafe<{ n: number }[]>(
    `SELECT count(*)::int AS n FROM "${table}"`
  )
  return row!.n
}

/**
 * The pseudonyms `fill_map` draws for `values`, as `{ old: new }`, in a
 * transaction rolled back.
 */
async function drawn(sql: postgres.Sql, values: string[]) {
  let rows: { old: string; new: string }[] = []
  const rollback = new Error("rollback")
  await sql
    .begin(async (tx) => {
      await tx`SELECT set_config('mito_copy.key', 'key', true)`
      await tx.unsafe(PRELUDE_SQL)
      await tx`CREATE TABLE mito_copy.m (old text PRIMARY KEY, new text)`
      await tx`INSERT INTO mito_copy.m (old) SELECT unnest(${values}::text[])`
      await tx`SELECT mito_copy.fill_map('mito_copy.m', 'salt')`
      rows = await tx<{ old: string; new: string }[]>`
        SELECT old, new FROM mito_copy.m`
      throw rollback
    })
    .catch((error: unknown) => {
      if (error !== rollback) throw error
    })
  return Object.fromEntries(rows.map((row) => [row.old, row.new]))
}

describe.skipIf(!hasTestDatabase)("the identifiers' draws", () => {
  it("keep the shape by code point, distinct, never an original", async () => {
    const { client } = await extraDatabase()
    const values = ["Bb", "CH", "ndg-b12", "Àé-9z", "Zz", "zZ"]
    const map = await drawn(client, values)
    const shapes: Record<string, RegExp> = {
      Bb: /^[A-Z][a-z]$/,
      CH: /^[A-Z]{2}$/,
      "ndg-b12": /^[a-z]{3}-[a-z]\d{2}$/,
      "Àé-9z": /^Àé-\d[a-z]$/,
      Zz: /^[A-Z][a-z]$/,
      zZ: /^[a-z][A-Z]$/,
    }
    expect(Object.keys(map).sort()).toEqual(values.sort())
    for (const [value, shape] of Object.entries(shapes)) {
      expect(map[value], value).toMatch(shape)
    }
    expect(map.Bb).not.toBe(map.CH)
    expect(new Set(Object.values(map)).size).toBe(values.length)
    for (const pseudonym of Object.values(map)) {
      expect(values).not.toContain(pseudonym)
    }
  })

  it("never give a value its own, or another original", async () => {
    const { client } = await extraDatabase()
    // Five one-digit codes: the only free values are the other five digits
    const map = await drawn(client, ["0", "1", "2", "3", "4"])
    expect(Object.values(map).sort()).toEqual(["5", "6", "7", "8", "9"])
  })

  it("don't keep the spacing of consecutive numbers", async () => {
    const { client } = await extraDatabase()
    const values = Array.from({ length: 10 }, (_, i) => String(100000 + i))
    const map = await drawn(client, values)
    const steps = values
      .slice(1)
      .map((v, i) => Number(map[v]) - Number(map[values[i]!]))
    expect(new Set(steps).size).toBeGreaterThan(1)
  })

  it("draw 100k codes in seconds", async () => {
    const { client } = await extraDatabase()
    // Codes of one shape, as the NDGs: 10^7 values, so some draws collide
    const values = Array.from(
      { length: 100_000 },
      (_, i) => `C${String(i * 37).padStart(7, "0")}`
    )
    const started = Date.now()
    const map = await drawn(client, values)
    expect(Date.now() - started).toBeLessThan(30_000)
    const pseudonyms = Object.values(map)
    expect(pseudonyms).toHaveLength(values.length)
    expect(new Set(pseudonyms).size).toBe(values.length)
    const originals = new Set(values)
    expect(pseudonyms.filter((p) => originals.has(p))).toEqual([])
  }, 120_000)

  it("stop when a value can't get one", async () => {
    const { client } = await extraDatabase()
    await expect(
      drawn(client, ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"])
    ).rejects.toThrow("Identificativi senza pseudonimo dopo 50 estrazioni (10)")
    await expect(drawn(client, ["--"])).rejects.toThrow(
      "Identificativi senza pseudonimo dopo 50 estrazioni (1)"
    )
  })
})

describe.skipIf(!hasTestDatabase)("sanitizeDatabase", () => {
  it("pseudonymizes the customers, wipes the credentials and keeps the rest", async () => {
    const { client } = await seeded()
    const before = await customerRows(client)

    const result = await sanitizeDatabase(client, {
      pseudonymize: true,
      key: "key-1",
    })
    expect(result.problems).toEqual([])
    expect(result.counts["public.mito-deutsche_customers"]).toBe(3)

    const after = await customerRows(client)
    // The CRM's IDs, amounts and towns stay
    expect(
      after.map(({ id, comune, reddito }) => ({ id, comune, reddito }))
    ).toEqual(
      before.map(({ id, comune, reddito }) => ({ id, comune, reddito }))
    )
    const [c1, c2, c3] = [...after] as [Customer, Customer, Customer]
    // The lender's client code: another one of its shape, by code point (the
    // accented letter stays), all distinct, none an original
    expect(after.map((c) => c.temp_id)).toEqual([
      expect.stringMatching(/^[A-Z][a-z]$/),
      expect.stringMatching(/^[A-Z]{2}$/),
      expect.stringMatching(/^À[a-z]{3}-[a-z]\d{2}$/),
    ])
    for (const c of after) expect(TEMP_IDS).not.toContain(c.temp_id)
    expect(new Set(after.map((c) => c.temp_id)).size).toBe(3)
    // The import's hash follows it; another hash stays
    expect(c1.unique_hash).toBe(
      createHashForCustomer({ id: "c1", tempID: c1.temp_id })
    )
    expect(c2.unique_hash).toBe(
      createHashForCustomer({ id: "c2", tempID: c2.temp_id })
    )
    expect(c3.unique_hash).toBe("H2")
    // The birth date keeps its year, not its day
    for (const [i, c] of after.entries()) {
      expect(new Date(c.birthday_date!).getUTCFullYear()).toBe(1980 + i)
      expect(c.birthday_date).not.toEqual(before[i]!.birthday_date)
    }
    // The practice numbers: another of their shape, distinct, none an
    // original, and consecutive ones no longer evenly spaced
    const numbers = (
      await client<{ pratica_id: string }[]>`
        SELECT pratica_id FROM "mito-deutsche_practices" ORDER BY id`
    ).map((p) => p.pratica_id)
    for (const n of numbers) {
      expect(n).toMatch(/^[A-Z]-\d{4}$/)
      expect(PRACTICE_IDS).not.toContain(n)
    }
    expect(new Set(numbers).size).toBe(PRACTICE_IDS.length)
    const steps = numbers
      .slice(1)
      .map((n, i) => Number(n.slice(2)) - Number(numbers[i]!.slice(2)))
    expect(new Set(steps).size).toBeGreaterThan(1)
    // The links follow them
    const [p1, p2] = numbers
    expect(await practiceLinks(client)).toEqual([
      { customer_id: "c1", pratica_id: p1 },
      { customer_id: "c2", pratica_id: p2 },
      { customer_id: "c2", pratica_id: p1 },
    ])
    for (const column of [
      "fullname",
      "name",
      "surname",
      "fiscal_code",
      "email",
      "phone_number",
      "address",
    ] as const) {
      expect(c1[column]).not.toBe(before[0]![column])
      expect(c1[column]).toBeTruthy()
    }
    // The same surname, the same pseudonym; the case of the original
    expect(c2.surname).toBe(c1.surname)
    expect(c1.name).toBe(c1.name!.toUpperCase())
    expect(c1.fullname).toBe(`${c1.name} ${c1.surname}`)
    expect(c2.vat_code).toMatch(/^\d{11}$/)
    expect(c2.vat_code).not.toBe("01234567890")
    for (const c of [c1, c2]) {
      expect(c.fiscal_code).toMatch(fiscalCodeRegex)
      expect(c.email).toMatch(/^cliente\.[0-9a-f]{12}@example\.com$/)
      expect(c.phone_number).toMatch(/^000\d{7}$/)
      expect(c.address).toMatch(/^Via [A-Za-z ]+ \d+$/)
    }
    // A full name alone gets one of its own; empty stays empty
    expect(c3.fullname).toMatch(/^[A-Za-z]+ [A-Za-z ]+$/)
    expect(c3.fullname).not.toBe("Giuseppe Verdi")
    expect([
      c3.name,
      c3.surname,
      c3.email,
      c3.phone_number,
      c3.address,
    ]).toEqual([null, "", "", null, " "])

    const [note] = await client<{ content: string }[]>`
      SELECT content FROM "mito-deutsche_messages"`
    expect(note!.content).toMatch(/^Testo pseudonimizzato [0-9a-f]{8}$/)
    const [reminder] = await client<{ message: string }[]>`
      SELECT message FROM "mito-deutsche_alert"`
    expect(reminder!.message).toMatch(/^Testo pseudonimizzato [0-9a-f]{8}$/)

    // The credentials and the import's rows are gone
    for (const table of [
      "mito-deutsche_session",
      "mito-deutsche_verificationToken",
      "mito-deutsche_auth_session",
      "mito-deutsche_auth_verification",
      "mito-deutsche_import_upload",
      "mito-deutsche_import_upload_part",
    ]) {
      expect(await count(client, table), table).toBe(0)
    }
    expect(
      await client`
        SELECT access_token, refresh_token, id_token, session_state, provider, "providerAccountId"
        FROM "mito-deutsche_account"`
    ).toEqual([
      {
        access_token: null,
        refresh_token: null,
        id_token: null,
        session_state: null,
        provider: "azure-ad",
        providerAccountId: "sub-1",
      },
    ])
    expect(
      await client`
        SELECT account_id, provider_id, password, id_token FROM "mito-deutsche_auth_account"`
    ).toEqual([
      {
        account_id: "oid-1",
        provider_id: "microsoft",
        password: null,
        id_token: null,
      },
    ])

    // The staff keep their names and emails, to log in
    expect(
      await client`SELECT email, name FROM "mito-deutsche_user" ORDER BY id`
    ).toEqual([
      { email: "leonardo@dbmito.it", name: "Leonardo" },
      { email: "omar@dbmito.it", name: "Omar" },
    ])
    expect(
      await client`SELECT name, surname FROM "mito-deutsche_operator"`
    ).toEqual([{ name: "Leonardo", surname: "Staff" }])

    // The helpers don't stay in the copy
    const [schema] = await client`
      SELECT 1 FROM pg_namespace WHERE nspname = 'mito_copy'`
    expect(schema).toBeUndefined()
  })

  it("gives the same pseudonyms with the same key, others with another", async () => {
    const source = await seeded()
    const second = await copyOf(source)
    const third = await copyOf(source)

    await sanitizeDatabase(source.client, { pseudonymize: true, key: "k" })
    await sanitizeDatabase(second.client, { pseudonymize: true, key: "k" })
    await sanitizeDatabase(third.client, { pseudonymize: true, key: "other" })

    const first = await customerRows(source.client)
    expect(await customerRows(second.client)).toEqual(first)
    const others = await customerRows(third.client)
    expect(others.map((c) => c.email)).not.toEqual(first.map((c) => c.email))
  })

  it("with the real data, wipes only the credentials", async () => {
    const { client } = await seeded()
    const before = await customerRows(client)

    const result = await sanitizeDatabase(client, {
      pseudonymize: false,
      key: "key",
    })
    expect(result.problems).toEqual([])
    expect(await customerRows(client)).toEqual(before)
    expect(await count(client, "mito-deutsche_import_upload_part")).toBe(1)
    expect(await count(client, "mito-deutsche_auth_session")).toBe(0)
    const [account] = await client`
      SELECT id_token FROM "mito-deutsche_account"`
    expect(account!.id_token).toBeNull()
  })

  it("stops on a column the rules don't know, changing nothing", async () => {
    const { client } = await seeded()
    await client`ALTER TABLE "mito-deutsche_customers" ADD COLUMN nickname text`

    const result = await sanitizeDatabase(client, {
      pseudonymize: true,
      key: "key",
    })
    expect(result.problems).toEqual([
      "colonna non classificata in apps/api/gcp/lib/sanitize.ts: mito-deutsche_customers.nickname",
    ])
    expect(await count(client, "mito-deutsche_session")).toBe(1)
  })

  it("its checks find the personal values left and the credentials", async () => {
    const { client } = await seeded()
    const columns = await databaseColumns(client)
    const options = { pseudonymize: true }

    // The snapshot and the checks, without the sanitization in between
    let rows: { label: string; n: number }[] = []
    const rollback = new Error("rollback")
    await client
      .begin(async (tx) => {
        await tx`SELECT set_config('mito_copy.key', 'key', true)`
        await tx.unsafe(PRELUDE_SQL)
        for (const statement of snapshotSql(columns, options)) {
          await tx.unsafe(statement)
        }
        rows = await tx.unsafe<{ label: string; n: number }[]>(
          verificationSql(columns, options)
        )
        throw rollback
      })
      .catch((error: unknown) => {
        if (error !== rollback) throw error
      })
    const failed = Object.fromEntries(
      rows.filter(({ n }) => n > 0).map(({ label, n }) => [label, n])
    )
    expect(failed).toEqual({
      "vuota: mito-deutsche_session": 1,
      "vuota: mito-deutsche_verificationToken": 1,
      "vuota: mito-deutsche_auth_session": 1,
      "vuota: mito-deutsche_auth_verification": 1,
      "vuota: mito-deutsche_import_upload": 1,
      "vuota: mito-deutsche_import_upload_part": 1,
      "credenziale: mito-deutsche_account.access_token": 1,
      "credenziale: mito-deutsche_account.refresh_token": 1,
      "credenziale: mito-deutsche_account.id_token": 1,
      "credenziale: mito-deutsche_account.session_state": 1,
      "credenziale: mito-deutsche_auth_account.id_token": 1,
      "credenziale: mito-deutsche_auth_account.password": 1,
      "uguale a prima: mito-deutsche_customers.fullname": 3,
      "uguale a prima: mito-deutsche_customers.name": 2,
      "uguale a prima: mito-deutsche_customers.surname": 2,
      "uguale a prima: mito-deutsche_customers.fiscal_code": 2,
      "valore originale: mito-deutsche_customers.fiscal_code": 2,
      "uguale a prima: mito-deutsche_customers.vat_code": 1,
      "valore originale: mito-deutsche_customers.vat_code": 1,
      "uguale a prima: mito-deutsche_customers.email": 2,
      "valore originale: mito-deutsche_customers.email": 2,
      "uguale a prima: mito-deutsche_customers.phone_number": 2,
      "valore originale: mito-deutsche_customers.phone_number": 2,
      "uguale a prima: mito-deutsche_customers.address": 2,
      "uguale a prima: mito-deutsche_customers.birthday_date": 3,
      "uguale a prima: mito-deutsche_customers.temp_id": 3,
      "valore originale: mito-deutsche_customers.temp_id": 3,
      "dal codice originale: mito-deutsche_customers.unique_hash": 2,
      "uguale a prima: mito-deutsche_practices.pratica_id": 5,
      "valore originale: mito-deutsche_practices.pratica_id": 5,
      "uguale a prima: mito-deutsche_messages.content": 1,
      "uguale a prima: mito-deutsche_alert.message": 1,
    })
  })

  it("the SQL of --print-sql runs on the schema of dev", async () => {
    const { client } = await seeded()
    const columns = classifiedColumns()
    const rollback = new Error("rollback")
    for (const pseudonymize of [true, false]) {
      const options = { pseudonymize }
      await client
        .begin(async (tx) => {
          await tx`SELECT set_config('mito_copy.key', 'key', true)`
          await tx.unsafe(PRELUDE_SQL)
          for (const statement of [
            ...snapshotSql(columns, options),
            ...sanitizeSql(columns, options),
          ]) {
            await tx.unsafe(statement)
          }
          const rows = await tx.unsafe<{ n: number }[]>(
            verificationSql(columns, options)
          )
          expect(rows.every(({ n }) => n === 0)).toBe(true)
          throw rollback
        })
        .catch((error: unknown) => {
          if (error !== rollback) throw error
        })
    }
  })
})
