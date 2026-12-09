import { eq, sql } from "drizzle-orm"
import { Effect } from "effect"
import { operators } from "@mito/db/schema/operators"
import { taskEventLog } from "@mito/db/schema/taskEventLog"
import {
  appointmentState,
  noAnswerState,
  sortByCalls,
  totalsOf,
  type CallStats,
} from "@mito/domain/export/calls"
import { query } from "../../effect/db"
import { callResult, callsRegistryAt, isCallIn } from "../calls/registry"

/**
 * The calls each operator made in `[start, end)` (`isCallIn`), counted for the
 * operator who made them. One query, grouped by operator; only operators with at least
 * one call appear.
 */
export const callStats = Effect.fn("export.callStats")(function* ({
  start,
  end,
}: {
  start: Date
  end: Date
}) {
  const registryAt = yield* callsRegistryAt()
  const counted = yield* query((client) =>
    client
      .select({
        operatorId: operators.id,
        name: operators.name,
        surname: operators.surname,
        calls: sql<number>`count(*)::int`,
        appointments: sql<number>`(count(*) filter (where ${callResult} = ${appointmentState}))::int`,
        noAnswer: sql<number>`(count(*) filter (where ${callResult} = ${noAnswerState}))::int`,
      })
      .from(taskEventLog)
      .innerJoin(operators, eq(operators.id, taskEventLog.actorOperatorId))
      .where(isCallIn({ start, end }, registryAt))
      .groupBy(operators.id, operators.name, operators.surname)
  )

  const rows = sortByCalls(
    counted.map((row) => ({
      ...row,
      name: row.name ?? "",
      surname: row.surname ?? "",
      answered: row.calls - row.noAnswer,
    }))
  )
  return { rows, totals: totalsOf(rows) } satisfies CallStats
})
