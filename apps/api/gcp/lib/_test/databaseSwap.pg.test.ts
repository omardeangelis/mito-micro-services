import postgres from "postgres"
import { afterEach, describe, expect, it } from "vitest"
import { localConnection } from "@mito/db/localDsn"
import { extraDatabase, hasTestDatabase, testDatabaseName } from "@/test/pg"
import { swapDatabases } from "../databaseSwap"

const names = {
  live: `${testDatabaseName}_live`,
  copy: `${testDatabaseName}_copy`,
  prev: `${testDatabaseName}_prev`,
  off: `${testDatabaseName}_off`,
}

const connect = (database: string) =>
  postgres({
    ...localConnection(process.env.TEST_DATABASE_URL!),
    database,
    max: 1,
    onnotice: () => undefined,
  })

/** What the database says it is: the marker written when it was created. */
async function marker(database: string) {
  const sql = connect(database)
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

let server: postgres.Sql | undefined

afterEach(async () => {
  if (!server) return
  for (const name of Object.values(names)) {
    await server.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
  }
})

describe.skipIf(!hasTestDatabase)("swapDatabases", () => {
  it("puts the copy in place of the live database, and the rollback puts it back", async () => {
    // A connection to another database of the server, as the script's
    server = (await extraDatabase()).client
    for (const name of [names.live, names.copy]) {
      await server.unsafe(`CREATE DATABASE "${name}"`)
      const sql = connect(name)
      await sql`CREATE TABLE marker (name text)`
      await sql`INSERT INTO marker VALUES (${name})`
      await sql.end()
    }
    // The backend, connected to the live database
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

  it("stops before touching anything when a name is wrong", async () => {
    server = (await extraDatabase()).client
    await server.unsafe(`CREATE DATABASE "${names.live}"`)
    await server.unsafe(`CREATE DATABASE "${names.prev}"`)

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
