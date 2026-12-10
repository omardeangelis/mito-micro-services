import { is } from "drizzle-orm"
import { getTableConfig, PgTable } from "drizzle-orm/pg-core"
import { describe, expect, it } from "vitest"
import * as schema from "@mito/db/schema/index"
import {
  classifiedColumns,
  compareCounts,
  emptiedTables,
  sanitizeSql,
  snapshotSql,
  TABLES,
  unclassifiedColumns,
  verificationSql,
} from "../sanitize"

/** `"table.column"` of every column of the Drizzle schema. */
const schemaColumns = () =>
  new Set(
    (Object.values(schema) as unknown[])
      .filter((value): value is PgTable => is(value, PgTable))
      .flatMap((table) => {
        const { name, columns } = getTableConfig(table)
        return columns.map((column) => `${name}.${column.name}`)
      })
  )

const pseudonymize = { pseudonymize: true }
const keepData = { pseudonymize: false }

describe("the rules of the sanitization", () => {
  it("classify every column of the schema", () => {
    expect(unclassifiedColumns(schemaColumns())).toEqual([])
  })

  it("name no table or column the schema doesn't have", () => {
    const columns = schemaColumns()
    const tables = new Set([...columns].map((c) => c.split(".")[0]))
    for (const [table, rule] of Object.entries(TABLES)) {
      expect(tables, table).toContain(table)
      for (const column of Object.keys(rule.columns ?? {})) {
        expect(columns).toContain(`${table}.${column}`)
      }
    }
  })

  it("make every reference to an identifier follow its pseudonym", () => {
    const tables = (Object.values(schema) as unknown[])
      .filter((value): value is PgTable => is(value, PgTable))
      .map((table) => getTableConfig(table))
    const references = tables.flatMap(({ name, foreignKeys }) =>
      foreignKeys.flatMap((fk) => {
        const { columns, foreignColumns, foreignTable } = fk.reference()
        return columns.map((column, i) => ({
          from: `${name}.${column.name}`,
          to: `${getTableConfig(foreignTable).name}.${foreignColumns[i]!.name}`,
        }))
      })
    )
    const rule = (key: string) => {
      const [table, column] = key.split(".") as [string, string]
      return TABLES[table]?.columns?.[column]
    }
    const toIdentifiers = references.filter(
      ({ to }) => rule(to) === "identifier"
    )
    expect(toIdentifiers).toEqual([
      {
        from: "customers_to_pratiche.pratica_id",
        to: "mito-deutsche_practices.pratica_id",
      },
    ])
    for (const { from, to } of toIdentifiers) {
      expect(rule(from), from).toBe(`follows:${to}`)
    }
    // And a follower follows an identifier, whose table has a key
    for (const [table, { columns }] of Object.entries(TABLES)) {
      for (const [column, kind] of Object.entries(columns ?? {})) {
        if (!kind.startsWith("follows:")) continue
        const target = kind.slice("follows:".length)
        expect(rule(target), `${table}.${column}`).toBe("identifier")
        expect(TABLES[target.split(".")[0]!]?.key).toBeDefined()
      }
    }
  })

  it("stop on a column they don't know", () => {
    const columns = new Set([
      ...schemaColumns(),
      "mito-deutsche_customers.nickname",
      "mito-deutsche_new_table.id",
    ])
    expect(unclassifiedColumns(columns)).toEqual([
      "mito-deutsche_customers.nickname",
      "mito-deutsche_new_table.id",
    ])
  })
})

describe("emptiedTables", () => {
  it("empties the credentials always, the import uploads only with the pseudonyms", () => {
    const always = [
      "mito-deutsche_session",
      "mito-deutsche_verificationToken",
      "mito-deutsche_auth_session",
      "mito-deutsche_auth_verification",
    ]
    expect(emptiedTables(schemaColumns(), keepData).sort()).toEqual(
      always.sort()
    )
    expect(emptiedTables(schemaColumns(), pseudonymize).sort()).toEqual(
      [
        ...always,
        "mito-deutsche_import_upload",
        "mito-deutsche_import_upload_part",
      ].sort()
    )
  })

  it("skips the tables the database doesn't have (production before better-auth)", () => {
    const columns = new Set(
      [...schemaColumns()].filter((c) => !c.startsWith("mito-deutsche_auth_"))
    )
    expect(emptiedTables(columns, keepData)).not.toContain(
      "mito-deutsche_auth_session"
    )
  })
})

describe("sanitizeSql", () => {
  it("with the real data, only wipes the credentials", () => {
    const sql = sanitizeSql(schemaColumns(), keepData)
    expect(sql.filter((s) => s.startsWith("DELETE"))).toHaveLength(4)
    const updates = sql.filter((s) => s.startsWith("UPDATE"))
    expect(updates).toHaveLength(2)
    expect(updates.join("\n")).toContain('"id_token" = NULL')
    expect(updates.join("\n")).toContain('"password" = NULL')
    expect(sql.join("\n")).not.toContain("mito-deutsche_customers")
    expect(snapshotSql(schemaColumns(), keepData)).toEqual([])
  })

  it("pseudonymizes the customers, their notes and the reminders' text", () => {
    const sql = sanitizeSql(schemaColumns(), pseudonymize).join("\n")
    for (const column of [
      "fullname",
      "name",
      "surname",
      "fiscal_code",
      "vat_code",
      "email",
      "phone_number",
      "address",
    ]) {
      expect(sql).toContain(`"${column}" = CASE`)
    }
    expect(sql).toMatch(/UPDATE public."mito-deutsche_messages" SET "content"/)
    expect(sql).toMatch(/UPDATE public."mito-deutsche_alert" SET "message"/)
    // The staff and the rest stay
    expect(sql).not.toContain('mito-deutsche_user" SET')
    expect(sql).not.toContain('mito-deutsche_operator" SET')
    expect(sql).not.toContain('"comune" =')
  })

  it("leaves out the columns the database doesn't have", () => {
    const columns = new Set(
      [...schemaColumns()].filter(
        (c) =>
          c !== "mito-deutsche_customers.vat_code" &&
          c !== "mito-deutsche_customers.name"
      )
    )
    const sql = sanitizeSql(columns, pseudonymize).join("\n")
    expect(sql).not.toContain('"vat_code"')
    // The full name falls back to its own pseudonym for the missing part
    expect(sql).toContain('mito_copy.full_name("fullname", NULL, "surname")')
  })
})

describe("verificationSql", () => {
  it("checks the emptied tables, the credentials and, with the pseudonyms, every personal column", () => {
    const keep = verificationSql(schemaColumns(), keepData)
    expect(keep).toContain("vuota: mito-deutsche_auth_session")
    expect(keep).toContain("credenziale: mito-deutsche_account.id_token")
    expect(keep).not.toContain("uguale a prima")

    const pseudo = verificationSql(schemaColumns(), pseudonymize)
    expect(pseudo).toContain("uguale a prima: mito-deutsche_customers.name")
    expect(pseudo).toContain(
      "valore originale: mito-deutsche_customers.fiscal_code"
    )
    expect(pseudo).not.toContain(
      "valore originale: mito-deutsche_customers.name"
    )
  })

  it("prints for a database with every classified column", () => {
    expect(() =>
      verificationSql(classifiedColumns(), pseudonymize)
    ).not.toThrow()
  })
})

describe("compareCounts", () => {
  it("wants the same rows, and none in the emptied tables", () => {
    const before = {
      "public.mito-deutsche_customers": 10,
      "public.mito-deutsche_session": 3,
      "drizzle.__drizzle_migrations": 20,
    }
    expect(
      compareCounts(before, { ...before, "public.mito-deutsche_session": 0 }, [
        "mito-deutsche_session",
      ])
    ).toEqual([])
    expect(
      compareCounts(
        before,
        {
          "public.mito-deutsche_customers": 9,
          "public.mito-deutsche_session": 3,
        },
        ["mito-deutsche_session"]
      )
    ).toEqual([
      "righe di drizzle.__drizzle_migrations: tabella assente, attese 20",
      "righe di public.mito-deutsche_customers: 9, attese 10",
      "righe di public.mito-deutsche_session: 3, attese 0",
    ])
  })
})
