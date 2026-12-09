import { Skeleton } from "@/components/ui/skeleton"
import { CustomerHeader } from "./CustomerHeader"
import { CustomerColumns, CustomerPageLayout } from "./CustomerPageLayout"

/**
 * The page while the customer reads: the real header («Clienti», «Chiudi»
 * and Esc work) with a skeleton title, and the three zones in place. Stacked
 * (below 1280 px), Anagrafica and Stato take the heights of the loaded page,
 * so they stay where they are (AC29): the form is always as tall (456 px at
 * 16 px, 4 of them its borders), and Stato and Pratiche take those of the
 * most common customer (an active contact with its alert, three practices)
 */
export function CustomerPageSkeleton() {
  return (
    <CustomerPageLayout>
      <CustomerHeader customer={undefined} />
      <CustomerColumns
        anagrafica={
          <div className="flex min-h-[calc(28.25rem+4px)] flex-col gap-4 xl:min-h-0">
            <Skeleton className="h-9 w-full rounded-md" />
            <Skeleton className="h-9 w-full rounded-md" />
            <Skeleton className="h-9 w-full rounded-md" />
            <Skeleton className="h-9 w-3/4 rounded-md" />
          </div>
        }
        stato={
          <>
            <Skeleton className="h-[12.3125rem] w-full rounded-md" />
            <Skeleton className="h-[14.5rem] w-full rounded-md" />
          </>
        }
        note={<Skeleton className="h-full min-h-40 w-full rounded-md" />}
      />
    </CustomerPageLayout>
  )
}
