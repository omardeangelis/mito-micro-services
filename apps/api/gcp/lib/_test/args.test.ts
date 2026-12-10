import { describe, expect, it } from "vitest"
import {
  copyProdToStagingArgs,
  copySupabaseToProdArgs,
  readOnlyArgs,
} from "../args"

describe("copyProdToStagingArgs", () => {
  it("pseudonymizes by default", () => {
    expect(copyProdToStagingArgs([])).toEqual({
      mode: "copy",
      pseudonymize: true,
    })
  })

  it("keeps the customers' data only when asked", () => {
    expect(copyProdToStagingArgs(["--keep-customer-data"])).toEqual({
      mode: "copy",
      pseudonymize: false,
    })
  })

  it("prints the SQL, or rolls back", () => {
    expect(copyProdToStagingArgs(["--print-sql"])).toEqual({
      mode: "print-sql",
      pseudonymize: true,
    })
    expect(copyProdToStagingArgs(["--rollback"])).toEqual({ mode: "rollback" })
  })

  it("refuses anything else, with the usage", () => {
    for (const argv of [
      ["--keep-customer-dat"],
      ["prod"],
      ["--rollback", "--keep-customer-data"],
    ]) {
      expect(() => copyProdToStagingArgs(argv)).toThrow(/Uso:/)
    }
  })
})

describe("copySupabaseToProdArgs", () => {
  it("needs the instance and the archive bucket", () => {
    expect(
      copySupabaseToProdArgs([
        "--instance",
        "mito-crm-prod-db",
        "--archive-bucket=gs://mito-crm-prod-archive/",
      ])
    ).toEqual({
      instance: "mito-crm-prod-db",
      archiveBucket: "mito-crm-prod-archive",
      replace: false,
    })
    expect(
      copySupabaseToProdArgs([
        "--instance=mito-crm-prod-db",
        "--archive-bucket=archive",
        "--replace",
      ]).replace
    ).toBe(true)
    expect(() =>
      copySupabaseToProdArgs(["--instance=mito-crm-prod-db"])
    ).toThrow(/Uso:/)
    expect(() => copySupabaseToProdArgs(["--archive-bucket=archive"])).toThrow(
      /Uso:/
    )
  })

  it("takes names, never a connection name, a path or a staging resource", () => {
    expect(() =>
      copySupabaseToProdArgs([
        "--instance=mito-crm:europe-west3:prod",
        "--archive-bucket=archive",
      ])
    ).toThrow(/nome dell'istanza/)
    expect(() =>
      copySupabaseToProdArgs([
        "--instance=prod",
        "--archive-bucket=archive/dumps",
      ])
    ).toThrow(/nome del bucket/)
    expect(() =>
      copySupabaseToProdArgs([
        "--instance=mito-crm-staging",
        "--archive-bucket=archive",
      ])
    ).toThrow(/staging/)
  })
})

describe("readOnlyArgs", () => {
  it("targets production by default, development when asked", () => {
    expect(readOnlyArgs(["on"])).toEqual({ command: "on", target: "prod" })
    expect(readOnlyArgs(["check", "--target", "dev"])).toEqual({
      command: "check",
      target: "dev",
    })
    expect(readOnlyArgs(["--target=prod", "off"])).toEqual({
      command: "off",
      target: "prod",
    })
  })

  it("refuses another command or target", () => {
    for (const argv of [
      [],
      ["status"],
      ["on", "off"],
      ["on", "--target=staging"],
    ]) {
      expect(() => readOnlyArgs(argv)).toThrow(/Uso:/)
    }
  })
})
