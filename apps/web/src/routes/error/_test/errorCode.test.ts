import * as Sentry from "@sentry/react"
import { afterEach, describe, expect, it } from "vitest"
import { codeFor, formatErrorCode, registerErrorCode } from "../errorCode"

// A DSN that only has the right shape: the transport below never sends it
const DSN = "https://key@o0.ingest.sentry.io/0"

type Envelope = [unknown, [unknown, unknown][]]

/** A Sentry client that keeps its events in memory, with no module mocked */
function initInMemory(options: { enabled?: boolean } = {}) {
  const events: Sentry.ErrorEvent[] = []
  Sentry.init({
    dsn: DSN,
    enabled: options.enabled ?? true,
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

afterEach(async () => {
  await Sentry.close()
})

describe("formatErrorCode", () => {
  it("keeps the first 8 hex digits of the event id, in capitals, as XXXX-XXXX", () => {
    expect(formatErrorCode("7f3a2c91aabbccddeeff00112233445")).toBe("7F3A-2C91")
  })
})

describe("the code of an error in Sentry (AC6)", () => {
  it("tags the event with the code the page shows", async () => {
    const events = initInMemory()

    const eventId = Sentry.captureException(new Error("render failed"))
    await Sentry.flush()

    expect(events).toHaveLength(1)
    expect(events[0]?.tags?.error_code).toBe(formatErrorCode(eventId))
    expect(codeFor(eventId)).toBe(formatErrorCode(eventId))
  })

  it("shows no code when Sentry is not enabled", () => {
    initInMemory({ enabled: false })

    const eventId = Sentry.captureException(new Error("render failed"))

    expect(codeFor(eventId)).toBeUndefined()
  })

  it("shows no code without an event id", () => {
    initInMemory()

    expect(codeFor("")).toBeUndefined()
    expect(codeFor(undefined)).toBeUndefined()
  })
})
