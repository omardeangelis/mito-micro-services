import type { Column } from "drizzle-orm"
import { sql } from "drizzle-orm"

export function castAsNumber(col: Column) {
  return sql<number>`cast(${col} as numeric)`
}

/**
 * The Rome calendar day of a timestamp column, as `YYYY-MM-DD`: the day the
 * instant falls on in Europe/Rome, whatever the time zone of the session.
 */
export function romeDayOf(column: Column) {
  return sql<string>`to_char(${column} AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD')`
}

/**
 * A timestamp column as a `Date`, whatever its year. Drizzle parses the text
 * Postgres gives with `new Date`, which doesn't read a year before 1000
 * («0024-11-05 09:00:00+00») nor an offset with seconds, the local mean time
 * Postgres writes for an instant before 1893 in Rome («+00:49:56»): those
 * become an Invalid Date, and every later use of it throws. The epoch
 * milliseconds always make the instant. For a date a person typed, like the
 * deadline of an alert, where a mistyped year is in the data
 */
export function instantOf(column: Column) {
  return sql<Date>`(extract(epoch from ${column}) * 1000)::float8`.mapWith(
    (millis: number | string) => new Date(Number(millis))
  )
}

/**
 * The Rome hour of a timestamp column, as `YYYY-MM-DD HH` (24h): the hour the
 * instant falls in, in Europe/Rome, whatever the time zone of the session.
 */
export function romeHourOf(column: Column) {
  return sql<string>`to_char(${column} AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD HH24')`
}

/**
 * Pattern di `ilike` che cerca `q` come testo: `%`, `_` e `\` scritti
 * dall'utente non fanno da caratteri jolly (`\` è l'escape di default di LIKE)
 */
export function containsPattern(q: string) {
  return `%${q.replace(/[\\%_]/g, "\\$&")}%`
}
