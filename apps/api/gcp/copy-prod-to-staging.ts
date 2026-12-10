// Copies the production data into staging, sanitized (S5 of
// brain/chore/migrazione-gcp.md), so the client can try staging on them. Only
// Leonardo runs it, by hand, from the repo root on a checkout of origin/dev,
// with Docker running and gcloud logged in:
//   pnpm exec tsx apps/api/gcp/copy-prod-to-staging.ts [--keep-customer-data]
//   pnpm exec tsx apps/api/gcp/copy-prod-to-staging.ts --print-sql [--keep-customer-data]
//   pnpm exec tsx apps/api/gcp/copy-prod-to-staging.ts --rollback
//
// Where the raw data live. Production is Supabase today: no GCP resource of
// production exists to clone it in, and the staging instance is readable by
// the staging service account, its deployer and its backups (PITR included).
// So the raw data never reach GCP: they go from Supabase to this Mac, the one
// with .env.prod.local (every read of production is Leonardo's), and stay in
// two places, both removed by the script, Ctrl-C included:
// - the raw dump, a file of mode 600 in a temporary folder, deleted as soon
//   as it is restored;
// - a Postgres 15 container started for this run, on 127.0.0.1 with a random
//   password, whose data are an anonymous volume that `docker rm` deletes.
// Only the sanitized dump leaves the Mac, for the staging instance.
//
// The steps:
// 1. Checks: .env.prod.local (never .env.production.local), the migrations of
//    the checkout are those of origin/dev, Docker, gcloud, cloud-sql-proxy.
// 2. The TimeZone of the Supabase database, which the dump leaves out.
// 3. pg_dump 15 of public and drizzle from the direct host of production
//    (as copy-dev-to-staging.mjs), restore into the container.
// 4. The migrations of dev that production doesn't have yet, with
//    `applyMigrations` (the code of the staging migrations job): on the real
//    id_tokens, so better-auth's Azure accounts are linked as they will be in
//    the window (20261026174632_auth_data), before the tokens go; and staging
//    never runs on a database with the schema of production.
// 5. The sanitization (apps/api/gcp/lib/sanitize.ts, versioned): always the
//    credentials; unless --keep-customer-data (only once the client has
//    agreed to real data on staging), the pseudonyms of the customers'
//    personal data, with a random key of this run, never stored. Then its
//    checks: row counts equal to the source (the emptied tables empty), no
//    credential left, no personal value equal to its original (by hash). Any
//    failure stops here: staging doesn't change.
// 6. pg_dump of the sanitized database → a new database of the staging
//    instance, `mito_s5_<stamp>`, with the same TimeZone → ANALYZE → it must
//    be identical to the sanitized one (the fingerprint of db:copy-check).
//    The container is removed.
// 7. The swap: `mito` becomes `mito_prev_<stamp>`, the copy becomes `mito`.
//    The backend loses its connections for a moment and reconnects.
//    --rollback swaps back with the most recent `mito_prev_*`.
// 8. The staging migrations job (`mito-crm-staging-migrate`): it applies what
//    the image deployed has beyond origin/dev, usually nothing.
// 9. The calls without an operator (MINOR v8 of esiti-richiami-stati, phase P
//    of migrazione-gcp): its count on the copy.
//
// --print-sql prints the sanitization's SQL and connects nowhere. No
// credential reaches the screen, a command line or a file.
import { execFileSync, spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { Effect } from "effect"
import postgres from "postgres"
import { applyMigrations } from "@mito/db/migrate"
import { compareFingerprints, fingerprint } from "@mito/db/fingerprint"
import { copyProdToStagingArgs } from "./lib/args"
import {
  connectInstance,
  connectSupabase,
  databaseSettings,
  dumpSupabase,
  onInterrupt,
  PG_IMAGE,
  PROJECT,
  readSecret,
  REGION,
  repoEnvFiles,
  requireCommands,
  restoreToInstance,
  run,
  runToFile,
  startAuthProxy,
} from "./lib/copy"
import {
  copyName,
  latestPrevious,
  previousName,
  recoverSwap,
  rolledBackName,
  type Swap,
  swapDatabases,
} from "./lib/databaseSwap"
import {
  CALLS_WITHOUT_OPERATOR_SQL,
  classifiedColumns,
  PRELUDE_SQL,
  SANITIZE_VERSION,
  sanitizeDatabase,
  sanitizeSql,
  snapshotSql,
  verificationSql,
} from "./lib/sanitize"
import { supabaseDatabase, timeZoneSetting, utcStamp } from "./lib/supabase"

const INSTANCE = "mito-crm-staging"
const PROXY_PORT = 54330
const SECRET = "STAGING_CLOUDSQL_MITO_APP_PASSWORD"
const MIGRATIONS = "packages/db/migrations"
const JOURNAL = `${MIGRATIONS}/meta/_journal.json`

const literal = (text: string) => `'${text.replaceAll("'", "''")}'`
const seconds = (since: number) => Math.round((Date.now() - since) / 1000)

let folder: string | undefined
let container: string | undefined
let proxy: { stop: () => void } | undefined
/** The swap under way, for a Ctrl-C in the middle of it. */
let swapping:
  | {
      swap: Swap
      password: string
      abort: AbortController
      settled: Promise<unknown>
    }
  | undefined
let cleaning: Promise<void> | undefined
const cleanup = () => (cleaning ??= cleanUp())

async function cleanUp() {
  if (swapping) {
    const { swap, password, abort, settled } = swapping
    swapping = undefined
    // The swap stops at its next statement: wait for it (a rename refused
    // takes up to 5 s), so that what follows sees where it stopped
    console.error(
      `Fermo lo scambio e rimetto ${swap.live} in servizio (fino a 20 s): non interrompere`
    )
    abort.abort()
    await Promise.race([settled, sleep(20000)])
    const server = connectInstance(PROXY_PORT, password, "postgres")
    try {
      const state = await recoverSwap(server, swap)
      console.error(
        {
          prima: `Scambio interrotto prima di cambiare i nomi: ${swap.live} è com'era e riprende le connessioni`,
          rimesso: `Scambio interrotto a metà: ${swap.live} rimesso al suo posto, riprende le connessioni`,
          fatto: `Lo scambio era già fatto: ${swap.live} è la copia, il database di prima è ${swap.out}`,
          assente: `Né ${swap.live} né ${swap.out} esistono: controllare a mano (SELECT datname FROM pg_database)`,
        }[state]
      )
    } catch (error) {
      console.error(
        `${swap.live} non è stato riaperto (${(error as Error).message}): come mito_app, ALTER DATABASE "${swap.live}" CONNECTION LIMIT -1`
      )
    } finally {
      await server.end({ timeout: 1 })
    }
  }
  if (container) {
    spawnSync("docker", ["rm", "--force", "--volumes", container], {
      stdio: "ignore",
    })
    container = undefined
  }
  proxy?.stop()
  proxy = undefined
  if (folder) rmSync(folder, { recursive: true, force: true })
  folder = undefined
}
onInterrupt(cleanup)

/**
 * The swap, recoverable by a Ctrl-C while it runs; after a Ctrl-C the script
 * goes no further, even when the swap completed.
 */
async function swapOnStaging(
  server: postgres.Sql,
  swap: Swap,
  password: string
) {
  const abort = new AbortController()
  const running = swapDatabases(server, swap, { signal: abort.signal })
  swapping = {
    swap,
    password,
    abort,
    settled: running.catch(() => undefined),
  }
  try {
    await running
  } finally {
    swapping = undefined
  }
  if (abort.signal.aborted) throw new Error("Interrotto")
}

/** The sanitization's SQL, for a database with every classified column. */
function printSql(pseudonymize: boolean) {
  const columns = classifiedColumns()
  const options = { pseudonymize }
  console.log(
    [
      `-- Sanitizzazione v${SANITIZE_VERSION}, pseudonimizzazione dei clienti: ${pseudonymize ? "sì" : "no"}`,
      "BEGIN;",
      "SELECT set_config('mito_copy.key', '<chiave casuale di 64 caratteri esadecimali>', true);",
      PRELUDE_SQL.trim(),
      ...[
        ...snapshotSql(columns, options),
        ...sanitizeSql(columns, options),
      ].map((statement) => `${statement};`),
      "-- Controlli: ogni n deve essere 0",
      `${verificationSql(columns, options)};`,
      "DROP SCHEMA mito_copy CASCADE;",
      "COMMIT;",
    ].join("\n\n")
  )
}

/** The migrations of the checkout must be those of origin/dev. */
function checkMigrations() {
  execFileSync("git", ["fetch", "--quiet", "origin", "dev"], {
    stdio: "inherit",
  })
  const dev = execFileSync("git", ["show", `origin/dev:${JOURNAL}`], {
    encoding: "utf8",
  })
  if (dev !== readFileSync(JOURNAL, "utf8")) {
    throw new Error(
      `${JOURNAL} non è quello di origin/dev: lancialo da un checkout di origin/dev`
    )
  }
  const changed = execFileSync(
    "git",
    ["status", "--porcelain", "--", MIGRATIONS],
    { encoding: "utf8" }
  )
  if (changed.trim()) {
    throw new Error(`${MIGRATIONS} ha modifiche non committate`)
  }
}

/** A Postgres 15 of this run, on 127.0.0.1, and a connection to it. */
async function startContainer(name: string) {
  const password = randomBytes(24).toString("hex")
  await run(
    "docker",
    [
      "run",
      "--detach",
      "--rm",
      "--name",
      name,
      "--env",
      "POSTGRES_PASSWORD",
      "--publish",
      "127.0.0.1::5432",
      PG_IMAGE,
    ],
    { env: { POSTGRES_PASSWORD: password }, stdout: process.stderr }
  )
  container = name
  const [host, port] = execFileSync("docker", ["port", name, "5432/tcp"], {
    encoding: "utf8",
  })
    .trim()
    .split("\n")[0]!
    .split(":")
  const connect = (database: string) =>
    postgres({
      host,
      port: Number(port),
      user: "postgres",
      password,
      database,
      max: 1,
      onnotice: () => undefined,
    })
  // The image's first start runs a server without TCP, then the real one
  for (let attempt = 0; ; attempt++) {
    const probe = connect("postgres")
    try {
      await probe`SELECT 1`
      break
    } catch (error) {
      if (attempt >= 60) throw error
      await sleep(1000)
    } finally {
      await probe.end()
    }
  }
  return { connect }
}

async function rollback() {
  requireCommands("gcloud", "cloud-sql-proxy")
  const password = readSecret(SECRET)
  proxy = await startAuthProxy(INSTANCE, PROXY_PORT)
  const server = connectInstance(PROXY_PORT, password, "postgres")
  try {
    const names = await server<{ datname: string }[]>`
      SELECT datname FROM pg_database WHERE datname LIKE 'mito_prev_%'`
    const previous = latestPrevious(names.map(({ datname }) => datname))
    if (!previous) throw new Error("Nessun database mito_prev_* da rimettere")
    const out = rolledBackName(utcStamp(new Date()))
    await swapOnStaging(server, { live: "mito", out, in: previous }, password)
    console.log(
      `Staging di nuovo su ${previous} (ora mito); la copia tolta è ${out}`
    )
    console.log(`Quando non serve più: DROP DATABASE "${out}";`)
  } finally {
    await server.end()
  }
}

async function copy(pseudonymize: boolean) {
  // 1. Checks
  requireCommands("docker", "gcloud", "cloud-sql-proxy", "git")
  checkMigrations()
  const db = supabaseDatabase("prod", repoEnvFiles)
  const appPassword = readSecret(SECRET)
  const stamp = utcStamp(new Date())
  console.log(
    pseudonymize
      ? `Copia della produzione su staging, sanitizzazione v${SANITIZE_VERSION} con i dati dei clienti pseudonimizzati`
      : `Copia della produzione su staging, sanitizzazione v${SANITIZE_VERSION}, dati dei clienti REALI (--keep-customer-data)`
  )

  // 2. The TimeZone of the source
  const source = connectSupabase(db)
  let timeZone: string | undefined
  try {
    timeZone = timeZoneSetting(await databaseSettings(source))
  } finally {
    await source.end()
  }
  const setTimeZone = (database: string) =>
    timeZone
      ? `ALTER DATABASE "${database}" SET TimeZone = ${literal(timeZone)}`
      : `ALTER DATABASE "${database}" RESET TimeZone`

  // 3. Dump and restore into the container
  folder = mkdtempSync(path.join(os.tmpdir(), "mito-s5-"))
  const raw = path.join(folder, "prod.dump")
  console.log(`Dump di produzione: ${await dumpSupabase(db, raw)} s`)
  const local = await startContainer(`mito-s5-${stamp}`)
  const server = local.connect("postgres")
  try {
    await server`CREATE DATABASE mito`
    await server.unsafe(setTimeZone("mito"))
  } finally {
    await server.end()
  }
  let started = Date.now()
  await run(
    "docker",
    [
      "exec",
      "-i",
      container!,
      "pg_restore",
      "-U",
      "postgres",
      "-d",
      "mito",
      "--clean",
      "--if-exists",
      "--no-owner",
      "--no-privileges",
      "--exit-on-error",
    ],
    { stdin: raw }
  )
  rmSync(raw)
  console.log(
    `Restore nel container: ${seconds(started)} s; dump grezzo cancellato`
  )

  const sanitized = local.connect("mito")
  try {
    // 4. The migrations of dev
    started = Date.now()
    const applied = await Effect.runPromise(
      applyMigrations(sanitized, path.resolve(MIGRATIONS))
    )
    console.log(
      `Migrazioni di dev applicate: ${applied} (${seconds(started)} s)`
    )

    // 5. The sanitization and its checks
    started = Date.now()
    const result = await sanitizeDatabase(sanitized, {
      pseudonymize,
      key: randomBytes(32).toString("hex"),
    })
    if (result.problems.length > 0) {
      throw new Error(
        `Sanitizzazione fermata, staging non cambia:\n${result.problems.map((p) => `- ${p}`).join("\n")}`
      )
    }
    const rows = Object.values(result.counts).reduce((n, c) => n + c, 0)
    console.log(
      `Sanitizzazione verificata: ${Object.keys(result.counts).length} tabelle, ${rows} righe (${seconds(started)} s)`
    )

    // 6. The sanitized dump into a new database of staging
    const clean = path.join(folder, "sanitized.dump")
    await runToFile(
      "docker",
      [
        "exec",
        container!,
        "pg_dump",
        "-U",
        "postgres",
        "-Fc",
        "--schema=public",
        "--schema=drizzle",
        "--no-owner",
        "--no-privileges",
        "mito",
      ],
      clean
    )

    const name = copyName(stamp)
    proxy = await startAuthProxy(INSTANCE, PROXY_PORT)
    const staging = connectInstance(PROXY_PORT, appPassword, "postgres")
    try {
      await staging.unsafe(`CREATE DATABASE "${name}"`)
      await staging.unsafe(setTimeZone(name))
    } finally {
      await staging.end()
    }
    const restored = await restoreToInstance(clean, {
      port: PROXY_PORT,
      password: appPassword,
      database: name,
    })
    rmSync(clean)
    const copied = connectInstance(PROXY_PORT, appPassword, name)
    try {
      await copied`ANALYZE`
      console.log(`Restore in ${name}: ${restored} s`)
      const differences = compareFingerprints(
        await fingerprint(sanitized),
        await fingerprint(copied)
      )
      if (differences.length > 0) {
        throw new Error(
          `${name} non è identico alla copia sanitizzata, staging non cambia (DROP DATABASE "${name}" per toglierlo):\n${differences.map((d) => `- ${d}`).join("\n")}`
        )
      }
      console.log(`${name} identico alla copia sanitizzata`)
    } finally {
      await copied.end()
    }
  } finally {
    await sanitized.end()
    // The raw data go with the container
    spawnSync("docker", ["rm", "--force", "--volumes", container!], {
      stdio: "ignore",
    })
    container = undefined
  }

  // 7. The swap
  const previous = previousName(stamp)
  const staging = connectInstance(PROXY_PORT, appPassword, "postgres")
  try {
    await swapOnStaging(
      staging,
      { live: "mito", out: previous, in: copyName(stamp) },
      appPassword
    )
  } finally {
    await staging.end()
  }
  console.log(
    `Scambio fatto: mito è la copia, il database di prima è ${previous}`
  )
  console.log(
    "Per tornare indietro: pnpm exec tsx apps/api/gcp/copy-prod-to-staging.ts --rollback"
  )

  // 8. The staging migrations job
  try {
    await run("gcloud", [
      "run",
      "jobs",
      "execute",
      "mito-crm-staging-migrate",
      `--project=${PROJECT}`,
      `--region=${REGION}`,
      "--wait",
    ])
    console.log(
      "Job delle migrazioni di staging riuscito (il conteggio è nel suo log)"
    )
  } catch (error) {
    console.error(
      `Job delle migrazioni di staging fallito: ${(error as Error).message}. Leggere il log; --rollback rimette il database di prima`
    )
    process.exitCode = 1
  }

  // 9. The calls without an operator
  const live = connectInstance(PROXY_PORT, appPassword, "mito")
  try {
    const [row] = await live.unsafe<{ n: number }[]>(CALLS_WITHOUT_OPERATOR_SQL)
    console.log(
      `Chiamate senza operatore (MINOR v8 di esiti-richiami-stati): ${row!.n}${row!.n === 0 ? ", il rilievo si chiude" : ", decide Omar prima del rilascio"}`
    )
  } finally {
    await live.end()
  }
  console.log(
    `Quando lo staging sulla copia va bene: DROP DATABASE "${previous}"; (via Auth Proxy, come mito_app)`
  )
}

try {
  const args = copyProdToStagingArgs(process.argv.slice(2))
  if (args.mode === "print-sql") printSql(args.pseudonymize)
  else if (args.mode === "rollback") await rollback()
  else await copy(args.pseudonymize)
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
} finally {
  await cleanup()
}
