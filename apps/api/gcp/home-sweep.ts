// The crash sweep of the homes (specs home-admin, home-operatore) on a copy
// of the data: staging after S5. From the repo root:
//   pnpm exec tsx apps/api/gcp/home-sweep.ts [dsn] [--days N] [--timeout-ms N] [--slowest N]
// It reads the database on this machine the DSN gives, `mito_local` by
// default, or Cloud SQL through its Auth Proxy on 127.0.0.1, whose password,
// if not in the DSN, comes from PGPASSWORD. It loads no env file and reads no
// NODE_ENV.
//
// Only reads, three times over: the session starts with
// default_transaction_read_only, the sweep checks it before anything else,
// and each read runs in a transaction opened READ ONLY. For every person of
// the team and for the admin's view, at 19:00 in Rome of each of the last N
// days (14 by default) and now, it runs the services of GET /api/v1/home/*,
// then the page of every completed Wave, and prints the errors with their
// inputs, the impossible values (NaN, negatives, absurd dates, totals that
// don't add up) and the slowest reads. Exits 1 if it found an error or an
// impossible value.
import postgres from "postgres"
import { drizzle } from "drizzle-orm/postgres-js"
import { Effect, Layer } from "effect"
import { LOCAL_DATABASE_URL, localConnection } from "@mito/db/localDsn"
import * as schema from "@mito/db/schema/index"
import { Db } from "@mito/server/effect/db"
import { dataNotes, sweepHome } from "./lib/homeSweep"
import {
  formatReport,
  sweepArgs,
  sweepFailed,
  sweepInstants,
} from "./lib/homeSweepChecks"

const USAGE =
  "Uso: pnpm exec tsx apps/api/gcp/home-sweep.ts [postgres://utente@127.0.0.1:porta/database] [--days N] [--timeout-ms N] [--slowest N]"

const args = sweepArgs(process.argv.slice(2), LOCAL_DATABASE_URL)
if (typeof args === "string") {
  console.error(`${args}\n${USAGE}`)
  process.exit(1)
}

// Stops here unless the database is on this machine
const connection = localConnection(args.dsn)
const target = `${connection.host}:${connection.port}/${connection.database} (${connection.user})`
const client = postgres({
  ...connection,
  // Cloud SQL's password stays out of the command line, in PGPASSWORD
  password: connection.password || process.env.PGPASSWORD,
  max: 1,
  onnotice: () => undefined,
  connection: {
    application_name: "home-sweep",
    default_transaction_read_only: true,
  },
})

try {
  const [setting] = await client<{ readOnly: string }[]>`
    SELECT current_setting('default_transaction_read_only') AS "readOnly"`
  if (setting?.readOnly !== "on") {
    console.error("La sessione non è in sola lettura: lo sweep non parte")
    process.exitCode = 1
  } else {
    const db = drizzle(client, { schema })
    const now = new Date()
    console.error(`Sweep delle home su ${target}…`)
    const report = await Effect.runPromise(
      Effect.gen(function* () {
        const data = yield* dataNotes(args.timeoutMs)
        const swept = yield* sweepHome({
          instants: sweepInstants(now, args.days),
          now,
          timeoutMs: args.timeoutMs,
          progress: (text) => console.error(`  ${text}`),
        })
        return { ...swept, target, data, slowest: args.slowest }
      }).pipe(Effect.provide(Layer.succeed(Db, Db.of(db))))
    )
    console.log(formatReport(report))
    process.exitCode = sweepFailed(report) ? 1 : 0
  }
} finally {
  await client.end()
}
