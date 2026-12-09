// @vitest-environment node
import { describe, expect, test } from "vitest"
import * as XLSX from "xlsx"
import { parseWorkbook } from "../parseWorkbook"

// A CSV is text: SheetJS reads it as UTF-8 only with the BOM, and without it
// "n° Pratica" arrived as "nÂ° Pratica" (import-pratiche, MINOR of the review)
const bytes = (text: string) => new TextEncoder().encode(text).buffer
const latin1 = (text: string) =>
  Uint8Array.from(text, (char) => char.charCodeAt(0)).buffer

const CSV = "Descrizione PdV;n° Pratica;Città\nFilìale Nord;P1;Forlì\n"

describe("parseWorkbook sui CSV", () => {
  test("un CSV in UTF-8 senza BOM tiene gli accenti di intestazioni e valori", () => {
    const { headers, fields, rows } = parseWorkbook(bytes(CSV))

    expect(headers).toEqual(["Descrizione PdV", "n° Pratica", "Città"])
    expect(fields).toEqual(["Descrizione PdV", "n° Pratica", "Città"])
    expect(rows).toEqual([
      { "Descrizione PdV": "Filìale Nord", "n° Pratica": "P1", Città: "Forlì" },
    ])
  })

  test("con il BOM legge come prima", () => {
    expect(parseWorkbook(bytes(`﻿${CSV}`)).fields).toEqual([
      "Descrizione PdV",
      "n° Pratica",
      "Città",
    ])
  })

  test("un CSV in Latin-1, che non è UTF-8, legge come prima", () => {
    const text = "n° Pratica;Città\nP1;Forlì\n"
    expect(parseWorkbook(latin1(text)).fields).toEqual(
      XLSX.utils
        .sheet_to_csv(XLSX.read(latin1(text), { type: "array" }).Sheets.Sheet1!)
        .split("\n")[0]!
        .split(",")
    )
  })
})
