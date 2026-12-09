import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect } from "vitest"
import { type Role } from "@mito/contract/schemas"
import { ada } from "@/test/api"
import {
  contactDetailOf,
  customerOf,
  fakeCustomers,
  operatorWithRole,
  taskOf,
} from "@/test/customers"
import { Component as CustomerPage } from "../CustomerPage"
import { renderCustomers } from "./page"

// The helpers the tests of the customer page share

export const PATH = "/dashboard/customers/customer-1"

export const operators = [
  operatorWithRole(ada.id, "Ada", "Lovelace"),
  operatorWithRole(1, "Anna", "Verdi"),
]

export const backendWith = (
  initial: Parameters<typeof fakeCustomers>[0] = {}
): ReturnType<typeof fakeCustomers> => fakeCustomers({ operators, ...initial })

/** The customer with an active contact of Ada, in `state` */
export const withContact = (state: "chiamare" | "caricato" = "chiamare") => {
  const customer = customerOf()
  const task = taskOf({ state })
  return backendWith({
    customers: [customer],
    tasks: [task],
    contacts: {
      [String(task.id)]: contactDetailOf(task, customer, {
        id: ada.id,
        name: "Ada",
        surname: "Lovelace",
      }),
    },
  })
}

export const open = async (
  backend = backendWith(),
  role: Role = "ADMIN",
  path = PATH
) => {
  const user = userEvent.setup()
  renderCustomers(path, backend, {
    ui: <CustomerPage />,
    route: "/dashboard/customers/:id",
    role,
  })
  // The form waits for the operators
  await screen.findByRole("button", { name: "Salva" })
  return { user, backend }
}

/** The input of a field of the master data, found by its label */
export const fieldOf = (label: string) => screen.getByLabelText(label)

/** The focus reaches `element`, and is still there a while later */
export const focusStaysOn = async (element: HTMLElement) => {
  await waitFor(() => expect(document.activeElement).toBe(element))
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(document.activeElement).toBe(element)
}

/** The operator of Anagrafica, read as «Operatore, <nome>» (AC35) */
export const operatorText = () =>
  screen.getByText(
    (_, element) =>
      element?.tagName === "P" &&
      /^Operatore, ./.test(element.textContent ?? "")
  )
