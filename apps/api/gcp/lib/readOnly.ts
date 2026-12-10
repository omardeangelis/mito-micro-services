import type postgres from "postgres"

// Supabase in read-only mode for the window (F3 of
// brain/chore/runbook-finestra-prod.md): the new transactions of the app's
// role are read-only, and its open sessions are closed, so the pooler opens
// new ones, read-only. `ALTER ROLE`, not `ALTER DATABASE`: a role can always
// change its own settings, and the copy check compares the database's
// settings, which stay as they are. Each function takes a connection of its
// own: the setting applies to the sessions that start after it.

/** The role of the app on Supabase. */
export const APP_ROLE = "postgres"

/** Postgres's error for a write in a read-only transaction. */
const READ_ONLY_SQL_TRANSACTION = "25006"

export type ReadOnlyStatus = {
  /** `default_transaction_read_only` of this new session. */
  readOnly: boolean
  /** Whether a write (an UPDATE of nothing) was refused. */
  writeRefused: boolean
  /** The other sessions of the role running a query now. */
  activeSessions: number
}

const id = (name: string) => `"${name.replaceAll('"', '""')}"`

/**
 * Makes the role's new transactions read-only and closes its other client
 * sessions. Returns how many it closed.
 */
export async function setReadOnly(sql: postgres.Sql, role = APP_ROLE) {
  // READ WRITE: the session may already be read-only, from an earlier `on`
  await sql.begin("read write", (tx) =>
    tx.unsafe(`ALTER ROLE ${id(role)} SET default_transaction_read_only = on`)
  )
  return terminateSessions(sql, role)
}

/** Makes the role's new transactions writable again. */
export async function setReadWrite(sql: postgres.Sql, role = APP_ROLE) {
  // A read-only session refuses ALTER ROLE unless the transaction says READ
  // WRITE
  await sql.begin("read write", (tx) =>
    tx.unsafe(`ALTER ROLE ${id(role)} RESET default_transaction_read_only`)
  )
}

/** Closes the role's other client sessions; returns how many. */
export async function terminateSessions(sql: postgres.Sql, role = APP_ROLE) {
  const [row] = await sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM (
      SELECT pg_terminate_backend(pid) FROM pg_stat_activity
      WHERE usename = ${role} AND pid <> pg_backend_pid()
        AND backend_type = 'client backend'
    ) terminated`
  return row!.n
}

/**
 * What a new session of the role sees: call it on a connection opened after
 * `setReadOnly` or `setReadWrite`. The write is an UPDATE of no row of
 * `table`: refused when read-only, harmless otherwise.
 */
export async function readOnlyStatus(
  sql: postgres.Sql,
  { role = APP_ROLE, table = "mito-deutsche_customers" } = {}
): Promise<ReadOnlyStatus> {
  const [setting] = await sql<{ default_transaction_read_only: string }[]>`
    SHOW default_transaction_read_only`
  let writeRefused = false
  try {
    await sql.unsafe(`UPDATE ${id(table)} SET id = id WHERE false`)
  } catch (error) {
    if ((error as { code?: string }).code !== READ_ONLY_SQL_TRANSACTION) {
      throw error
    }
    writeRefused = true
  }
  const [active] = await sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM pg_stat_activity
    WHERE usename = ${role} AND pid <> pg_backend_pid() AND state = 'active'`
  return {
    readOnly: setting!.default_transaction_read_only === "on",
    writeRefused,
    activeSessions: active!.n,
  }
}

/** Whether the status is the one `mode` wants. */
export function statusAsExpected(status: ReadOnlyStatus, mode: "on" | "off") {
  return mode === "on"
    ? status.readOnly && status.writeRefused
    : !status.readOnly && !status.writeRefused
}

/** The status in one line, in Italian. */
export function describeStatus(status: ReadOnlyStatus) {
  return [
    `default_transaction_read_only = ${status.readOnly ? "on" : "off"}`,
    status.writeRefused ? "scrittura rifiutata" : "scrittura accettata",
    `${status.activeSessions} sessioni attive oltre a questa`,
  ].join("; ")
}
