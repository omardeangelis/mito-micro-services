import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useState,
  useRef,
} from "react"

type Announce = (message: string) => void

const AnnounceContext = createContext<Announce>(() => undefined)

/**
 * The one live region of the customer page, `sr-only` and there before
 * anything is said. Each announcement is a new node with its own `key`, or
 * the same text said twice would not be heard (as in `ContactSheet`)
 */
export function CustomerAnnounceProvider({
  children,
}: {
  children: ReactNode
}) {
  const [status, setStatus] = useState<{ key: number; text: string } | null>(
    null
  )
  const count = useRef(0)
  const announce = useCallback<Announce>((text) => {
    count.current += 1
    setStatus({ key: count.current, text })
  }, [])
  return (
    <AnnounceContext value={announce}>
      {children}
      <div role="status" aria-live="polite" className="sr-only">
        {status === null ? null : <p key={status.key}>{status.text}</p>}
      </div>
    </AnnounceContext>
  )
}

/** A stable function that announces `message` in the region of the page */
export const useCustomerAnnounce = () => use(AnnounceContext)
