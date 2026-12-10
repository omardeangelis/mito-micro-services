// Supabase in read-only mode for the window of the production release (M15,
// step F3 of brain/chore/runbook-finestra-prod.md). From the repo root:
//   pnpm exec tsx apps/api/gcp/supabase-prod-readonly.ts on|off|check [--target prod|dev]
//
// - on: `ALTER ROLE postgres SET default_transaction_read_only = on`, then the
//   other client sessions of the role are closed (the pooler opens new ones,
//   read-only), then the check;
// - off: `ALTER ROLE postgres RESET default_transaction_read_only`, in a READ
//   WRITE transaction (a read-only session refuses ALTER ROLE otherwise), then
//   the check (the rollback R2);
// - check: on a new session, `default_transaction_read_only`, whether an
//   UPDATE of no row is refused, and the other active sessions of the role.
// It exits 1 when the check isn't what `on` or `off` wanted.
//
// --target prod (the default) reads the production database only from
// .env.prod.local; --target dev the development one from
// .env.development.local, for the rehearsal on staging (warn Omar: nobody
// saves on development meanwhile). Through the direct host, never the pooler:
// every connection is a backend of its own, so the check sees the new
// setting. No credential reaches the screen.
import { readOnlyArgs } from "./lib/args"
import { connectSupabase, repoEnvFiles } from "./lib/copy"
import {
  describeStatus,
  readOnlyStatus,
  setReadOnly,
  setReadWrite,
  statusAsExpected,
} from "./lib/readOnly"
import { supabaseDatabase } from "./lib/supabase"

try {
  const { command, target } = readOnlyArgs(process.argv.slice(2))
  const db = supabaseDatabase(target, repoEnvFiles)
  const name =
    target === "prod" ? "Supabase di produzione" : "Supabase di sviluppo"

  if (command !== "check") {
    const sql = connectSupabase(db)
    try {
      if (command === "on") {
        const closed = await setReadOnly(sql)
        console.log(
          `${name}: sola lettura per il ruolo postgres, ${closed} sessioni chiuse`
        )
      } else {
        await setReadWrite(sql)
        console.log(`${name}: di nuovo scrivibile per il ruolo postgres`)
      }
    } finally {
      await sql.end()
    }
  }

  // A new session: the setting applies to the sessions after it
  const sql = connectSupabase(db)
  try {
    const status = await readOnlyStatus(sql)
    console.log(`${name}: ${describeStatus(status)}`)
    if (command !== "check" && !statusAsExpected(status, command)) {
      console.error(
        command === "on"
          ? "Non è in sola lettura: fermarsi (runbook, F3)"
          : "È ancora in sola lettura: rilanciare off"
      )
      process.exitCode = 1
    }
  } finally {
    await sql.end()
  }
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
