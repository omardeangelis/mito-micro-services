import { afterAll, afterEach, vi } from "vitest"

// The `*.pg.test.ts` files run after src/test/setup.ts and keep its
// boundaries; only `@mito/db` changes, to the pool on a real Postgres
// (src/test/pg.ts)

// In CI they run, never skipped: without the database the job fails
if (process.env.CI && !process.env.TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is not set: in CI the Postgres tests run")
}

vi.mock("@mito/db", async () => ({
  db: (await import("@/test/pg")).pgDb,
}))

// A test that ends before releasing a lock it holds (a failure, a timeout)
// would leave its transaction open, and the next test's `resetDb` would wait
// on it until its hook times out: its connection is closed here
afterEach(async () => {
  const { releaseHeldLocks } = await import("@/test/pg")
  await releaseHeldLocks()
})

afterAll(async () => {
  const { dropTestDatabase } = await import("@/test/pg")
  await dropTestDatabase()
})
