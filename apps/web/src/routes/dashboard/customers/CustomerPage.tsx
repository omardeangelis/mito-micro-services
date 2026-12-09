import { useRef } from "react"
import { useParams } from "react-router"
import { useCustomer, useCustomerPractices } from "@/api/customer"
import { usePageOperators } from "@/api/operator"
import { useActiveTask, useContactDetail, useCustomerAlerts } from "@/api/task"
import { CustomerChatSection } from "@/components/custom/notes/CustomerChatSection"
import { CustomerHeader } from "./detail/_components/CustomerHeader"
import { CustomerNotFound } from "./detail/_components/CustomerNotFound"
import { CustomerPageSkeleton } from "./detail/_components/CustomerPageSkeleton"
import {
  CustomerColumns,
  CustomerPageLayout,
} from "./detail/_components/CustomerPageLayout"
import { CustomerAnnounceProvider } from "./detail/_components/announce"
import { CustomerPraticaSection } from "./detail/_components/CustomersPraticaSection"
import { CustomerFormSection } from "./detail/_components/CustomerFormSection"
import { CustomerContactSummary } from "./detail/_components/CustomerContactSummary"
import { CustomerCreateContact } from "./detail/_components/CustomerCreateContact"
import { CustomerExitGuard } from "./detail/_components/useExitGuard"
import type { HandoverActiveContact } from "./detail/_components/CustomerHandoverDialog"
import { type Customer } from "@mito/contract/customer"
import { type ContactDetail, type Task } from "@mito/contract/task"

/** The sheet keeps its margins at any font size on this page (AC35, R6) */
export const handle = { sheetFollowsFont: true }

/**
 * The customer sheet (`/dashboard/customers/:id`), as `customers/[id]/page.tsx`
 * of the Next.js app: the master data, the active contact (its summary, or
 * "Crea contatto"), the practices and the notes. The sheet waits for what
 * the server page read before rendering
 */
export function Component() {
  const { id = "" } = useParams()
  const customer = useCustomer(id)
  const customerTasks = useActiveTask(id)
  const task = customerTasks.data?.[0]
  // What the handover modal says about the active contact: its open alert is
  // the alert of the task that is not resolved yet
  const alerts = useCustomerAlerts(id, {
    enabled: task !== undefined && task.alertId !== null,
  })
  // The summary of the active contact is read-only (AC64, AC65): the contact
  // is read the way its detail reads it, with its operator and open alert
  const activeContactDetail = useContactDetail(String(task?.id ?? ""), {
    enabled: task !== undefined,
  })

  // Anagrafica needs the operators and Pratiche its practices: the page waits
  // for them too, so no column shows without its title or moves when they
  // arrive (AC8, AC29), and a failed read reaches the route's error (AC31)
  const operators = usePageOperators()
  const practices = useCustomerPractices(id)

  const ready =
    customer.data !== undefined &&
    operators.data !== undefined &&
    practices.data !== undefined &&
    customerTasks.data !== undefined &&
    (task === undefined ||
      (activeContactDetail.data !== undefined &&
        (task.alertId === null || alerts.data !== undefined)))
  // The last complete view: after a save the page shows it until the new one
  // is complete, as `router.refresh()` kept the page on screen
  const shown = useRef<View | undefined>(undefined)
  // A customer that does not exist (deleted, say) has its own view; a failed
  // read is not caught here, it reaches the route's error element
  if (customer.data === null) return <CustomerNotFound />
  if (ready) {
    const openAlert = task
      ? alerts.data?.find(
          (alert) => alert.id === task.alertId && !alert.isResolved
        )
      : undefined
    shown.current = {
      customer: customer.data,
      task,
      activeContact: task
        ? {
            state: task.state,
            operatorId: task.operatorId,
            alert: openAlert ? { deadline: openAlert.deadline } : null,
          }
        : null,
      contactDetail: task ? activeContactDetail.data : undefined,
    }
  }
  const view = shown.current?.customer.id === id ? shown.current : undefined
  if (view === undefined) return <CustomerPageSkeleton />
  const { task: activeTask, activeContact, contactDetail } = view

  return (
    <CustomerPageLayout>
      {/* Leaving with unsaved changes or an unsent note asks first (AC32) */}
      <CustomerExitGuard customerId={id}>
        <CustomerAnnounceProvider>
          <CustomerHeader customer={view.customer} />
          <CustomerColumns
            anagrafica={
              <CustomerFormSection
                customer={view.customer}
                activeContact={activeContact}
              />
            }
            stato={
              <>
                {contactDetail ? (
                  <CustomerContactSummary
                    customerId={id}
                    contact={contactDetail.contact}
                    alert={contactDetail.alert}
                  />
                ) : (
                  <CustomerCreateContact
                    customerId={id}
                    customerOperatorId={view.customer.operatorId}
                  />
                )}
                <CustomerPraticaSection
                  id={id}
                  activeTaskState={activeTask?.state}
                />
              </>
            }
            note={
              <CustomerChatSection key={id} customerId={id} layout="column" />
            }
          />
        </CustomerAnnounceProvider>
      </CustomerExitGuard>
    </CustomerPageLayout>
  )
}

type View = {
  customer: Customer
  task: Task | undefined
  activeContact: HandoverActiveContact | null
  contactDetail: ContactDetail | undefined
}
