// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Every variable the schema reads, and what decides production: the shell
// running the tests may set any of them, so each case starts without
const VARIABLES = [
  "SUPABASE_DB_CONNECTION_STRING",
  "NODE_ENV",
  "NEXTAUTH_SECRET",
  "NEXTAUTH_URL",
  "AZURE_AD_CLIENT_ID",
  "AZURE_AD_CLIENT_SECRET",
  "AZURE_AD_TENANT_ID",
  "NEXT_RUNTIME",
  "NEXT_PUBLIC_SENTRY_DSN",
  "SENTRY_AUTH_TOKEN",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_MITO_PSW",
  "SUPABASE_KEY",
  "SENDGRID_API_KEY",
  "SENDGRID_USERNAME",
  "SENDGRID_SERVER",
  "SENDGRID_PORT",
  "AUTH_ALLOWED_EMAILS",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "BETTER_AUTH_ALLOWED_HOSTS",
  "AUTH_TEST_LOGIN",
  "NEXT_PUBLIC_VERCEL_ENV",
  "NEXT_PUBLIC_APP_ENV",
  "CRON_SECRET_KEY",
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_CHAT_ID",
  "BACKEND_URL",
  "VERCEL",
  "VERCEL_ENV",
  "VERCEL_URL",
  "APP_ENV",
  "GCS_BUCKET",
]

/**
 * What the backend of prod has at runtime (apps/api/gcp/deploy-prod.sh, and
 * NODE_ENV of the image): no SENTRY_AUTH_TOKEN, no Supabase keys.
 */
const BACKEND_PROD = {
  NODE_ENV: "production",
  SUPABASE_DB_CONNECTION_STRING: "postgres://mito_app@localhost/mito",
  SUPABASE_MITO_PSW: "password",
  AZURE_AD_CLIENT_ID: "client-id",
  AZURE_AD_CLIENT_SECRET: "client-secret",
  AZURE_AD_TENANT_ID: "tenant-id",
  BETTER_AUTH_SECRET: "s".repeat(40),
  BETTER_AUTH_URL: "https://crm.dbmito.it",
  BETTER_AUTH_ALLOWED_HOSTS: "crm.dbmito.it",
  VERCEL_ENV: "production",
  NEXT_PUBLIC_SENTRY_DSN: "https://key@o1.ingest.sentry.io/1",
  GCS_BUCKET: "mito-crm-prod-storage",
  // Until PR D of auth-better-auth (#166) drops NextAuth from the schema
  NEXTAUTH_SECRET: "nextauth-secret",
  NEXTAUTH_URL: "https://crm.dbmito.it",
}

beforeEach(() => {
  // The tests skip the validation (vitest.config.ts): these cases run it
  vi.stubEnv("SKIP_ENV_VALIDATION", undefined)
  for (const key of VARIABLES) vi.stubEnv(key, undefined)
  // createEnv prints the invalid variables before it throws
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

/** @mito/env, validated with these env vars. */
async function loadEnv(vars: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(vars)) vi.stubEnv(key, value)
  vi.resetModules()
  return import("../index.js")
}

describe("@mito/env sul backend di prod", () => {
  it("parte con le sole variabili di deploy-prod.sh: niente SENTRY_AUTH_TOKEN, niente chiavi di Supabase", async () => {
    const { env, isProduction } = await loadEnv(BACKEND_PROD)
    expect(isProduction).toBe(true)
    expect(env.NEXT_PUBLIC_SENTRY_DSN).toBe(BACKEND_PROD.NEXT_PUBLIC_SENTRY_DSN)
    expect(env.SUPABASE_KEY).toBeUndefined()
    expect(env.SENTRY_AUTH_TOKEN).toBeUndefined()
  })

  it.each([
    "AZURE_AD_CLIENT_ID",
    "AZURE_AD_CLIENT_SECRET",
    "AZURE_AD_TENANT_ID",
    "NEXT_PUBLIC_SENTRY_DSN",
  ])("in produzione si ferma senza %s", async (name) => {
    await expect(
      loadEnv({ ...BACKEND_PROD, [name]: undefined })
    ).rejects.toThrow("Invalid environment variables")
  })

  it.each([
    ["senza GCS_BUCKET", undefined],
    ["con GCS_BUCKET vuoto", "  "],
  ])(
    "%s le chiavi di Supabase restano obbligatorie: lo storage è quello di Supabase",
    async (_, bucket) => {
      await expect(
        loadEnv({ ...BACKEND_PROD, GCS_BUCKET: bucket })
      ).rejects.toThrow("Invalid environment variables")
      const { env } = await loadEnv({
        ...BACKEND_PROD,
        GCS_BUCKET: bucket,
        SUPABASE_KEY: "service-key",
        NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
      })
      expect(env.SUPABASE_KEY).toBe("service-key")
    }
  )
})
