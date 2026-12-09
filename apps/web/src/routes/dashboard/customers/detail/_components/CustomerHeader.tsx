import { useEffect, useRef } from "react"
import { Link, useLocation } from "react-router"
import { ChevronRightIcon, XIcon } from "lucide-react"
import { type Customer } from "@mito/contract/customer"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useHistoryBack } from "@/lib/hooks/useHistoryBack"
import { BlackListBadge } from "../../_components/BlackListBadge"

/** «Cognome Nome», with the parts that exist */
const titleOf = (customer: Pick<Customer, "name" | "surname">) =>
  [customer.surname, customer.name]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ") || "Cliente senza nome"

/** Where the layers of the page (and Radix's) draw: Esc closes those first */
const CUSTOMER_LIST = "/dashboard/customers"

/**
 * The address of the list the user came from, with its filters, sort and page
 * (AC4): the row passes it in the navigation's state, and the page's own
 * replaces («Carica altri messaggi», «Aggiungi Pratica» and back) keep it, so
 * the history entry holds it, after a remount and back from another page too
 */
const listAddressOf = (state: unknown) => {
  const list = (state as { list?: unknown } | null)?.list
  return typeof list === "string" && list.startsWith(CUSTOMER_LIST)
    ? list
    : CUSTOMER_LIST
}

const OPEN_LAYER =
  "[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[data-radix-popper-content-wrapper]"

const isTyping = (target: EventTarget | null) =>
  target instanceof Element &&
  target.closest("input,textarea,select,[contenteditable]") !== null

type HeaderCustomer = Pick<Customer, "name" | "surname" | "blackListStatus">

type Props = {
  /** `undefined` while the customer loads (a skeleton title), `null` when it does not exist */
  customer: HeaderCustomer | null | undefined
}

/**
 * The header of the customer page: the link to the list, the title (it takes
 * the focus on open), the blacklist badge and «Chiudi». Esc leaves the page
 * as «Chiudi» does, unless something else on screen takes it
 */
export function CustomerHeader({ customer }: Props) {
  const goBack = useHistoryBack()
  const location = useLocation()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const list = listAddressOf(location.state)
  // The title takes the focus when the real one shows, and again for each
  // customer: back to one already read there is no skeleton in between. A
  // change of the query alone («Carica altri messaggi») keeps the focus
  const hasTitle = Boolean(customer)
  const { pathname } = location

  useEffect(() => {
    if (hasTitle) titleRef.current?.focus()
  }, [hasTitle, pathname])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      if (isTyping(event.target)) return
      if (document.querySelector(OPEN_LAYER) !== null) return
      goBack(CUSTOMER_LIST)
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [goBack])

  return (
    <header className="flex shrink-0 items-center gap-4 border-b border-border px-6 py-2.5">
      <Link
        to={list}
        className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        Clienti
        <ChevronRightIcon size={16} aria-hidden="true" />
      </Link>
      {customer === undefined ? (
        <Skeleton className="h-6 w-56 min-w-0 max-w-full" />
      ) : (
        <h1
          ref={titleRef}
          tabIndex={-1}
          className="font-heading text-title min-w-0 truncate outline-none"
        >
          {customer === null
            ? "Cliente non trovato"
            : titleOf({ name: customer.name, surname: customer.surname })}
        </h1>
      )}
      {customer && customer.blackListStatus !== "whitelisted" ? (
        <BlackListBadge
          state={customer.blackListStatus}
          withText
          className="shrink-0"
        />
      ) : null}
      <Button
        type="button"
        variant="outline"
        className="ml-auto shrink-0"
        onClick={() => goBack(CUSTOMER_LIST)}
      >
        <XIcon size={16} aria-hidden="true" />
        Chiudi
      </Button>
    </header>
  )
}
