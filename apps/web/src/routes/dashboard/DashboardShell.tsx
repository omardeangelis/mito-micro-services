import { Outlet, useMatches } from "react-router"
import { cn } from "@/lib/utils"
import { DashboardLayout } from "@/components/layout/DashboardLayout"
import { UserPreferenceProvider } from "@/store/context/UserPreferenceContext"
import { ImportStatusProvider } from "./import/ImportStatus"
import { RequireSession } from "./RequireSession"

/**
 * A page whose route `handle` has `sheetFollowsFont` (the customer page, AC35)
 * gets a sheet that keeps its 8 px margins at any browser font size, so the
 * window never scrolls. The other pages keep today's height (R6)
 */
const useSheetFollowsFont = () =>
  useMatches().some(
    ({ handle }) =>
      (handle as { sheetFollowsFont?: boolean } | undefined)
        ?.sheetFollowsFont === true
  )

/**
 * The layout of /dashboard, as `dashboard/layout.tsx` of the Next.js app:
 * the guard, the preferences, the notice of an import's end, the sidebar and
 * the page, on its sheet
 */
export function DashboardShell() {
  const sheetFollowsFont = useSheetFollowsFont()
  return (
    <RequireSession>
      <UserPreferenceProvider>
        <ImportStatusProvider>
          <main className="bg-sidebar relative flex flex-row">
            <DashboardLayout />
            {/* The sheet of every page (D17): 8 px from the top, right and
                bottom of the window, no line between it and the sidebar */}
            <div
              className={cn(
                "rounded-sheet my-2 mr-2 min-w-0 flex-1 overflow-hidden border border-border bg-card shadow-card",
                sheetFollowsFont
                  ? "h-[calc(100dvh-1rem)]"
                  : "h-[calc(100dvh-16px)]"
              )}
            >
              <Outlet />
            </div>
          </main>
        </ImportStatusProvider>
      </UserPreferenceProvider>
    </RequireSession>
  )
}
