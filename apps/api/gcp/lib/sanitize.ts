import type postgres from "postgres"

// The sanitization of a copy of the production data for staging (S5 of
// brain/chore/migrazione-gcp.md), as versioned SQL: bump SANITIZE_VERSION with
// every change of the rules below. Two parts:
// - always: the credentials go (NextAuth's and better-auth's sessions and
//   verification links emptied, the provider tokens and passwords of both
//   account tables set to NULL);
// - unless the client allows the real data (`pseudonymize: false`): the
//   customers' personal data become pseudonyms, the same value giving the same
//   pseudonym within a copy (a per-copy secret key, never stored, so nobody
//   can rebuild the originals by trying names or phone numbers). The
//   lender's identifiers (the client code, the practice number) get a value
//   of their own shape drawn from the key, through a table of the copy that
//   keeps them unique, different from every original, and the same in the
//   references; birth dates keep their year. Volumes, amounts, states, the
//   other dates and the CRM's own IDs stay as they are. The CRM's staff
//   (users, operators) keep their real names and emails, to log in.
// Every column of the public schema must be classified here: a column the
// rules don't know stops the copy (`unclassifiedColumns`), and a test checks
// the Drizzle schema against them.

export const SANITIZE_VERSION = 3

/** The pseudonym a personal column gets. */
export type Pseudonym =
  | "firstName"
  | "surname"
  | "fullName"
  | "fiscalCode"
  | "vatCode"
  | "email"
  | "phone"
  | "address"
  | "note"
  /** An identifier of the lender: a drawn value of its own shape. */
  | "identifier"
  /** `unique_hash`: md5 of `temp_id` and `id`, recomputed from the new code. */
  | "uniqueHash"
  /** The same year, another day. */
  | "birthDate"

/**
 * keep: copied as it is; credential: always NULL; follows: a reference to an
 * identifier, which gets the same pseudonym; else its pseudonym.
 */
export type ColumnRule =
  "keep" | "credential" | Pseudonym | `follows:${string}.${string}`

export type TableRule = {
  /** Emptied always (credentials), or only with the pseudonymization. */
  empty?: "always" | "pseudonymized"
  /** The primary key, for the tables with personal columns. */
  key?: string
  columns?: Record<string, ColumnRule>
}

const keep = (...columns: string[]) =>
  Object.fromEntries(columns.map((column) => [column, "keep" as const]))

const t = (name: string) => `mito-deutsche_${name}`

export const CUSTOMERS = t("customers")

/** Every table of the public schema, by its name in the database. */
export const TABLES: Record<string, TableRule> = {
  [CUSTOMERS]: {
    key: "id",
    columns: {
      ...keep(
        "id",
        // the seat of the lender the client belongs to, not an address
        "sede",
        // the age stays as it is: the birth date keeps its year
        "age",
        // the town and the province stay for the analyses: only the street
        // and number become a pseudonym
        "cap",
        "comune",
        "provincia",
        "blacklist_status",
        "file_name",
        "reddito",
        "occupazione",
        "ambito_lavorativo",
        "tipo_contratto",
        "created_at",
        "updatedAt",
        "last_import_update",
        "chat_id",
        "operator_id",
        "source"
      ),
      fullname: "fullName",
      name: "firstName",
      surname: "surname",
      fiscal_code: "fiscalCode",
      vat_code: "vatCode",
      email: "email",
      phone_number: "phone",
      address: "address",
      birthday_date: "birthDate",
      // the lender's client code (NDG, CLIENTE of the imports) and the hash
      // the import builds from it and the id (createHashForCustomer)
      temp_id: "identifier",
      unique_hash: "uniqueHash",
    },
  },
  // The notes of the customer card: free text
  [t("messages")]: {
    key: "id",
    columns: {
      ...keep("id", "operator_id", "chat_id", "send_date", "notify_date"),
      content: "note",
    },
  },
  // The reminders' text, written by the operators
  [t("alert")]: {
    key: "id",
    columns: {
      ...keep(
        "id",
        "created_at",
        "updated_at",
        "deadline",
        "task_id",
        "is_resolved",
        "resolved_by",
        "resolved_at",
        "resolution"
      ),
      message: "note",
    },
  },
  // The rows of an import between its confirmation and its end (at most an
  // hour): the file's personal data, gzipped
  [t("import_upload")]: { empty: "pseudonymized" },
  [t("import_upload_part")]: { empty: "pseudonymized" },

  // Credentials
  [t("session")]: { empty: "always" },
  [t("verificationToken")]: { empty: "always" },
  [t("auth_session")]: { empty: "always" },
  [t("auth_verification")]: { empty: "always" },
  [t("account")]: {
    columns: {
      ...keep(
        "userId",
        "type",
        "provider",
        "providerAccountId",
        "expires_at",
        "token_type",
        "scope"
      ),
      access_token: "credential",
      refresh_token: "credential",
      id_token: "credential",
      // Entra ID's session, with the tokens
      session_state: "credential",
    },
  },
  [t("auth_account")]: {
    columns: {
      ...keep(
        "id",
        "account_id",
        "provider_id",
        "user_id",
        "access_token_expires_at",
        "refresh_token_expires_at",
        "scope",
        "created_at",
        "updated_at"
      ),
      access_token: "credential",
      refresh_token: "credential",
      id_token: "credential",
      password: "credential",
    },
  },

  // The staff and everything else: no personal data of the customers
  [t("user")]: {
    columns: keep(
      "id",
      "name",
      "email",
      "emailVerified",
      "role",
      "image",
      "preferences",
      "disabled_at",
      "disabled_by",
      "email_confirmed",
      "created_at",
      "updated_at"
    ),
  },
  [t("operator")]: {
    columns: keep(
      "id",
      "user_id",
      "name",
      "surname",
      "created_at",
      "updated_at"
    ),
  },
  [t("chat")]: { columns: keep("id", "send_date", "is_read") },
  chat_to_operator: { columns: keep("chat_id", "operator_id") },
  customers_to_pratiche: {
    columns: {
      ...keep("customer_id", "customer_role"),
      pratica_id: "follows:mito-deutsche_practices.pratica_id",
    },
  },
  // The practices: amounts, dates and the lender's network (points of sale,
  // dealers, sub-agents), no data of the customers
  [t("practices")]: {
    // the identity: pratica_id, the primary key, changes
    key: "id",
    columns: {
      // the lender's practice number (PRATICA of the imports)
      pratica_id: "identifier",
      ...keep(
        "id",
        "region",
        "des_punto_vendita",
        "des_convenzionato",
        "subagente",
        "importo_finanziato",
        "importo_erogato",
        "rate_totali",
        "importo_rata",
        "rate_pagate",
        "debito_residuo",
        "data_liquidazione",
        "data_estinzione",
        "importo_richiesto",
        "payment_method",
        "tasso_pratica",
        "state",
        "is_wave",
        "file_name",
        "created_at",
        "updated_at",
        "last_import_update",
        "product_id",
        "operator_id",
        "chat_id"
      ),
    },
  },
  [t("products")]: {
    columns: keep(
      "id",
      "product_code",
      "product_label",
      "product_type",
      "created_at",
      "updated_at"
    ),
  },
  [t("task")]: {
    columns: keep(
      "id",
      "created_at",
      "updated_at",
      "state",
      "closed_at",
      "customer_id",
      "operator_id",
      "alert_id",
      "priority",
      "custom_priority",
      "is_active"
    ),
  },
  [t("task_event_log")]: {
    columns: keep(
      "id",
      "created_at",
      "customer_id",
      "task_id",
      "alert_id",
      "actor_operator_id",
      "action",
      "source",
      "from_state",
      "to_state",
      "from_operator_id",
      "to_operator_id",
      "outcome",
      "origin",
      "request_id"
    ),
  },
  // Who, when, which file and the counts; the failure names the row and the
  // rule, never its values (spec import-pratiche, AC31)
  [t("import_run")]: {
    columns: keep(
      "id",
      "started_at",
      "claimed_at",
      "finished_at",
      "started_by",
      "file_name",
      "format",
      "status",
      "failure_reason",
      "rows_total",
      "rows_discarded",
      "customers_created",
      "customers_updated",
      "practices_created",
      "practices_updated",
      "links_created",
      "deadline"
    ),
  },
  [t("import_run_customer")]: {
    columns: keep("run_id", "customer_id", "created"),
  },
  // The result of an assignment: counts and ids
  [t("wave_operation")]: {
    columns: keep(
      "request_id",
      "run_id",
      "kind",
      "actor_operator_id",
      "payload_hash",
      "created_at",
      "result"
    ),
  },
  [t("cron_run")]: {
    columns: keep(
      "id",
      "job",
      "run_day",
      "status",
      "started_at",
      "finished_at",
      "counters"
    ),
  },
  [t("app_milestone")]: { columns: keep("name", "at") },
}

/** The pseudonyms checked against every original value of their column. */
const UNIQUE_PSEUDONYMS: readonly Pseudonym[] = [
  "fiscalCode",
  "vatCode",
  "email",
  "phone",
  "identifier",
]

export type SanitizeOptions = { pseudonymize: boolean }

/** `"table.column"` for every column of the database's public tables. */
export type Columns = ReadonlySet<string>

const id = (name: string) => `"${name.replaceAll('"', '""')}"`
const has = (columns: Columns, table: string, column?: string) =>
  [...columns].some((c) =>
    column === undefined
      ? c.startsWith(`${table}.`)
      : c === `${table}.${column}`
  )

/**
 * Every column the rules name, as `"table.column"`, and `"table.*"` for the
 * tables they only empty: the database `--print-sql` assumes.
 */
export function classifiedColumns(): Columns {
  return new Set(
    Object.entries(TABLES).flatMap(([table, rule]) =>
      rule.columns
        ? Object.keys(rule.columns).map((column) => `${table}.${column}`)
        : [`${table}.*`]
    )
  )
}

/**
 * The columns of the database that the rules don't classify, as
 * `"table.column"`: they may hold personal data, so the copy stops.
 */
export function unclassifiedColumns(columns: Columns) {
  return [...columns]
    .filter((key) => {
      const dot = key.indexOf(".")
      const rule = TABLES[key.slice(0, dot)]
      if (!rule) return true
      // An emptied table keeps nothing, or only the data the client allowed
      if (rule.empty) return false
      return !rule.columns?.[key.slice(dot + 1)]
    })
    .sort()
}

/** The tables the sanitization empties, among those of the database. */
export function emptiedTables(columns: Columns, options: SanitizeOptions) {
  return Object.entries(TABLES)
    .filter(
      ([table, rule]) =>
        has(columns, table) &&
        (rule.empty === "always" ||
          (rule.empty === "pseudonymized" && options.pseudonymize))
    )
    .map(([table]) => table)
}

/** The rules' columns of `kind` that the database has, per table. */
function columnsOf(
  columns: Columns,
  match: (rule: ColumnRule) => boolean,
  options: SanitizeOptions
) {
  const tables = emptiedTables(columns, options)
  return Object.entries(TABLES).flatMap(([table, rule]) => {
    if (tables.includes(table)) return []
    const found = Object.entries(rule.columns ?? {}).filter(
      ([column, kind]) => match(kind) && has(columns, table, column)
    )
    return found.length > 0 ? [{ table, rule, columns: found }] : []
  })
}

const credentialColumns = (columns: Columns, options: SanitizeOptions) =>
  columnsOf(columns, (kind) => kind === "credential", options)

const personalColumns = (columns: Columns, options: SanitizeOptions) =>
  options.pseudonymize
    ? columnsOf(
        columns,
        (kind) =>
          kind !== "keep" &&
          kind !== "credential" &&
          !kind.startsWith("follows:"),
        options
      )
    : []

/** The pseudonyms each row gets in one UPDATE of its table. */
const ROW_PSEUDONYMS = (kind: ColumnRule) =>
  kind !== "identifier" && kind !== "uniqueHash"

/** The salt of an identifier's draws. */
const identifierSalt = (table: string, column: string) =>
  literal(`id:${table}.${column}`)

/** The table of the copy that maps an identifier's values to pseudonyms. */
const mapTable = (table: string, column: string) =>
  `mito_copy.${id(`map_${table}.${column}`)}`

/** The references to `table.column` the database has. */
const followersOf = (columns: Columns, table: string, column: string) =>
  Object.entries(TABLES).flatMap(([other, rule]) =>
    Object.entries(rule.columns ?? {})
      .filter(
        ([col, kind]) =>
          kind === `follows:${table}.${column}` && has(columns, other, col)
      )
      .map(([col]) => ({ table: other, column: col }))
  )

// Lists of the pseudonyms: distinct, so a name is never kept by chance (pick
// takes the next one when it would give back the original)
const FIRST_NAMES = [
  "Alessandro",
  "Alessia",
  "Andrea",
  "Angela",
  "Anna",
  "Antonio",
  "Beatrice",
  "Carla",
  "Chiara",
  "Claudio",
  "Cristina",
  "Daniele",
  "Davide",
  "Elena",
  "Elisa",
  "Emma",
  "Enrico",
  "Federica",
  "Filippo",
  "Francesca",
  "Gabriele",
  "Giacomo",
  "Giada",
  "Giorgio",
  "Giulia",
  "Ilaria",
  "Laura",
  "Lorenzo",
  "Luca",
  "Marco",
  "Maria",
  "Marta",
  "Matteo",
  "Michele",
  "Nicola",
  "Paola",
  "Pietro",
  "Riccardo",
  "Roberta",
  "Sara",
  "Silvia",
  "Simone",
  "Stefano",
  "Valentina",
  "Vittoria",
]
const SURNAMES = [
  "Amato",
  "Barbieri",
  "Bellini",
  "Benedetti",
  "Bernardi",
  "Bianchi",
  "Caruso",
  "Colombo",
  "Conti",
  "Costa",
  "De Luca",
  "Esposito",
  "Fabbri",
  "Ferrara",
  "Ferrari",
  "Fontana",
  "Galli",
  "Gallo",
  "Gentile",
  "Giordano",
  "Greco",
  "Leone",
  "Lombardi",
  "Longo",
  "Mancini",
  "Marchetti",
  "Mariani",
  "Martinelli",
  "Marino",
  "Moretti",
  "Palumbo",
  "Pellegrini",
  "Ricci",
  "Rinaldi",
  "Rizzo",
  "Romano",
  "Russo",
  "Santoro",
  "Serra",
  "Testa",
  "Valentini",
  "Villa",
  "Vitale",
]
const list = (names: string[]) =>
  `ARRAY[${names.map((n) => `'${n.replaceAll("'", "''")}'`).join(", ")}]::text[]`

/**
 * The schema `mito_copy`, with the functions of the pseudonyms. They read the
 * copy's key from the transaction's setting `mito_copy.key`: set it first,
 * with `set_config('mito_copy.key', <key>, true)`. pg_dump of public and
 * drizzle leaves the schema out, and the sanitization drops it at the end.
 */
export const PRELUDE_SQL = `
CREATE SCHEMA mito_copy;

-- The keyed hash every pseudonym comes from: same key, value and salt, same hash
CREATE FUNCTION mito_copy.h(v text, salt text) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT md5(current_setting('mito_copy.key') || '|' || salt || '|' || v)
$$;

-- A number from 0 to 2^28 - 1
CREATE FUNCTION mito_copy.num(v text, salt text) RETURNS int
LANGUAGE sql STABLE AS $$
  SELECT ('x' || substr(mito_copy.h(v, salt), 1, 7))::bit(28)::int
$$;

CREATE FUNCTION mito_copy.digits(v text, salt text, k int) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT substr(translate(mito_copy.h(v, salt) || mito_copy.h(v, salt || '+'), 'abcdef', '012345'), 1, k)
$$;

CREATE FUNCTION mito_copy.letters(v text, salt text, k int) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT substr(translate(mito_copy.h(v, salt), '0123456789abcdef', 'ABCDEFGHIJKLMNOP'), 1, k)
$$;

-- An item of the list, never the value itself
CREATE FUNCTION mito_copy.pick(items text[], v text, salt text) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN lower(items[1 + mito_copy.num(v, salt) % cardinality(items)]) = lower(btrim(v))
      THEN items[1 + (mito_copy.num(v, salt) + 1) % cardinality(items)]
    ELSE items[1 + mito_copy.num(v, salt) % cardinality(items)]
  END
$$;

-- Upper case when the original is
CREATE FUNCTION mito_copy.same_case(original text, fake text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN original = upper(original) THEN upper(fake) ELSE fake END
$$;

CREATE FUNCTION mito_copy.first_name(v text) RETURNS text
LANGUAGE sql STABLE AS $$ SELECT mito_copy.pick(${list(FIRST_NAMES)}, v, 'first') $$;

CREATE FUNCTION mito_copy.surname(v text) RETURNS text
LANGUAGE sql STABLE AS $$ SELECT mito_copy.pick(${list(SURNAMES)}, v, 'last') $$;

-- The pseudonyms of the row's name and surname, or one from the full name
-- itself; never the original
CREATE FUNCTION mito_copy.full_name(v text, first text, last text) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN parts IS NOT NULL AND lower(parts) <> lower(btrim(v)) THEN parts
    WHEN lower(a) <> lower(btrim(v)) THEN a
    ELSE b
  END
  FROM (
    SELECT
      nullif(btrim(concat_ws(' ',
        mito_copy.first_name(nullif(btrim(first), '')),
        mito_copy.surname(nullif(btrim(last), '')))), '') AS parts,
      f[1 + i % cardinality(f)] || ' ' || l[1 + j % cardinality(l)] AS a,
      f[1 + (i + 1) % cardinality(f)] || ' ' || l[1 + j % cardinality(l)] AS b
    FROM (
      SELECT ${list(FIRST_NAMES)} AS f, ${list(SURNAMES)} AS l,
        mito_copy.num(v, 'full.first') AS i, mito_copy.num(v, 'full.last') AS j
    ) s
  ) p
$$;

-- The shape of a codice fiscale (fiscalCodeRegex of @mito/domain), without
-- its check character: almost never a valid one
CREATE FUNCTION mito_copy.fiscal_code(v text) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT mito_copy.letters(v, 'cf', 6) || mito_copy.digits(v, 'cf.y', 2)
    || substr('ABCDEHLMPRST', 1 + mito_copy.num(v, 'cf.m') % 12, 1)
    || mito_copy.digits(v, 'cf.d', 2) || mito_copy.letters(v, 'cf.p', 1)
    || mito_copy.digits(v, 'cf.p', 3) || mito_copy.letters(v, 'cf.k', 1)
$$;

CREATE FUNCTION mito_copy.address(v text) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT 'Via ' || mito_copy.pick(${list(SURNAMES)}, v, 'address') || ' '
    || (1 + mito_copy.num(v, 'address.n') % 200)
$$;

-- A value of the shape of v drawn from the key: each ASCII digit becomes a
-- digit, each ASCII upper or lower case letter a letter of the same case,
-- classified by code point (not by the collation, where 'b' sorts between
-- 'A' and 'Z'); anything else stays. One byte of a keyed hash per character:
-- no arithmetic of the original survives, so known pairs tell nothing of the
-- others, and consecutive numbers don't stay consecutive
CREATE FUNCTION mito_copy.shape(v text, salt text) RETURNS text
LANGUAGE plpgsql STABLE AS $$
DECLARE
  r text := '';
  bytes bytea;
  c int;
  b int;
BEGIN
  FOR i IN 1..length(v) LOOP
    IF (i - 1) % 16 = 0 THEN
      bytes := decode(mito_copy.h(v, salt || '#' || ((i - 1) / 16)), 'hex');
    END IF;
    c := ascii(substr(v, i, 1));
    b := get_byte(bytes, (i - 1) % 16);
    IF c BETWEEN 48 AND 57 THEN r := r || chr(48 + b % 10);
    ELSIF c BETWEEN 65 AND 90 THEN r := r || chr(65 + b % 26);
    ELSIF c BETWEEN 97 AND 122 THEN r := r || chr(97 + b % 26);
    ELSE r := r || substr(v, i, 1);
    END IF;
  END LOOP;
  RETURN r;
END
$$;

-- Fills the table m (old, new) with a pseudonym per value: draws again for
-- the values whose pseudonym another value already has, or is an original
-- value (its own included), until none is left; stops after 50 draws, when
-- a value has no letters or digits or its shape has no room left. The
-- conflicts are joins, on statistics taken each round and with the memory
-- of a hash join (the default 4MB of work_mem makes a plan that takes
-- minutes at 50k values), for this transaction only
CREATE FUNCTION mito_copy.fill_map(m text, salt text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  draw int := 0;
  pending bigint;
BEGIN
  PERFORM set_config('work_mem', '64MB', true);
  LOOP
    EXECUTE format(
      'UPDATE %s SET new = mito_copy.shape(old, %L) WHERE new IS NULL',
      m, salt || ':' || draw);
    EXECUTE format('ANALYZE %s', m);
    -- A pseudonym that is an original value
    EXECUTE format(
      'UPDATE %1$s t SET new = NULL FROM %1$s o WHERE o.old = t.new', m);
    -- A pseudonym another value already has: the first one keeps it
    EXECUTE format(
      'UPDATE %1$s t SET new = NULL FROM %1$s o
        WHERE o.new = t.new AND o.old < t.old',
      m);
    EXECUTE format('SELECT count(*) FROM %s WHERE new IS NULL', m)
      INTO pending;
    EXIT WHEN pending = 0;
    draw := draw + 1;
    IF draw >= 50 THEN
      RAISE EXCEPTION 'Identificativi senza pseudonimo dopo 50 estrazioni (%): senza lettere né cifre, o forma senza valori liberi',
        pending;
    END IF;
  END LOOP;
END
$$;

-- The same year and time of day, another day of that year (never the same),
-- in the database's time zone, where the app reads the date
CREATE FUNCTION mito_copy.birth_date(v timestamptz) RETURNS timestamptz
LANGUAGE sql STABLE AS $$
  SELECT (make_date(y, 1, 1)
      + CASE WHEN d = old THEN (d + 1) % len ELSE d END
      + local::time) AT TIME ZONE current_setting('TimeZone')
  FROM (
    SELECT local, y, old, len, mito_copy.num(v::text, 'birth') % len AS d
    FROM (
      SELECT local, y, extract(doy FROM local)::int - 1 AS old,
        make_date(y + 1, 1, 1) - make_date(y, 1, 1) AS len
      FROM (
        SELECT v AT TIME ZONE current_setting('TimeZone') AS local,
          extract(year FROM v AT TIME ZONE current_setting('TimeZone'))::int AS y
      ) l
    ) m
  ) p
$$;
`

/** The SQL of the pseudonym of `column`, in an UPDATE of its table. */
function pseudonymSql(
  kind: Pseudonym,
  column: string,
  columns: Columns,
  table: string
) {
  const c = id(column)
  const value = (() => {
    switch (kind) {
      // Trimmed, as full_name takes them: the same pseudonym in both
      case "firstName":
        return `mito_copy.same_case(btrim(${c}), mito_copy.first_name(btrim(${c})))`
      case "surname":
        return `mito_copy.same_case(btrim(${c}), mito_copy.surname(btrim(${c})))`
      case "fullName": {
        const part = (col: string) =>
          has(columns, table, col) ? id(col) : "NULL"
        return `mito_copy.same_case(${c}, mito_copy.full_name(${c}, ${part("name")}, ${part("surname")}))`
      }
      case "fiscalCode":
        return `mito_copy.fiscal_code(${c})`
      case "vatCode":
        return `mito_copy.digits(${c}, 'vat', 11)`
      case "email":
        return `'cliente.' || substr(mito_copy.h(${c}, 'email'), 1, 12) || '@example.com'`
      case "phone":
        // No Italian number starts with 000
        return `'000' || mito_copy.digits(${c}, 'phone', 7)`
      case "address":
        return `mito_copy.address(${c})`
      case "note":
        return `'Testo pseudonimizzato ' || substr(mito_copy.h(${c}, 'note'), 1, 8)`
      case "birthDate":
        return `mito_copy.birth_date(${c})`
      case "identifier":
      case "uniqueHash":
        throw new Error(`${kind} is not a pseudonym of the row`)
    }
  })()
  // Empty stays empty: it holds nothing
  return `${c} = CASE WHEN nullif(btrim(${c}::text), '') IS NULL THEN ${c} ELSE ${value} END`
}

/**
 * The hash a check compares: of the trimmed value, in lower case but for the
 * identifiers, where the case is part of the value.
 */
const hashOf = (expression: string, kind?: ColumnRule) => {
  const text = `btrim(${expression}::text)`
  return `CASE WHEN nullif(${text}, '') IS NULL THEN NULL ELSE md5(${kind === "identifier" ? text : `lower(${text})`}) END`
}

const snapshotTable = (table: string) => id(`before_${table}`)

/**
 * Before the sanitization: the hashes of the original personal values, one
 * table per table in `mito_copy`, with the row's key (`mito_pk`), for the
 * checks after it. Only hashes: the values themselves stay where they are.
 */
export function snapshotSql(columns: Columns, options: SanitizeOptions) {
  return personalColumns(columns, options).flatMap(
    ({ table, rule, columns: found }) => [
      `CREATE TABLE mito_copy.${snapshotTable(table)} AS SELECT ${id(rule.key!)} AS mito_pk, ${found
        .map(([column, kind]) =>
          kind === "uniqueHash"
            ? // Only the hashes the import built from the client code
              `CASE WHEN ${id(column)} = ${importHash()} THEN ${id(column)} END AS ${id(column)}`
            : `${hashOf(id(column), kind)} AS ${id(column)}`
        )
        .join(", ")} FROM public.${id(table)}`,
      `CREATE INDEX ON mito_copy.${snapshotTable(table)} (mito_pk)`,
    ]
  )
}

/** `unique_hash` as the import builds it: md5 of `temp_id`-`id`. */
const importHash = (tempId?: string, prefix = "") =>
  `md5(${tempId ?? `${prefix}"temp_id"`} || '-' || ${prefix}"id")`

/**
 * The identifiers: a table of the copy maps every value of the column and of
 * its references to a pseudonym (`fill_map`), then one UPDATE per column puts
 * them in through a join, and the table goes. No pseudonym is an original
 * value, so no unique key sees two equal values meanwhile; the foreign keys
 * wait (`session_replication_role = replica`, which needs a superuser: the
 * container of the copy), and the checks then look for orphans.
 */
function identifierSql(columns: Columns, options: SanitizeOptions) {
  const identifiers = personalColumns(columns, options).flatMap(
    ({ table, columns: found }) =>
      found
        .filter(([, kind]) => kind === "identifier")
        .map(([column]) => ({ table, column, found }))
  )
  if (identifiers.length === 0) return []
  const nonBlank = (column: string) =>
    `nullif(btrim(${column}), '') IS NOT NULL`
  const statements = identifiers.flatMap(({ table, column, found }) => {
    const map = mapTable(table, column)
    const followers = followersOf(columns, table, column)
    const sources = [{ table, column }, ...followers]
      .map(
        (s) =>
          `SELECT ${id(s.column)} FROM public.${id(s.table)} WHERE ${nonBlank(id(s.column))}`
      )
      .join(" UNION ")
    // The import's hash, from the new client code
    const hash = found.find(([, kind]) => kind === "uniqueHash")?.[0]
    const extra =
      hash && column === "temp_id"
        ? `, ${id(hash)} = CASE WHEN t.${id(hash)} = ${importHash(undefined, "t.")} THEN ${importHash("m.new", "t.")} ELSE t.${id(hash)} END`
        : ""
    const update = (target: string, col: string, more = "") =>
      `UPDATE public.${id(target)} t SET ${id(col)} = m.new${more} FROM ${map} m WHERE m.old = t.${id(col)}`
    return [
      `CREATE TABLE ${map} (old text PRIMARY KEY, new text)`,
      `INSERT INTO ${map} (old) ${sources}`,
      `CREATE INDEX ON ${map} (new)`,
      `SELECT mito_copy.fill_map(${literal(map)}, ${identifierSalt(table, column)})`,
      update(table, column, extra),
      ...followers.map((f) => update(f.table, f.column)),
      `DROP TABLE ${map}`,
    ]
  })
  return [
    "SET LOCAL session_replication_role = replica",
    ...statements,
    "SET LOCAL session_replication_role = origin",
  ]
}

/** The statements of the sanitization, in order: run them in one transaction. */
export function sanitizeSql(columns: Columns, options: SanitizeOptions) {
  const empty = emptiedTables(columns, options)
  return [
    // TRUNCATE would refuse the tables other tables reference
    ...empty.map((table) => `DELETE FROM public.${id(table)}`),
    ...credentialColumns(columns, options).map(
      ({ table, columns: found }) =>
        `UPDATE public.${id(table)} SET ${found
          .map(([column]) => `${id(column)} = NULL`)
          .join(", ")} WHERE ${found
          .map(([column]) => `${id(column)} IS NOT NULL`)
          .join(" OR ")}`
    ),
    ...identifierSql(columns, options),
    ...personalColumns(columns, options).flatMap(
      ({ table, columns: found }) => {
        const row = found.filter(([, kind]) => ROW_PSEUDONYMS(kind))
        return row.length > 0
          ? [
              `UPDATE public.${id(table)} SET ${row
                .map(([column, kind]) =>
                  pseudonymSql(kind as Pseudonym, column, columns, table)
                )
                .join(", ")}`,
            ]
          : []
      }
    ),
  ]
}

/**
 * One query whose rows are the checks after the sanitization, `{ label, n }`:
 * each must have n = 0. The emptied tables are empty, the credentials NULL,
 * and, with the pseudonymization, no personal value is the one of its row
 * before, nor (for codici fiscali, VAT codes, emails, phones and the lender's
 * identifiers) any original value of its column, compared by hash with the
 * snapshot.
 */
export function verificationSql(columns: Columns, options: SanitizeOptions) {
  const checks = [
    ...emptiedTables(columns, options).map(
      (table) =>
        `SELECT ${literal(`vuota: ${table}`)} AS label, count(*)::int AS n FROM public.${id(table)}`
    ),
    ...credentialColumns(columns, options).flatMap(
      ({ table, columns: found }) =>
        found.map(
          ([column]) =>
            `SELECT ${literal(`credenziale: ${table}.${column}`)}, count(*)::int FROM public.${id(table)} WHERE ${id(column)} IS NOT NULL`
        )
    ),
    ...personalColumns(columns, options).flatMap(
      ({ table, rule, columns: found }) =>
        found.flatMap(([column, kind]) => {
          const now = hashOf(`t.${id(column)}`, kind)
          const before = `mito_copy.${snapshotTable(table)}`
          const join = `public.${id(table)} t JOIN ${before} b ON b.mito_pk = t.${id(rule.key!)}`
          if (kind === "uniqueHash") {
            return [
              `SELECT ${literal(`dal codice originale: ${table}.${column}`)}, count(*)::int FROM ${join} WHERE t.${id(column)} = b.${id(column)}`,
              `SELECT ${literal(`non ricalcolato: ${table}.${column}`)}, count(*)::int FROM ${join} WHERE b.${id(column)} IS NOT NULL AND t.${id(column)} <> ${importHash(undefined, "t.")}`,
            ]
          }
          const orphans =
            kind === "identifier"
              ? followersOf(columns, table, column).map(
                  (f) =>
                    `SELECT ${literal(`orfani: ${f.table}.${f.column}`)}, count(*)::int FROM public.${id(f.table)} r WHERE r.${id(f.column)} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.${id(table)} p WHERE p.${id(column)} = r.${id(f.column)})`
                )
              : []
          return [
            ...orphans,
            `SELECT ${literal(`uguale a prima: ${table}.${column}`)}, count(*)::int FROM ${join} WHERE ${now} = b.${id(column)}`,
            ...(UNIQUE_PSEUDONYMS.includes(kind as Pseudonym)
              ? [
                  `SELECT ${literal(`valore originale: ${table}.${column}`)}, count(*)::int FROM public.${id(table)} t WHERE ${now} IN (SELECT b.${id(column)} FROM ${before} b WHERE b.${id(column)} IS NOT NULL)`,
                ]
              : []),
          ]
        })
    ),
  ]
  return checks.join("\nUNION ALL\n")
}

const literal = (text: string) => `'${text.replaceAll("'", "''")}'`

/**
 * What differs between the row counts before and after the sanitization, one
 * line each: the emptied tables must have no rows, the others the same.
 */
export function compareCounts(
  before: Record<string, number>,
  after: Record<string, number>,
  emptied: readonly string[]
) {
  const problems: string[] = []
  for (const table of [
    ...new Set([...Object.keys(before), ...Object.keys(after)]),
  ].sort()) {
    const name = table.replace(/^public\./, "")
    const expected = emptied.includes(name) ? 0 : before[table]
    if (after[table] !== expected) {
      problems.push(
        `righe di ${table}: ${after[table] ?? "tabella assente"}, attese ${expected ?? "nessuna tabella"}`
      )
    }
  }
  return problems
}

/** `"table.column"` of every column of the public tables of `sql`'s database. */
export async function databaseColumns(sql: postgres.Sql): Promise<Set<string>> {
  const rows = await sql<{ key: string }[]>`
    SELECT c.table_name || '.' || c.column_name AS key
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'`
  return new Set(rows.map(({ key }) => key))
}

/** The rows of every table of public and drizzle, as `schema.table`. */
export async function tableCounts(sql: postgres.Sql) {
  const tables = await sql<{ schema: string; name: string }[]>`
    SELECT schemaname AS schema, tablename AS name FROM pg_tables
    WHERE schemaname IN ('public', 'drizzle')`
  const counts: Record<string, number> = {}
  for (const { schema, name } of tables) {
    const [row] = await sql.unsafe<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM ${id(schema)}.${id(name)}`
    )
    counts[`${schema}.${name}`] = row!.n
  }
  return counts
}

export type SanitizeResult = {
  /** Empty when the copy is sanitized; otherwise nothing changed. */
  problems: string[]
  counts: Record<string, number>
}

/**
 * Sanitizes the database of `sql` in one transaction, then checks it. When a
 * column isn't classified or a check fails, the transaction is rolled back
 * and the result lists why. `key` is the copy's secret: the same key gives the
 * same pseudonyms.
 */
export async function sanitizeDatabase(
  sql: postgres.Sql,
  options: SanitizeOptions & { key: string }
): Promise<SanitizeResult> {
  const columns = await databaseColumns(sql)
  const before = await tableCounts(sql)
  const unknown = unclassifiedColumns(columns)
  if (unknown.length > 0) {
    return {
      problems: unknown.map(
        (column) =>
          `colonna non classificata in apps/api/gcp/lib/sanitize.ts: ${column}`
      ),
      counts: before,
    }
  }
  class Failed extends Error {
    constructor(readonly problems: string[]) {
      super("sanitization failed")
    }
  }
  try {
    return await sql.begin(async (tx) => {
      await tx`SELECT set_config('mito_copy.key', ${options.key}, true)`
      await tx.unsafe(PRELUDE_SQL)
      for (const statement of [
        ...snapshotSql(columns, options),
        ...sanitizeSql(columns, options),
      ]) {
        await tx.unsafe(statement)
      }
      const checks = await tx.unsafe<{ label: string; n: number }[]>(
        verificationSql(columns, options) ||
          "SELECT NULL AS label, 0 AS n WHERE false"
      )
      // The transaction's connection, as tableCounts reads it
      const after = await tableCounts(tx as unknown as postgres.Sql)
      const problems = [
        ...checks
          .filter(({ n }) => n > 0)
          .map(({ label, n }) => `${label}: ${n} righe`),
        ...compareCounts(before, after, emptiedTables(columns, options)),
      ]
      if (problems.length > 0) throw new Failed(problems)
      await tx.unsafe("DROP SCHEMA mito_copy CASCADE")
      return { problems: [], counts: after }
    })
  } catch (error) {
    if (error instanceof Failed)
      return { problems: error.problems, counts: before }
    throw error
  }
}

/**
 * The calls without an operator (MINOR v8 of the esiti-richiami-stati
 * REPORT, phase P of brain/chore/migrazione-gcp.md): zero closes the finding.
 */
export const CALLS_WITHOUT_OPERATOR_SQL = `SELECT count(*)::int AS n FROM "mito-deutsche_task_event_log" l
LEFT JOIN "mito-deutsche_operator" o ON o.id = l.actor_operator_id
WHERE l.action IN ('state_change', 'call') AND o.id IS NULL`
