/** The kind of error page an error gets (S1 to S9 of the error page spec) */
export type ErrorKind =
  "generic" | "unavailable" | "offline" | "newVersion" | "session" | "forbidden"

/** What the error page offers the user to do */
export type ErrorAction = "retry" | "home" | "update" | "login"

/** The text of an error page: its title, its line and its actions */
export type ErrorCopy = {
  title: string
  line: string
  actions: ErrorAction[]
}

/** The tags of the backend errors that mean the session is no longer usable */
const sessionTags = new Set([
  "Unauthorized",
  "NotAnOperator",
  "OperatorDisabled",
])

/** The message of a chunk the browser could not download after a deploy */
const chunkMessages = [
  "dynamically imported module",
  "importing a module script failed",
]

/** The `_tag` of an error, when it has one */
const tagOf = (error: unknown): string | undefined => {
  if (typeof error !== "object" || error === null) return undefined
  const tag = (error as { _tag?: unknown })._tag
  return typeof tag === "string" ? tag : undefined
}

/**
 * The kind of error page for an error: offline wins over the error itself,
 * then the backend errors by their `_tag`, then a chunk that does not
 * download, and anything else is generic
 */
export const classifyError = (
  error: unknown,
  options: { online: boolean }
): ErrorKind => {
  if (!options.online) return "offline"
  const tag = tagOf(error)
  if (tag === "ApiUnavailable") return "unavailable"
  if (tag === "NotAdmin") return "forbidden"
  if (tag !== undefined && sessionTags.has(tag)) return "session"
  if (error instanceof TypeError) {
    const message = error.message.toLowerCase()
    if (chunkMessages.some((text) => message.includes(text))) {
      return "newVersion"
    }
  }
  // Vite's preload of a route's styles or modules: a plain Error
  if (error instanceof Error && /^unable to preload /i.test(error.message)) {
    return "newVersion"
  }
  return "generic"
}

/** Whether a repeated error turns the page into the S4 copy */
export const turnsRepeated = (kind: ErrorKind): boolean =>
  kind === "generic" || kind === "unavailable" || kind === "newVersion"

/**
 * The copy of an error page: a repeated generic, unavailable or new version
 * error becomes «L'errore continua» (S4), the others keep their own copy
 */
export const errorCopy = (
  kind: ErrorKind,
  options: { repeated: boolean; hasCode: boolean }
): ErrorCopy => {
  if (options.repeated && turnsRepeated(kind)) {
    return {
      title: "L'errore continua",
      line: options.hasCode
        ? "Non si risolve: manda il codice all'assistenza."
        : "Non si risolve: avvisa l'assistenza.",
      actions: ["retry", "home"],
    }
  }
  switch (kind) {
    case "generic":
      return {
        title: "Qualcosa si è inceppato",
        line: "Qualcosa si è inceppato.",
        actions: ["retry", "home"],
      }
    case "unavailable":
      return {
        title: "Servizio non raggiungibile",
        line: "Il servizio non risponde.",
        actions: ["retry", "home"],
      }
    case "offline":
      return {
        title: "Sei offline",
        line: "Sei offline: riprovo appena torna la rete.",
        actions: ["retry"],
      }
    case "newVersion":
      return {
        title: "Nuova versione disponibile",
        line: "C'è una versione nuova.",
        actions: ["update", "home"],
      }
    case "session":
      return {
        title: "Sessione scaduta",
        line: "La sessione è scaduta.",
        actions: ["login"],
      }
    case "forbidden":
      return {
        title: "Accesso negato",
        line: "Non hai accesso a questa pagina.",
        actions: ["home"],
      }
  }
}

/** Whether the error page shows the error code (S1, S5, S4; S7 only repeated) */
export const showsCode = (
  kind: ErrorKind,
  options: { repeated: boolean }
): boolean => {
  if (kind === "generic" || kind === "unavailable") return true
  if (kind === "newVersion") return options.repeated
  return false
}
