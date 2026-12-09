import { classifyError, type ErrorKind, turnsRepeated } from "./errorKind"
import { recordFailure } from "./retryStreak"

/**
 * What the error page opens on: the kind of `error`, and whether it is the
 * second failure in a row of `url`. Only S1, S5 and S7 count towards S4.
 * Called once, before the first paint, so the page opens straight on S4
 */
export function openState(
  error: unknown,
  url: string
): { kind: ErrorKind; repeated: boolean } {
  const kind = classifyError(error, { online: navigator.onLine })
  return { kind, repeated: turnsRepeated(kind) && recordFailure(url) >= 2 }
}
