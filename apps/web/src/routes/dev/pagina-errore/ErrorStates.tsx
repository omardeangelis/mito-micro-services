import { useSearchParams } from "react-router"
import { ErrorPage, type ErrorPageProps } from "@/routes/error/ErrorPage"

/**
 * The page of the states of brain/specs/crm/pagina-errore/STATES.md: the real
 * ErrorPage in each state, to open them in a browser. Development only (the
 * route is in `devRoutes`, out of the production bundle).
 */

const CODE = "7F3A-2C91"
const reload = () => undefined

type State = "S1" | "S2" | "S3" | "S4" | "S5" | "S6" | "S7" | "S8" | "S9"

const STATES: Record<State, Omit<ErrorPageProps, "reload">> = {
  S1: { kind: "generic", repeated: false, code: CODE },
  S2: {
    kind: "generic",
    repeated: false,
    code: CODE,
    initialPhase: "retrying",
  },
  // S3 is reached from S6 with the `online` event
  S3: { kind: "offline", repeated: false },
  S4: { kind: "generic", repeated: true, code: CODE },
  S5: { kind: "unavailable", repeated: false, code: CODE },
  S6: { kind: "offline", repeated: false },
  S7: { kind: "newVersion", repeated: false },
  S8: { kind: "session", repeated: false },
  S9: { kind: "forbidden", repeated: false },
}

const isState = (value: string): value is State => Object.hasOwn(STATES, value)

export function ErrorStates() {
  const [params] = useSearchParams()
  const query = params.get("state") ?? ""
  const state: State = isState(query) ? query : "S1"

  return <ErrorPage key={state} {...STATES[state]} reload={reload} />
}
