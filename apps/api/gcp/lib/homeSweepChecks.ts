import {
  type CallTrend,
  type LatestWaves,
  type MyCall,
  type MyCallback,
  type MyDay,
  type TeamDay,
  type TeamDetail,
} from "@mito/contract/home"
import { type WaveView } from "@mito/contract/import"
import { romeAt, romeDay } from "@mito/domain/contact/time"
import {
  answerRateOrNull,
  appointmentRateOrNull,
} from "@mito/domain/export/calls"
import { addDays } from "@mito/domain/wave/days"

// The pure parts of the crash sweep of the homes (home-sweep.ts): its
// arguments, the instants it reads at, the checks of what each read gives
// and the report. They read no database and no clock

/** The days read by default, today included */
export const DEFAULT_DAYS = 14
/** The `statement_timeout` of each read by default, in ms */
export const DEFAULT_TIMEOUT_MS = 30_000
/** The slowest reads listed by default */
export const DEFAULT_SLOWEST = 15
/** The Rome hour each past day is read at: after the working day, with all its calls */
const PAST_DAY_HOUR = 19

export type SweepArgs = {
  dsn: string
  days: number
  timeoutMs: number
  slowest: number
}

const positiveInteger = (text: string | undefined) => {
  if (text === undefined || !/^\d+$/.test(text)) return null
  const value = Number(text)
  return value > 0 ? value : null
}

/**
 * `[dsn] [--days N] [--timeout-ms N] [--slowest N]`; `defaultDsn` without a
 * DSN. A string is the reason the arguments don't parse
 */
export function sweepArgs(
  argv: readonly string[],
  defaultDsn: string
): SweepArgs | string {
  const args: SweepArgs = {
    dsn: defaultDsn,
    days: DEFAULT_DAYS,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    slowest: DEFAULT_SLOWEST,
  }
  const flags = {
    "--days": "days",
    "--timeout-ms": "timeoutMs",
    "--slowest": "slowest",
  } as const
  let dsnSeen = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    if (arg in flags) {
      const value = positiveInteger(argv[i + 1])
      if (value === null) return `${arg} vuole un intero positivo`
      args[flags[arg as keyof typeof flags]] = value
      i += 1
    } else if (arg.startsWith("--")) {
      return `opzione sconosciuta: ${arg}`
    } else if (dsnSeen) {
      return `un solo DSN: ${arg} è di troppo`
    } else {
      args.dsn = arg
      dsnSeen = true
    }
  }
  return args
}

export type SweepInstant = {
  /** The Rome day, `YYYY-MM-DD` */
  day: string
  at: Date
}

/**
 * The instants of the last `days` Rome days, the oldest first: each past day
 * at 19:00 in Rome, after its calls, and today at `now`. On the days of the
 * change of time 19:00 is still 19:00 in Rome
 */
export function sweepInstants(now: Date, days: number): SweepInstant[] {
  const today = romeDay(now)
  const instants: SweepInstant[] = []
  for (let back = days - 1; back > 0; back--) {
    const day = addDays(today, -back)
    instants.push({ day, at: romeAt(day, PAST_DAY_HOUR) })
  }
  instants.push({ day: today, at: now })
  return instants
}

/** The keys whose strings are Rome days */
const DAY_KEYS = new Set([
  "today",
  "day",
  "dueDay",
  "callbackDay",
  "deadline",
  "from",
  "to",
])
const DAY = /^(\d{4})-\d{2}-\d{2}$/
/** The years a date of the CRM can plausibly have */
const FIRST_YEAR = 2000
const LAST_YEAR = 2100

const yearOutOfRange = (year: number) => year < FIRST_YEAR || year > LAST_YEAR

/**
 * What no value of a home may be, anywhere in `value`: a number NaN, infinite
 * or negative (counts, days, ids), an invalid date, a date or a day outside
 * 2000–2100, a day that isn't `YYYY-MM-DD`. Each with its path
 */
export function valueIssues(value: unknown, path = "", key = ""): string[] {
  const at = path === "" ? "il valore" : path
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return [`${at} è ${value}`]
    return value < 0 ? [`${at} è negativo (${value})`] : []
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return [`${at} è una data non valida`]
    return yearOutOfRange(value.getUTCFullYear())
      ? [
          `${at} è fuori dagli anni ${FIRST_YEAR}–${LAST_YEAR} (${value.toISOString()})`,
        ]
      : []
  }
  if (typeof value === "string") {
    if (!DAY_KEYS.has(key)) return []
    const match = DAY.exec(value)
    if (match === null) return [`${at} non è un giorno YYYY-MM-DD («${value}»)`]
    return yearOutOfRange(Number(match[1]))
      ? [`${at} è fuori dagli anni ${FIRST_YEAR}–${LAST_YEAR} (${value})`]
      : []
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      valueIssues(item, `${path}[${index}]`, key)
    )
  }
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([name, item]) =>
      valueIssues(item, path === "" ? name : `${path}.${name}`, name)
    )
  }
  return []
}

type Counts = { calls: number; answered: number; appointments: number }

/** Answers within calls, appointments within answers, and the two rates as fractions */
function countIssues(counts: Counts, at: string): string[] {
  const issues: string[] = []
  if (counts.answered > counts.calls)
    issues.push(
      `${at}: risposte (${counts.answered}) più delle chiamate (${counts.calls})`
    )
  if (counts.appointments > counts.answered)
    issues.push(
      `${at}: appuntamenti (${counts.appointments}) più delle risposte (${counts.answered})`
    )
  const totals = { ...counts, noAnswer: counts.calls - counts.answered }
  for (const [name, rate] of [
    ["tasso di risposta", answerRateOrNull(totals)],
    ["tasso di appuntamento", appointmentRateOrNull(totals)],
  ] as const) {
    if (rate !== null && !(rate >= 0 && rate <= 1))
      issues.push(`${at}: ${name} ${rate}, fuori da 0–100%`)
  }
  return issues
}

/** «Il mio oggi» and the calls of «Fatti oggi» of the same person at the same instant */
export function myDayIssues(day: MyDay, calls: readonly MyCall[]): string[] {
  const issues = countIssues(day, "Il mio oggi")
  if (day.calls !== calls.length)
    issues.push(
      `Il mio oggi conta ${day.calls} chiamate, Fatti oggi ne elenca ${calls.length}`
    )
  return issues
}

/** «Richiami da fare»: due today or earlier, so never late by less than 0 days */
export function myCallbacksIssues(
  rows: readonly MyCallback[],
  today: string
): string[] {
  return rows.flatMap((row, index) => {
    const at = `richiamo ${index} (alert ${row.alertId})`
    const issues: string[] = []
    // A day that isn't `YYYY-MM-DD` is already a finding of `valueIssues`
    if (DAY.test(row.dueDay) && row.dueDay > today)
      issues.push(`${at}: scade il ${row.dueDay}, dopo oggi (${today})`)
    if (row.daysLate < 0) issues.push(`${at}: daysLate ${row.daysLate}`)
    return issues
  })
}

/** From this many working days without calls a person is inactive (team.ts) */
const INACTIVE_AFTER = 7
/** The overdue rows of a person, at most (teamDetail.ts) */
const OVERDUE_ROWS = 6

/**
 * «Chiamate oggi» and «Dettaglio giornaliero» at the same instant: each person
 * consistent with themselves, and the team the sum of its people (AC7)
 */
export function teamIssues(day: TeamDay, detail: TeamDetail): string[] {
  const issues = countIssues(day, "Chiamate oggi")
  if (day.called > day.members)
    issues.push(
      `Chiamate oggi: ${day.called} hanno chiamato su ${day.members} persone`
    )
  const sum = (read: (member: TeamDetail["members"][number]) => number) =>
    detail.members.reduce((total, member) => total + read(member), 0)
  for (const field of ["calls", "answered", "appointments"] as const) {
    const total = sum((member) => member[field])
    if (total !== day[field])
      issues.push(
        `Chiamate oggi dice ${field} ${day[field]}, Dettaglio giornaliero somma ${total}`
      )
  }
  if (day.members !== detail.members.length)
    issues.push(
      `Chiamate oggi conta ${day.members} persone, Dettaglio giornaliero ${detail.members.length}`
    )
  for (const member of detail.members) {
    const at = `persona ${member.operatorId}`
    issues.push(...countIssues(member, at))
    if (member.todayCalls.length !== member.calls)
      issues.push(
        `${at}: ${member.calls} chiamate, ${member.todayCalls.length} righe in «Chiamate di oggi»`
      )
    if (member.neverCalled > member.toCall)
      issues.push(
        `${at}: ${member.neverCalled} mai chiamati su ${member.toCall} da chiamare`
      )
    const { total, oldestDays, rows } = member.overdue
    if (rows.length !== Math.min(total, OVERDUE_ROWS))
      issues.push(`${at}: ${rows.length} righe di arretrati su ${total}`)
    if ((total === 0) !== (oldestDays === null))
      issues.push(`${at}: ${total} arretrati, il più vecchio da ${oldestDays}`)
    if (rows.some((row) => row.daysLate < 1))
      issues.push(`${at}: un arretrato in ritardo di meno di un giorno`)
    if (member.inactiveDays !== null && member.inactiveDays < INACTIVE_AFTER)
      issues.push(`${at}: inattivo da ${member.inactiveDays} giorni`)
    if (member.lastCallAt !== null && member.lastCallAt > detail.now)
      issues.push(`${at}: ultima chiamata dopo l'istante della lettura`)
  }
  return issues
}

/** The admin's view of a person and the person's own view, at the same instant */
export function personIssues(
  member: TeamDetail["members"][number],
  day: MyDay
): string[] {
  return (["calls", "answered", "appointments"] as const).flatMap((field) =>
    member[field] === day[field]
      ? []
      : [
          `persona ${member.operatorId}: ${field} ${member[field]} nel Dettaglio giornaliero, ${day[field]} nel suo Il mio oggi`,
        ]
  )
}

type Parts = {
  customers: number
  parts: Record<
    "unassigned" | "neverCalled" | "calledNoOutcome" | "worked" | "noContact",
    number
  >
}

/** Each customer of a Wave in exactly one part */
function partsIssues({ customers, parts }: Parts, at: string): string[] {
  const total =
    parts.unassigned +
    parts.neverCalled +
    parts.calledNoOutcome +
    parts.worked +
    parts.noContact
  return total === customers
    ? []
    : [`${at}: le parti sommano ${total}, i clienti sono ${customers}`]
}

/** «Ultimi import»: the parts of each Wave, its people, and the summary */
export function latestWavesIssues(waves: LatestWaves): string[] {
  const issues = waves.rows.flatMap((row) => [
    ...partsIssues(row, `Wave ${row.runId}`),
    ...row.people.flatMap((person) =>
      person.neverCalled > person.toCall
        ? [
            `Wave ${row.runId}, persona ${person.operatorId}: ${person.neverCalled} mai chiamati su ${person.toCall} da chiamare`,
          ]
        : []
    ),
  ])
  const unassigned = waves.rows.reduce((n, row) => n + row.parts.unassigned, 0)
  if (waves.unassignedDistinct > unassigned)
    issues.push(
      `Ultimi import: ${waves.unassignedDistinct} clienti distinti senza operatore, ${unassigned} nelle righe`
    )
  return issues
}

/** «Andamento delle chiamate»: each hour or day consistent, inside its window */
export function callTrendIssues(trend: CallTrend): string[] {
  const rows = trend.hours ?? trend.days
  return rows.flatMap((row, index) => {
    const at = "day" in row ? `giorno ${row.day}` : `ora ${index}`
    const issues = countIssues(row, at)
    if (row.answered + row.noAnswer !== row.calls)
      issues.push(
        `${at}: risposte ${row.answered} + senza risposta ${row.noAnswer} ≠ chiamate ${row.calls}`
      )
    if (
      "day" in row &&
      (row.day < trend.window.from || row.day > trend.window.to)
    )
      issues.push(
        `${at}: fuori dalla finestra ${trend.window.from}–${trend.window.to}`
      )
    return issues
  })
}

/** The page of a Wave, where the home's links lead */
export function waveIssues(wave: WaveView, runId: number): string[] {
  return partsIssues(wave, `Wave ${runId}`)
}

/** A read the sweep made: which one, on what, how long and how big */
export type Timing = {
  read: string
  input: string
  ms: number
  bytes: number
}

/** An error or an impossible value of a read */
export type Finding = {
  read: string
  input: string
  message: string
}

export type SweepReport = {
  target: string
  instants: readonly SweepInstant[]
  people: number
  waves: number
  data: ReadonlyArray<{ label: string; count: number }>
  timings: readonly Timing[]
  errors: readonly Finding[]
  issues: readonly Finding[]
  slowest: number
}

/** The `n` slowest reads, the slowest first */
export const slowestReads = (timings: readonly Timing[], n: number) =>
  [...timings].sort((a, b) => b.ms - a.ms).slice(0, n)

const percentile = (sorted: readonly number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]!

/** Per read: how many, the median, the 95th percentile, the slowest, the biggest answer */
export function readSummary(timings: readonly Timing[]) {
  const byRead = new Map<string, Timing[]>()
  for (const timing of timings) {
    byRead.set(timing.read, [...(byRead.get(timing.read) ?? []), timing])
  }
  return [...byRead.entries()]
    .map(([read, rows]) => {
      const ms = rows.map((row) => row.ms).sort((a, b) => a - b)
      return {
        read,
        count: rows.length,
        median: percentile(ms, 0.5),
        p95: percentile(ms, 0.95),
        max: ms.at(-1)!,
        maxBytes: Math.max(...rows.map((row) => row.bytes)),
      }
    })
    .sort((a, b) => b.max - a.max)
}

/**
 * The same finding on many inputs once, with how many times and the first
 * input: a bad row of the data shows up on every day it is read
 */
export function groupFindings(findings: readonly Finding[]) {
  const groups = new Map<string, Finding & { times: number }>()
  for (const finding of findings) {
    const key = `${finding.read}\u0000${finding.message}`
    const group = groups.get(key)
    if (group) group.times += 1
    else groups.set(key, { ...finding, times: 1 })
  }
  return [...groups.values()]
}

const kb = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} kB`

const ms = (value: number) => `${Math.round(value)} ms`

/** Whether the sweep found something that breaks a home or shows a wrong number */
export const sweepFailed = (report: SweepReport) =>
  report.errors.length > 0 || report.issues.length > 0

/** The report printed at the end of the sweep, in Italian as the runbook */
export function formatReport(report: SweepReport): string {
  const first = report.instants[0]
  const last = report.instants.at(-1)
  const lines = [
    `Sweep delle home su ${report.target}`,
    `${report.instants.length} giorni (${first?.day ?? "-"} → ${last?.day ?? "-"}), ${report.people} persone del team, ${report.waves} Wave completate, ${report.timings.length} letture, tutte in transazioni di sola lettura`,
    "",
  ]
  const section = (
    title: string,
    findings: readonly Finding[],
    empty: string
  ) => {
    const groups = groupFindings(findings)
    lines.push(`${title} (${findings.length}):`)
    if (groups.length === 0) lines.push(`  ${empty}`)
    for (const group of groups) {
      const times =
        group.times > 1
          ? ` (×${group.times}, la prima su ${group.input})`
          : ` (${group.input})`
      lines.push(`  - ${group.read}${times}: ${group.message}`)
    }
    lines.push("")
  }
  section(
    "ERRORI: la lettura fallisce, la home mostra un errore",
    report.errors,
    "nessuno"
  )
  section(
    "VALORI IMPOSSIBILI: NaN, negativi, date assurde, numeri che non tornano",
    report.issues,
    "nessuno"
  )

  lines.push(
    "Dati da guardare (non sono errori, spiegano cosa vedrà il cliente):"
  )
  const noted = report.data.filter(({ count }) => count > 0)
  if (noted.length === 0) lines.push("  niente")
  for (const { label, count } of noted) lines.push(`  - ${count} ${label}`)
  lines.push("")

  lines.push(`Le ${report.slowest} letture più lente:`)
  for (const timing of slowestReads(report.timings, report.slowest)) {
    lines.push(
      `  ${ms(timing.ms).padStart(9)}  ${kb(timing.bytes).padStart(9)}  ${timing.read}  ${timing.input}`
    )
  }
  lines.push("")
  lines.push("Per lettura: quante · mediana · p95 · max · risposta più grande")
  for (const row of readSummary(report.timings)) {
    lines.push(
      `  ${row.read.padEnd(22)} ${String(row.count).padStart(5)} · ${ms(row.median)} · ${ms(row.p95)} · ${ms(row.max)} · ${kb(row.maxBytes)}`
    )
  }
  lines.push("")
  lines.push(
    sweepFailed(report)
      ? `ESITO: PROBLEMI, ${report.errors.length} errori e ${report.issues.length} valori impossibili`
      : "ESITO: OK, nessun errore e nessun valore impossibile"
  )
  return lines.join("\n")
}
