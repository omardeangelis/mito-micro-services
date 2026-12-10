import * as XLSX from "xlsx"
import { describe, expect, test } from "vitest"
import { parseWorkbook } from "../parseWorkbook"
import { previewImport, readImport } from "../session"
import {
  type Row,
  dateCell,
  standardFile,
  standardRow,
  waveFile,
  waveRow,
} from "./workbooks"

// What the files of the client can hold and the files of development don't:
// long codes in number cells, dates with a format of their own, CAPs typed as
// numbers. Each case wrote wrong data without saying so. The `utc` and `rome`
// projects of vitest.config.ts run it in UTC and Europe/Rome

const NOW = new Date("2025-01-15T11:00:00.000Z")
const EMPTY_CRM = { customers: [], praticaIds: [], links: [] }

const read = (bytes: ArrayBuffer) => {
  const result = readImport(bytes, "0125_import.xlsx", NOW)
  if (!result.ok) throw new Error(result.message)
  return result.session
}

const importable = (bytes: ArrayBuffer) =>
  read(bytes).classified.map((row) => {
    if (row.kind !== "importable") throw new Error(JSON.stringify(row))
    return row
  })

/** A date cell of the day, with the format the file gives it. */
const formattedDate = (
  year: number,
  month: number,
  day: number,
  format: string
): Row[string] => ({ ...dateCell(year, month, day), z: format })

describe("codici lunghi in celle numeriche", () => {
  test("due pratiche con un ID di 15 cifre restano due pratiche, con l'ID intero", () => {
    const session = read(
      standardFile(
        standardRow({ PRATICA: 123456789012345 }),
        standardRow({ PRATICA: 123456789012399, CLIENTE: "5002" })
      )
    )

    const preview = previewImport(session, EMPTY_CRM)

    expect(preview.counts.practicesNew).toBe(2)
    expect(
      session.classified.map((row) =>
        row.kind === "importable" ? row.practice.praticaId : row
      )
    ).toEqual(["123456789012345", "123456789012399"])
  })

  test("un codice cliente di 13 cifre resta intero", () => {
    const [row] = importable(standardFile(standardRow({ CLIENTE: 1234567890123 })))

    expect(row!.customer.tempID).toBe("1234567890123")
  })

  test("Wave: un telefono con il prefisso internazionale resta intero", () => {
    const [row] = importable(
      waveFile(waveRow({ "Telefono Definitivo": 393331234567 }))
    )

    expect(row!.customer.phoneNumber).toBe("393331234567")
  })

  test("un importo con i decimali resta come Excel lo mostra", () => {
    const [row] = importable(
      standardFile(
        standardRow({
          IMPORTO_FINANZIATO: { t: "n", v: 2200.5, z: "#,##0.00" },
        })
      )
    )

    expect(row!.practice.importoFinanziato).toBe("2200.50")
  })
})

describe("date con un formato di Excel diverso da quello di sistema", () => {
  test.each([
    { format: "dd/mm/yyyy", day: 5 },
    { format: "dd/mm/yyyy", day: 15 },
    { format: "d/m/yy", day: 5 },
    { format: "yyyy-mm-dd", day: 5 },
    { format: "dd-mmm-yyyy", day: 5 },
    { format: "dd/mm/yyyy hh:mm", day: 5 },
    { format: "m/d/yy", day: 5 },
  ])(
    "'DATA_LIQUIDAZIONE' del $day marzo 2024 come $format è salvata il $day marzo 2024",
    ({ format, day }) => {
      const [row] = importable(
        standardFile(
          standardRow({
            DATA_LIQUIDAZIONE: formattedDate(2024, 3, day, format),
          })
        )
      )

      // Midnight in Rome (AC33)
      expect(row!.practice.dataLiquidazione).toEqual(
        new Date(Date.UTC(2024, 2, day) - 60 * 60 * 1000)
      )
    }
  )

  test("la stessa data, con due formati, dà le stesse rate pagate", () => {
    const [italian] = importable(
      standardFile(
        standardRow({
          DATA_LIQUIDAZIONE: formattedDate(2024, 3, 5, "dd/mm/yyyy"),
        })
      )
    )
    const [system] = importable(
      standardFile(
        standardRow({ DATA_LIQUIDAZIONE: formattedDate(2024, 3, 5, "m/d/yy") })
      )
    )

    expect(italian!.practice.ratePagate).toBe(system!.practice.ratePagate)
    expect(italian!.practice.debitoResiduo).toBe(
      system!.practice.debitoResiduo
    )
  })

  test("Wave: una data di estinzione dopo quest'anno resta nel suo secolo", () => {
    const [row] = importable(
      waveFile(waveRow({ "Data Estinzione": dateCell(2034, 6, 30) }))
    )

    expect(row!.practice.dataEstinzione).toEqual(
      new Date("2034-06-29T22:00:00.000Z")
    )
  })

  test("Wave: una data di nascita di cento anni fa resta nel suo secolo", () => {
    const [row] = importable(
      waveFile(waveRow({ "Data di Nascita": dateCell(1924, 2, 2) }))
    )

    expect(row!.customer.birthdayDate).toEqual(
      new Date("1924-02-01T23:00:00.000Z")
    )
  })

  test("il report errori mostra la data come Excel la mostra", () => {
    const bytes = standardFile(
      standardRow({
        PRATICA: null,
        DATA_LIQUIDAZIONE: formattedDate(2024, 3, 5, "dd/mm/yyyy"),
      })
    )
    const { textOf, fields } = parseWorkbook(bytes)

    const cells = textOf([2]).get(2)!

    expect(cells[fields.indexOf("DATA_LIQUIDAZIONE")]).toBe("05/03/2024")
  })
})

describe("CAP in celle numeriche", () => {
  test("un CAP scritto come testo resta com'è", () => {
    const [row] = importable(standardFile(standardRow({ CAP_CLIENTE: "00184" })))

    expect(row!.customer.cap).toBe("00184")
  })

  test("un CAP in una cella numerica con il formato 00000 resta di 5 cifre", () => {
    const [row] = importable(
      standardFile(standardRow({ CAP_CLIENTE: { t: "n", v: 184, z: "00000" } }))
    )

    expect(row!.customer.cap).toBe("00184")
  })
})

describe("CSV", () => {
  const csv = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer

  test("un CSV con le date in formato ISO salva la data, non il giorno dell'import", () => {
    const row = standardRow({ DATA_LIQUIDAZIONE: "2024-03-05" })
    const columns = Object.keys(row)
    const line = columns
      .map((column) => {
        const value = row[column]
        if (value !== null && typeof value === "object") return "1/10/2024"
        return String(value ?? "")
      })
      .join(";")

    const [converted] = importable(csv(`${columns.join(";")}\n${line}\n`))

    expect(converted!.practice.dataLiquidazione).toEqual(
      new Date("2024-03-04T23:00:00.000Z")
    )
  })
})

test("un foglio con una cella unita non dà valori a righe che non li hanno", () => {
  const rows = [
    standardRow(),
    standardRow({ PRATICA: "000124", CLIENTE: null, CODICE_FISCALE_CLI: null }),
  ]
  const headers = Object.keys(rows[0]!)
  const sheet = XLSX.utils.aoa_to_sheet([
    headers,
    ...rows.map((row) => headers.map((header) => row[header] ?? null)),
  ])
  const column = headers.indexOf("CLIENTE")
  sheet["!merges"] = [{ s: { r: 1, c: column }, e: { r: 2, c: column } }]
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, "Foglio1")

  const session = read(
    XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer
  )

  expect(session.classified.map(({ kind }) => kind)).toEqual([
    "importable",
    "discarded",
  ])
})
