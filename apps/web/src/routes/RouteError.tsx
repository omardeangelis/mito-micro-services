import { useEffect, useState } from "react"
import { useLocation, useRouteError } from "react-router"
import { ErrorPage } from "./error/ErrorPage"
import { captureOnce, codeFor } from "./error/errorCode"
import { openState } from "./error/openState"

/**
 * The error of a route (its `errorElement`): React Router catches what a
 * route throws while rendering before the root `ErrorBoundary` sees it, so
 * the report goes from here, as `global-error.tsx` of the Next.js app. The
 * failure is counted before the first paint, so a second failure of the
 * same address opens straight on S4; the code is the one of the event the
 * report sends
 */
export function RouteError({
  reload = () => window.location.reload(),
}: {
  reload?: () => void
}) {
  const error = useRouteError()
  const { pathname, search } = useLocation()
  const [state] = useState(() => openState(error, pathname + search))
  const [eventId, setEventId] = useState<string>()

  useEffect(() => {
    setEventId(captureOnce(error))
  }, [error])

  return (
    <ErrorPage
      kind={state.kind}
      repeated={state.repeated}
      code={codeFor(eventId)}
      reload={reload}
    />
  )
}
