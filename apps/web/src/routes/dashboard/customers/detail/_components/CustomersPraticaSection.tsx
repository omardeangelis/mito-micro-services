import { Skeleton } from "@/components/ui/skeleton"
import { useCustomerPractices } from "@/api/customer"
import { type TaskStatus } from "@mito/contract/task"
import { toContactState } from "@mito/domain/contact/status"
import { CustomerPracticeList } from "./CustomerPracticeList"
import { CustomerPraticaTable } from "./CustomerPraticaTable"

import { CreatePraticaTooltipButton } from "./CreatePraticaButton"

type CustomerPraticaSectionProps = {
  id: string
  /** The state of the customer's active contact, if it has one */
  activeTaskState: TaskStatus | null | undefined
}

export function CustomerPraticaSection(props: CustomerPraticaSectionProps) {
  const { id } = props
  const { data: pratica } = useCustomerPractices(id)
  // A legacy `erogata` is Pratica caricata (AC30)
  const canAddPractice =
    props.activeTaskState !== null &&
    props.activeTaskState !== undefined &&
    toContactState(props.activeTaskState) === "caricato"
  return (
    <div className="rounded-card @container space-y-4 border border-border bg-card p-4">
      {/* Wraps at 1.25× font instead of pushing the button past the card */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-lg">Pratiche Cliente</h2>
        <CreatePraticaTooltipButton disabled={!canAddPractice} id={id}>
          Aggiungi Pratica
        </CreatePraticaTooltipButton>
      </div>
      {/* The title is there while the practices load (AC8) */}
      {pratica === undefined ? (
        <Skeleton className="h-40 w-full rounded-md" />
      ) : pratica.length === 0 ? (
        <p className="text-muted-foreground">
          Il Cliente non ha ancora nessuna pratica
        </p>
      ) : (
        <>
          <CustomerPracticeList pratica={[...pratica]} />
          <div className="@[680px]:block hidden">
            <CustomerPraticaTable pratica={[...pratica]} />
          </div>
        </>
      )}
    </div>
  )
}
