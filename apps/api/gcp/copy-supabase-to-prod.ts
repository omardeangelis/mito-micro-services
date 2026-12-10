// Copies the production database of Supabase into the database `mito` of the
// production Cloud SQL instance, checks the copy and archives the dump (M13,
// steps P3 and F4 of brain/chore/runbook-finestra-prod.md). From the repo
// root, with Docker running and gcloud logged in as Leonardo:
//   pnpm exec tsx apps/api/gcp/copy-supabase-to-prod.ts \
//     --instance <istanza> --archive-bucket <bucket> [--replace]
//
// 1. The TimeZone of the Supabase database (`ALTER DATABASE ... SET`), which a
//    dump of the schemas leaves out: the copy gets the same.
// 2. pg_dump 15 of the schemas public and drizzle, through the direct host
//    (never the pooler) and a relay on 127.0.0.1, as copy-dev-to-staging.mjs.
// 3. Size and md5 of the dump, then its upload to gs://<bucket>/, alongside
//    the restore: the archive of the last state of Supabase.
// 4. The Auth Proxy (gcloud's credentials) on 127.0.0.1:54331; `mito` created
//    if missing, owned by mito_app (password from the secret
//    PROD_CLOUDSQL_MITO_APP_PASSWORD), with the TimeZone of step 1. If it has
//    tables already, it stops, unless --replace.
// 5. pg_restore --clean --if-exists --no-owner --no-privileges, stopping at
//    the first error, then ANALYZE.
// 6. `pnpm db:copy-check:prod` on the copy: it must say "Identico".
// 7. The archived object must have the dump's md5: only then the local dump
//    is deleted. If the upload fails, the dump stays on this Mac and its path
//    is printed: upload it by hand, then delete it.
//
// It reads Supabase only from .env.prod.local, and stops if
// .env.production.local exists. The instance is in the project mito-crm,
// region europe-west3; never a staging resource. The bucket must be the
// archive one (encrypted, readable only by Leonardo): the script doesn't
// create it or change its permissions.
import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { copySupabaseToProdArgs } from "./lib/args"
import {
  connectInstance,
  connectSupabase,
  databaseSettings,
  dumpSupabase,
  fileDigest,
  humanSize,
  onInterrupt,
  output,
  PROJECT,
  readSecret,
  repoEnvFiles,
  requireCommands,
  restoreToInstance,
  run,
  startAuthProxy,
} from "./lib/copy"
import { supabaseDatabase, timeZoneSetting, utcStamp } from "./lib/supabase"

const PROXY_PORT = 54331
const SECRET = "PROD_CLOUDSQL_MITO_APP_PASSWORD"

const literal = (text: string) => `'${text.replaceAll("'", "''")}'`

let folder: string | undefined
let keepDump = false
let proxy: { stop: () => void } | undefined
const cleanup = () => {
  proxy?.stop()
  if (folder && !keepDump) rmSync(folder, { recursive: true, force: true })
}
onInterrupt(cleanup)

try {
  const args = copySupabaseToProdArgs(process.argv.slice(2))
  requireCommands("docker", "gcloud", "cloud-sql-proxy")
  const db = supabaseDatabase("prod", repoEnvFiles)
  const appPassword = readSecret(SECRET)

  // 1. The TimeZone of the source
  const source = connectSupabase(db)
  let timeZone: string | undefined
  try {
    timeZone = timeZoneSetting(await databaseSettings(source))
  } finally {
    await source.end()
  }
  console.log(
    timeZone
      ? `TimeZone del database di produzione: ${timeZone}`
      : "Il database di produzione non imposta TimeZone: neanche la copia"
  )

  // 2. The dump
  folder = mkdtempSync(path.join(os.tmpdir(), "mito-prod-dump-"))
  const name = `supabase-prod-${utcStamp(new Date())}.dump`
  const dump = path.join(folder, name)
  console.log(`Dump di produzione: ${await dumpSupabase(db, dump)} s`)

  // 3. Its digest and the upload, while the restore runs
  const digest = await fileDigest(dump)
  const object = `gs://${args.archiveBucket}/${name}`
  console.log(
    `Dump: ${humanSize(digest.bytes)} (${digest.bytes} byte), md5 ${digest.md5}`
  )
  let uploadError: unknown
  const upload = run("gcloud", [
    "storage",
    "cp",
    "--no-clobber",
    dump,
    object,
    `--project=${PROJECT}`,
  ]).catch((error: unknown) => {
    uploadError = error
  })

  try {
    // 4. The database
    proxy = await startAuthProxy(args.instance, PROXY_PORT)
    const server = connectInstance(PROXY_PORT, appPassword, "postgres")
    try {
      const [exists] =
        await server`SELECT 1 FROM pg_database WHERE datname = 'mito'`
      if (!exists) await server`CREATE DATABASE mito`
      await server.unsafe(
        timeZone
          ? `ALTER DATABASE mito SET TimeZone = ${literal(timeZone)}`
          : "ALTER DATABASE mito RESET TimeZone"
      )
    } finally {
      await server.end()
    }
    const copy = connectInstance(PROXY_PORT, appPassword, "mito")
    try {
      const [row] = await copy<{ tables: number }[]>`
        SELECT count(*)::int AS tables FROM pg_tables WHERE schemaname IN ('public', 'drizzle')`
      const tables = row!.tables
      if (tables > 0 && !args.replace) {
        throw new Error(`mito ha ${tables} tabelle: --replace le cancella`)
      }

      // 5. The restore
      const seconds = await restoreToInstance(dump, {
        port: PROXY_PORT,
        password: appPassword,
        database: "mito",
      })
      await copy`ANALYZE`
      console.log(`Restore in mito: ${seconds} s`)
    } finally {
      await copy.end()
    }

    // 6. The check
    await run(
      "pnpm",
      [
        "db:copy-check:prod",
        `postgres://mito_app@127.0.0.1:${PROXY_PORT}/mito`,
      ],
      { env: { PGPASSWORD: appPassword } }
    )
  } finally {
    // 7. The archive, even when the copy failed: it is the state of Supabase
    await upload
    let archived = false
    if (uploadError) {
      console.error(
        `Caricamento del dump non riuscito: ${(uploadError as Error).message}`
      )
    } else {
      let remote = ""
      try {
        remote = output("gcloud", [
          "storage",
          "objects",
          "describe",
          object,
          "--format=value(md5_hash)",
          `--project=${PROJECT}`,
        ]).trim()
      } catch (error) {
        console.error((error as Error).message)
      }
      archived = remote === digest.md5Base64
      console.log(
        archived
          ? `Dump archiviato: ${object}, ${humanSize(digest.bytes)}, md5 ${digest.md5}`
          : `L'oggetto ${object} non ha l'md5 del dump (${remote || "non letto"}, atteso ${digest.md5Base64})`
      )
    }
    if (!archived) {
      keepDump = true
      console.error(
        `Il dump resta in ${dump}: caricarlo a mano in gs://${args.archiveBucket}/ e poi cancellarlo`
      )
      process.exitCode = 1
    }
  }
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
} finally {
  cleanup()
}
