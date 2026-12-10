// Which Supabase database a script of apps/api/gcp reaches, read from the env
// files of the repo root: production only from .env.prod.local, development
// only from .env.development.local, with the same stops as `loadEnv`
// (src/lib/global/loadDbEnv.ts), which these scripts don't import: it would
// put the credentials in process.env, where every child process gets them.
// Nothing here connects or prints a credential.

/** The two Supabase databases: production and development. */
export type SupabaseTarget = "prod" | "dev"

/** How a script reads the env files, so tests can give their own. */
export type EnvFiles = {
  exists: (file: string) => boolean
  /** The variables of `file`, or undefined if it doesn't exist. */
  read: (file: string) => Record<string, string | undefined> | undefined
}

/** A Supabase database: the project, its password, and where to reach it. */
export type SupabaseDatabase = {
  target: SupabaseTarget
  /** The env file it comes from, for the messages. */
  file: string
  ref: string
  password: string
  /**
   * The direct host, IPv6 only: never the pooler for pg_dump (it sets
   * `search_path = ''` for its session) nor for the read-only switch (every
   * connection must be a backend of its own).
   */
  directHost: string
}

export const ENV_FILE: Record<SupabaseTarget, string> = {
  prod: ".env.prod.local",
  dev: ".env.development.local",
}

/** The project ref: in the pooler's user (postgres.<ref>) or the direct host. */
export function projectRef(dsn: string): string | undefined {
  let url: URL
  try {
    url = new URL(dsn)
  } catch {
    return undefined
  }
  return (
    decodeURIComponent(url.username).split(".")[1] ??
    url.hostname.match(/^db\.([^.]+)\./)?.[1]
  )
}

const refOf = (files: EnvFiles, file: string) => {
  const dsn = files.read(file)?.SUPABASE_DB_CONNECTION_STRING
  return dsn ? projectRef(dsn) : undefined
}

/**
 * The database of `target`, or an Error whose message says what to fix:
 * - production: `.env.production.local` must not exist (Next.js loads it), and
 *   `.env.prod.local` must set both keys and name a project other than the
 *   development one;
 * - development: `.env.development.local` must set both keys, and neither
 *   `.env` nor `.env.prod.local` may name the same project (it would be
 *   production).
 */
export function supabaseDatabase(
  target: SupabaseTarget,
  files: EnvFiles
): SupabaseDatabase {
  const file = ENV_FILE[target]
  if (target === "prod" && files.exists(".env.production.local")) {
    throw new Error(
      "Rinomina .env.production.local in .env.prod.local: Next.js carica .env.production.local in ogni build locale"
    )
  }
  const env = files.read(file)
  if (!env) {
    throw new Error(`${file} non trovato: lancialo dalla radice del repo`)
  }
  const dsn = env.SUPABASE_DB_CONNECTION_STRING?.trim()
  const password = env.SUPABASE_MITO_PSW?.trim()
  if (!dsn || !password) {
    throw new Error(
      `${file} non imposta SUPABASE_DB_CONNECTION_STRING e SUPABASE_MITO_PSW`
    )
  }
  const ref = projectRef(dsn)
  if (!ref) throw new Error(`Il DSN di ${file} non nomina un progetto Supabase`)

  const others = target === "prod" ? [ENV_FILE.dev] : [".env", ENV_FILE.prod]
  for (const other of others) {
    if (refOf(files, other) === ref) {
      throw new Error(
        target === "prod"
          ? `Fermato: ${file} e ${other} nominano lo stesso progetto, ${file} deve avere la produzione`
          : `Fermato: ${other} nomina lo stesso progetto di ${file} (la produzione)`
      )
    }
  }
  return { target, file, ref, password, directHost: `db.${ref}.supabase.co` }
}

/**
 * The `TimeZone` among the settings of a database (`ALTER DATABASE ... SET`,
 * as `pg_db_role_setting` lists them), which a dump of the schemas leaves out
 * and the copy must get again: the app's dates depend on it.
 */
export function timeZoneSetting(settings: readonly string[]) {
  for (const setting of settings) {
    const [name, ...value] = setting.split("=")
    if (name?.toLowerCase() === "timezone") return value.join("=")
  }
  return undefined
}

/** A UTC stamp for names: 202612101830 for 2026-12-10 18:30 UTC. */
export function utcStamp(date: Date) {
  return date.toISOString().slice(0, 16).replace(/[-T:]/g, "")
}
