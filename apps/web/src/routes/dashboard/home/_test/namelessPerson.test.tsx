import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import {
  fakeAdminHome,
  latestWave,
  latestWaves,
  teamDetail,
  teamMember,
} from "@/test/adminHome"
import { renderHome } from "./page"

// A person without a name, as production has them: better-auth creates the
// operator of a new user with no name and no surname, and the server joins
// the two parts into "". The home names them «Senza nome», as the Team of the
// settings does, so no row, link or button is left without a name

describe("una persona senza nome", () => {
  it("in «Dettaglio giornaliero» si chiama «Senza nome», anche in «Assegna» e nel suo dettaglio", async () => {
    const backend = fakeAdminHome({
      team: teamDetail({
        members: [teamMember({ operatorId: 7, name: "", todayCalls: [] })],
      }),
    })
    renderHome("/dashboard", backend, { role: "ADMIN" })

    const row = await screen.findByRole("button", { name: "Senza nome" })
    expect(
      screen.getByRole("button", { name: "Assegna contatti a Senza nome" })
    ).toBeInTheDocument()

    await userEvent.setup().click(row)
    expect(
      screen.getByText("Senza nome non ha ancora registrato chiamate oggi.")
    ).toBeVisible()
  })

  it("nel dettaglio di un import si chiama «Senza nome»", async () => {
    renderHome(
      "/dashboard",
      fakeAdminHome({
        waves: latestWaves({
          rows: [
            latestWave({
              runId: 2,
              name: "NOV",
              people: [
                {
                  operatorId: 7,
                  userId: "user-7",
                  name: "  ",
                  inactiveDays: null,
                  toCall: 3,
                  neverCalled: 0,
                },
              ],
            }),
          ],
        }),
      }),
      { role: "ADMIN" }
    )

    const title = await screen.findByText("Chi ha i contatti della NOV")
    const detail = title.closest("section") ?? document.body
    expect(within(detail).getByTitle("Senza nome")).toHaveTextContent(
      "Senza nome"
    )
  })
})
