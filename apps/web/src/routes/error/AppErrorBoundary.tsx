import * as Sentry from "@sentry/react"
import { type PropsWithChildren, useState } from "react"
import { ErrorPage } from "./ErrorPage"
import { codeFor } from "./errorCode"
import { openState } from "./openState"

/**
 * The boundary around the whole app, for what escapes the routes (the router
 * itself, the Toaster): it reports the error and shows Ops. Riprova reloads
 * the page instead of rendering the same tree again
 */
export function AppErrorBoundary({
  children,
  reload = () => window.location.reload(),
}: PropsWithChildren<{ reload?: () => void }>) {
  return (
    <Sentry.ErrorBoundary
      fallback={({ error, eventId }) => (
        <BoundaryPage error={error} eventId={eventId} reload={reload} />
      )}
    >
      {children}
    </Sentry.ErrorBoundary>
  )
}

/**
 * The fallback of the boundary, outside the router: the address is the one
 * of `window.location`, the code the one of the event the boundary sent
 */
function BoundaryPage({
  error,
  eventId,
  reload,
}: {
  error: unknown
  eventId: string
  reload: () => void
}) {
  const [state] = useState(() =>
    openState(error, window.location.pathname + window.location.search)
  )

  return (
    <ErrorPage
      kind={state.kind}
      repeated={state.repeated}
      code={codeFor(eventId)}
      reload={reload}
    />
  )
}
