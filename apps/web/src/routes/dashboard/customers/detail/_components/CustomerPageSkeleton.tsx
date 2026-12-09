import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { CustomerHeader } from "./CustomerHeader"
import { CustomerColumns, CustomerPageLayout } from "./CustomerPageLayout"

const CARD = "rounded-card border border-border bg-card p-4"

/**
 * The page while the customer reads: the real header («Clienti», «Chiudi»
 * and Esc work) with a skeleton title, and the three zones in place with the
 * titles of their sections, which are fixed texts (AC8). Each section is the
 * card of the loaded page, with its title row, so the titles don't move when
 * the data arrives. Stacked (below 1280 px), Anagrafica and Stato take the
 * heights of the loaded page, so they stay where they are (AC29): the form is
 * always as tall (456 px at 16 px, 4 of them its borders), and Stato and
 * Pratiche take those of the most common customer (an active contact with
 * its alert, three practices)
 */
export function CustomerPageSkeleton() {
  return (
    <CustomerPageLayout>
      <CustomerHeader customer={undefined} />
      <CustomerColumns
        anagrafica={
          <div
            className={`${CARD} flex min-h-[calc(28.25rem+4px)] flex-col gap-4 xl:min-h-0`}
          >
            {/* The row of the title, as tall as the one with «Salva» */}
            <div className="h-7.5 flex items-center justify-between">
              <h2 className="text-lg">Anagrafica</h2>
            </div>
            <Skeleton className="h-9 w-full rounded-md" />
            <Skeleton className="h-9 w-full rounded-md" />
            <Skeleton className="h-9 w-3/4 rounded-md" />
          </div>
        }
        stato={
          <>
            <div
              className={`${CARD} flex h-[12.3125rem] flex-col gap-2 overflow-hidden`}
            >
              {/* As tall as the row with «Gestisci contatto» */}
              <div className="h-6.5 flex items-center">
                <h2 className="text-lg">Stato del cliente</h2>
              </div>
              <Skeleton className="w-full flex-1 rounded-md" />
            </div>
            <div
              className={`${CARD} flex h-[14.5rem] flex-col gap-4 overflow-hidden`}
            >
              {/* As tall as the row with «Aggiungi Pratica» */}
              <div className="h-7.5 flex items-center">
                <h2 className="text-lg">Pratiche Cliente</h2>
              </div>
              <Skeleton className="w-full flex-1 rounded-md" />
            </div>
          </>
        }
        note={
          // As the notes while they load (`CustomerChatSection`)
          <div className="flex flex-col gap-3 xl:h-full xl:min-h-0">
            <div className="flex items-center gap-3">
              <h2 className="text-lg">Note</h2>
              <Badge variant="outline" className="invisible" aria-hidden>
                0 / 0
              </Badge>
            </div>
            <Skeleton className="h-80 w-full rounded-md xl:h-full" />
          </div>
        }
      />
    </CustomerPageLayout>
  )
}
