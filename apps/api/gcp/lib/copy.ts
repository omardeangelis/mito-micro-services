import { spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  createReadStream,
  createWriteStream,
  existsSync,
  readFileSync,
  statSync,
} from "node:fs"
import net from "node:net"
import { finished } from "node:stream/promises"
import { parseEnv } from "node:util"
import postgres from "postgres"
import type { EnvFiles, SupabaseDatabase } from "./supabase"

// The steps the copies of a Supabase database share (copy-supabase-to-prod.ts,
// copy-prod-to-staging.ts), as copy-dev-to-staging.mjs does them: pg_dump and
// pg_restore 15 from the postgres:15 image, the direct host of Supabase through
// a relay on 127.0.0.1 (it is IPv6 only, and Docker on a Mac has no IPv6), the
// Cloud SQL instances through the Auth Proxy. No credential reaches the
// screen, a command line or a file: they go in the environment of the child
// processes or straight to postgres.js.

export const PROJECT = "mito-crm"
export const REGION = "europe-west3"
export const PG_IMAGE = "postgres:15"

/** The env files of the repo root, read without loading them. */
export const repoEnvFiles: EnvFiles = {
  exists: existsSync,
  read: (file) =>
    existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : undefined,
}

type RunOptions = {
  env?: Record<string, string>
  stdin?: string
  stdout?: NodeJS.WritableStream
}

/**
 * Runs a command, its errors on the screen; fails on a non-zero exit, and on
 * an error of the streams it reads from `stdin` or writes to `stdout` (a file
 * that can't be read, a full disk), stopping the command.
 */
export function run(
  command: string,
  args: string[],
  { env = {}, stdin, stdout }: RunOptions = {}
) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      env: { ...process.env, ...env },
      stdio: [
        stdin ? "pipe" : "ignore",
        stdout ? "pipe" : "inherit",
        "inherit",
      ],
    })
    const fail = (error: Error) => {
      child.kill()
      reject(error)
    }
    if (stdin) {
      const input = createReadStream(stdin).on("error", fail)
      // EPIPE when the command stops reading: its exit code says why
      child.stdin!.on("error", () => undefined)
      input.pipe(child.stdin!)
    }
    if (stdout) {
      stdout.on("error", fail)
      child.stdout!.pipe(stdout)
    }
    child.on("error", reject)
    child.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${command} ${args[0]} è uscito con ${code}`))
    )
  })
}

/** Runs a command and returns its output; fails on a non-zero exit. */
export function output(command: string, args: string[]) {
  const result = spawnSync(command, args, { encoding: "utf8" })
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.slice(0, 3).join(" ")}: ${result.stderr}`
    )
  }
  return result.stdout
}

/** Stops with a message unless the commands are installed. */
export function requireCommands(...commands: string[]) {
  for (const command of commands) {
    const found = spawnSync(command, ["--version"], { stdio: "ignore" })
    if (found.error) throw new Error(`${command} non trovato nel PATH`)
  }
}

/**
 * Runs a command and writes its output to `file` (mode 600), closed before it
 * returns; on a failure the file is closed too, whatever it holds.
 */
export async function runToFile(
  command: string,
  args: string[],
  file: string,
  { env = {} }: { env?: Record<string, string> } = {}
) {
  const out = createWriteStream(file, { mode: 0o600 })
  try {
    await run(command, args, { env, stdout: out })
    out.end()
    await finished(out)
  } finally {
    out.destroy()
  }
}

/**
 * Cleans up on Ctrl-C too: `finally` doesn't run when the process is killed.
 * `cleanup` may be async, and may run twice (here and in the script's own
 * `finally`): make it idempotent. Another Ctrl-C while it runs is ignored,
 * so that it can't leave things half done (the swap's recovery waits up to
 * 20 s).
 */
export function onInterrupt(cleanup: () => void | Promise<void>) {
  let cleaning = false
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      if (cleaning) {
        console.error(`\n${signal}: pulizia in corso, attendere`)
        return
      }
      cleaning = true
      console.error(`\n${signal}: pulizia prima di uscire`)
      void Promise.resolve()
        .then(cleanup)
        .catch((error: unknown) => console.error((error as Error).message))
        .finally(() => process.exit(130))
    })
  }
}

/** A relay on 127.0.0.1 to `host`:5432, with TLS from one end to the other. */
export async function startRelay(host: string) {
  const server = net.createServer((client) => {
    const upstream = net.connect({ host, port: 5432 })
    client.pipe(upstream).pipe(client)
    const close = () => (client.destroy(), upstream.destroy())
    client.on("error", close)
    upstream.on("error", close)
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  return {
    port: (server.address() as net.AddressInfo).port,
    close: () => server.close(),
  }
}

/**
 * pg_dump of the schemas public and drizzle of `db`, in the custom format, to
 * `file` (mode 600). Returns the seconds it took.
 */
export async function dumpSupabase(db: SupabaseDatabase, file: string) {
  const relay = await startRelay(db.directHost)
  const started = Date.now()
  try {
    await runToFile(
      "docker",
      [
        "run",
        "--rm",
        "-e",
        "PGPASSWORD",
        PG_IMAGE,
        "pg_dump",
        `host=host.docker.internal port=${relay.port} user=postgres dbname=postgres sslmode=require connect_timeout=15`,
        "-Fc",
        "--schema=public",
        "--schema=drizzle",
        "--no-owner",
        "--no-privileges",
      ],
      file,
      { env: { PGPASSWORD: db.password } }
    )
  } finally {
    relay.close()
  }
  return Math.round((Date.now() - started) / 1000)
}

/** A connection to the direct host of `db`, as its `postgres` role. */
export function connectSupabase(db: SupabaseDatabase) {
  return postgres({
    host: db.directHost,
    port: 5432,
    user: "postgres",
    password: db.password,
    database: "postgres",
    ssl: "require",
    max: 1,
    connect_timeout: 15,
    onnotice: () => undefined,
  })
}

/** The settings of the database of `sql` (`ALTER DATABASE ... SET`). */
export async function databaseSettings(sql: postgres.Sql) {
  const rows = await sql<{ setting: string }[]>`
    SELECT unnest(setconfig) AS setting FROM pg_db_role_setting
    WHERE setrole = 0
      AND setdatabase = (SELECT oid FROM pg_database WHERE datname = current_database())`
  return rows.map(({ setting }) => setting)
}

/** A secret of the project, from gcloud's credentials. */
export function readSecret(name: string) {
  return output("gcloud", [
    "secrets",
    "versions",
    "access",
    "latest",
    `--secret=${name}`,
    `--project=${PROJECT}`,
  ])
}

/**
 * The Auth Proxy on 127.0.0.1:`port`, ready when it says so. In a process
 * group of its own, so that a Ctrl-C doesn't stop it before the cleanup has
 * used it (the swap's); stopped when the script exits.
 */
export async function startAuthProxy(instance: string, port: number) {
  const proxy = spawn(
    "cloud-sql-proxy",
    [
      "--gcloud-auth",
      "--address",
      "127.0.0.1",
      "--port",
      String(port),
      `${PROJECT}:${REGION}:${instance}`,
    ],
    { stdio: ["ignore", "pipe", "pipe"], detached: true }
  )
  const stop = () => {
    if (proxy.exitCode === null && proxy.signalCode === null) proxy.kill()
  }
  process.once("exit", stop)
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("L'Auth Proxy non è partito in 60 s")),
        60000
      )
      const watch = (data: Buffer) => {
        if (String(data).includes("ready for new connections")) {
          clearTimeout(timer)
          resolve()
        }
      }
      proxy.stdout.on("data", watch)
      proxy.stderr.on("data", watch)
      proxy.on("close", (code) =>
        reject(new Error(`L'Auth Proxy è uscito con ${code}`))
      )
    })
  } catch (error) {
    stop()
    throw error
  }
  return { stop }
}

/** A connection to `database` through the Auth Proxy, as mito_app. */
export function connectInstance(
  port: number,
  password: string,
  database: string
) {
  return postgres({
    host: "127.0.0.1",
    port,
    user: "mito_app",
    password,
    database,
    max: 1,
    onnotice: () => undefined,
  })
}

/**
 * pg_restore 15 of `file` into `database` through the Auth Proxy, as
 * mito_app, stopping at the first error. `--clean --if-exists` because the
 * dump creates the schema public, which a new database already has.
 */
export async function restoreToInstance(
  file: string,
  {
    port,
    password,
    database,
  }: { port: number; password: string; database: string }
) {
  const started = Date.now()
  await run(
    "docker",
    [
      "run",
      "--rm",
      "-i",
      "-e",
      "PGPASSWORD",
      PG_IMAGE,
      "pg_restore",
      "-h",
      "host.docker.internal",
      "-p",
      String(port),
      "-U",
      "mito_app",
      "-d",
      database,
      "--clean",
      "--if-exists",
      "--no-owner",
      "--no-privileges",
      "--exit-on-error",
    ],
    { env: { PGPASSWORD: password }, stdin: file }
  )
  return Math.round((Date.now() - started) / 1000)
}

/** The size and the md5 of a file, hex and base64 (as GCS gives it). */
export async function fileDigest(file: string) {
  const hash = createHash("md5")
  await new Promise<void>((resolve, reject) =>
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", resolve)
  )
  const digest = hash.digest()
  return {
    bytes: statSync(file).size,
    md5: digest.toString("hex"),
    md5Base64: digest.toString("base64"),
  }
}

/** 1234567890 bytes as "1.15 GiB". */
export function humanSize(bytes: number) {
  const units = ["B", "KiB", "MiB", "GiB", "TiB"]
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${unit === 0 ? value : value.toFixed(2)} ${units[unit]}`
}
