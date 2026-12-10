import * as XLSX from "xlsx"
import * as Papa from "papaparse"

// Codes that papaparse must not turn into numbers: zeros in front and long
// digits matter
const TEXT_COLUMNS = new Set([
  "Codice NDG",
  "CLIENTE",
  "CODICE_FISCALE_CLI",
  "Codice Fiscale",
  "n° Pratica",
  "PRATICA",
])

/**
 * Today's CSV pass of the import: a header row, numbers typed but the codes.
 * The names are trimmed, as `detectFormat` reads them.
 */
export const parseImportCsv = <T>(file: string): Papa.ParseResult<T> =>
  Papa.parse<T>(file, {
    header: true,
    transformHeader: (header) => header.trim(),
    dynamicTyping: (field) => !TEXT_COLUMNS.has(String(field)),
  })

/**
 * The text of a CSV in UTF-8 with letters past ASCII, or null. SheetJS reads
 * text as UTF-8 only after a BOM: without it "n° Pratica" became "nÂ°
 * Pratica". An Excel file (zip or OLE, with NUL bytes), a text that is not
 * UTF-8 (Latin-1) and plain ASCII stay as SheetJS reads them.
 */
function utf8Text(buffer: ArrayBuffer): string | null {
  const view = new Uint8Array(buffer)
  if (view.every((byte) => byte < 0x80) || view.includes(0)) return null
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(view)
  } catch {
    return null
  }
}

/** How the CSV pass writes every date cell: the one way the import reads. */
const DATE_FORMAT = "m/d/yyyy"

/** SheetJS's number formats, which its types leave as `any`. */
const SSF = XLSX.SSF as {
  is_date: (format: string) => boolean
  format: (format: string, value: number) => string
}

/**
 * The text the CSV pass gives a number cell, where Excel's display misleads
 * the import; otherwise undefined, and the cell goes as Excel shows it.
 *
 * - A date: always `m/d/yyyy`. The import reads `m/d/yy`, Excel's default:
 *   a date formatted "dd/mm/yyyy" swapped day and month (5 March became 3
 *   May), "yyyy-mm-dd" became the day of the import, and a year of two
 *   digits fell in the wrong century (an estinzione in 2034 became 1934).
 * - A whole number that the General format shows in exponent: all its
 *   digits. "1.23457E+14" made one practice of every ID that starts alike.
 */
function csvText(cell: XLSX.CellObject): string | undefined {
  if (cell.t !== "n" || typeof cell.v !== "number") return undefined
  const format = typeof cell.z === "string" ? cell.z : undefined
  if (format && SSF.is_date(format)) {
    return SSF.format(DATE_FORMAT, cell.v)
  }
  if (Number.isSafeInteger(cell.v) && /e[+-]/i.test(cell.w ?? "")) {
    return String(cell.v)
  }
  return undefined
}

/**
 * The sheet the CSV pass reads: the same cells, with the text of `csvText`
 * where it has one. The sheet itself stays as Excel shows it, for the error
 * report (D16).
 */
function csvSheet(sheet: XLSX.WorkSheet): XLSX.WorkSheet {
  const copy: XLSX.WorkSheet = { ...sheet }
  for (const address of Object.keys(sheet)) {
    if (address.startsWith("!")) continue
    const cell = sheet[address] as XLSX.CellObject
    const text = csvText(cell)
    if (text !== undefined) copy[address] = { ...cell, w: text }
  }
  return copy
}

/**
 * The rows of the first sheet of an import file, as today's import reads them:
 * the sheet becomes CSV (dates as `m/d/yyyy`, the rest as Excel shows it, see
 * `csvText`) and papaparse types the
 * values. `headers` is the first row as it is in the sheet, `fields` the names
 * papaparse gave its columns. The CSV has a line for every row of the sheet,
 * so the row `index` of `rows` is row `firstRow + index` in Excel. `textOf`
 * gives rows of the sheet as Excel shows them, for the error report (D16).
 */
export function parseWorkbook(buffer: ArrayBuffer) {
  const text = utf8Text(buffer)
  // The number formats, to tell the dates (`csvText`)
  const workbook =
    text === null
      ? XLSX.read(buffer, { type: "array", cellNF: true })
      : XLSX.read(text, { type: "string", cellNF: true })
  const sheet = workbook.Sheets[workbook.SheetNames[0]!]
  if (!sheet?.["!ref"]) {
    return {
      headers: [],
      rows: [],
      errors: [],
      fields: [],
      firstRow: 2,
      textOf: () => new Map<number, string[]>(),
    }
  }
  const range = XLSX.utils.decode_range(sheet["!ref"])
  const [headers = []] = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    range: { s: range.s, e: { r: range.s.r, c: range.e.c } },
  })
  const { data, errors, meta } = parseImportCsv<Record<string, unknown>>(
    XLSX.utils.sheet_to_csv(csvSheet(sheet))
  )
  // The header is row `range.s.r + 1` of Excel, counted from 1
  const firstRow = range.s.r + 2
  const textOf = (excelRows: readonly number[]) => {
    const text = new Map<number, string[]>()
    for (const excelRow of excelRows) {
      const r = excelRow - 1
      if (r < range.s.r || r > range.e.r) continue
      const cells: string[] = []
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = sheet[XLSX.utils.encode_cell({ r, c })] as
          XLSX.CellObject | undefined
        cells.push(cell ? XLSX.utils.format_cell(cell) : "")
      }
      text.set(excelRow, cells)
    }
    return text
  }
  return {
    headers,
    rows: data,
    errors,
    fields: meta.fields ?? [],
    firstRow,
    textOf,
  }
}
