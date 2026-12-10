import { randomBytes } from "node:crypto"
import postgres from "postgres"
import { describe, expect, it } from "vitest"
import { localConnection } from "@mito/db/localDsn"
import { extraDatabase, hasTestDatabase } from "@/test/pg"
import { migrateDatabase } from "@/server/db/scripts/localDb"
import {
  readOnlyStatus,
  setReadOnly,
  setReadWrite,
  statusAsExpected,
} from "../readOnly"

// On a role of its own, in place of Supabase's `postgres`: ALTER ROLE changes
// the whole server's sessions of that role
describe.skipIf(!hasTestDatabase)("Supabase in sola lettura", () => {
  it("on makes the role's new sessions read-only and closes the open ones; off undoes it", async () => {
    const database = await extraDatabase()
    await migrateDatabase(database.client)
    const role = `mito_ro_${randomBytes(4).toString("hex")}`
    const password = randomBytes(12).toString("hex")
    await database.client.unsafe(
      `CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`
    )
    await database.client.unsafe(
      `GRANT SELECT, UPDATE ON ALL TABLES IN SCHEMA public TO "${role}"`
    )
    const session = () =>
      postgres({
        ...localConnection(process.env.TEST_DATABASE_URL!),
        user: role,
        password,
        database: database.name,
        max: 1,
        onnotice: () => undefined,
      })
    const opened: postgres.Sql[] = []
    const open = () => {
      const sql = session()
      opened.push(sql)
      return sql
    }

    try {
      const app = open()
      await app`SELECT 1`

      expect(await setReadOnly(open(), role)).toBe(1)
      const on = await readOnlyStatus(open(), { role })
      expect(on).toEqual({
        readOnly: true,
        writeRefused: true,
        activeSessions: 0,
      })
      expect(statusAsExpected(on, "on")).toBe(true)
      expect(statusAsExpected(on, "off")).toBe(false)

      // From a read-only session, as the rollback runs it
      await setReadWrite(open(), role)
      const off = await readOnlyStatus(open(), { role })
      expect(off).toMatchObject({ readOnly: false, writeRefused: false })
      expect(statusAsExpected(off, "off")).toBe(true)
    } finally {
      for (const sql of opened) await sql.end({ timeout: 1 })
      await database.client.unsafe(`DROP OWNED BY "${role}"`)
      await database.client.unsafe(`DROP ROLE "${role}"`)
    }
  })
})
