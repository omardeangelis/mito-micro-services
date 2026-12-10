import { setTimeout as sleep } from "node:timers/promises"
import type postgres from "postgres"

// The swap of the database the backend uses (`mito`) with another one of the
// same instance, by renaming both: the copy of production for staging goes in
// as `mito`, the database it replaces stays as `mito_prev_<stamp>`, and the
// rollback is the same swap the other way. Postgres renames a database only
// when nobody is connected to it, and the backend reconnects at once: the
// database stops taking connections (CONNECTION LIMIT 0, which binds every
// role but the superusers, and mito_app isn't one on Cloud SQL), its sessions
// are closed, then it is renamed. Run it connected to another database
// (`postgres`), as the owner of both.

/** The names: `live` is renamed to `out`, then `in` to `live`. */
export type Swap = { live: string; out: string; in: string }

const id = (name: string) => `"${name.replaceAll('"', '""')}"`

/** The name of the copy of production, before the swap. */
export const copyName = (stamp: string) => `mito_s5_${stamp}`
/** The name of the database the copy replaced. */
export const previousName = (stamp: string) => `mito_prev_${stamp}`
/** The name of a copy taken out by the rollback. */
export const rolledBackName = (stamp: string) => `mito_off_${stamp}`

/** The most recent database the swap left aside, for the rollback. */
export function latestPrevious(names: readonly string[]) {
  return names
    .filter((name) => /^mito_prev_\d{12}$/.test(name))
    .sort()
    .at(-1)
}

/** The statements of the swap, once nobody is connected to `live`. */
export function swapSql({ live, out, in: incoming }: Swap) {
  return [
    `ALTER DATABASE ${id(live)} RENAME TO ${id(out)}`,
    `ALTER DATABASE ${id(incoming)} RENAME TO ${id(live)}`,
    `ALTER DATABASE ${id(live)} CONNECTION LIMIT -1`,
  ]
}

/**
 * Swaps the databases with `server`, a connection to another database of the
 * instance. Tries `attempts` times: a session may still hold `live` for a
 * moment (Cloud SQL's own, which mito_app can't close). If it never manages,
 * `live` takes connections again and the error says so.
 */
export async function swapDatabases(
  server: postgres.Sql,
  swap: Swap,
  { attempts = 10, pause = 1000 } = {}
) {
  const [incoming] = await server`
    SELECT 1 FROM pg_database WHERE datname = ${swap.in}`
  if (!incoming) throw new Error(`Il database ${swap.in} non esiste`)
  const [taken] = await server`
    SELECT 1 FROM pg_database WHERE datname = ${swap.out}`
  if (taken) throw new Error(`Il database ${swap.out} esiste già`)

  await server.unsafe(`ALTER DATABASE ${id(swap.live)} CONNECTION LIMIT 0`)
  let last: unknown
  for (let attempt = 1; attempt <= attempts; attempt++) {
    await server`
      SELECT pg_terminate_backend(pid) FROM pg_stat_activity
      WHERE datname = ${swap.live} AND pid <> pg_backend_pid()`
    const [takeOut, bringIn, open] = swapSql(swap)
    try {
      // It fails while somebody is connected: nothing changed
      await server.unsafe(takeOut!)
    } catch (error) {
      last = error
      if ((error as { code?: string }).code !== "55006") break
      await sleep(pause)
      continue
    }
    try {
      await server.unsafe(bringIn!)
    } catch (error) {
      // Back as it was
      await server.unsafe(
        `ALTER DATABASE ${id(swap.out)} RENAME TO ${id(swap.live)}`
      )
      last = error
      break
    }
    await server.unsafe(open!)
    return
  }
  await server.unsafe(`ALTER DATABASE ${id(swap.live)} CONNECTION LIMIT -1`)
  throw new Error(`Scambio non riuscito, ${swap.live} resta com'era`, {
    cause: last,
  })
}
