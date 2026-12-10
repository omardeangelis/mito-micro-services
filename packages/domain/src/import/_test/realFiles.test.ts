import { describe, expect, test } from "vitest"
import { classifyRow, classifyRows } from "../classify"
import { planRows } from "../plan"
import { type Cells, standardCells, waveCells } from "./cells"

// What the files of the client can hold and the datasets of development
// don't: codes with blanks or in lower case, amounts written in the Italian
// way, states in another case, cells left empty on a practice that exists.
// Each case wrote wrong data without saying so

const NOW = new Date("2025-01-15T11:00:00.000Z")
const FILE_NAME = "0125_import.xlsx"

const standard = (cells: Cells = {}) =>
  classifyRow("standard", standardCells(cells), NOW, FILE_NAME)
const wave = (cells: Cells = {}) =>
  classifyRow("wave", waveCells(cells), NOW, FILE_NAME)

const importable = (row: ReturnType<typeof standard>) => {
  if (row.kind !== "importable") throw new Error(JSON.stringify(row))
  return row
}

describe("codici", () => {
  test.each([
    { name: "in minuscolo", value: "rssmra80a01h501u" },
    { name: "con spazi intorno", value: "  RSSMRA80A01H501U " },
  ])(
    "un codice fiscale $name è il codice fiscale, in maiuscolo e senza spazi",
    ({ value }) => {
      const { customer } = importable(standard({ CODICE_FISCALE_CLI: value }))

      expect(customer.fiscalCode).toBe("RSSMRA80A01H501U")
      expect(customer.vatCode).toBeNull()
    }
  )

  test("una partita IVA con spazi intorno è la partita IVA senza spazi", () => {
    const { customer } = importable(
      standard({ CODICE_FISCALE_CLI: " 01234567890 " })
    )

    expect(customer.vatCode).toBe("01234567890")
    expect(customer.fiscalCode).toBeNull()
  })

  test("ID pratica e codice cliente senza gli spazi intorno", () => {
    const { customer, practice } = importable(
      standard({ PRATICA: " 000123 ", CLIENTE: "5001 " })
    )

    expect(practice.praticaId).toBe("000123")
    expect(customer.tempID).toBe("5001")
  })

  test("Wave: ID pratica e Codice NDG senza gli spazi intorno", () => {
    const { customer, practice } = importable(
      wave({ "n° Pratica": "900001 ", "Codice NDG": " 100001" })
    )

    expect(practice.praticaId).toBe("900001")
    expect(customer.tempID).toBe("100001")
  })

  test("due righe con lo stesso ID pratica, una con gli spazi, danno una pratica sola", () => {
    const rows = classifyRows(
      "standard",
      [
        { row: 2, cells: standardCells({ PRATICA: "000123" }) },
        { row: 3, cells: standardCells({ PRATICA: "000123  " }) },
      ],
      NOW,
      FILE_NAME
    )

    const plan = planRows(rows, { customers: [], praticaIds: [], links: [] })

    expect(plan.counts.practicesNew).toBe(1)
    expect(plan.counts.linksNew).toBe(1)
  })
})

describe("CAP", () => {
  test.each([
    { value: 184, cap: "00184" },
    { value: "184", cap: "00184" },
    { value: "00184", cap: "00184" },
    { value: 20121, cap: "20121" },
  ])("CAP $value → $cap", ({ value, cap }) => {
    expect(
      importable(standard({ CAP_CLIENTE: value })).customer.cap
    ).toBe(cap)
    expect(importable(wave({ "CAP Residenza": value })).customer.cap).toBe(cap)
  })
})

describe("importi scritti come testo", () => {
  test.each([
    { value: "2.200,50", amount: "2200.50" },
    { value: "2200,50", amount: "2200.50" },
    { value: "0,5", amount: "0.50" },
    { value: "1.234.567", amount: "1234567.00" },
    { value: "€ 2.200,50", amount: "2200.50" },
    { value: "2.200,50 €", amount: "2200.50" },
    { value: "EUR 2200,50", amount: "2200.50" },
    { value: " 2 200,50", amount: "2200.50" },
    // As today: the way Excel shows a number with a format
    { value: "2,200.50", amount: "2200.50" },
    { value: "€ 2,200.50", amount: "2200.50" },
    { value: "2200.50", amount: "2200.50" },
    { value: "1,234", amount: "1234.00" },
  ])("'IMPORTO_FINANZIATO' $value → $amount", ({ value, amount }) => {
    const { practice } = importable(standard({ IMPORTO_FINANZIATO: value }))

    expect(practice.importoFinanziato).toBe(amount)
  })

  test("'IMPORTO_RATA' come testo italiano: rata e debito residuo dal suo valore", () => {
    const { practice } = importable(
      standard({ IMPORTO_RATA: "100,00", DATA_LIQUIDAZIONE: "1/15/24" })
    )

    expect(practice.importoRata).toBe("100.00")
    // 11 rates paid of 24 (characterization of the Standard rates)
    expect(practice.ratePagate).toBe(11)
    expect(practice.debitoResiduo).toBe("1300.00")
  })

  test("un importo che non è un numero resta un motivo di scarto", () => {
    expect(standard({ IMPORTO_FINANZIATO: "da definire" })).toMatchObject({
      kind: "discarded",
    })
  })
})

describe("stato della pratica", () => {
  test.each([
    { value: "rifiutata", state: "Rifiutata" },
    { value: "RIFIUTATA ", state: "Rifiutata" },
    { value: " Liquidata", state: "Liquidata" },
    { value: "estinta anticip.", state: "Estinta anticipata" },
    { value: "40 EROGATA", state: "Liquidata" },
    { value: "45  Stornata/Revocata", state: "Stornata" },
  ])("'SITUAZIONE' $value → $state", ({ value, state }) => {
    expect(importable(standard({ SITUAZIONE: value })).practice.state).toBe(
      state
    )
  })
})

describe("codice prodotto vuoto", () => {
  test("una pratica nuova senza codice prodotto ha il prodotto 01, come oggi", () => {
    const rows = classifyRows(
      "standard",
      [{ row: 2, cells: standardCells({ PRODOTTO: null }) }],
      NOW,
      FILE_NAME
    )

    const plan = planRows(rows, { customers: [], praticaIds: [], links: [] })

    expect(plan.practicesNew[0]?.productId).toBe("01")
  })

  test("una pratica che esiste, con il codice prodotto vuoto, non ha un prodotto da scrivere (AC36)", () => {
    const rows = classifyRows(
      "standard",
      [{ row: 2, cells: standardCells({ PRODOTTO: null }) }],
      NOW,
      FILE_NAME
    )

    const plan = planRows(rows, {
      customers: [],
      praticaIds: ["000123"],
      links: [],
    })

    expect(plan.practiceUpdates[0]?.productId ?? null).toBeNull()
  })

  test("due righe della stessa pratica: il codice prodotto della prima resta se la seconda lo ha vuoto", () => {
    const rows = classifyRows(
      "standard",
      [
        { row: 2, cells: standardCells({ PRODOTTO: 5 }) },
        { row: 3, cells: standardCells({ PRODOTTO: null }) },
      ],
      NOW,
      FILE_NAME
    )

    const plan = planRows(rows, { customers: [], praticaIds: [], links: [] })

    expect(plan.practicesNew[0]?.productId).toBe("05")
  })

  test("Wave: lo stesso per 'Codice Prodotto Pratica'", () => {
    const rows = classifyRows(
      "wave",
      [{ row: 2, cells: waveCells({ "Codice Prodotto Pratica": null }) }],
      NOW,
      FILE_NAME
    )

    expect(
      planRows(rows, { customers: [], praticaIds: [], links: [] })
        .practicesNew[0]?.productId
    ).toBe("01")
    expect(
      planRows(rows, { customers: [], praticaIds: ["900001"], links: [] })
        .practiceUpdates[0]?.productId ?? null
    ).toBeNull()
  })
})
