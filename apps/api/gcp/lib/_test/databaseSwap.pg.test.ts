import { randomBytes } from "node:crypto"
import postgres from "postgres"
import { afterEach, describe, expect, it } from "vitest"
import { localConnection } from "@mito/db/localDsn"
import { extraDatabase, hasTestDatabase, testDatabaseName } from "@/test/pg"
import { recoverSwap, swapDatabases } from "../databaseSwap"

const names = {
  live: `${testDatabaseName}_live`,
  copy: `${testDatabaseName}_copy`,
  prev: `${testDatabaseName}_prev`,
  off: `${testDatabaseName}_off`,
}

// The swap runs as a role that can create databases and is no superuser, as
// mito_app on Cloud SQL
const role = `mito_swap_${randomBytes(4).toString("hex")}`
const password = randomBytes(12).toString("hex")

/** A connection to `database`: as the role, or as the superuser. */
const connect = (database: string, as: "role" | "superuser" = "role") =>
  postgres({
    ...localConnection(process.env.TEST_DATABASE_URL!),
    database,
    ...(as === "role" ? { user: role, password } : {}),
    max: 1,
    onnotice: () => undefined,
  })

/** What the database says it is: the marker written when it was created. */
async function marker(database: string) {
  const sql = connect(database, "superuser")
  try {
    const [row] = await sql<{ name: string }[]>`SELECT name FROM marker`
    return row!.name
  } finally {
    await sql.end()
  }
}

async function connectionLimit(server: postgres.Sql, database: string) {
  const [row] = await server<{ limit: number }[]>`
    SELECT datconnlimit AS limit FROM pg_database WHERE datname = ${database}`
  return row?.limit
}

let admin: postgres.Sql | undefined
let server: postgres.Sql | undefined

/**
 * The role, and `server`: its connection to another database of the server,
 * as the script's. The role creates and so owns the databases.
 */
async function setUp(...databases: string[]) {
  const database = await extraDatabase()
  admin = database.client
  await admin.unsafe(
    `CREATE ROLE "${role}" LOGIN CREATEDB NOSUPERUSER PASSWORD '${password}'`
  )
  server = connect(database.name)
  for (const name of databases) {
    await server.unsafe(`CREATE DATABASE "${name}"`)
    const sql = connect(name)
    await sql`CREATE TABLE marker (name text)`
    await sql`INSERT INTO marker VALUES (${name})`
    await sql.end()
  }
  return server
}

afterEach(async () => {
  await server?.end()
  server = undefined
  if (!admin) return
  for (const name of Object.values(names)) {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
  }
  await admin.unsafe(`DROP ROLE IF EXISTS "${role}"`)
  admin = undefined
})

describe.skipIf(!hasTestDatabase)("swapDatabases", () => {
  it("puts the copy in place of the live database, and the rollback puts it back", async () => {
    const server = await setUp(names.live, names.copy)
    // The backend, connected to the live database as the same role
    const backend = connect(names.live)
    await backend`SELECT 1`

    await swapDatabases(
      server,
      { live: names.live, out: names.prev, in: names.copy },
      { pause: 10 }
    )
    expect(await marker(names.live)).toBe(names.copy)
    expect(await marker(names.prev)).toBe(names.live)
    expect(await connectionLimit(server, names.live)).toBe(-1)
    // The one taken out takes no more connections
    expect(await connectionLimit(server, names.prev)).toBe(0)
    expect(await connectionLimit(server, names.copy)).toBeUndefined()
    await backend.end({ timeout: 1 })

    await swapDatabases(
      server,
      { live: names.live, out: names.off, in: names.prev },
      { pause: 10 }
    )
    expect(await marker(names.live)).toBe(names.live)
    expect(await connectionLimit(server, names.live)).toBe(-1)
    expect(await marker(names.off)).toBe(names.copy)
  })

  it("gives the live database back its connections when a superuser's session holds it", async () => {
    const server = await setUp(names.live, names.copy)
    // A session the role can't close, as Cloud SQL's own
    const held = connect(names.live, "superuser")
    await held`SELECT 1`
    try {
      const error = await swapDatabases(
        server,
        { live: names.live, out: names.prev, in: names.copy },
        // Postgres waits 5 s for the sessions to go before each refusal
        { attempts: 1, pause: 10 }
      ).catch((error: unknown) => error)

      expect(error).toBeInstanceOf(Error)
      expect((error as Error).message).toBe(
        `Scambio non riuscito, ${names.live} resta com'era`
      )
      expect((error as Error).cause).toMatchObject({ code: "55006" })
      expect(await connectionLimit(server, names.live)).toBe(-1)
      expect(await marker(names.live)).toBe(names.live)
      expect(await connectionLimit(server, names.prev)).toBeUndefined()
      // The superuser's session is still there
      expect(await held`SELECT 1 AS ok`).toEqual([{ ok: 1 }])
    } finally {
      await held.end({ timeout: 1 })
    }
  }, 60_000)

  it("stops at its next statement on a Ctrl-C, giving the live database back its connections", async () => {
    const server = await setUp(names.live, names.copy)
    const held = connect(names.live, "superuser")
    await held`SELECT 1`
    try {
      const abort = new AbortController()
      const started = Date.now()
      const swapping = swapDatabases(
        server,
        { live: names.live, out: names.prev, in: names.copy },
        { attempts: 10, pause: 10, signal: abort.signal }
      ).catch((error: unknown) => error)
      setTimeout(() => abort.abort(), 500)

      const error = await swapping
      expect((error as Error).message).toBe(
        `Scambio interrotto, ${names.live} resta com'era`
      )
      // The attempt under way (Postgres waits 5 s before refusing), not ten
      expect(Date.now() - started).toBeLessThan(20_000)
      expect(await connectionLimit(server, names.live)).toBe(-1)
      expect(await marker(names.live)).toBe(names.live)
      expect(await connectionLimit(server, names.prev)).toBeUndefined()
    } finally {
      await held.end({ timeout: 1 })
    }
  }, 60_000)

  it("after a Ctrl-C, puts the live database back and reopens it", async () => {
    const server = await setUp(names.live, names.copy)
    const swap = { live: names.live, out: names.prev, in: names.copy }

    // Stopped after closing the live database
    await server.unsafe(`ALTER DATABASE "${names.live}" CONNECTION LIMIT 0`)
    expect(await recoverSwap(server, swap)).toBe("prima")
    expect(await connectionLimit(server, names.live)).toBe(-1)

    // Stopped after renaming it, before the copy took its place
    await server.unsafe(`ALTER DATABASE "${names.live}" CONNECTION LIMIT 0`)
    await server.unsafe(
      `ALTER DATABASE "${names.live}" RENAME TO "${names.prev}"`
    )
    expect(await recoverSwap(server, swap)).toBe("rimesso")
    expect(await marker(names.live)).toBe(names.live)
    expect(await connectionLimit(server, names.live)).toBe(-1)
    expect(await connectionLimit(server, names.prev)).toBeUndefined()

    // Stopped once the swap was done
    await swapDatabases(server, swap, { pause: 10 })
    expect(await recoverSwap(server, swap)).toBe("fatto")
    expect(await marker(names.live)).toBe(names.copy)
  })

  it("stops before touching anything when a name is wrong", async () => {
    const server = await setUp(names.live, names.prev)

    await expect(
      swapDatabases(server, {
        live: names.live,
        out: names.off,
        in: names.copy,
      })
    ).rejects.toThrow(`Il database ${names.copy} non esiste`)
    await expect(
      swapDatabases(server, {
        live: names.live,
        out: names.prev,
        in: names.prev,
      })
    ).rejects.toThrow(`Il database ${names.prev} esiste già`)
    expect(await connectionLimit(server, names.live)).toBe(-1)
  })
})
