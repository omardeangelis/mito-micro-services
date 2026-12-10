import * as Sentry from "@sentry/node"
import { Cause, Effect, Exit, type Layer, Option, Schema } from "effect"
import { Hono } from "hono"
import { ErrorReporter } from "@mito/server/effect/errorReporter"
import { CronAuth, CronNotConfigured, CronUnauthorized } from "./cron/auth"

/** The error the check reports on purpose: no fault behind it. */
export class SentryCheck extends Schema.TaggedError<SentryCheck>()(
  "SentryCheck",
  { message: Schema.String }
) {}

export type SentryCheckContext = CronAuth | ErrorReporter

/** What the route reads of the Sentry client of `instrument.ts`. */
export type SentryClient = {
  /** Whether the client sends: production with a DSN. */
  readonly enabled: () => boolean
  /** Waits up to `timeoutMs` for the queued events to leave. */
  readonly flush: (timeoutMs: number) => Promise<boolean>
}

const sentryNode: SentryClient = {
  enabled: () => {
    const client = Sentry.getClient()
    return client?.getOptions().enabled === true && !!client.getDsn()
  },
  flush: (timeoutMs) => Sentry.flush(timeoutMs),
}

const reportCheck = Effect.fnUntraced(function* (
  authorization: string | undefined
) {
  yield* (yield* CronAuth).verify(authorization)
  yield* (yield* ErrorReporter).report(
    Cause.fail(
      new SentryCheck({
        message:
          "Sentry check of the backend (runbook-finestra-prod, F9): not a fault",
      })
    ),
    { check: "sentry" }
  )
})

/**
 * POST /: reports a `SentryCheck` error with `ErrorReporter`, the path of the
 * crons' failures, so the production window can see an issue reach Sentry
 * (F9 of the runbook). Only Cloud Scheduler's caller may call it, as for the
 * crons: outside /api, no Vercel rewrite reaches it. It waits for the event
 * to leave before answering, because Cloud Run takes the CPU away once the
 * response is sent. The body says what Sentry did: `sent`, `timeout` (still
 * queued after 5 seconds), or `off` (not production, or no DSN: staging).
 */
export const sentryCheckRoutes = (
  layer: Layer.Layer<SentryCheckContext>,
  sentry: SentryClient = sentryNode
) => {
  const routes = new Hono()
  routes.post("/", async (c) => {
    const exit = await Effect.runPromiseExit(
      reportCheck(c.req.header("authorization")).pipe(Effect.provide(layer))
    )
    if (Exit.isFailure(exit)) {
      const error = Option.getOrUndefined(Cause.findErrorOption(exit.cause))
      if (error instanceof CronUnauthorized) {
        console.warn(`Sentry check refused: ${error.reason}`)
        return c.json({ error: "Unauthorized" }, 401)
      }
      if (error instanceof CronNotConfigured) {
        return c.json({ error: "Not configured" }, 503)
      }
      console.error("Sentry check failed", Cause.pretty(exit.cause))
      return c.json({ error: "failed" }, 500)
    }
    if (!sentry.enabled()) return c.json({ reported: true, sentry: "off" })
    const sent = await sentry.flush(5000)
    return c.json({ reported: true, sentry: sent ? "sent" : "timeout" })
  })
  return routes
}
