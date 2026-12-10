import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { beforeAll, beforeEach } from "vitest"
import { count } from "drizzle-orm"
import { appMilestone } from "@mito/db/schema/appMilestone"
import { query } from "@mito/server/effect/db"
import { migrateUpTo, resetDb, testDb } from "@/test/db"
import { provideServer } from "@/test/effect"
import { productionLikeWorld } from "@/test/productionLikeWorld"
import { dataNotes, readOnly, sweepHome } from "../homeSweep"
import { groupFindings, sweepInstants } from "../homeSweepChecks"

// The crash sweep of the homes on data shaped like production's: it reads
// every home at every instant, writes nothing, and finds what is wrong

// 10:00 in Rome on 2 November 2026
const NOW = new Date("2026-11-02T09:00:00.000Z")

beforeAll(async () => {
  await migrateUpTo()
})

beforeEach(async () => {
  await resetDb()
})

const sweep = sweepHome({
  instants: sweepInstants(NOW, 3),
  now: NOW,
  timeoutMs: 30_000,
}).pipe(provideServer)

/** The findings, each once, without their inputs */
const messages = (findings: ReadonlyArray<{ read: string; message: string }>) =>
  groupFindings(findings.map((finding) => ({ ...finding, input: "" }))).map(
    ({ read, message }) => `${read}: ${message}`
  )

describe("sweepHome", () => {
  it.effect(
    "legge ogni home a ogni istante, senza errori, e segnala solo le scadenze assurde delle Wave",
    () =>
      Effect.gen(function* () {
        yield* Effect.promise(() => productionLikeWorld(NOW))

        const report = yield* sweep

        expect(report.errors).toEqual([])
        expect(messages(report.issues)).toEqual([
          "getLatestWaves: rows[2].deadline è fuori dagli anni 2000–2100 (2999-12-31)",
          "wave: deadline è fuori dagli anni 2000–2100 (2999-12-31)",
        ])
        // 3 days × (7 reads of the admin + 4 for each of the 3 people of the
        // team) + the pages of the 4 completed Waves
        expect(report.people).toBe(3)
        expect(report.waves).toBe(4)
        expect(report.timings).toHaveLength(3 * (7 + 4 * 3) + 4)
        expect(report.timings.every(({ bytes }) => bytes > 0)).toBe(true)
      })
  )

  it.effect(
    "segnala un alert aperto con l'anno sbagliato, con la persona e il giorno",
    () =>
      Effect.gen(function* () {
        const { plain } = yield* Effect.promise(() =>
          productionLikeWorld(NOW, { mistypedYear: true })
        )

        const report = yield* sweep

        expect(report.errors).toEqual([])
        const late = report.issues.filter(
          ({ read }) => read === "getMyCallbacks"
        )
        expect(late.map(({ input }) => input)).toContain(
          `persona ${plain.id} (OPERATORE), 2026-11-02 10:00`
        )
        expect(messages(late)).toEqual([
          "getMyCallbacks: [0].deadline è fuori dagli anni 2000–2100 (0024-11-05T09:00:00.000Z)",
          "getMyCallbacks: [0].dueDay non è un giorno YYYY-MM-DD («24-11-05»)",
        ])
      })
  )

  it.effect("conta i dati da guardare", () =>
    Effect.gen(function* () {
      yield* Effect.promise(() =>
        productionLikeWorld(NOW, { mistypedYear: true })
      )

      const notes = yield* dataNotes(30_000).pipe(provideServer)

      const countOf = (start: string) =>
        notes.find(({ label }) => label.startsWith(start))?.count
      expect(countOf("persone del team senza nome")).toBe(1)
      expect(countOf("contatti attivi di persone disattivate")).toBe(20)
      expect(countOf("contatti attivi con uno stato vecchio")).toBe(24)
      expect(countOf("contatti attivi senza cliente")).toBe(1)
      expect(countOf("richiami aperti con la scadenza prima del 2000")).toBe(1)
      expect(countOf("Wave completate senza scadenza")).toBe(1)
    })
  )
})

describe("readOnly", () => {
  it.effect("Postgres rifiuta una scrittura, e niente cambia", () =>
    Effect.gen(function* () {
      const write = query((client) =>
        client.insert(appMilestone).values({ name: "sweep", at: NOW })
      )

      const error = yield* readOnly(write, 30_000).pipe(
        provideServer,
        Effect.flip
      )

      expect(error).toMatchObject({ _tag: "DbError", code: "25006" })
      const [rows] = yield* Effect.promise(() =>
        testDb.select({ total: count() }).from(appMilestone)
      )
      expect(rows).toEqual({ total: 1 })
    })
  )
})
