// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { Cause, Layer } from "effect"
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWTPayload,
  SignJWT,
} from "jose"
import { ErrorReporter } from "@mito/server/effect/errorReporter"
import { reportedErrors } from "@/test/errorReporter"
import { CronAuth } from "../cron/auth"
import {
  SentryCheck,
  type SentryClient,
  sentryCheckRoutes,
} from "../sentryCheck"

const AUDIENCE = "https://mito-crm-prod.example.run.app"
const SCHEDULER = "mito-crm-scheduler-prod@mito-crm.iam.gserviceaccount.com"

let googleKey: CryptoKey
let otherKey: CryptoKey
let keys: ReturnType<typeof createLocalJWKSet>

beforeAll(async () => {
  const google = await generateKeyPair("RS256")
  googleKey = google.privateKey
  otherKey = (await generateKeyPair("RS256")).privateKey
  const jwk = await exportJWK(google.publicKey)
  keys = createLocalJWKSet({ keys: [{ ...jwk, kid: "google", alg: "RS256" }] })
})

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined)
})

/** An ID token as Google signs it for the scheduler, with `claims` changed. */
const idToken = (claims: JWTPayload = {}, key = googleKey) =>
  new SignJWT({
    iss: "https://accounts.google.com",
    aud: AUDIENCE,
    email: SCHEDULER,
    email_verified: true,
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: "google" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key)

const sentryOff: SentryClient = {
  enabled: () => false,
  flush: vi.fn(async () => true),
}

const routesWith = (
  sentry: SentryClient = sentryOff,
  auth = CronAuth.layerOidc(
    { audience: AUDIENCE, serviceAccount: SCHEDULER },
    keys
  )
) => sentryCheckRoutes(Layer.merge(auth, ErrorReporter.layer), sentry)

const call = async (
  authorization?: string,
  routes = routesWith(),
  method = "POST"
) => {
  const response = await routes.request("/", {
    method,
    headers: authorization ? { authorization } : {},
  })
  return { status: response.status, body: await response.text() }
}

describe("il controllo di Sentry del backend (M16, F9 del runbook)", () => {
  it("con il token dello scheduler manda a Sentry un errore SentryCheck", async () => {
    const result = await call(`Bearer ${await idToken()}`)

    expect(result.status).toBe(200)
    expect(JSON.parse(result.body)).toEqual({ reported: true, sentry: "off" })
    expect(reportedErrors).toHaveLength(1)
    const error = Cause.squash(reportedErrors[0]!.cause)
    expect(error).toBeInstanceOf(SentryCheck)
    expect((error as SentryCheck).message).toMatch(/F9.*not a fault/)
    expect(reportedErrors[0]!.data).toEqual({ check: "sentry" })
  })

  it("con Sentry acceso aspetta che l'evento parta prima di rispondere", async () => {
    const flush = vi.fn(async () => true)
    const result = await call(
      `Bearer ${await idToken()}`,
      routesWith({ enabled: () => true, flush })
    )

    expect(JSON.parse(result.body)).toEqual({ reported: true, sentry: "sent" })
    expect(flush).toHaveBeenCalledWith(5000)
  })

  it("dice timeout quando l'evento non parte in 5 secondi", async () => {
    const result = await call(
      `Bearer ${await idToken()}`,
      routesWith({ enabled: () => true, flush: async () => false })
    )

    expect(JSON.parse(result.body)).toEqual({
      reported: true,
      sentry: "timeout",
    })
  })

  it.each([
    ["senza token", async () => undefined],
    ["con un token non Bearer", async () => `Basic ${await idToken()}`],
    [
      "con un token firmato da un'altra chiave",
      async () => `Bearer ${await idToken({}, otherKey)}`,
    ],
    [
      "con un token per un altro servizio",
      async () => `Bearer ${await idToken({ aud: "https://other.run.app" })}`,
    ],
    [
      "con un token di un altro service account",
      async () =>
        `Bearer ${await idToken({ email: "someone@mito-crm.iam.gserviceaccount.com" })}`,
    ],
  ])("risponde 401 e non manda nulla %s", async (_, authorization) => {
    const result = await call(await authorization())

    expect(result.status).toBe(401)
    expect(JSON.parse(result.body)).toEqual({ error: "Unauthorized" })
    expect(reportedErrors).toHaveLength(0)
  })

  it("senza la configurazione dello scheduler risponde 503 e non manda nulla", async () => {
    const result = await call(
      `Bearer ${await idToken()}`,
      routesWith(sentryOff, CronAuth.layerDisabled)
    )

    expect(result.status).toBe(503)
    expect(reportedErrors).toHaveLength(0)
  })

  it("accetta solo POST", async () => {
    const result = await call(`Bearer ${await idToken()}`, routesWith(), "GET")

    expect(result.status).toBe(404)
    expect(reportedErrors).toHaveLength(0)
  })
})
