import { Outlet } from "react-router"
import { useStreakReset } from "./retryStreak"

/** The element of the root route: resets the failure count (S4) once a page works, then renders the route */
export function StreakReset() {
  useStreakReset()
  return <Outlet />
}
