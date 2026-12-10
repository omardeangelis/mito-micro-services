import { beforeAll, describe, expect, it } from "vitest"
import { asc } from "drizzle-orm"
import { accounts } from "@mito/db/schema/users"
import {
  BEFORE_AUTH_TOKENS_NULL_SCHEMA_TAG,
  migrateUpTo,
  testClient,
  testDb,
} from "@/test/db"

// The tokens of NextAuth's accounts, emptied in PR D (spec auth-better-auth,
// D6, AC31): the rows and their other columns stay until PR E.

beforeAll(async () => {
  await migrateUpTo(BEFORE_AUTH_TOKENS_NULL_SCHEMA_TAG)
  await testClient.exec(`
    INSERT INTO "mito-deutsche_user" ("id", "email") VALUES
      ('ada', 'ada@dbmito.it'),
      ('bruno', 'bruno@dbmito.it'),
      ('carla', 'carla@dbmito.it');
  `)
  await testDb.insert(accounts).values([
    {
      userId: "ada",
      type: "oauth",
      provider: "azure-ad",
      providerAccountId: "sub-of-ada",
      access_token: "access-of-ada",
      refresh_token: "refresh-of-ada",
      id_token: "id-of-ada",
      expires_at: 1_800_000_000,
      token_type: "Bearer",
      scope: "openid profile email offline_access",
    },
    {
      userId: "bruno",
      type: "oauth",
      provider: "azure-ad",
      providerAccountId: "sub-of-bruno",
      refresh_token: "refresh-of-bruno",
    },
    {
      userId: "carla",
      type: "email",
      provider: "email",
      providerAccountId: "carla@dbmito.it",
    },
  ])
  await migrateUpTo()
})

describe("migrazione auth_tokens_null", () => {
  it("azzera access, refresh e id token degli account di NextAuth e lascia il resto (D6, AC31)", async () => {
    const rows = await testDb
      .select()
      .from(accounts)
      .orderBy(asc(accounts.userId))
    expect(rows).toEqual([
      {
        userId: "ada",
        type: "oauth",
        provider: "azure-ad",
        providerAccountId: "sub-of-ada",
        access_token: null,
        refresh_token: null,
        id_token: null,
        expires_at: 1_800_000_000,
        token_type: "Bearer",
        scope: "openid profile email offline_access",
        session_state: null,
      },
      {
        userId: "bruno",
        type: "oauth",
        provider: "azure-ad",
        providerAccountId: "sub-of-bruno",
        access_token: null,
        refresh_token: null,
        id_token: null,
        expires_at: null,
        token_type: null,
        scope: null,
        session_state: null,
      },
      {
        userId: "carla",
        type: "email",
        provider: "email",
        providerAccountId: "carla@dbmito.it",
        access_token: null,
        refresh_token: null,
        id_token: null,
        expires_at: null,
        token_type: null,
        scope: null,
        session_state: null,
      },
    ])
  })
})
