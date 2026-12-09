import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { openState } from "./openState"

describe("Stato del cliente nei casi della scheda", () => {
  it("«alert-scaduto» dice «· scaduto» dopo l'ora dell'alert (AC17)", async () => {
    await openState("alert-scaduto")

    expect(await screen.findByText(/^Alert di .* · scaduto$/)).toBeTruthy()
  })
})
