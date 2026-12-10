import { parseArgs, type ParseArgsConfig } from "node:util"
import type { SupabaseTarget } from "./supabase"

// The arguments of the scripts that copy or lock production. Each parser
// throws an Error with the usage when the arguments are wrong: nothing starts.

const parse = <O extends NonNullable<ParseArgsConfig["options"]>>(
  argv: readonly string[],
  options: O,
  usage: string
) => {
  try {
    return parseArgs({
      args: [...argv],
      options,
      allowPositionals: true,
      strict: true,
    } as const)
  } catch (error) {
    throw new Error(`${(error as Error).message}\n${usage}`)
  }
}

export const COPY_PROD_TO_STAGING_USAGE = `Uso:
  pnpm exec tsx apps/api/gcp/copy-prod-to-staging.ts [--keep-customer-data]
  pnpm exec tsx apps/api/gcp/copy-prod-to-staging.ts --print-sql [--keep-customer-data]
  pnpm exec tsx apps/api/gcp/copy-prod-to-staging.ts --rollback`

export type CopyProdToStagingArgs =
  { mode: "copy" | "print-sql"; pseudonymize: boolean } | { mode: "rollback" }

export function copyProdToStagingArgs(
  argv: readonly string[]
): CopyProdToStagingArgs {
  const { values, positionals } = parse(
    argv,
    {
      "keep-customer-data": { type: "boolean" },
      "print-sql": { type: "boolean" },
      rollback: { type: "boolean" },
    },
    COPY_PROD_TO_STAGING_USAGE
  )
  if (positionals.length > 0) {
    throw new Error(
      `Argomento sconosciuto: ${positionals[0]}\n${COPY_PROD_TO_STAGING_USAGE}`
    )
  }
  if (values.rollback) {
    if (values["print-sql"] || values["keep-customer-data"]) {
      throw new Error(`--rollback va da solo\n${COPY_PROD_TO_STAGING_USAGE}`)
    }
    return { mode: "rollback" }
  }
  return {
    mode: values["print-sql"] ? "print-sql" : "copy",
    pseudonymize: !values["keep-customer-data"],
  }
}

export const COPY_SUPABASE_TO_PROD_USAGE = `Uso:
  pnpm exec tsx apps/api/gcp/copy-supabase-to-prod.ts --instance <istanza Cloud SQL di prod> --archive-bucket <bucket d'archivio> [--replace]`

export type CopySupabaseToProdArgs = {
  /** The instance's name, in the project mito-crm, region europe-west3. */
  instance: string
  /** The bucket's name, without gs://. */
  archiveBucket: string
  replace: boolean
}

export function copySupabaseToProdArgs(
  argv: readonly string[]
): CopySupabaseToProdArgs {
  const { values, positionals } = parse(
    argv,
    {
      instance: { type: "string" },
      "archive-bucket": { type: "string" },
      replace: { type: "boolean" },
    },
    COPY_SUPABASE_TO_PROD_USAGE
  )
  const instance = (values.instance as string | undefined)?.trim()
  const bucket = (values["archive-bucket"] as string | undefined)
    ?.trim()
    .replace(/^gs:\/\//, "")
    .replace(/\/+$/, "")
  if (positionals.length > 0 || !instance || !bucket) {
    throw new Error(COPY_SUPABASE_TO_PROD_USAGE)
  }
  // A name, not a connection name or a path: the project and region are fixed
  if (!/^[a-z][a-z0-9-]*$/.test(instance)) {
    throw new Error(
      `--instance vuole il nome dell'istanza (minuscole, cifre, trattini), non ${instance}`
    )
  }
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(bucket)) {
    throw new Error(`--archive-bucket vuole il nome del bucket, non ${bucket}`)
  }
  // The staging resources are never the target
  if (instance.includes("staging") || bucket.includes("staging")) {
    throw new Error(
      "Questo script scrive sulla prod: niente risorse di staging"
    )
  }
  return { instance, archiveBucket: bucket, replace: Boolean(values.replace) }
}

export const READ_ONLY_USAGE = `Uso:
  pnpm exec tsx apps/api/gcp/supabase-prod-readonly.ts on|off|check [--target prod|dev]`

export type ReadOnlyArgs = {
  command: "on" | "off" | "check"
  target: SupabaseTarget
}

export function readOnlyArgs(argv: readonly string[]): ReadOnlyArgs {
  const { values, positionals } = parse(
    argv,
    { target: { type: "string", default: "prod" } },
    READ_ONLY_USAGE
  )
  const [command, ...rest] = positionals
  const target = values.target
  if (
    rest.length > 0 ||
    (command !== "on" && command !== "off" && command !== "check") ||
    (target !== "prod" && target !== "dev")
  ) {
    throw new Error(READ_ONLY_USAGE)
  }
  return { command, target }
}
