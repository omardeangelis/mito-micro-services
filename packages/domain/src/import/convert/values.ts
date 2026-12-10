import { type stateEnum } from "@mito/db/schema/pratiche"
import { type CustomerRole } from "@mito/db/schema/relations/customerToPratica"
import { DAYS_PER_RATE } from "../../constants/practice"
import { fiscalCodeRegex } from "../../constants/regex"
import { addRomeMonth } from "../../utils/romeClock"
import { type WaveRow } from "./rows"

// The value rules of today's import (AC32): only the clock is an argument,
// and the dates are Rome's in any process (AC33). Changed since, for the
// files of the client (import-pratiche, dati reali): codes and fiscal codes
// with blanks or in lower case, the CAP's leading zeros, amounts written as
// in Italy, the case of the state

type PraticaState = (typeof stateEnum)[number]

export const getFiscalData = (cfOrVatCode: string | number | null) => {
  const fiscalData = {
    fiscalCode: null,
    vatCode: null,
  } as { fiscalCode: string | null; vatCode: string | null }

  if (!cfOrVatCode) return fiscalData

  // A fiscal code typed in lower case or with blanks around is still one:
  // stored as a VAT number, it matched no customer
  const text = cfOrVatCode.toString().trim()
  if (fiscalCodeRegex.test(text.toUpperCase())) {
    fiscalData.fiscalCode = text.toUpperCase()
  } else if (text !== "") {
    fiscalData.vatCode = text
  }

  return fiscalData
}

/** A code of the file (practice ID, customer code) without blanks around. */
export const readCode = (value: string | number) => value.toString().trim()

/**
 * An Italian CAP has 5 digits: a number cell drops its leading zeros (00184
 * became 184), they come back.
 */
export const readCap = (value: string | number | null | undefined) => {
  if (value === null || value === undefined) return null
  const text = value.toString().trim()
  return /^\d{1,4}$/.test(text) ? text.padStart(5, "0") : text
}

export const parseDecimal = (importo?: string | number | null) => {
  if (typeof importo === "number") return importo.toFixed(2)
  return invertCommaAndDot(importo)?.toFixed(2) ?? "0"
}

export function mergePraticaState(
  state: string | null | undefined,
  rateTotali: number,
  ratePagate: number
): PraticaState {
  // The case and the blanks of the file don't change the state: "RIFIUTATA "
  // fell to the default and became Liquidata
  switch (state?.trim().replace(/\s+/g, " ").toUpperCase()) {
    case "40 EROGATA":
    case "PERFEZIONATA":
    case "LIQUIDATA":
      return "Liquidata"
    case "RIFIUTATA":
      return "Rifiutata"
    case "CHIUSA":
      return "Chiusa"
    case "ESTINTA ANTICIP.":
      return "Estinta anticipata"
    case "05 RINUNCIATA":
    case "30 RINUNCIATA":
      return "Rinunciata"
    case "45 STORNATA/REVOCATA":
      return "Stornata"
    default:
      return rateTotali === ratePagate ? "Chiusa" : "Liquidata"
  }
}

/**
 * Rates paid since one month after `startDate`, one every 30 days up to the
 * rates of the practice, and the debt left. `start` is that shifted date, or
 * null when nothing was computed: Wave stores it as the liquidation date (OQ2).
 */
export function calculateDebitoResiduo(
  startDate: Date | null | undefined,
  rateTotali: number | null | undefined,
  importoRata: number | null | undefined,
  now: Date
) {
  if (!startDate || !rateTotali || !importoRata)
    return { ratePagate: 0, rateResidue: 0, debitoResiduo: null, start: null }
  const initialDate = addRomeMonth(startDate)
  const diffTime = Math.abs(now.getTime() - initialDate.getTime())
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
  let ratePagate = Math.floor(diffDays / DAYS_PER_RATE)
  let rateResidue = 0
  if (ratePagate > rateTotali) {
    rateResidue = 0
    ratePagate = rateTotali
  } else rateResidue = rateTotali - ratePagate
  return {
    ratePagate,
    rateResidue,
    debitoResiduo: importoRata ? (rateResidue * importoRata).toFixed(2) : null,
    start: initialDate,
  }
}

export const parseFullName = (fullName?: string | null) => {
  if (!fullName) return { name: "", surname: "" }
  const parts = fullName.split(" ")
  if (parts.length > 2) {
    const surname = parts.slice(0, -1).join(" ")
    const name = parts.pop()
    return { name, surname }
  }
  const [surname, name] = parts
  return { name, surname }
}

/**
 * An amount written as text: as Excel shows a number with a format
 * ("2,200.50", "€ 2,200.50") or as it is written in Italy ("2.200,50",
 * "2200,50 €"). The euro and the blanks go. With both a dot and a comma, the
 * last one is the decimal mark. A comma alone is the decimal mark, unless
 * groups of three digits follow it ("1,234" stays 1234, as Excel shows it);
 * several dots are thousands. Today's code read every comma as thousands:
 * "2200,50" became 220050, "2.200,50" 2.20.
 */
function invertCommaAndDot(input?: string | null): number | null {
  if (!input) return null
  const text = input.replace(/€|eur(?:o)?|\s/gi, "")
  const lastComma = text.lastIndexOf(",")
  const lastDot = text.lastIndexOf(".")
  let numberString = text
  if (lastComma >= 0 && lastDot >= 0) {
    numberString =
      lastComma > lastDot
        ? text.replace(/\./g, "").replace(",", ".")
        : text.replace(/,/g, "")
  } else if (lastComma >= 0) {
    numberString = /^[+-]?\d{1,3}(,\d{3})+$/.test(text)
      ? text.replace(/,/g, "")
      : text.replace(",", ".")
  } else if (text.indexOf(".") !== lastDot) {
    numberString = text.replace(/\./g, "")
  }
  return parseFloat(numberString)
}

type StandardizeSedeProps = {
  sede?: string | null
  reverse?: boolean
}

export function standardizeSede(input: StandardizeSedeProps): string | null {
  if (!input.sede) return null
  const sedeStandardized = input.sede.replace(/\s|\./g, "").trim().toLowerCase()
  const sedeArray = sedeStandardized.split("-")
  if (sedeArray.length === 1) return sedeStandardized
  if (input.reverse) {
    return sedeArray.reverse()[0]!
  }
  return sedeArray[0]!
}

type RoleValidatorStatement = "si" | "no"

export function getCustomerRole(row: WaveRow | null): CustomerRole {
  if (!row) return "Intestatario"
  const garante = row.Garante?.toLowerCase() as RoleValidatorStatement
  const coobligato = row[
    "Cliente Coobbligato"
  ]?.toLowerCase() as RoleValidatorStatement
  if (garante === "si") return "Garante"
  if (coobligato === "si") return "Coobbligato"
  return "Intestatario"
}

export const capitalizeFirstLetterEachWord = (str: string | undefined) => {
  if (!str) {
    return str
  }
  return str
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
}

export const emailToLowercase = (email: string | undefined) => {
  if (!email) {
    return email
  }
  return email.toLowerCase()
}
