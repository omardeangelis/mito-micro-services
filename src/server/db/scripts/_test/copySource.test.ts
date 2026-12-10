import { describe, expect, it } from "vitest"
import { copySource } from "../copyCheck"

describe("copySource", () => {
  it("is development or production, from the env file loadEnv reads", () => {
    expect(copySource("development")).toEqual({
      label: "sviluppo",
      file: ".env.development.local",
    })
    expect(copySource("production")).toEqual({
      label: "produzione",
      file: ".env.prod.local",
    })
  })

  it("is none for any other NODE_ENV", () => {
    for (const nodeEnv of [undefined, "test", "prod", "Production"]) {
      expect(copySource(nodeEnv)).toBeUndefined()
    }
  })
})
