import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createBrowserRouter, RouterProvider } from "react-router"
import { onTestFinished } from "vitest"
import { UserPreferenceContext } from "@/store/context/UserPreferenceContext"
import { createUserPreferenceStore } from "@/store/userPreferences"
import { renderWithApi } from "@/test/api"
import { Component as CustomerPage } from "../../../dashboard/customers/CustomerPage"
import { stateBackend } from "../backend"
import { CUSTOMER_ID, type StateId } from "../states"

/** The states whose page never gets to show the customer */
const NEVER_LOADS: StateId[] = [
  "caricamento",
  "non-trovato",
  "errore-lettura",
  "offline",
]

/**
 * Opens the real customer page, at `/dashboard/customers/customer-1`, on the
 * backend in memory of `id` (the same the dev route serves), and waits for the
 * form when the state loads
 */
export async function openState(id: StateId) {
  const backend = stateBackend(id)
  window.history.replaceState(null, "", `/dashboard/customers/${CUSTOMER_ID}`)
  const router = createBrowserRouter([
    {
      path: "/dashboard/customers/:id",
      element: <CustomerPage />,
      errorElement: <p>errore della rotta</p>,
    },
    { path: "*", element: <p>altra pagina</p> },
  ])
  const store = createUserPreferenceStore({
    role: backend.role,
    operatorId: backend.operatorId,
  })
  onTestFinished(() => {
    router.dispose()
    window.history.replaceState(null, "", "/")
  })
  renderWithApi(
    <UserPreferenceContext value={store}>
      <RouterProvider router={router} />
    </UserPreferenceContext>,
    { handlers: backend.handlers, auth: backend.auth }
  )
  if (!NEVER_LOADS.includes(id))
    await screen.findByRole("button", { name: "Salva" })
  return { user: userEvent.setup(), backend }
}
