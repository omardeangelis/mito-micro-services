import { render } from "@testing-library/react"
import { type Layer } from "effect"
import { type ReactNode } from "react"
import { onTestFinished } from "vitest"
import { type Authenticated } from "@mito/contract/middleware"
import { ApiProvider } from "@/api/ApiProvider"
import { makeQueryClient } from "@/api/queryClient"
import { Toaster } from "@/components/ui/sonner"
import { type ApiGroups, type FakeHandlers, fakeRuntime } from "./fakeBackend"

export * from "./fakeBackend"

/**
 * Renders `ui` under the `ApiProvider` of the app, on a backend in memory:
 * the handlers of the test, and `unserved` for the groups it doesn't give,
 * serve the contract through its web handler, and the client
 * of the app calls it with its `fetch` (F9, H14). The toasts are rendered
 * too. No mock of modules or of the global `fetch`
 */
export function renderWithApi<Groups extends ApiGroups>(
  ui: ReactNode,
  {
    handlers,
    auth,
  }: { handlers: FakeHandlers<Groups>; auth: Layer.Layer<Authenticated> }
) {
  const { runtime, backend } = fakeRuntime({ handlers, auth })
  // The retries of `ApiUnavailable` without waiting
  const queryClient = makeQueryClient()
  queryClient.setDefaultOptions({
    queries: { ...queryClient.getDefaultOptions().queries, retryDelay: 0 },
  })
  onTestFinished(async () => {
    queryClient.clear()
    await runtime.dispose()
    await backend.dispose()
  })

  const wrap = (node: ReactNode) => (
    <ApiProvider runtime={runtime} queryClient={queryClient}>
      {node}
      <Toaster />
    </ApiProvider>
  )
  const result = render(wrap(ui))
  return {
    queryClient,
    ...result,
    /** `ui` drawn again with new props, on the same backend and cache */
    rerender: (next: ReactNode) => result.rerender(wrap(next)),
  }
}
