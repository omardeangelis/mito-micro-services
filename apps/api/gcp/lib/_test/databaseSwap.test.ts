import { describe, expect, it } from "vitest"
import { humanSize } from "../copy"
import {
  copyName,
  latestPrevious,
  previousName,
  rolledBackName,
  swapSql,
} from "../databaseSwap"

describe("the names of the swap", () => {
  it("carry the stamp of the copy", () => {
    expect(copyName("202612101830")).toBe("mito_s5_202612101830")
    expect(previousName("202612101830")).toBe("mito_prev_202612101830")
    expect(rolledBackName("202612111000")).toBe("mito_off_202612111000")
  })

  it("the rollback takes the most recent database set aside", () => {
    expect(
      latestPrevious([
        "mito",
        "mito_prev_202612101830",
        "mito_prev_202701051200",
        "mito_prev_old",
        "mito_s5_202801010000",
      ])
    ).toBe("mito_prev_202701051200")
    expect(latestPrevious(["mito", "postgres"])).toBeUndefined()
  })
})

describe("swapSql", () => {
  it("renames the live one out, the copy in, and opens it", () => {
    expect(
      swapSql({ live: "mito", out: "mito_prev_1", in: "mito_s5_1" })
    ).toEqual([
      'ALTER DATABASE "mito" RENAME TO "mito_prev_1"',
      'ALTER DATABASE "mito_s5_1" RENAME TO "mito"',
      'ALTER DATABASE "mito" CONNECTION LIMIT -1',
    ])
  })
})

describe("humanSize", () => {
  it("writes bytes in binary units", () => {
    expect(humanSize(512)).toBe("512 B")
    expect(humanSize(1536)).toBe("1.50 KiB")
    expect(humanSize(3 * 1024 ** 3)).toBe("3.00 GiB")
  })
})
