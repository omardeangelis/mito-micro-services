import { Effect } from "effect"
import { lt } from "drizzle-orm"
import { romeDay, romeDayBounds } from "@mito/domain/contact/time"
import { LOG_RETENTION_MONTHS as RETENTION_MONTHS } from "@mito/domain/export/period"
import { addMonths, noonOf } from "@mito/domain/utils/calendarDays"
import { taskEventLog } from "@mito/db/schema/taskEventLog"
import { type Db, type DbError, query } from "@mito/server/effect/db"

/**
 * The `cleanupTaskEventLog` cron: deletes the event log rows from before
 * midnight in Rome of the day 25 months before `now`'s day in Rome, the days
 * the export and the analysis count in (`selectableDays`), whatever the time
 * zone of the process. Returns how many it deleted.
 */
export const cleanupTaskEventLog = Effect.fn("cron.cleanupTaskEventLog")(
  function* (now: Date): Effect.fn.Return<number, DbError, Db> {
    const day = addMonths(romeDay(now), -RETENTION_MONTHS)
    const cutoff = romeDayBounds(noonOf(day)).start

    const deleted = yield* query((client) =>
      client
        .delete(taskEventLog)
        .where(lt(taskEventLog.createdAt, cutoff))
        .returning({ id: taskEventLog.id })
    )
    return deleted.length
  }
)
