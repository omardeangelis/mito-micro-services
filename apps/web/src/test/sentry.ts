import * as Sentry from "@sentry/react"
import { registerErrorCode } from "@/routes/error/errorCode"

// A DSN that only has the right shape: the transport below never sends it
const DSN = "https://key@o0.ingest.sentry.io/0"

type Envelope = [unknown, [unknown, unknown][]]

/**
 * A real Sentry client that keeps its events in memory, with the tag of the
 * error code as `initSentry` registers it: no module of Sentry is mocked.
 * Close it with `Sentry.close()` after the test
 */
export function initInMemorySentry(): Sentry.ErrorEvent[] {
  const events: Sentry.ErrorEvent[] = []
  Sentry.init({
    dsn: DSN,
    defaultIntegrations: false,
    transport: () => ({
      send: (envelope) => {
        for (const [, item] of (envelope as unknown as Envelope)[1]) {
          const event = item as Sentry.ErrorEvent
          if (typeof event === "object" && "event_id" in event)
            events.push(event)
        }
        return Promise.resolve({})
      },
      flush: () => Promise.resolve(true),
    }),
  })
  registerErrorCode()
  return events
}
