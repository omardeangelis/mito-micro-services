import { lazy, Suspense, useState } from "react"
import { useSearchParams } from "react-router"
import { ApiProvider } from "@/api/ApiProvider"
import { makeQueryClient } from "@/api/queryClient"
import { DashboardLayout } from "@/components/layout/DashboardLayout"
import { UserPreferenceProvider } from "@/store/context/UserPreferenceContext"
import { fakeRuntime } from "@/test/fakeBackend"
import { stateBackend } from "./backend"
import { isStateId, type StateId } from "./states"

const CustomerPage = lazy(async () => ({
  default: (await import("../../dashboard/customers/CustomerPage")).Component,
}))

/**
 * The real customer page on a backend in memory, for development only
 * (`/_dev/scheda-cliente/customer-1?state=<id>`, `completo` by default): the
 * states of the spec matrix. Nothing outside `routes/dev` imports it
 */
export function SchedaCliente() {
  const [searchParams] = useSearchParams()
  const param = searchParams.get("state")
  const state: StateId = isStateId(param) ? param : "completo"
  return <Harness key={state} state={state} />
}

function Harness({ state }: { state: StateId }) {
  const [backend] = useState(() => {
    const { handlers, auth } = stateBackend(state)
    const { runtime } = fakeRuntime({ handlers, auth })
    return { runtime, queryClient: makeQueryClient() }
  })
  // Never disposed: StrictMode runs the cleanup of an effect and keeps the
  // state, and a harness can leak one runtime per state switched to

  return (
    <ApiProvider runtime={backend.runtime} queryClient={backend.queryClient}>
      <UserPreferenceProvider>
        <main className="bg-sidebar relative flex flex-row">
          <DashboardLayout />
          <div className="rounded-sheet my-2 mr-2 h-[calc(100dvh-1rem)] min-w-0 flex-1 overflow-hidden border border-border bg-card shadow-card">
            <Suspense fallback={null}>
              <CustomerPage />
            </Suspense>
          </div>
        </main>
      </UserPreferenceProvider>
    </ApiProvider>
  )
}
