import { setTimeout as sleep } from "node:timers/promises"
import type postgres from "postgres"

// The swap of the database the backend uses (`mito`) with another one of the
// same instance, by renaming both: the copy of production for staging goes in
// as `mito`, the database it replaces stays as `mito_prev_<stamp>`, and the
// rollback is the same swap the other way. Postgres renames a database only
// when nobody is connected to it, and the backend reconnects at once: the
// database stops taking connections (CONNECTION LIMIT 0, which binds every
// role but the superusers, and mito_app isn't one on Cloud SQL), the client
// sessions of its own role are closed, then it is renamed. Run it connected
// to another database (`postgres`), as the owner of both.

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
 * instance, as a role that isn't a superuser (mito_app on Cloud SQL). It
 * closes only its own role's client sessions on `live`: Postgres refuses a
 * role without superuser the sessions of the superusers (Cloud SQL's own) and
 * of the other roles, and those, like a session that reconnects meanwhile,
 * make the rename fail with 55006. It tries `attempts` times; whatever stops
 * it, `live` takes connections again (CONNECTION LIMIT -1) unless the swap
 * completed, and the error says so. `signal` (a Ctrl-C) stops it before its
 * next statement or during its pause; once `live` is renamed it goes on to the
 * end, a moment.
 */
export async function swapDatabases(
  server: postgres.Sql,
  swap: Swap,
  {
    attempts = 10,
    pause = 1000,
    signal,
  }: { attempts?: number; pause?: number; signal?: AbortSignal } = {}
) {
  const stopIfAborted = () => {
    if (signal?.aborted) {
      throw new Error(`Scambio interrotto, ${swap.live} resta com'era`)
    }
  }
  stopIfAborted()
  const [incoming] =
    await server`SELECT 1 FROM pg_database WHERE datname = ${swap.in}`
  if (!incoming) throw new Error(`Il database ${swap.in} non esiste`)
  const [taken] =
    await server`SELECT 1 FROM pg_database WHERE datname = ${swap.out}`
  if (taken) throw new Error(`Il database ${swap.out} esiste già`)
  const [takeOut, bringIn, open] = swapSql(swap)
  stopIfAborted()
  await server.unsafe(`ALTER DATABASE ${id(swap.live)} CONNECTION LIMIT 0`)
  let done = false
  try {
    let last: unknown
    for (let attempt = 1; attempt <= attempts; attempt++) {
      stopIfAborted()
      await server`
        SELECT pg_terminate_backend(pid) FROM pg_stat_activity
        WHERE datname = ${swap.live} AND pid <> pg_backend_pid()
          AND backend_type = 'client backend' AND usename = current_user`
      stopIfAborted()
      try {
        await server.unsafe(takeOut!)
      } catch (error) {
        last = error
        // 55006: someone is still connected; anything else won't pass
        if ((error as { code?: string }).code !== "55006") break
        await sleep(pause, undefined, { signal }).catch(() => undefined)
        continue
      }
      try {
        await server.unsafe(bringIn!)
      } catch (error) {
        last = error
        await server.unsafe(
          `ALTER DATABASE ${id(swap.out)} RENAME TO ${id(swap.live)}`
        )
        break
      }
      await server.unsafe(open!)
      done = true
      return
    }
    throw new Error(`Scambio non riuscito, ${swap.live} resta com'era`, {
      cause: last,
    })
  } finally {
    if (!done) await reopen(server, swap.live)
  }
}

/**
 * After a swap stopped by a Ctrl-C, once it has settled, from another
 * connection: stops a statement of the swap still running (a rename is
 * transactional: it is undone), puts
 * `live` back if the swap had renamed it to `out` and not yet replaced it, and
 * lets `live` take connections again. Says where the swap stopped: "prima"
 * (nothing changed), "rimesso" (`live` renamed back), "fatto" (the swap had
 * completed), "assente" (no `live` and no `out`: to look at by hand).
 */
export async function recoverSwap(server: postgres.Sql, swap: Swap) {
  await server`
    SELECT pg_terminate_backend(pid) FROM pg_stat_activity
    WHERE usename = current_user AND pid <> pg_backend_pid()
      AND backend_type = 'client backend' AND state = 'active'
      AND query ILIKE 'ALTER DATABASE%'`
  const present = await server<{ datname: string }[]>`
    SELECT datname FROM pg_database
    WHERE datname IN (${swap.live}, ${swap.out}, ${swap.in})`
  const names = new Set(present.map(({ datname }) => datname))
  if (!names.has(swap.live)) {
    if (!names.has(swap.out)) return "assente" as const
    await server.unsafe(
      `ALTER DATABASE ${id(swap.out)} RENAME TO ${id(swap.live)}`
    )
    await reopen(server, swap.live)
    return "rimesso" as const
  }
  await reopen(server, swap.live)
  return names.has(swap.in) ? ("prima" as const) : ("fatto" as const)
}

/**
 * `live` takes connections again: on every way out of a swap that didn't
 * complete. A database that isn't there is left alone.
 */
export async function reopen(server: postgres.Sql, live: string) {
  const [exists] =
    await server`SELECT 1 FROM pg_database WHERE datname = ${live}`
  if (exists) {
    await server.unsafe(`ALTER DATABASE ${id(live)} CONNECTION LIMIT -1`)
  }
}
