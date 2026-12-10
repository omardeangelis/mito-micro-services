import { Cause, Clock, Effect, Exit, Schema } from "effect"
import { and, eq, sql } from "drizzle-orm"
import {
  CallTrend,
  LatestWaves,
  MyCall,
  MyCallback,
  MyDay,
  MyToCall,
  TeamDay,
  TeamDetail,
} from "@mito/contract/home"
import { WaveView } from "@mito/contract/import"
import { importRun } from "@mito/db/schema/importRun"
import {
  type Db,
  type DbError,
  query,
  transaction,
} from "@mito/server/effect/db"
import { getCallTrend } from "@mito/server/services/home/callTrend"
import { latestWaves } from "@mito/server/services/home/latestWaves"
import { listMyCallbacks } from "@mito/server/services/home/myCallbacks"
import { listMyCalls } from "@mito/server/services/home/myCalls"
import { getMyDay } from "@mito/server/services/home/myDay"
import { countMyToCall } from "@mito/server/services/home/myToCall"
import { getTeamDay } from "@mito/server/services/home/teamDay"
import { getTeamDetail } from "@mito/server/services/home/teamDetail"
import { readWave } from "@mito/server/services/import/wave/read"
import { teamMembers } from "@mito/server/services/import/wave/team"
import { romeDay, romeTime } from "@mito/domain/contact/time"
import {
  type Finding,
  type SweepInstant,
  type SweepReport,
  type Timing,
  callTrendIssues,
  latestWavesIssues,
  myCallbacksIssues,
  myDayIssues,
  personIssues,
  teamIssues,
  valueIssues,
  waveIssues,
} from "./homeSweepChecks"

// The crash sweep of the homes (home-sweep.ts): the services of
// `GET /api/v1/home/*` and of the page of a Wave, for every person of the team
// and for the admin's view, at an instant of each day. Every read runs in its
// own read-only transaction: Postgres refuses any write in it

/**
 * Runs `program` in a transaction Postgres keeps read-only, with
 * `statement_timeout` of `timeoutMs`: a write fails, a query too slow is
 * cancelled and becomes an error of the sweep
 */
export const readOnly = <A, E, R>(
  program: Effect.Effect<A, E, R>,
  timeoutMs: number
) =>
  transaction(
    Effect.gen(function* () {
      yield* query((client) => client.execute(sql`SET TRANSACTION READ ONLY`))
      yield* query((client) =>
        client.execute(
          sql.raw(`SET LOCAL statement_timeout = ${Math.ceil(timeoutMs)}`)
        )
      )
      return yield* program
    })
  )

/** A Clock stopped at `at`: the services read «now» from it */
const clockAt = (at: Date): Clock.Clock => {
  const millis = at.getTime()
  const nanos = BigInt(millis) * 1_000_000n
  return {
    currentTimeMillisUnsafe: () => millis,
    currentTimeMillis: Effect.succeed(millis),
    currentTimeNanosUnsafe: () => nanos,
    currentTimeNanos: Effect.succeed(nanos),
    monotonicTimeNanosUnsafe: () => process.hrtime.bigint(),
    monotonicTimeNanos: Effect.sync(() => process.hrtime.bigint()),
    sleep: () => Effect.void,
  }
}

/** The first line of what went wrong, with the SQLSTATE of a DbError */
export const describeCause = (cause: Cause.Cause<unknown>) => {
  const error = Cause.squash(cause)
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code
    const tag = (error as { _tag?: unknown })._tag
    const name = typeof tag === "string" ? tag : error.name
    return `${name}${typeof code === "string" ? ` ${code}` : ""}: ${error.message.split("\n")[0]}`
  }
  return String(error).split("\n")[0]!
}

/**
 * The answer of a read as the browser gets it: encoded by the schema of the
 * endpoint, through JSON, decoded again. The size of the JSON, or why the
 * endpoint would fail (a 500) or the browser would refuse it
 */
const throughTheWire = <S extends Schema.Top>(schema: S, value: unknown) =>
  Effect.gen(function* () {
    const codec = Schema.toCodecJson(schema)
    const encoded = yield* Schema.encodeUnknownEffect(codec)(value).pipe(
      Effect.mapError(
        (error) => `il backend non sa codificarla: ${error.message}`
      )
    )
    const json = JSON.stringify(encoded)
    yield* Schema.decodeUnknownEffect(codec)(JSON.parse(json)).pipe(
      Effect.mapError(
        (error) => `il browser non sa decodificarla: ${error.message}`
      )
    )
    return Buffer.byteLength(json)
  })

type Read = {
  read: string
  input: string
  at: Date
}

/**
 * The sweep at the `instants` (`sweepInstants`), with every completed Wave at
 * `now`. `data` are the counts of «Dati da guardare» (`dataNotes`)
 */
export const sweepHome = ({
  instants,
  now,
  timeoutMs,
  progress = () => undefined,
}: {
  instants: readonly SweepInstant[]
  now: Date
  timeoutMs: number
  /** Told the day or the Waves the sweep starts on */
  progress?: (text: string) => void
}): Effect.Effect<
  Omit<SweepReport, "target" | "data" | "slowest">,
  DbError,
  Db
> =>
  Effect.gen(function* () {
    const timings: Timing[] = []
    const errors: Finding[] = []
    const issues: Finding[] = []

    /**
     * Runs a read at its instant, read-only, and checks its answer through
     * the schema and `valueIssues`. `undefined` when it failed
     */
    const run = <A, E, S extends Schema.Top>(
      { read, input, at }: Read,
      program: Effect.Effect<A, E, Db>,
      schema: S
    ) =>
      Effect.gen(function* () {
        const started = performance.now()
        const exit = yield* Effect.exit(
          readOnly(program, timeoutMs).pipe(
            Effect.provideService(Clock.Clock, clockAt(at))
          )
        )
        const elapsed = performance.now() - started
        if (Exit.isFailure(exit)) {
          errors.push({ read, input, message: describeCause(exit.cause) })
          timings.push({ read, input, ms: elapsed, bytes: 0 })
          return undefined
        }
        const wire = yield* Effect.result(throughTheWire(schema, exit.value))
        if (wire._tag === "Failure") {
          errors.push({ read, input, message: wire.failure })
        }
        timings.push({
          read,
          input,
          ms: elapsed,
          bytes: wire._tag === "Success" ? wire.success : 0,
        })
        for (const message of valueIssues(exit.value))
          issues.push({ read, input, message })
        return exit.value
      })

    const flag = (read: string, input: string, messages: string[]) => {
      for (const message of messages) issues.push({ read, input, message })
    }

    const team = yield* readOnly(teamMembers(), timeoutMs)

    for (const { day, at } of instants) {
      const when = `${day} ${romeTime(at)}`
      progress(
        `${when} · ${errors.length} errori, ${issues.length} valori impossibili finora`
      )
      const admin = (read: string): Read => ({ read, input: when, at })

      const teamDay = yield* run(admin("getTeamDay"), getTeamDay(), TeamDay)
      const detail = yield* run(
        admin("getTeamDetail"),
        getTeamDetail(),
        TeamDetail
      )
      if (teamDay && detail)
        flag("getTeamDay+getTeamDetail", when, teamIssues(teamDay, detail))
      const waves = yield* run(
        admin("getLatestWaves"),
        latestWaves(),
        LatestWaves
      )
      if (waves) flag("getLatestWaves", when, latestWavesIssues(waves))
      for (const period of ["today", "7d", "30d", "90d"] as const) {
        const trend = yield* run(
          admin(`getCallTrend ${period}`),
          getCallTrend(period),
          CallTrend
        )
        if (trend) flag(`getCallTrend ${period}`, when, callTrendIssues(trend))
      }

      for (const person of team) {
        const actor = { operatorId: person.operatorId, role: person.role }
        const input = `persona ${person.operatorId} (${person.role}), ${when}`
        const of = (read: string): Read => ({ read, input, at })
        const callbacks = yield* run(
          of("getMyCallbacks"),
          listMyCallbacks({ actor }),
          Schema.Array(MyCallback)
        )
        if (callbacks)
          flag("getMyCallbacks", input, myCallbacksIssues(callbacks, day))
        const calls = yield* run(
          of("getMyCalls"),
          listMyCalls({ actor }),
          Schema.Array(MyCall)
        )
        const myDay = yield* run(of("getMyDay"), getMyDay({ actor }), MyDay)
        if (myDay && calls) flag("getMyDay", input, myDayIssues(myDay, calls))
        const member = detail?.members.find(
          ({ operatorId }) => operatorId === person.operatorId
        )
        if (myDay && member)
          flag("getMyDay+getTeamDetail", input, personIssues(member, myDay))
        yield* run(of("getMyToCall"), countMyToCall({ actor }), MyToCall)
      }
    }

    // The page of every completed Wave, where the home's links lead
    const runs = yield* readOnly(
      query((client) =>
        client
          .select({ id: importRun.id })
          .from(importRun)
          .where(
            and(eq(importRun.format, "wave"), eq(importRun.status, "completed"))
          )
          .orderBy(importRun.id)
      ),
      timeoutMs
    )
    const when = `${romeDay(now)} ${romeTime(now)}`
    progress(`le pagine di ${runs.length} Wave`)
    for (const { id } of runs) {
      const input = `Wave ${id}, ${when}`
      const wave = yield* run(
        { read: "wave", input, at: now },
        readWave(id),
        WaveView
      )
      if (wave) flag("wave", input, waveIssues(wave, id))
    }

    return {
      instants,
      people: team.length,
      waves: runs.length,
      timings,
      errors,
      issues,
    }
  })

/**
 * What the data hold that the seed doesn't, counted read-only: not errors,
 * but what explains what the client will see. Each query gives `count`
 */
const DATA_NOTES: ReadonlyArray<{ label: string; sql: string }> = [
  {
    label:
      "utenti ADMIN o OPERATORE attivi senza riga operator: ogni lettura dà 400 NotAnOperator, non vedono nessuna home",
    sql: `SELECT count(*)::int AS count FROM "mito-deutsche_user" u
      WHERE u.disabled_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM "mito-deutsche_operator" o WHERE o.user_id = u.id)`,
  },
  {
    label:
      "persone del team senza nome né cognome: nella home dell'admin si chiamano «Senza nome»",
    sql: `SELECT count(*)::int AS count FROM "mito-deutsche_operator" o
      JOIN "mito-deutsche_user" u ON u.id = o.user_id
      WHERE u.disabled_at IS NULL
        AND coalesce(trim(o.name), '') = '' AND coalesce(trim(o.surname), '') = ''`,
  },
  {
    label:
      "contatti attivi di persone disattivate o senza utente: contano nelle parti delle Wave, ma nessuno del team li ha",
    sql: `SELECT count(*)::int AS count FROM "mito-deutsche_task" t
      JOIN "mito-deutsche_operator" o ON o.id = t.operator_id
      LEFT JOIN "mito-deutsche_user" u ON u.id = o.user_id
      WHERE t.is_active AND (u.id IS NULL OR u.disabled_at IS NOT NULL)`,
  },
  {
    label:
      "contatti attivi con uno stato vecchio (followup, nessuno, erogata, nessuno stato): la conversione convert-contact-states non è finita",
    sql: `SELECT count(*)::int AS count FROM "mito-deutsche_task"
      WHERE is_active AND (state IS NULL OR state IN ('followup', 'nessuno', 'erogata'))`,
  },
  {
    label: "contatti attivi senza cliente",
    sql: `SELECT count(*)::int AS count FROM "mito-deutsche_task"
      WHERE is_active AND customer_id IS NULL`,
  },
  {
    label:
      "richiami aperti con la scadenza prima del 2000 o dopo il 2100 (un anno scritto male): i loro «giorni di ritardo» sono assurdi",
    sql: `SELECT count(*)::int AS count FROM "mito-deutsche_alert" a
      JOIN "mito-deutsche_task" t ON t.alert_id = a.id AND t.is_active
      WHERE NOT a.is_resolved
        AND (a.deadline < '2000-01-01T00:00:00Z' OR a.deadline >= '2100-01-01T00:00:00Z')`,
  },
  {
    label:
      "richiami aperti già scaduti, in tutto: le righe di «Richiami da fare» e degli arretrati",
    sql: `SELECT count(*)::int AS count FROM "mito-deutsche_alert" a
      JOIN "mito-deutsche_task" t ON t.alert_id = a.id AND t.is_active
      WHERE NOT a.is_resolved AND a.deadline < now()`,
  },
  {
    label:
      "richiami aperti già scaduti della persona che ne ha di più: le righe della sua «Richiami da fare»",
    sql: `SELECT coalesce(max(n), 0)::int AS count FROM (
      SELECT count(*) AS n FROM "mito-deutsche_alert" a
      JOIN "mito-deutsche_task" t ON t.alert_id = a.id AND t.is_active
      WHERE NOT a.is_resolved AND a.deadline < now()
      GROUP BY t.operator_id) s`,
  },
  {
    label: "Wave completate senza scadenza («scadenza da confermare»)",
    sql: `SELECT count(*)::int AS count FROM "mito-deutsche_import_run"
      WHERE format = 'wave' AND status = 'completed' AND deadline IS NULL`,
  },
  {
    label: "righe del registro dei contatti (task_event_log)",
    sql: `SELECT count(*)::int AS count FROM "mito-deutsche_task_event_log"`,
  },
]

/** The counts of «Dati da guardare», each in its own read-only transaction */
export const dataNotes = (timeoutMs: number) =>
  Effect.forEach(DATA_NOTES, ({ label, sql: text }) =>
    readOnly(
      query((client) => client.execute(sql.raw(text))),
      timeoutMs
    ).pipe(
      Effect.map((result) => {
        // postgres.js gives the rows, PGlite (the tests) an object with them
        const rows = (
          Array.isArray(result) ? result : (result as { rows: unknown[] }).rows
        ) as ReadonlyArray<{ count: number }>
        return { label, count: Number(rows[0]?.count ?? 0) }
      })
    )
  )
