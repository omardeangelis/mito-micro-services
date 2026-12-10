import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { run, runToFile } from "../copy"

let folder: string | undefined

afterEach(() => {
  if (folder) rmSync(folder, { recursive: true, force: true })
  folder = undefined
})

const tempFolder = () => (folder = mkdtempSync(path.join(os.tmpdir(), "copy-")))

describe("run", () => {
  it("fails when the file it reads from can't be read", async () => {
    const missing = path.join(tempFolder(), "missing.dump")
    await expect(run("cat", [], { stdin: missing })).rejects.toMatchObject({
      code: "ENOENT",
    })
  })

  it("fails on a non-zero exit", async () => {
    await expect(run("sh", ["-c", "exit 3"])).rejects.toThrow(
      "sh -c è uscito con 3"
    )
  })
})

describe("runToFile", () => {
  it("writes the output to the file, closed", async () => {
    const file = path.join(tempFolder(), "out.txt")
    await runToFile("printf", ["dump"], file)
    expect(readFileSync(file, "utf8")).toBe("dump")
  })

  it("fails when the file can't be written", async () => {
    const file = path.join(tempFolder(), "no", "such", "folder.txt")
    await expect(runToFile("printf", ["dump"], file)).rejects.toMatchObject({
      code: "ENOENT",
    })
  })
})
