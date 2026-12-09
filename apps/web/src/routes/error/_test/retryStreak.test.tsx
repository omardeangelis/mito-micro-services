import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query"
import { act, render } from "@testing-library/react"
import { type ReactNode } from "react"
import { createMemoryRouter, RouterProvider } from "react-router"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  recordFailure,
  recordSuccess,
  STREAK_KEY,
  type StreakDeps,
  useStreakReset,
} from "../retryStreak"

/** A sessionStorage of its own, and the id of one load of the document */
function memoryStorage(): Storage {
  const items = new Map<string, string>()
  return {
    get length() {
      return items.size
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  }
}

const load = (storage: Storage, loadId: number): StreakDeps => ({
  storage,
  loadId,
})

describe("recordFailure (AC4)", () => {
  it("counts the failures of the same address over two loads", () => {
    const storage = memoryStorage()

    expect(recordFailure("/dashboard/customers/1", load(storage, 1))).toBe(1)
    expect(recordFailure("/dashboard/customers/1", load(storage, 2))).toBe(2)
  })

  it("counts one failure per load of the document", () => {
    const storage = memoryStorage()

    expect(recordFailure("/a", load(storage, 1))).toBe(1)
    expect(recordFailure("/a", load(storage, 1))).toBe(1)
  })

  it("starts again on another address", () => {
    const storage = memoryStorage()

    recordFailure("/a", load(storage, 1))
    expect(recordFailure("/b", load(storage, 2))).toBe(1)
  })

  it("starts again after a success on another address", () => {
    const storage = memoryStorage()

    recordFailure("/a", load(storage, 1))
    recordSuccess("/b", load(storage, 2))
    expect(recordFailure("/a", load(storage, 3))).toBe(1)
  })

  it("keeps the count when the same address loads again", () => {
    const storage = memoryStorage()

    recordFailure("/a", load(storage, 1))
    recordSuccess("/a", load(storage, 2))
    expect(recordFailure("/a", load(storage, 2))).toBe(2)
  })
})

describe("a tab whose storage cannot be read (AC4)", () => {
  it("counts each failure as the first and never throws", () => {
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError")
    })

    expect(recordFailure("/a")).toBe(1)
    expect(recordFailure("/a")).toBe(1)
    expect(() => recordSuccess("/b")).not.toThrow()
    vi.restoreAllMocks()
  })
})

describe("useStreakReset (AC4)", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  function Root({
    deps,
    children,
  }: {
    deps: StreakDeps
    children?: ReactNode
  }) {
    useStreakReset(deps)
    return children
  }

  /** A query that stays in flight for `ms`, then fails */
  function SlowQuery({ ms }: { ms: number }) {
    useQuery({
      queryKey: ["slow"],
      queryFn: () =>
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("down")), ms)
        ),
      retry: false,
    })
    return null
  }

  function renderRoot(deps: StreakDeps, path: string, child?: ReactNode) {
    const router = createMemoryRouter(
      [{ path: "*", element: <Root deps={deps}>{child}</Root> }],
      { initialEntries: [path] }
    )
    const queryClient = new QueryClient()
    const view = render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )
    return { router, ...view }
  }

  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })

  it("clears the count after 10 s on the page with no query in flight", async () => {
    const storage = memoryStorage()
    recordFailure("/a", load(storage, 1))

    renderRoot(load(storage, 2), "/a")
    await advance(9_999)
    expect(storage.getItem(STREAK_KEY)).not.toBeNull()

    await advance(1)
    expect(storage.getItem(STREAK_KEY)).toBeNull()
  })

  it("does not count the time a query is still in flight", async () => {
    const storage = memoryStorage()
    recordFailure("/a", load(storage, 1))

    renderRoot(load(storage, 2), "/a", <SlowQuery ms={12_000} />)
    await advance(12_100)

    expect(storage.getItem(STREAK_KEY)).not.toBeNull()
  })

  it("clears the count on reaching another address", async () => {
    const storage = memoryStorage()
    recordFailure("/a", load(storage, 1))

    const { router } = renderRoot(load(storage, 2), "/a")
    await act(() => router.navigate("/b"))

    expect(storage.getItem(STREAK_KEY)).toBeNull()
  })

  it("keeps the count when the page goes away before 10 s", async () => {
    const storage = memoryStorage()
    recordFailure("/a", load(storage, 1))

    const { unmount } = renderRoot(load(storage, 2), "/a")
    await advance(5_000)
    unmount()
    await advance(10_000)

    expect(storage.getItem(STREAK_KEY)).not.toBeNull()
  })
})
