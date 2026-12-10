-- The Azure tokens NextAuth saved in its accounts (spec auth-better-auth, PLAN
-- D6, AC31): nobody reads them, and the copy of the accounts into
-- auth_account (20261026174632_auth_data, 20261027082309_auth_data_c2) no
-- longer needs the id_token. The rows stay until PR E drops the table.

UPDATE "mito-deutsche_account"
SET "access_token" = NULL, "refresh_token" = NULL, "id_token" = NULL
WHERE "access_token" IS NOT NULL
  OR "refresh_token" IS NOT NULL
  OR "id_token" IS NOT NULL;
