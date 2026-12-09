import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { STATES } from "../states"
import { openState } from "./openState"

/** The ids of the state matrix of the spec (scheda-cliente-tre-colonne/STATES.md) */
const SPEC_STATES = [
  "completo",
  "caricamento",
  "non-trovato",
  "errore-lettura",
  "sessione-scaduta",
  "offline",
  "blacklist",
  "revisione",
  "nome-lungo",
  "senza-nome",
  "senza-operatore",
  "altro-operatore",
  "admin",
  "salvataggio-fallito",
  "rifiuto-assegnazione",
  "uscita-con-modifiche",
  "esc-in-campo",
  "alert-lungo",
  "alert-senza-messaggio",
  "alert-scaduto",
  "senza-alert",
  "vuoto",
  "crea-contatto-fallito",
  "contatto-caricato",
  "senza-pratiche",
  "tante-pratiche",
  "tante-note",
  "chat-vuota",
  "senza-chat",
  "nota-non-inviata",
  "nota-non-eliminata",
  "chat-non-avviata",
  "autori-non-letti",
]

describe("gli stati della scheda cliente sulla pagina vera", () => {
  it("sono tutti e soli quelli della matrice della spec", () => {
    expect(Object.keys(STATES).sort()).toEqual([...SPEC_STATES].sort())
  })

  it("rifiuto-assegnazione: «Assegna a te» mostra l'avviso con il motivo", async () => {
    const { user } = await openState("rifiuto-assegnazione")
    await user.click(
      await screen.findByRole("button", { name: "Assegna a te" })
    )
    expect(
      await screen.findByText("Non puoi cambiare l'operatore di questo cliente")
    ).toBeInTheDocument()
  })
})
