// The fingerprint of a copy is in @mito/db/fingerprint, which the copy scripts
// of apps/api/gcp import too: they may not import the database scripts
export {
  compareFingerprints,
  fingerprint,
  type Fingerprint,
} from "@mito/db/fingerprint"

/**
 * The source of `db:copy-check:dev` and `db:copy-check:prod`, from NODE_ENV:
 * development or production, with the env file `loadEnv` read it from, or
 * undefined for any other NODE_ENV.
 */
export function copySource(nodeEnv: string | undefined) {
  if (nodeEnv === "development") {
    return { label: "sviluppo", file: ".env.development.local" }
  }
  if (nodeEnv === "production") {
    return { label: "produzione", file: ".env.prod.local" }
  }
  return undefined
}
