import { useRef } from "react"
import { useSearchParams } from "react-router"
import { type ChatMessage } from "@mito/contract/chat"
import { useChatMessages } from "@/api/chat"
import { useCustomer } from "@/api/customer"
import { CollassableSection } from "@/components/custom/CollassableItem"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { CustomerChat, CustomerNewChat, CustomerNotes } from "./CustomerChat"
import { chatLimitOf } from "./chatLimit"

/**
 * The notes of the customer, as `CustomerChatSection` of the Next.js app: its
 * chat with the last `limit` notes, the `limit` of the address ("Carica altri
 * messaggi" raises it), or "Avvia una chat". The section shows the
 * last complete view until the next one is complete, as `router.refresh()`
 * kept the page: the notes of a started chat, or the longer list of "Carica
 * altri messaggi", replace it once they are read
 */
export function CustomerChatSection({
  customerId,
  layout,
}: {
  customerId: string
  /**
   * The right column of the customer's page (scheda-cliente-tre-colonne, D4):
   * always open, an h2 «Note» for every customer, the list filling the
   * column from 1280 px with the field at its bottom. Without it, the
   * accordion of the contact's page, as before
   */
  layout?: "column"
}) {
  const [searchParams] = useSearchParams()
  const limit = chatLimitOf(searchParams) ?? 5
  const customer = useCustomer(customerId)
  const chatId = customer.data?.chatId ?? null
  const messages = useChatMessages(chatId, limit)

  const shown = useRef<View | undefined>(undefined)
  if (customer.data !== undefined) {
    if (chatId === null) {
      shown.current = { customerId, chat: null }
    } else if (messages.data !== undefined) {
      shown.current = {
        customerId,
        chat: { id: chatId, limit, ...messages.data },
      }
    }
  }
  const view =
    shown.current?.customerId === customerId ? shown.current : undefined

  if (view === undefined)
    return layout === "column" ? (
      // The title is there while the notes load (AC8)
      <div className="flex flex-col gap-3 xl:h-full xl:min-h-0">
        {/* The row of the loaded title, with its count's height */}
        <div className="flex items-center gap-3">
          <h2 className="text-lg">Note</h2>
          <Badge variant="outline" className="invisible" aria-hidden>
            0 / 0
          </Badge>
        </div>
        <Skeleton className="h-80 w-full rounded-md xl:h-full" />
      </div>
    ) : (
      <Skeleton className="h-80 w-full rounded-md" />
    )
  const { chat } = view

  if (layout === "column") {
    return (
      // From 1280 px the column has the height of the page: the list takes
      // what the title and the field leave
      <div className="flex flex-col gap-3 xl:h-full xl:min-h-0">
        <div className="flex items-center gap-3">
          <h2 className="text-lg">Note</h2>
          {chat ? (
            <Badge variant="outline">
              {chat.messages.length} / {chat.total}
            </Badge>
          ) : null}
        </div>
        <CustomerNotes key={customerId}>
          {chat ? (
            <CustomerChat
              layout="column"
              customerId={customerId}
              chatId={chat.id}
              messages={chat.messages}
              total={chat.total}
              limit={chat.limit}
            />
          ) : (
            <CustomerNewChat
              layout="column"
              customerId={customerId}
              limit={limit}
            />
          )}
        </CustomerNotes>
      </div>
    )
  }

  return (
    // The same element with or without a chat: it outlives the swap. A new
    // customer starts over: no text, draft or announcement carried over
    <CustomerNotes key={customerId}>
      {chat ? (
        <CollassableSection defaultValue={["item-1"]}>
          <CustomerChat
            className="bg-card"
            customerId={customerId}
            chatId={chat.id}
            messages={chat.messages}
            total={chat.total}
            limit={chat.limit}
          />
        </CollassableSection>
      ) : (
        <CustomerNewChat customerId={customerId} limit={limit} />
      )}
    </CustomerNotes>
  )
}

type View = {
  customerId: string
  chat: {
    id: number
    limit: number
    messages: readonly ChatMessage[]
    total: number
  } | null
}
