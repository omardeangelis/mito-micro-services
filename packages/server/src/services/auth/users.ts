import { Effect } from "effect"
import { sql } from "drizzle-orm"
import { users } from "@mito/db/schema/users"
import { query } from "../../effect/db"

/**
 * How the users in the database match this email: with the same letters
 * ("exact"), only in another letter case ("other-case"), or not at all.
 * better-auth looks a user up by the exact email, so with "other-case" it
 * would sign up a second user.
 */
export const matchUserEmail = (email: string) =>
  query((client) =>
    client
      .select({ email: users.email })
      .from(users)
      // Both sides through Postgres's lower, which can differ from JavaScript's
      .where(sql`lower(${users.email}) = lower(${email})`)
  ).pipe(
    Effect.map((rows) =>
      rows.some((row) => row.email === email)
        ? ("exact" as const)
        : rows.length > 0
          ? ("other-case" as const)
          : ("none" as const)
    )
  )
