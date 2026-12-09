import { Check, Copy, House, LogIn, RotateCw } from "lucide-react"
import { type CSSProperties, useEffect, useRef, useState } from "react"
import "./error-page.css"
import { type ErrorKind, errorCopy, showsCode } from "./errorKind"

/** The props of the error page */
export type ErrorPageProps = {
  kind: ErrorKind
  repeated: boolean
  code?: string
  reload: () => void
  initialPhase?: "retrying"
}

type Phase = "idle" | "retrying" | "recovered"

const LETTERS = [
  { ch: "O", r: "-8deg", dot: false },
  { ch: "p", r: "6deg", dot: false },
  { ch: "s", r: "-4deg", dot: false },
  { ch: ".", r: "0deg", dot: true },
]

/** Inline style with the custom properties the page CSS reads */
const vars = (values: Record<string, string | number>): CSSProperties => values

/** The code as a button: a click copies it, a failed copy leaves it selected */
function CodeButton({
  code,
  className,
  kind,
}: {
  code: string
  className: string
  kind?: string
}) {
  const [copied, setCopied] = useState(false)
  const text = useRef<HTMLSpanElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const select = () => {
    clearTimeout(timer.current)
    setCopied(false)
    if (!text.current) return
    const range = document.createRange()
    range.selectNodeContents(text.current)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
  }

  const copy = () => {
    const clipboard =
      typeof navigator === "undefined" ? undefined : navigator.clipboard
    if (!clipboard) {
      select()
      return
    }
    clipboard.writeText(code).then(() => {
      clearTimeout(timer.current)
      setCopied(true)
      timer.current = setTimeout(() => setCopied(false), 1600)
    }, select)
  }

  const Icon = copied ? Check : Copy
  return (
    <>
      <button
        type="button"
        className={className}
        data-kind={kind}
        onClick={copy}
      >
        <span ref={text}>{code}</span>
        <Icon size={14} aria-hidden />
      </button>
      <span aria-live="polite" aria-atomic="true" className="sr-only">
        {copied ? "Codice copiato" : ""}
      </span>
    </>
  )
}

/** The error page «Ops»: one word, one line, what the user can do */
export function ErrorPage({
  kind,
  repeated,
  code,
  reload,
  initialPhase,
}: ErrorPageProps) {
  const copy = errorCopy(kind, { repeated, hasCode: code !== undefined })
  const shownCode =
    code !== undefined && showsCode(kind, { repeated }) ? code : undefined
  const [phase, setPhase] = useState<Phase>(initialPhase ?? "idle")
  const reloading = useRef(initialPhase === "retrying")
  const title = useRef<HTMLHeadingElement>(null)

  // The page opens with the focus on its title, so it is read first
  useEffect(() => {
    title.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    document.title = `${copy.title} · Mito CRM`
  }, [copy.title])

  const [announce, setAnnounce] = useState(0)
  const [recovered, setRecovered] = useState(false)
  const offline = kind === "offline"

  // The latest reload: a new function on each render of the caller must not
  // cancel the reload already planned
  const reloadRef = useRef(reload)
  useEffect(() => {
    reloadRef.current = reload
  }, [reload])

  // Back online in S6: say it, then reload once after 300 ms
  useEffect(() => {
    if (!offline) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const onOnline = () => {
      if (reloading.current) return
      reloading.current = true
      setRecovered(true)
      timer = setTimeout(() => reloadRef.current(), 300)
    }
    window.addEventListener("online", onOnline)
    return () => {
      window.removeEventListener("online", onOnline)
      clearTimeout(timer)
    }
  }, [offline])

  const retry = () => {
    if (reloading.current) return
    if (offline && !navigator.onLine) {
      setAnnounce((n) => n + 1)
      return
    }
    reloading.current = true
    setPhase("retrying")
    reload()
  }

  const retrying = phase === "retrying"
  const line = recovered ? "Di nuovo online." : copy.line
  const codeInRow = repeated && shownCode !== undefined

  return (
    <div className="error-page flex min-h-dvh flex-col px-6 py-6">
      <div className="error-page-grid" aria-hidden />
      <div className="error-page-glow" aria-hidden />

      <main className="flex flex-1 flex-col items-center justify-center text-center">
        <h1 ref={title} tabIndex={-1} className="sr-only">
          {copy.title}
        </h1>
        <p
          aria-hidden
          className="error-page-word"
          data-phase={recovered ? "recovered" : phase}
        >
          {LETTERS.map((letter, i) => (
            <span
              key={i}
              className={
                letter.dot
                  ? "error-page-letter error-page-dot"
                  : "error-page-letter"
              }
              style={vars({ "--i": i, "--r": letter.r })}
            >
              {letter.ch}
            </span>
          ))}
        </p>

        <p
          role="status"
          aria-atomic="true"
          className="error-page-line error-page-rise mt-7"
          style={vars({ "--i": 5 })}
        >
          <span
            key={recovered ? line : undefined}
            className={recovered ? "error-page-swap" : undefined}
          >
            {line + (!recovered && announce % 2 === 1 ? "\u200b" : "")}
          </span>
        </p>

        <div
          className="error-page-rise mt-8 flex flex-wrap items-center justify-center gap-3"
          style={vars({ "--i": 6 })}
        >
          {copy.actions.map((action) => {
            switch (action) {
              case "retry":
              case "update":
                return (
                  <button
                    key={action}
                    type="button"
                    className="error-page-btn"
                    data-kind="primary"
                    onClick={retry}
                    disabled={retrying}
                  >
                    <RotateCw
                      size={16}
                      aria-hidden
                      className={retrying ? "error-page-spin" : undefined}
                    />
                    {action === "update" ? "Aggiorna" : "Riprova"}
                  </button>
                )
              case "home":
                return (
                  <a
                    key={action}
                    href="/dashboard"
                    className="error-page-btn"
                    data-kind="ghost"
                  >
                    <House size={16} aria-hidden />
                    Home
                  </a>
                )
              case "login":
                return (
                  <a
                    key={action}
                    href="/login"
                    className="error-page-btn"
                    data-kind="primary"
                  >
                    <LogIn size={16} aria-hidden />
                    Accedi
                  </a>
                )
            }
          })}
          {codeInRow && (
            <CodeButton
              code={shownCode}
              className="error-page-btn error-page-mono"
              kind="outline"
            />
          )}
        </div>
      </main>

      {shownCode !== undefined && !codeInRow && (
        <div
          className="error-page-rise mt-6 self-start"
          style={vars({ "--i": 8 })}
        >
          <CodeButton
            code={shownCode}
            className="error-page-code error-page-mono"
          />
        </div>
      )}
    </div>
  )
}
