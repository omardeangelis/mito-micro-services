import { randomBytes } from "crypto"
import path from "path"
import postgres from "postgres"
import { and, asc, eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import { localConnection } from "@mito/db/localDsn"
import { migrateWithPushedSchema } from "@mito/db/pushedSchema"
import * as schema from "@mito/db/schema/index"

const MIGRATIONS_FOLDER = path.resolve(
  __dirname,
  "../../packages/db/migrations"
)

const dsn = process.env.TEST_DATABASE_URL

/**
 * Whether the `*.pg.test.ts` files run. Without `TEST_DATABASE_URL` they are
 * skipped (`describe.skipIf(!hasTestDatabase)`), except in CI, where
 * `pg.setup.ts` fails them.
 */
export const hasTestDatabase = Boolean(dsn)

// A DSN that isn't local stops here, before anything connects
const server = dsn ? localConnection(dsn) : undefined

/**
 * The database of this test file: created by `migrateUpTo` on the server of
 * `TEST_DATABASE_URL`, dropped after the file (`pg.setup.ts`). The tests never
 * work on the DSN's own database, so their `TRUNCATE` can't reach one with
 * data, such as `mito_local`.
 */
export const testDatabaseName = `mito_test_${randomBytes(6).toString("hex")}`

const connect = (database: string, max: number) =>
  postgres({
    ...server!,
    database,
    max,
    onnotice: () => undefined,
    // As the PGlite harness: DATE() of a timestamptz depends on it
    connection: { TimeZone: "UTC" },
  })

/** Stands in for the pool and its Drizzle client when there is no database. */
const unset = <T>() =>
  new Proxy(
    {},
    {
      get() {
        throw new Error("TEST_DATABASE_URL is not set")
      },
    }
  ) as T

/**
 * A pool on the test database, standing in for `@mito/db` in
 * `*.pg.test.ts` files: calls made together take different connections, as in
 * production. It connects on the first query.
 */
export const pgClient = server
  ? connect(testDatabaseName, 10)
  : unset<ReturnType<typeof postgres>>()
export const pgDb = server
  ? drizzle(pgClient, { schema })
  : unset<ReturnType<typeof drizzle<typeof schema>>>()

let created = false

/** Runs `run` on the DSN's own database, to create or drop the test one. */
async function onServer(run: (sql: postgres.Sql) => Promise<unknown>) {
  const sql = connect(server!.database, 1)
  try {
    await run(sql)
  } finally {
    await sql.end()
  }
}

/** Creates the test database, empty, once. `migrateUpTo` calls it. */
export async function createTestDatabase() {
  if (created) return
  await onServer((sql) => sql`CREATE DATABASE ${sql(testDatabaseName)}`)
  created = true
}

/**
 * Creates the test database and applies the repo migrations with the pushed
 * schema production has, as `migrateUpTo` of `@/test/db`: all of them, or
 * only up to `tag`. Call it in `beforeAll`.
 */
export async function migrateUpTo(tag?: string) {
  await createTestDatabase()
  await migrateWithPushedSchema({
    folder: MIGRATIONS_FOLDER,
    upTo: tag,
    migrate: (migrationsFolder) => migrate(pgDb, { migrationsFolder }),
    exec: (sql) => pgClient.unsafe(sql),
  })
}

const extras: { name: string; client: postgres.Sql }[] = []

/**
 * Another database on the test server, empty or a copy of `template` (whose
 * clients must be closed first: Postgres copies only a database nobody is
 * connected to), for tests that compare two. Dropped after the file, with the
 * test database.
 */
export async function extraDatabase({ template }: { template?: string } = {}) {
  const name = `${testDatabaseName}_${extras.length + 1}`
  await onServer((sql) =>
    template
      ? sql`CREATE DATABASE ${sql(name)} TEMPLATE ${sql(template)}`
      : sql`CREATE DATABASE ${sql(name)}`
  )
  const extra = { name, client: connect(name, 2) }
  extras.push(extra)
  return extra
}

/**
 * Applies every repo migration, with the pushed schema production has, to an
 * extra database, as `migrateUpTo` to the test one.
 */
export async function migrateExtra(client: postgres.Sql) {
  await migrateWithPushedSchema({
    folder: MIGRATIONS_FOLDER,
    migrate: (migrationsFolder) =>
      migrate(drizzle(client), { migrationsFolder }),
    exec: (sql) => client.unsafe(sql),
  })
}

/** A new client on an extra database whose client a test closed. */
export function reconnect(extra: { name: string; client: postgres.Sql }) {
  extra.client = connect(extra.name, 2)
  return extra.client
}

/** Closes the pools and drops the test databases, if they were created. */
export async function dropTestDatabase() {
  // A test that failed may leave a connection busy: close them all
  for (const { name, client } of extras.splice(0)) {
    await client.end({ timeout: 1 })
    await onServer(
      (sql) => sql`DROP DATABASE IF EXISTS ${sql(name)} WITH (FORCE)`
    )
  }
  if (!created) return
  await pgClient.end({ timeout: 1 })
  await onServer(
    (sql) => sql`DROP DATABASE IF EXISTS ${sql(testDatabaseName)} WITH (FORCE)`
  )
  created = false
}

/**
 * Empties every table of the `public` schema, then writes the
 * `calls_registry` row of `app_milestone` at 9999-12-31: the rows written
 * before it count with the old rule, and the `call` rows count whatever the
 * instant (the same as `resetDb` of src/test/db.ts).
 */
export async function resetDb() {
  const tables = await pgClient<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
  if (tables.length === 0) return
  await pgClient.unsafe(
    `TRUNCATE ${tables.map(({ tablename }) => `"public"."${tablename}"`).join(", ")} RESTART IDENTITY CASCADE`
  )
  if (
    tables.some(({ tablename }) => tablename === "mito-deutsche_app_milestone")
  ) {
    await pgClient.unsafe(
      `INSERT INTO "public"."mito-deutsche_app_milestone" (name, at) VALUES ('calls_registry', '9999-12-31T00:00:00Z')`
    )
  }
}

/** The customer's active tasks, oldest first. */
export const activeTasksOf = (customerId: string) =>
  pgDb
    .select()
    .from(schema.task)
    .where(
      and(
        eq(schema.task.customerId, customerId),
        eq(schema.task.isActive, true)
      )
    )
    .orderBy(asc(schema.task.id))

/** The connections of the hold* helpers still in their transaction. */
const held = new Set<postgres.Sql>()

/**
 * Opens a transaction of the test on a connection of its own and runs `lock`
 * in it; returns once `lock` holds what it locks. `release` commits it, and a
 * test that ends before calling `release` (a failure, a timeout) has its
 * connection closed by `releaseHeldLocks` after it: the transaction rolls back
 * and its locks can't block the next test's `resetDb`.
 */
async function holdInTransaction(
  lock: (db: ReturnType<typeof drizzle<typeof schema>>) => Promise<void>
) {
  // One connection: postgres.js then takes a BEGIN outside `begin`
  const client = connect(testDatabaseName, 1)
  const db = drizzle(client, { schema })
  held.add(client)
  try {
    await client`BEGIN`
    await lock(db)
  } catch (error) {
    held.delete(client)
    await client.end()
    throw error
  }
  return {
    db,
    /** Commits the test's transaction, which frees the lock. */
    release: async () => {
      await client`COMMIT`
      held.delete(client)
      await client.end()
    },
  }
}

/**
 * Closes the connections of the hold* helpers that a test left in their
 * transaction, rolling it back. `pg.setup.ts` calls it after each test.
 */
export async function releaseHeldLocks() {
  const left = [...held]
  held.clear()
  await Promise.all(left.map((client) => client.end({ timeout: 1 })))
}

/**
 * Locks the customer's row from a transaction of the test, on a connection of
 * its own, as `lockCustomer` does: a call that locks the same customer waits
 * until `release`. `db` writes inside that transaction, as a colleague's call
 * holding the lock would.
 */
export const holdCustomerLock = (customerId: string) =>
  holdInTransaction(async (db) => {
    const [customer] = await db
      .select({ id: schema.customers.id })
      .from(schema.customers)
      .where(eq(schema.customers.id, customerId))
      .for("update")
    if (!customer) throw new Error(`No customer ${customerId} to lock`)
  })

/**
 * Locks the practice's row from a transaction of the test, on a connection of
 * its own: a call that locks or updates the same practice waits until
 * `release`.
 */
export const holdPracticeLock = (praticaId: string) =>
  holdInTransaction(async (db) => {
    const [practice] = await db
      .select({ praticaId: schema.practices.praticaId })
      .from(schema.practices)
      .where(eq(schema.practices.praticaId, praticaId))
      .for("update")
    if (!practice) throw new Error(`No practice ${praticaId} to lock`)
  })

/**
 * Locks the import run's row (a Wave) `FOR UPDATE` from a transaction of the
 * test, on a connection of its own: a call that locks the same run waits
 * until `release`.
 */
export const holdImportRunLock = (runId: number) =>
  holdInTransaction(async (db) => {
    const [run] = await db
      .select({ id: schema.importRun.id })
      .from(schema.importRun)
      .where(eq(schema.importRun.id, runId))
      .for("update")
    if (!run) throw new Error(`No import run ${runId} to lock`)
  })

/**
 * Disables the user from a transaction of the test, on a connection of its
 * own, after locking its row `FOR UPDATE` as a deactivation does: a call that
 * locks the same user waits until `release`, then reads it disabled.
 */
export const holdUserDisabling = (userId: string) =>
  holdInTransaction(async (db) => {
    const [user] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .for("update")
    if (!user) throw new Error(`No user ${userId} to lock`)
    await db
      .update(schema.users)
      .set({ disabledAt: new Date() })
      .where(eq(schema.users.id, userId))
  })

/**
 * Waits until `n` backends of the test database wait for a lock, so the calls
 * a test started are queued behind `holdCustomerLock`. Fails after `timeoutMs`.
 */
export async function waitUntilBlocked(n: number, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const [row] = await pgClient<{ waiting: number }[]>`
      SELECT count(*)::int AS waiting FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`
    if (row!.waiting >= n) return
    if (Date.now() > deadline) {
      throw new Error(
        `${row!.waiting} of ${n} backends waiting for a lock after ${timeoutMs} ms`
      )
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}
