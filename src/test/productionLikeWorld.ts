import { sql } from "drizzle-orm"
import { importRun, importRunCustomer } from "@mito/db/schema/importRun"
import { operators } from "@mito/db/schema/operators"
import { task } from "@mito/db/schema/task"
import { testDb } from "./db"
import {
  createAlert,
  createCustomer,
  createOperator,
  createSystemOperator,
  createTask,
  createTaskEvent,
  createUser,
} from "./factories"

/** The registry of the calls of the world: the log before it counts with the old rule */
export const WORLD_REGISTRY_AT = new Date("2026-11-01T12:00:00.000Z")

const DAY = 86_400_000

/** The states of a contact, the ones before the conversion included */
const STATES = [
  null,
  "chiamare",
  "followup",
  "nessuno",
  "erogata",
  "non risponde",
  "richiamare",
  "app.to",
  "caricato",
  "non interessato",
] as const

/** Customers' names as production has them */
const NAMES: Array<[string | null, string | null]> = [
  [null, null],
  ["", ""],
  ["  ", null],
  ["Zoë 🙂", "D'Amico\n«x»"],
  ["A".repeat(255), null],
]

/**
 * A world with what production has and the seed doesn't, around `now` (on
 * the in-memory database, after `resetDb`): people without a name, without a
 * user or deactivated, the cron's operator, the states before the
 * conversion, the log of the old rule before the registry, calls without a
 * contact or an outcome, customers without a name or with odd characters,
 * Waves empty, failed, without a deadline or with absurd ones, customers
 * without an operator, overdue and orphan alerts, resolved ones of the year
 * 1999 and 24, a contact without a customer. It gives an admin, a person
 * without a name and one with a name. `mistypedYear` leaves open, on a
 * contact of the person with a name, an alert of the year 24: a date typed
 * wrong, whose days of delay are absurd
 */
export async function productionLikeWorld(
  now: Date,
  { mistypedYear = false }: { mistypedYear?: boolean } = {}
) {
  await testDb.execute(
    sql`UPDATE "mito-deutsche_app_milestone" SET at = ${WORLD_REGISTRY_AT.toISOString()}::timestamptz WHERE name = 'calls_registry'`
  )
  const admin = await createOperator({ role: "ADMIN", name: "Ada" })
  // Both parts null, as better-auth creates it
  const [nameless] = await testDb
    .insert(operators)
    .values({ userId: (await createUser()).id })
    .returning()
  const plain = await createOperator({ name: "Bruno", surname: "Verdi" })
  const gone = await createOperator({ disabledAt: new Date(0) })
  // An operator row whose user doesn't exist
  const [orphan] = await testDb
    .insert(operators)
    .values({ userId: "no-such-user", name: "Orfano" })
    .returning()
  const system = await createSystemOperator()

  const runs: number[] = []
  for (const [index, status] of (
    ["completed", "completed", "failed", "completed", "completed"] as const
  ).entries()) {
    const [run] = await testDb
      .insert(importRun)
      .values({
        startedBy: admin.userId,
        fileName: index === 0 ? "senza estensione" : `wave ${index}.xlsx`,
        format: "wave",
        status,
        rowsTotal: 1,
        rowsDiscarded: 0,
        startedAt: new Date(now.getTime() - (index + 1) * DAY),
        finishedAt: new Date(now.getTime() - index * DAY),
        // No deadline, far in the past, far in the future, a real one
        deadline: [null, "2001-01-01", null, "2999-12-31", "2026-11-02"][index],
      })
      .returning()
    runs.push(run!.id)
  }
  // runs[1] stays empty, runs[2] failed

  let n = 0
  for (const operatorId of [
    admin.id,
    nameless!.id,
    plain.id,
    gone.id,
    orphan!.id,
    null,
  ]) {
    for (const state of STATES) {
      const [name, surname] = NAMES[n % NAMES.length]!
      n += 1
      const customer = await createCustomer({ operatorId, name, surname })
      const contact = await createTask({
        customerId: customer.id,
        operatorId,
        state,
      })
      await testDb
        .insert(importRunCustomer)
        .values([
          { runId: runs[0]!, customerId: customer.id, created: true },
          ...(n % 2 === 0
            ? [{ runId: runs[3]!, customerId: customer.id, created: null }]
            : []),
          ...(n % 3 === 0
            ? [{ runId: runs[4]!, customerId: customer.id, created: false }]
            : []),
        ])
      if (state === "nessuno") {
        // Alerts resolved by days, by decades and by centuries; the last,
        // due today, is the open one of the contact
        for (const deadline of [
          new Date("0024-11-05T09:00:00.000Z"),
          new Date("1999-03-28T01:30:00.000Z"),
          new Date(now.getTime() - 3 * DAY),
          now,
        ]) {
          const alert = await createAlert({
            taskId: contact.id,
            deadline,
            message: name,
          })
          if (deadline !== now)
            await testDb.execute(
              sql`UPDATE "mito-deutsche_alert" SET is_resolved = true WHERE id = ${alert.id}`
            )
        }
      }
      if (state === "richiamare") {
        // An open alert left behind (an orphan) of 1999, and the open one of
        // the contact, overdue by days
        for (const deadline of [
          new Date("1999-03-28T01:30:00.000Z"),
          new Date(now.getTime() - 3 * DAY),
        ]) {
          await createAlert({ taskId: contact.id, deadline, message: name })
        }
      }
      if (operatorId === null) continue
      // The old rule, before the registry, from and to the old states
      await createTaskEvent({
        actorOperatorId: operatorId,
        customerId: customer.id,
        taskId: contact.id,
        action: "state_change",
        source: "list",
        fromState: "followup",
        toState: n % 2 === 0 ? "erogata" : "non risponde",
        createdAt: new Date(WORLD_REGISTRY_AT.getTime() - 3_600_000),
      })
      // Calls of today and of the days before: one without a contact, one
      // without an outcome, one without an origin
      for (const days of [0, 0, 1, 40, 400]) {
        await createTaskEvent({
          actorOperatorId: operatorId,
          customerId: customer.id,
          taskId: days === 1 ? null : contact.id,
          action: "call",
          source: "list",
          fromState: null,
          toState: null,
          outcome: days === 40 ? null : (state ?? "non risponde"),
          origin: days === 400 ? null : "list",
          createdAt: new Date(now.getTime() - days * DAY - 60_000),
        })
      }
    }
  }
  // The cron's rows, by the operator without a user
  await createTaskEvent({
    actorOperatorId: system.id,
    action: "state_change",
    source: "cron_alert",
    fromState: "richiamare",
    toState: "chiamare",
    createdAt: new Date(now.getTime() - 60_000),
  })
  // A contact without a customer, of a person of the team
  await testDb
    .insert(task)
    .values({ operatorId: plain.id, state: "chiamare", isActive: true })
  if (mistypedYear) {
    const customer = await createCustomer({ operatorId: plain.id })
    const contact = await createTask({
      customerId: customer.id,
      operatorId: plain.id,
      state: "richiamare",
    })
    await createAlert({
      taskId: contact.id,
      deadline: new Date("0024-11-05T09:00:00.000Z"),
    })
  }
  return { admin, nameless: nameless!, plain }
}
