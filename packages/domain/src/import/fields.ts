import { type customers } from "@mito/db/schema/customers"
import { type practices } from "@mito/db/schema/pratiche"

// What the import writes on a customer or a practice that exists (AC35,
// AC36): the fields of the conversion. Never the customer code, the operator,
// the chat, the blacklist, the creation date; nor a practice's total rates.
// The import writes them, the staging check (`pnpm import:check`) reads them

export const customerFields = [
  "fullName",
  "name",
  "surname",
  "sede",
  "fiscalCode",
  "vatCode",
  "email",
  "birthdayDate",
  "age",
  "phoneNumber",
  "address",
  "cap",
  "comune",
  "provincia",
  "fileName",
  "reddito",
  "occupazione",
  "ambitoLavorativo",
  "tipoContratto",
  "source",
] as const satisfies readonly (keyof typeof customers.$inferInsert)[]

export const practiceFields = [
  "region",
  "desPuntoVendita",
  "desConvenzionato",
  "subagente",
  "importoFinanziato",
  "importoErogato",
  "importoRata",
  "ratePagate",
  "debitoResiduo",
  "dataLiquidazione",
  "dataEstinzione",
  "importoRichiesto",
  "paymentMethod",
  "tassoPratica",
  "state",
  "isWave",
  "fileName",
  "productId",
] as const satisfies readonly (keyof typeof practices.$inferInsert)[]

export type CustomerField = (typeof customerFields)[number]
export type PracticeField = (typeof practiceFields)[number]
