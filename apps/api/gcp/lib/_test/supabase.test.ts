import { describe, expect, it } from "vitest"
import {
  type EnvFiles,
  projectRef,
  supabaseDatabase,
  timeZoneSetting,
  utcStamp,
} from "../supabase"

const POOLER = (ref: string) =>
  `postgres://postgres.${ref}@aws-0-eu-central-1.pooler.supabase.com:6543/postgres`

/** Env files in memory: `null` for one that exists but sets nothing. */
const files = (
  contents: Record<string, Record<string, string> | null>
): EnvFiles => ({
  exists: (file) => file in contents,
  read: (file) => (file in contents ? (contents[file] ?? {}) : undefined),
})

const database = (ref: string) => ({
  SUPABASE_DB_CONNECTION_STRING: POOLER(ref),
  SUPABASE_MITO_PSW: "secret",
})

describe("projectRef", () => {
  it("reads the project from the pooler's user or the direct host", () => {
    expect(projectRef(POOLER("abc123"))).toBe("abc123")
    expect(
      projectRef("postgres://postgres@db.xyz789.supabase.co:5432/postgres")
    ).toBe("xyz789")
  })

  it("finds none in a DSN of another server or in garbage", () => {
    expect(
      projectRef("postgres://mito_app@127.0.0.1:54330/mito")
    ).toBeUndefined()
    expect(projectRef("not a url")).toBeUndefined()
  })
})

describe("supabaseDatabase", () => {
  it("takes production from .env.prod.local only, with its direct host", () => {
    const db = supabaseDatabase(
      "prod",
      files({
        ".env.prod.local": database("prodref"),
        ".env.development.local": database("devref"),
        ".env": database("other"),
      })
    )
    expect(db).toEqual({
      target: "prod",
      file: ".env.prod.local",
      ref: "prodref",
      password: "secret",
      directHost: "db.prodref.supabase.co",
    })
  })

  it("stops while .env.production.local exists", () => {
    expect(() =>
      supabaseDatabase(
        "prod",
        files({
          ".env.prod.local": database("prodref"),
          ".env.production.local": null,
        })
      )
    ).toThrow(/Rinomina .env.production.local/)
  })

  it("stops without the file, one of its keys or a Supabase project", () => {
    expect(() => supabaseDatabase("prod", files({}))).toThrow(
      /.env.prod.local non trovato/
    )
    expect(() =>
      supabaseDatabase(
        "prod",
        files({
          ".env.prod.local": { SUPABASE_DB_CONNECTION_STRING: POOLER("p") },
        })
      )
    ).toThrow(/non imposta/)
    expect(() =>
      supabaseDatabase(
        "prod",
        files({
          ".env.prod.local": {
            SUPABASE_DB_CONNECTION_STRING: "postgres://u@localhost/x",
            SUPABASE_MITO_PSW: "secret",
          },
        })
      )
    ).toThrow(/non nomina un progetto/)
  })

  it("stops when production and development are the same project", () => {
    expect(() =>
      supabaseDatabase(
        "prod",
        files({
          ".env.prod.local": database("same"),
          ".env.development.local": database("same"),
        })
      )
    ).toThrow(/stesso progetto/)
  })

  it("takes development from .env.development.local, unless .env or .env.prod.local name it", () => {
    expect(
      supabaseDatabase(
        "dev",
        files({
          ".env.development.local": database("devref"),
          ".env.prod.local": database("prodref"),
        })
      ).directHost
    ).toBe("db.devref.supabase.co")
    for (const other of [".env", ".env.prod.local"]) {
      expect(() =>
        supabaseDatabase(
          "dev",
          files({
            ".env.development.local": database("prodref"),
            [other]: database("prodref"),
          })
        )
      ).toThrow(/stesso progetto/)
    }
  })
})

describe("timeZoneSetting", () => {
  it("finds the TimeZone among the database's settings", () => {
    expect(
      timeZoneSetting(["search_path=public", "TimeZone=Europe/Rome"])
    ).toBe("Europe/Rome")
    expect(timeZoneSetting(["timezone=UTC"])).toBe("UTC")
    expect(timeZoneSetting(["statement_timeout=0"])).toBeUndefined()
  })
})

describe("utcStamp", () => {
  it("writes the minute in UTC, sortable", () => {
    expect(utcStamp(new Date("2026-12-10T18:30:59.999Z"))).toBe("202612101830")
  })
})
