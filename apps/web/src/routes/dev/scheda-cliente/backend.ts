import { Layer } from "effect"
import {
  ContactAlreadyActive,
  CustomerAssignmentForbidden,
  Unauthorized,
} from "@mito/contract/errors"
import { contactDetailOf, fakeCustomers, taskOf } from "@/test/customers"
import { fakeMe } from "@/test/fakeBackend"
import { type Fault, stateData, type StateId } from "./states"

type BackendState = ReturnType<typeof fakeCustomers>["state"]

/**
 * The backend in memory of a state of the customer sheet: the handlers and the
 * middleware to give `fakeRuntime` or `renderWithApi`, the fake `customers` to
 * read or change what it holds, and the role and operator of the signed-in user
 */
export function stateBackend(id: StateId) {
  const data = stateData(id)
  const me = fakeMe(data.me)
  const customers = fakeCustomers(data.customers)
  if (data.fault) breakBackend(customers.state, data.fault)
  return {
    handlers: Layer.mergeAll(customers.handlers, me.handlers),
    auth: me.auth,
    customers,
    role: data.me.role,
    operatorId: data.me.operator.id,
  }
}

/** Seeds the fake backend into the error or waiting state of `fault` */
function breakBackend(state: BackendState, fault: Fault) {
  switch (fault) {
    case "loading":
      state.customerGate = new Promise<void>(() => undefined)
      return
    case "missing":
      state.customers = []
      return
    case "read-error": {
      // Rejected only when read: a 500 on every read of the customer
      Object.defineProperty(state, "customerGate", {
        get: () => Promise.reject(new Error("backend down")),
        set: () => undefined,
      })
      return
    }
    case "save-error":
      state.updateFails = true
      return
    case "create-contact": {
      // A colleague (an admin) created the contact a moment before: the
      // conflict answers, and from then on the customer has that contact
      const error = new ContactAlreadyActive({ activeTaskId: 1001 })
      let created = false
      Object.defineProperty(state, "createContactError", {
        get: () => {
          if (!created) {
            created = true
            const customer = state.customers[0]!
            const task = taskOf({
              id: 1001,
              customerId: customer.id,
              operatorId: customer.operatorId,
              state: "chiamare",
              priority: 0,
            })
            state.tasks = [...state.tasks, task]
            const operator = state.operators.find(
              ({ id }) => id === customer.operatorId
            )
            state.contacts = {
              ...state.contacts,
              [String(task.id)]: contactDetailOf(
                task,
                customer,
                operator
                  ? {
                      id: operator.id,
                      name: operator.name,
                      surname: operator.surname,
                    }
                  : null
              ),
            }
          }
          return error
        },
        set: () => undefined,
      })
      return
    }
    case "send-note": {
      // The sends answer "down", the other writes of the notes go through
      state.holdNotes = true
      answerEach(state.sends, "down")
      answerEach(state.deletes, undefined)
      answerEach(state.chatStarts, undefined)
      return
    }
    case "authors":
      state.failingOperator = true
      return
    case "assign-forbidden":
      state.assignError = new CustomerAssignmentForbidden()
      return
    case "delete-note":
      state.holdNotes = true
      answerEach(state.sends, undefined)
      answerEach(state.deletes, "down")
      answerEach(state.chatStarts, undefined)
      return
    case "chat-start":
      state.holdNotes = true
      answerEach(state.sends, undefined)
      answerEach(state.deletes, undefined)
      answerEach(state.chatStarts, "down")
      return
    case "session-expired":
      state.updateError = new Unauthorized()
      return
    case "offline":
      // A network failure can't be told from a 500 through the fake `fetch`
      // (the client retries both): every read of the customer fails
      return breakBackend(state, "read-error")
  }
}

const answerEach = <Answer>(
  calls: { answer: (answer?: Answer) => void }[],
  answer: Answer | undefined
) => {
  const push = calls.push.bind(calls)
  calls.push = (...items) => {
    for (const item of items) item.answer(answer)
    return push(...items)
  }
}
