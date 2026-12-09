import { Link } from "react-router"
import { CustomerHeader } from "./CustomerHeader"
import { CustomerPageLayout } from "./CustomerPageLayout"

/**
 * The customer page of a customer that does not exist (deleted, say): the
 * header with «Cliente non trovato» and a link back to the list
 */
export function CustomerNotFound() {
  return (
    <CustomerPageLayout>
      <CustomerHeader customer={null} />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
        <p className="text-sm text-muted-foreground">
          Il cliente non esiste, per esempio perché è stato cancellato.
        </p>
        <Link
          to="/dashboard/customers"
          className="text-sm underline underline-offset-4 hover:text-foreground"
        >
          Torna a Clienti
        </Link>
      </div>
    </CustomerPageLayout>
  )
}
