import * as Sentry from "@sentry/react"

/** The first 8 hex digits of the Sentry event id, in capitals, as `7F3A-2C91` */
export function formatErrorCode(eventId: string): string {
  const head = eventId.slice(0, 8).toUpperCase()
  return `${head.slice(0, 4)}-${head.slice(4)}`
}

/** The code the page shows: none when Sentry is off or gave no event id */
export function codeFor(eventId: string | undefined): string | undefined {
  if (!Sentry.isEnabled() || !eventId) return undefined
  return formatErrorCode(eventId)
}

/** The event id of each error object already sent */
const sent = new WeakMap<object, string>()

/**
 * Reports `error` to Sentry once and returns the id of its event. An error
 * object that comes back (a failed query thrown again from the cache, a
 * route mounted again) keeps its first id: Sentry sends nothing the second
 * time but would return a new id, one no event carries
 */
export function captureOnce(error: unknown): string {
  const key = typeof error === "object" && error !== null ? error : undefined
  const known = key && sent.get(key)
  if (known) return known
  const id = Sentry.captureException(error)
  if (key) sent.set(key, id)
  return id
}

/** Tags every event with the code the page shows, so `error_code:<code>` finds it in Sentry */
export function registerErrorCode(): void {
  Sentry.addEventProcessor((event) => {
    if (event.event_id)
      event.tags = {
        ...event.tags,
        error_code: formatErrorCode(event.event_id),
      }
    return event
  })
}
