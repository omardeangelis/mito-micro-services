import { type ReactNode } from "react"

/**
 * The frame of the customer page: the height the page gets, scrolled as a
 * whole below `xl`. The loading state and «Cliente non trovato» use it too
 */
export function CustomerPageLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-customer-page
      className="flex h-full min-h-0 flex-col overflow-y-auto xl:overflow-hidden"
    >
      {children}
    </div>
  )
}

// The focus ring of a column stays inside it; `relative` keeps the hidden
// native select of «Provenienza» in its column
const COLUMN =
  "relative min-w-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"

/**
 * The three zones of the customer page, «Anagrafica», «Stato del cliente e
 * pratiche» and «Note», in the same widths and paddings for the loaded page
 * and its skeleton, so nothing moves when the data arrives
 */
export function CustomerColumns({
  anagrafica,
  stato,
  note,
}: {
  anagrafica: ReactNode
  stato: ReactNode
  note: ReactNode
}) {
  return (
    // Stacked, the sections keep 16 px between them however tall the sheet
    // is (AC16); from 1280 px the one row takes the whole height
    <div className="grid min-h-0 flex-1 grid-cols-1 content-start py-2 xl:grid-cols-[minmax(280px,320px)_minmax(0,1fr)_minmax(300px,360px)] xl:content-normal xl:py-0">
      <section
        aria-label="Anagrafica"
        tabIndex={0}
        // The sheet's corner (12 px, inside its 1 px border) would cut the ring
        className={`${COLUMN} px-6 py-2 xl:overflow-y-auto xl:rounded-bl-[11px] xl:border-r xl:border-border xl:px-4 xl:py-4`}
      >
        {anagrafica}
      </section>
      <div
        aria-label="Stato del cliente e pratiche"
        role="region"
        tabIndex={0}
        className={`${COLUMN} @container flex flex-col gap-4 px-6 py-2 xl:overflow-y-auto xl:px-4 xl:py-4`}
      >
        {stato}
      </div>
      <section
        aria-label="Note"
        className={`${COLUMN} xl:bg-sidebar/40 px-6 py-2 xl:flex xl:flex-col xl:overflow-hidden xl:border-l xl:border-border xl:px-4 xl:py-4`}
      >
        {note}
      </section>
    </div>
  )
}
