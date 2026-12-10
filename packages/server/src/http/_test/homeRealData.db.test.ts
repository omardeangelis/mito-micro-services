import { assert, describe, it } from "@effect/vitest"
import { Cause, Effect, Exit, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HttpApiTest } from "effect/http-api"
import { beforeAll, beforeEach } from "vitest"
import { MitoApi } from "@mito/contract/api"
import { inMemoryPlatform } from "@mito/contract/testing"
import { migrateUpTo, resetDb } from "@/test/db"
import { provideServer } from "@/test/effect"
import { productionLikeWorld } from "@/test/productionLikeWorld"
import { apiHandlersLayer } from "../api"
import { SessionReader } from "../session"

// The homes on data shaped like production's, not like the seed's, for the
// release with the client's data (`productionLikeWorld`): every endpoint of
// the group `home` answers, as the admin and as each person, through the
// encoder of its schema, at every instant of the day, the change of time and
// the edges of the Rome day included

const sessionOf = (userId: string) =>
  Layer.succeed(SessionReader)({
    read: () =>
      Effect.succeed({
        user: { id: userId },
        expires: "2099-01-01T00:00:00.000Z",
      }),
  })

const clientAs = (userId: string) =>
  HttpApiTest.groups(MitoApi, ["home"]).pipe(
    Effect.provide(apiHandlersLayer),
    Effect.provide(sessionOf(userId)),
    Effect.provide(inMemoryPlatform),
    provideServer
  )

beforeAll(async () => {
  await migrateUpTo()
})

beforeEach(async () => {
  await resetDb()
})

/** Every read of the homes, as the admin and as each of `userIds`: the ones that failed */
const failedReads = (adminId: string, userIds: readonly string[]) =>
  Effect.gen(function* () {
    const failures: string[] = []
    const check = <A, E>(label: string, read: Effect.Effect<A, E, never>) =>
      Effect.gen(function* () {
        const exit = yield* Effect.exit(read)
        if (Exit.isFailure(exit))
          failures.push(`${label}: ${Cause.pretty(exit.cause)}`)
      })
    const admin = yield* clientAs(adminId)
    yield* check("getLatestWaves", admin.home.getLatestWaves())
    yield* check("getTeamDay", admin.home.getTeamDay())
    yield* check("getTeamDetail", admin.home.getTeamDetail())
    for (const period of ["today", "7d", "30d", "90d"] as const) {
      yield* check(
        `getCallTrend ${period}`,
        admin.home.getCallTrend({ query: { period } })
      )
    }
    for (const userId of userIds) {
      const api = yield* clientAs(userId)
      yield* check(`getMyCallbacks ${userId}`, api.home.getMyCallbacks())
      yield* check(`getMyCalls ${userId}`, api.home.getMyCalls())
      yield* check(`getMyDay ${userId}`, api.home.getMyDay())
      yield* check(`getMyToCall ${userId}`, api.home.getMyToCall())
    }
    return failures
  })

describe("le home sui dati di produzione", () => {
  for (const [label, iso] of [
    ["un giorno qualunque, alle 10", "2026-11-02T09:00:00.000Z"],
    ["il giorno del cambio d'ora, alle 10", "2026-10-25T09:00:00.000Z"],
    ["subito dopo la mezzanotte di Roma", "2026-11-01T23:00:30.000Z"],
    ["l'ultimo istante del giorno di Roma", "2026-11-02T22:59:59.999Z"],
  ] as const) {
    it.effect(`rispondono tutte, ${label}`, () =>
      Effect.gen(function* () {
        const now = new Date(iso)
        yield* TestClock.setTime(now.getTime())
        const { admin, nameless, plain } = yield* Effect.promise(() =>
          productionLikeWorld(now, { mistypedYear: true })
        )
        assert.deepStrictEqual(
          yield* failedReads(admin.userId, [
            admin.userId,
            nameless.userId,
            plain.userId,
          ]),
          []
        )
      })
    )
  }
})
