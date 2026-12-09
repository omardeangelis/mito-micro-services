import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import { type BlockerFunction, useBlocker } from "react-router"
import { AlertDialog as AlertDialogPrimitive } from "radix-ui"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { useUnsentNote } from "@/components/custom/notes/unsentNote"

// The confirmation before leaving the customer page with unsaved work
// (scheda-cliente-tre-colonne, AC32): the changes of «Anagrafica» not saved
// yet, or a text in the note field that leaving would throw away

interface AnagraficaState {
  /** Changes not saved yet */
  unsaved: boolean
  /** A save in flight */
  saving: boolean
}

const CLEAN: AnagraficaState = { unsaved: false, saving: false }

/** Tells the page whether «Anagrafica» has changes not saved yet */
const AnagraficaContext = createContext<(state: AnagraficaState) => void>(
  () => {
    // Outside the customer page nothing asks before leaving
  }
)

/**
 * The form of «Anagrafica» says whether it has changes not saved yet, and
 * whether a save is in flight
 */
export function useReportUnsavedAnagrafica(unsaved: boolean, saving = false) {
  const report = useContext(AnagraficaContext)
  useEffect(() => {
    report({ unsaved, saving })
    return () => report(CLEAN)
  }, [report, unsaved, saving])
}

const TITLES = {
  anagrafica: "Hai modifiche non salvate in Anagrafica",
  nota: "Hai una nota non inviata",
  saving: "Salvataggio in corso",
}

const DESCRIPTIONS = {
  anagrafica: "Se esci, le modifiche di Anagrafica andranno perse.",
  nota: "Se esci, il testo della nota andrà perso.",
  both: "Se esci, le modifiche di Anagrafica e il testo della nota andranno persi.",
  saving:
    "Le modifiche di Anagrafica si stanno salvando: la scheda esce da sola appena sono salvate.",
}

/**
 * Asks before leaving the customer page while something would be lost: a
 * navigation to another path in the app opens the confirmation, a reload or
 * the closing of the tab the browser's own warning. A change of the query
 * alone («Carica altri messaggi») stays on the page and asks nothing. The text
 * of a note whose send failed is kept (AC21): it asks nothing either
 */
export function CustomerExitGuard({
  customerId,
  children,
}: {
  customerId: string
  children: ReactNode
}) {
  const [{ unsaved: anagrafica, saving }, setAnagrafica] =
    useState<AnagraficaState>(CLEAN)
  const note = useUnsentNote(customerId)
  const nota = note.text.trim() !== "" && !note.failed
  const unsaved = anagrafica || nota

  // Where the focus was when the navigation was stopped: «Resta sulla scheda»
  // brings it back there («Chiudi», «Clienti», a field for Esc or indietro)
  const returnTo = useRef<Element | null>(null)
  const leaving = useRef(false)
  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) => {
      const block =
        unsaved && currentLocation.pathname !== nextLocation.pathname
      // React Router asks again for every navigation while the confirmation
      // is open: the focus is in the dialog then, and the place to go back to
      // is still the first one
      if (block && returnTo.current === null) {
        returnTo.current = document.activeElement
        leaving.current = false
      }
      return block
    },
    [unsaved]
  )
  const blocker = useBlocker(shouldBlock)

  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [unsaved])

  const stay = () => {
    if (blocker.state === "blocked") blocker.reset()
  }
  const leave = () => {
    // Once: the page may already be leaving on its own (below)
    if (blocker.state !== "blocked" || leaving.current) return
    leaving.current = true
    blocker.proceed()
  }

  // A save in flight that succeeds while the confirmation is open leaves
  // nothing to lose: the page goes where the user asked (AC32). A note whose
  // send failed meanwhile is kept for the customer (AC21): the toast says so,
  // or the operator would take it for sent
  const noteFailed = note.failed && note.text.trim() !== ""
  useEffect(() => {
    if (blocker.state !== "blocked" || unsaved || leaving.current) return
    leaving.current = true
    if (noteFailed)
      toast.error("", {
        duration: 8000,
        description: "Nota non inviata, la ritrovi nella scheda",
      })
    blocker.proceed()
  }, [blocker, unsaved, noteFailed])

  // While «Salva» is in flight nothing is lost yet: the page leaves on its
  // own once the save succeeds (above), and a failure keeps the changes here
  const onlySaving = anagrafica && saving && !nota
  const title = onlySaving
    ? TITLES.saving
    : anagrafica
      ? TITLES.anagrafica
      : TITLES.nota
  const description = onlySaving
    ? DESCRIPTIONS.saving
    : anagrafica && nota
      ? DESCRIPTIONS.both
      : anagrafica
        ? DESCRIPTIONS.anagrafica
        : DESCRIPTIONS.nota

  return (
    <AnagraficaContext value={setAnagrafica}>
      {children}
      <AlertDialogPrimitive.Root
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open) stay()
        }}
      >
        <AlertDialogPrimitive.Portal>
          {/* It fades and zooms only without reduced motion: a
              `motion-reduce:animate-none` loses to the `data-[state]`
              selectors, which weigh more */}
          <AlertDialogPrimitive.Overlay className="bg-overlay fixed inset-0 z-50 duration-200 data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=closed]:animate-out" />
          <AlertDialogPrimitive.Content
            className="rounded-sheet shadow-pop fixed left-[50%] top-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] grid-cols-[minmax(0,1fr)] gap-4 border border-border bg-card p-6 text-foreground outline-none duration-200 data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=closed]:animate-out sm:max-w-md"
            // No trigger to go back to: the focus goes where it was when the
            // navigation was stopped, unless the page is going away
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              const target = returnTo.current
              returnTo.current = null
              if (leaving.current) return
              if (target instanceof HTMLElement && target.isConnected)
                target.focus({ preventScroll: true })
            }}
          >
            <div className="flex flex-col gap-2 text-center sm:text-left">
              <AlertDialogPrimitive.Title className="font-heading break-words text-lg leading-none">
                {title}
              </AlertDialogPrimitive.Title>
              <AlertDialogPrimitive.Description className="text-sm text-muted-foreground">
                {description}
              </AlertDialogPrimitive.Description>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {/* The cancel of an alert dialog takes the focus on open */}
              <AlertDialogPrimitive.Cancel asChild>
                <Button variant="outline">Resta sulla scheda</Button>
              </AlertDialogPrimitive.Cancel>
              <Button variant="destructive" onClick={leave}>
                {onlySaving ? "Esci subito" : "Esci senza salvare"}
              </Button>
            </div>
          </AlertDialogPrimitive.Content>
        </AlertDialogPrimitive.Portal>
      </AlertDialogPrimitive.Root>
    </AnagraficaContext>
  )
}
