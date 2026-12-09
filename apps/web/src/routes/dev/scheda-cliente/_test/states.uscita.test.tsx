import { screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { openState } from "./openState"

const PATH = "/dashboard/customers/customer-1"

describe("l'uscita dalla scheda con modifiche non salvate (AC5, AC32)", () => {
  it("uscita-con-modifiche: dopo aver cambiato «Telefono», «Chiudi» apre la conferma e la scheda resta", async () => {
    const { user } = await openState("uscita-con-modifiche")
    const phone = screen.getByLabelText("Telefono")

    await user.clear(phone)
    await user.type(phone, "3330000000")
    await user.click(screen.getByRole("button", { name: "Chiudi" }))

    const dialog = await screen.findByRole("alertdialog", {
      name: "Hai modifiche non salvate in Anagrafica",
    })
    expect(
      within(dialog).getByRole("button", { name: "Resta sulla scheda" })
    ).toHaveFocus()
    expect(window.location.pathname).toBe(PATH)
  })

  it("esc-in-campo: Esc nel campo modificato non apre la conferma e lascia la scheda dov'è", async () => {
    const { user } = await openState("esc-in-campo")
    const phone = screen.getByLabelText("Telefono")

    await user.clear(phone)
    await user.type(phone, "3330000000")
    await user.keyboard("{Escape}")

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(screen.queryByText("altra pagina")).toBeNull()
    expect(window.location.pathname).toBe(PATH)
    await waitFor(() => expect(phone).toHaveFocus())
    expect(phone).toHaveValue("3330000000")
  })
})
