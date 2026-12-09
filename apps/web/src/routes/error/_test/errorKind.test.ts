import {
  NotAdmin,
  NotAnOperator,
  OperatorDisabled,
  Unauthorized,
} from "@mito/contract/errors"
import { describe, expect, it } from "vitest"
import { ApiUnavailable } from "@/api/runtime"
import { classifyError, errorCopy, showsCode } from "../errorKind"

const online = { online: true }

describe("classifyError", () => {
  it("is offline whatever the error, when the browser is offline (S6 wins)", () => {
    expect(
      classifyError(new ApiUnavailable({ cause: new Error("x") }), {
        online: false,
      })
    ).toBe("offline")
    expect(classifyError(new NotAdmin(), { online: false })).toBe("offline")
    expect(classifyError(new Error("boom"), { online: false })).toBe("offline")
  })

  it("reads the backend that does not answer as unavailable (S5)", () => {
    expect(
      classifyError(new ApiUnavailable({ cause: new Error("x") }), online)
    ).toBe("unavailable")
  })

  it("reads an expired session or an unusable account as session (S8)", () => {
    expect(classifyError(new Unauthorized(), online)).toBe("session")
    expect(classifyError(new NotAnOperator(), online)).toBe("session")
    expect(classifyError(new OperatorDisabled(), online)).toBe("session")
  })

  it("reads a page reserved to the admins as forbidden (S9)", () => {
    expect(classifyError(new NotAdmin(), online)).toBe("forbidden")
  })

  it("reads a piece of the app that does not download as a new version (S7)", () => {
    for (const message of [
      "Failed to fetch dynamically imported module: https://x/assets/a.js",
      "error loading dynamically imported module: https://x/assets/a.js",
      "Importing a module script failed.",
    ]) {
      expect(classifyError(new TypeError(message), online)).toBe("newVersion")
    }
  })

  it("reads a style or a module Vite could not preload as a new version (S7)", () => {
    for (const message of [
      "Unable to preload CSS for /assets/ContactsPage-3f2a.css",
      "Unable to preload dependency /assets/chunk-9c1d.js",
    ]) {
      expect(classifyError(new Error(message), online)).toBe("newVersion")
      expect(classifyError(new Error(message), { online: false })).toBe(
        "offline"
      )
    }
  })

  it("reads anything else as generic (S1)", () => {
    expect(classifyError(new Error("render failed"), online)).toBe("generic")
    expect(classifyError(new TypeError("x is undefined"), online)).toBe(
      "generic"
    )
    expect(classifyError("a string", online)).toBe("generic")
    expect(classifyError(undefined, online)).toBe("generic")
  })
})

describe("errorCopy", () => {
  const first = { repeated: false, hasCode: true }

  it("has the title, the line and the actions of each kind (AC3)", () => {
    expect(errorCopy("generic", first)).toEqual({
      title: "Qualcosa si è inceppato",
      line: "Qualcosa si è inceppato.",
      actions: ["retry", "home"],
    })
    expect(errorCopy("unavailable", first)).toEqual({
      title: "Servizio non raggiungibile",
      line: "Il servizio non risponde.",
      actions: ["retry", "home"],
    })
    expect(errorCopy("offline", first)).toEqual({
      title: "Sei offline",
      line: "Sei offline: riprovo appena torna la rete.",
      actions: ["retry"],
    })
    expect(errorCopy("newVersion", first)).toEqual({
      title: "Nuova versione disponibile",
      line: "C'è una versione nuova.",
      actions: ["update", "home"],
    })
    expect(errorCopy("session", first)).toEqual({
      title: "Sessione scaduta",
      line: "La sessione è scaduta.",
      actions: ["login"],
    })
    expect(errorCopy("forbidden", first)).toEqual({
      title: "Accesso negato",
      line: "Non hai accesso a questa pagina.",
      actions: ["home"],
    })
  })

  it("turns a repeated generic, unavailable or new version into S4 (AC4)", () => {
    for (const kind of ["generic", "unavailable", "newVersion"] as const) {
      expect(errorCopy(kind, { repeated: true, hasCode: true })).toEqual({
        title: "L'errore continua",
        line: "Non si risolve: manda il codice all'assistenza.",
        actions: ["retry", "home"],
      })
      expect(errorCopy(kind, { repeated: true, hasCode: false })).toEqual({
        title: "L'errore continua",
        line: "Non si risolve: avvisa l'assistenza.",
        actions: ["retry", "home"],
      })
    }
  })

  it("never turns offline, session or forbidden into S4", () => {
    expect(errorCopy("offline", { repeated: true, hasCode: true }).title).toBe(
      "Sei offline"
    )
    expect(errorCopy("session", { repeated: true, hasCode: true }).title).toBe(
      "Sessione scaduta"
    )
    expect(
      errorCopy("forbidden", { repeated: true, hasCode: true }).title
    ).toBe("Accesso negato")
  })
})

describe("showsCode", () => {
  it("shows the code in S1, S5 and S4 only (AC6)", () => {
    expect(showsCode("generic", { repeated: false })).toBe(true)
    expect(showsCode("unavailable", { repeated: false })).toBe(true)
    expect(showsCode("newVersion", { repeated: false })).toBe(false)
    expect(showsCode("newVersion", { repeated: true })).toBe(true)
    expect(showsCode("offline", { repeated: false })).toBe(false)
    expect(showsCode("offline", { repeated: true })).toBe(false)
    expect(showsCode("session", { repeated: true })).toBe(false)
    expect(showsCode("forbidden", { repeated: true })).toBe(false)
  })
})
