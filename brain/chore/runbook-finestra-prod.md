---
domain: platform
type: chore
status: draft
links:
  - "[[chore/migrazione-gcp]]"
  - "[[chore/roadmap-nuovo-stack]]"
  - "[[chore/staging-vercel]]"
  - "[[specs/crm/auth-better-auth/PLAN]]"
  - "[[specs/crm/esiti-richiami-stati/SPEC]]"
  - "[[specs/crm/esiti-richiami-stati/PLAN]]"
created: 2026-12-10
updated: 2026-12-10
---

# Runbook della finestra di prod

La finestra unica del rilascio in prod (R10 di [[chore/roadmap-nuovo-stack]], fase P di [[chore/migrazione-gcp]]). In una sera la prod passa tutta al nuovo stack:
- i dati da Supabase a Cloud SQL;
- il backend `mito-api` su Cloud Run, con GCS e better-auth;
- i cron da GitHub Actions a Cloud Scheduler;
- l'app React (`apps/web`) sul dominio `crm.dbmito.it`.

**Stato: bozza, non ancora provata.** Va provata su staging con i tempi (sezione "Prova su staging") prima del go/no-go di S6. Molti comandi usano script di prod che non esistono ancora: sono nella sezione "Cosa manca prima della prova".

Ogni passo ha: i comandi, chi li esegue, cosa ci si aspetta, il tempo (`__ min`, da riempire nella prova) e quando fermarsi. "Fermarsi" vuol dire: niente passo successivo, si decide nel canale della finestra se correggere o fare il rollback prima del go.

## Convenzioni

- **Chi:** Leonardo (L) fa tutto quello che tocca GCP, Supabase di prod e Azure (regola di [[chore/migrazione-gcp]]: ogni lettura o dump della prod lo fa o lo autorizza Leonardo). Omar (O) fa GitHub (variabili e workflow del repo), l'avviso a Rosario e la conversione degli stati. Vercel: chi ha accesso al team `spatalos-projects` (`<DA DEFINIRE: L o O>`).
- **Merge:** Leonardo e Omar uniscono le PR tramite Claude, con il controllo delle migrazioni di `AGENTS.md`.
- Ogni comando gira dalla radice del repo, su un checkout pulito di `SHA` (sotto), con `gcloud` autenticato come Leonardo e `gh` autenticato su `omardeangelis/mito-micro-services`.
- Le variabili della shell della finestra:

  ```sh
  P=mito-crm
  R=europe-west3
  SVC=mito-crm-prod                 # il servizio Cloud Run di prod (decisione del 2026-10-18)
  ISTANZA=<DA DEFINIRE: istanza Cloud SQL di prod, sul modello di mito-crm-staging>
  CONN=$P:$R:$ISTANZA
  URL=<DA DEFINIRE: URL del servizio di prod, sul modello di https://mito-crm-staging-869830994359.europe-west3.run.app>
  DOMINIO=https://crm.dbmito.it
  SHA=<SHA_RILASCIO: il commit di dev fissato a T-1>
  REPO=omardeangelis/mito-micro-services
  ```

- I tempi si scrivono nella tabella della sezione "Prova su staging" e, la sera della finestra, nella colonna "prod".

## Valori da definire

| Valore | Dove serve | Note |
|---|---|---|
| `<DA DEFINIRE: data e ora della finestra>` | avviso agli utenti, T-7, T-1 | Una sera. Il go deve arrivare prima dell'ora limite qui sotto |
| `<DA DEFINIRE: ora limite del go>` | passo F11 | Al più tardi 22:45 UTC: il primo cron (`priority`) parte alle 23:17 UTC |
| `<DA DEFINIRE: istanza Cloud SQL di prod>` | quasi tutti i passi | Il nome, il tipo (da scegliere con le misure dello staging), HA regionale, PITR, protezione dalla cancellazione |
| `<DA DEFINIRE: URL del servizio di prod>` | rewrite, OIDC dei cron e dell'import | Si conosce dopo la creazione del servizio |
| `<DA DEFINIRE: bucket GCS di prod>` | deploy del backend | Sul modello di `mito-crm-staging-storage` |
| `<DA DEFINIRE: bucket d'archivio del dump finale>` | passo F4 | Il piano vuole il dump finale archiviato |
| `<DA DEFINIRE: progetti Vercel di prod>` | passi F6, R1, C1 | Vedi "Il frontend su Vercel", qui sotto |
| `<DA DEFINIRE: ref del progetto Supabase di prod>` e `<DA DEFINIRE: host del pooler di prod>` | passi F3, F4 | Da `.env.prod.local`, solo sul Mac di Leonardo |
| `<DA DEFINIRE: AUTH_ALLOWED_EMAILS di prod>` | deploy del backend | Oggi in prod non c'è filtro: probabilmente vuota |
| `<DA DEFINIRE: SendGrid in prod>` | secret del backend | In prod il login è solo Azure ([[chore/staging-vercel]]): forse i secret `SENDGRID_*` non servono |
| `<DA DEFINIRE: TimeZone del database di prod>` | passo F4 | Lo script di copia mette `Europe/Rome`, come su sviluppo: va confermato sulla prod (la verifica confronta le impostazioni) |
| `<DA DEFINIRE: canale della finestra>` | tutti i passi | Dove si annunciano inizio e fine dei passi |

### Il frontend su Vercel

[[chore/migrazione-gcp]] parla di due progetti Vercel di prod, uno per l'app React e uno per l'app Next. Lo staging invece ne ha uno solo, in cui l'app React ha preso il posto di Next (2026-10-28). Questo runbook è scritto per la soluzione con **un solo progetto**, `mito-micro-services`, che ha già il dominio `crm.dbmito.it`:
- il dominio non si sposta mai, quindi niente attesa per i certificati;
- il rollback è una promozione di una deployment già esistente (Instant Rollback);
- le variabili di un progetto Vercel valgono solo per le deployment create dopo: la deployment di Next di oggi resta su Supabase anche se si cambiano le variabili.

Se si sceglie la soluzione con due progetti, cambiano i passi F6, R1 e C1: il dominio si sposta da un progetto all'altro. `<DA DEFINIRE: un progetto o due>`.

## Cosa manca prima della prova

Gli script di `apps/api/gcp/` sono tutti per lo staging, con nomi e risorse scritti dentro. Per la prod servono questi file. Ognuno è una PR piccola su `dev`, sul modello del file di staging indicato.

| # | File da creare | Sul modello di | Cosa fa |
|---|---|---|---|
| M1 | `apps/api/gcp/setup-prod.sh` | `setup-staging.sh` | Le risorse di prod: service account `mito-crm-prod`, servizio Cloud Run (immagine di esempio), secret `PROD_*`, scheduler `mito-crm-scheduler-prod` con i 5 job in pausa più `convert-contact-states` in pausa, istanza Cloud SQL di prod (HA regionale, `--availability-type=REGIONAL`, tipo da scegliere) |
| M2 | `apps/api/gcp/create-prod-db-user.mjs` | `create-staging-db-user.mjs` | L'utente `mito_app` dell'istanza di prod, password solo nel secret `PROD_CLOUDSQL_MITO_APP_PASSWORD` |
| M3 | `apps/api/gcp/prod-db-access.sh` | `staging-db-access.sh` | `cloudsql.client` a `mito-crm-prod` con la condizione sull'istanza, lettura del secret della password |
| M4 | `apps/api/gcp/login-prod.sh` | `login-staging.sh` | I secret `PROD_AZURE_AD_*`, `PROD_BETTER_AUTH_SECRET` (nuovo, almeno 32 caratteri) e, se servono, `PROD_SENDGRID_*` |
| M5 | `apps/api/gcp/storage-prod.sh` | `storage-staging.sh` | Il bucket GCS di prod, con CORS su `https://crm.dbmito.it` (senza `localhost`) |
| M6 | `apps/api/gcp/setup-import-queue.sh` con l'ambiente come argomento, o `setup-import-queue-prod.sh` | `setup-import-queue.sh` | La coda `mito-crm-prod-import` e il service account `mito-crm-import-tasks-prod` |
| M7 | `apps/api/gcp/slack-webhook-prod.sh` | `slack-webhook-staging.sh` | Il secret `PROD_CRON_SLACK_WEBHOOK_URL` per `#mito-cron-prod` |
| M8 | `apps/api/gcp/setup-ci-deploy-prod.sh` | `setup-ci-deploy.sh` | Un provider WIF per `refs/heads/main` e l'environment GitHub `production`, un deployer di prod, il repository di immagini `mito-crm-prod`, il job `mito-crm-prod-migrate` |
| M9 | `apps/api/gcp/setup-deploy-backup-prod.sh` | `setup-deploy-backup.sh` | Il backup on-demand prima delle migrazioni, sull'istanza di prod |
| M10 | `apps/api/gcp/deploy-prod.sh` | `deploy-staging.sh` | Il deploy per digest sul servizio di prod. Cambia rispetto allo staging: niente `AUTH_TEST_LOGIN`, niente `NEXT_PUBLIC_APP_ENV=staging`; `VERCEL_ENV=production`, `NEXT_PUBLIC_SENTRY_DSN`, `CRON_REPORT_ENV=prod`, `NEXTAUTH_URL` e `BETTER_AUTH_URL` = `https://crm.dbmito.it`, `BETTER_AUTH_ALLOWED_HOSTS=crm.dbmito.it`, `--min-instances=1`. Vedi la nota sulle variabili richieste, sotto |
| M11 | `apps/api/gcp/build.sh` con il repository come argomento | `build.sh` | Oggi carica solo nel repository dello staging. Serve per l'immagine di prova di T-7 e di T-1 |
| M12 | `.github/workflows/deploy-production.yaml`, riscritto | `deploy-staging.yaml` | Oggi pubblica solo l'app Next con le variabili di Supabase. Deve fare: CI; piano delle migrazioni contro il commit della revisione di prod; approvazione (environment `production-db`); `deploy-prod.sh`; la deployment di Next verso il backend senza dominio (`vercel deploy --prebuilt --prod --skip-domain`); l'app React sul dominio (`pnpm web:build` con `VERCEL_ENV=production` e `VITE_SENTRY_DSN`, senza `VITE_APP_ENV` e `VITE_AUTH_TEST_LOGIN`; `pnpm exec tsx apps/web/vercelOutput.ts "$URL"`; `vercel deploy --prebuilt --prod`); messaggio su Slack. Deve essere in `dev` prima della finestra: il merge `dev` → `main` lo avvia |
| M13 | `apps/api/gcp/copy-supabase-to-prod.mjs` | `copy-dev-to-staging.mjs` | Dump di Supabase di prod (host diretto, relay IPv6, `pg_dump` 15) → restore nel database `mito` dell'istanza di prod → `ANALYZE` → verifica. Legge la prod solo da `.env.prod.local`. **Non cancella il dump**: lo carica nel bucket d'archivio (cifrato, leggibile solo da Leonardo) e ne stampa dimensione e md5 |
| M14 | `pnpm db:copy-check:prod` (`src/server/db/scripts/runCopyCheck.ts` con la prod come sorgente, da `.env.prod.local` tramite `loadEnv`) | `db:copy-check:dev` | Oggi `runCopyCheck.ts` accetta solo `NODE_ENV=development` e la sorgente di sviluppo. Lo lancia solo Leonardo, mai un agente (regola di `AGENTS.md` su `NODE_ENV=production`) |
| M15 | `apps/api/gcp/supabase-prod-readonly.mjs on\|off\|check` | — | Mette Supabase di prod in sola lettura e chiude le connessioni, legge le credenziali da `.env.prod.local` senza stamparle. L'SQL è al passo F3. Prima va provato su Supabase di sviluppo (sezione "Prova su staging") |
| M16 | Un modo di forzare un errore sul backend di prod per Sentry | — | Il piano chiede la prova nella finestra, ma il backend non ha una rotta per farlo (`/api/sentry-example-api` era di Next, e dopo la finestra `/api/*` va al backend). Da decidere: una rotta interna protetta, o un'altra strada |

**Nota sulle variabili richieste dal backend (M10).** Il backend importa `@mito/env` (da `packages/server/src/betterAuth/index.ts`), che valida le variabili all'avvio. L'immagine ha `NODE_ENV=production`, quindi serve `NEXTAUTH_SECRET` finché la PR D non lo toglie. Con `VERCEL_ENV=production` (che il piano chiede per Sentry) `isProduction` è vero, e diventano obbligatori anche `SENTRY_AUTH_TOKEN`, `AZURE_AD_CLIENT_ID`, `AZURE_AD_CLIENT_SECRET`, `AZURE_AD_TENANT_ID` e `NEXT_PUBLIC_SENTRY_DSN`. `SUPABASE_KEY` e `NEXT_PUBLIC_SUPABASE_URL` sono sempre obbligatori, anche con `GCS_BUCKET`. Senza uno di questi la revisione non risponde a `/health`. Il deploy di prova di T-7 lo fa emergere; meglio deciderlo prima, in M10.

## Prerequisiti

Tutti spuntati prima di fissare la data.

- [ ] Go/no-go di S6 con la sua checklist ([[chore/migrazione-gcp]]), tranne la voce "finestra provata su staging", che si chiude con la sezione "Prova su staging".
- [ ] Fase 3 della roadmap finita.
- [ ] PR D di better-auth in `dev` (T11), prima dell'osservazione di S6; G2 confermato da Leonardo.
- [ ] M1–M16 in `dev`, con i gate di CI verdi.
- [ ] Le risorse di prod create (T-7, passo P1) e la prova della prod fatta (T-7, passo P3).
- [ ] La prova su staging fatta, con i tempi scritti.
- [ ] Nessun aggiornamento di dipendenze nel rilascio ([[chore/manutenzione-dipendenze]]).
- [ ] Le decisioni aperte di [[chore/migrazione-gcp]] chiuse: piano Vercel (limite di 12 funzioni per la deployment di Next), un progetto Vercel o due.
- [ ] Webhook Slack di `#mito-cron-prod`.
- [ ] Budget alert sul progetto `mito-crm`.

## T-7: preparazione

| # | Cosa | Chi | Comandi e controlli |
|---|---|---|---|
| P1 | Risorse di prod | L | `sh apps/api/gcp/setup-prod.sh`, `node apps/api/gcp/create-prod-db-user.mjs`, `sh apps/api/gcp/prod-db-access.sh`, `sh apps/api/gcp/login-prod.sh`, `sh apps/api/gcp/storage-prod.sh`, la coda dell'import (M6), `sh apps/api/gcp/slack-webhook-prod.sh`, `sh apps/api/gcp/setup-ci-deploy-prod.sh`, `sh apps/api/gcp/setup-deploy-backup-prod.sh`. Poi le variabili dell'environment GitHub `production` che `setup-ci-deploy-prod.sh` stampa. Controllo: `gcloud scheduler jobs list --project=$P --location=$R` mostra i 6 job `mito-crm-prod-*` in `PAUSED` |
| P2 | Redirect Azure di prod (G3) | L o O, chi amministra l'app su Entra ID | Aggiungere `https://crm.dbmito.it/api/auth/callback/microsoft` alla registrazione dell'app di prod. Il redirect di oggi (`.../callback/azure-ad`) resta fino alla fine delle dismissioni |
| P3 | Prova della prod (checklist di S6) | L | `node apps/api/gcp/copy-supabase-to-prod.mjs --replace` sull'istanza di prod, **senza** sola lettura: misura dump, restore e verifica. La verifica deve dire "Identico". Scrivere dimensione del dump e tempi: sono la stima del passo F4 |
| P4 | Deploy di prova del backend | L | Immagine di `origin/dev` nel repository di prod (M11), poi `sh apps/api/gcp/deploy-prod.sh <immagine>@sha256:<digest>`. Applica le migrazioni sulla copia di P3 e porta su la revisione. Controlli: `curl -fsS $URL/health` → `{"ok":true}`; `curl -fsS $URL/api/auth/get-session` → `null`. Nessun traffico arriva: il dominio non ha ancora le rewrite |
| P5 | Conversione di prova (esiti-richiami-stati) | O | Sulla copia di P4: il passo F8. I conteggi sono l'ordine di grandezza atteso per la finestra |
| P6 | Query di controllo degli account (G3) | L | Sul database di prod, in sola lettura (o sulla copia di P3). Se i conteggi non sono zero, si decide con Leonardo come ricollegare quegli utenti prima della finestra ([[specs/crm/auth-better-auth/PLAN]], T2) |
| P7 | Chiamate senza operatore (MINOR v8 di [[specs/crm/esiti-richiami-stati/REPORT]]) | L esegue, O decide | Sulla copia di P3. Se zero, il rilievo si chiude |
| P8 | Avviso a Rosario (OQ5) | O | Chiamate e tassi salgono: due «Non risponde» di fila oggi sono una chiamata, da ora due; i tassi senza chiamate non si mostrano più come 0% |
| P9 | Avviso agli utenti | O | Data e ora della finestra; il CRM non sarà disponibile; dopo, tutti rientrano con Microsoft (le sessioni di oggi non valgono più, AC20 di better-auth) |
| P10 | Variabili Vercel di prod, solo i nomi | chi ha accesso a Vercel | Per la deployment di Next verso il backend: `BACKEND_URL`, `BACKEND_AUTH`, `BACKEND_REST`, `BETTER_AUTH_SECRET` (lo stesso valore di `PROD_BETTER_AUTH_SECRET`), `BETTER_AUTH_URL=https://crm.dbmito.it`. Si scrivono al passo F6, non prima: una deployment di `main` prima della finestra le prenderebbe. Per l'app React: `VITE_SENTRY_DSN` nel workflow (M12). Nessun `AUTH_TEST_LOGIN`, `APP_ENV`, `SKIP_ENV_VALIDATION` |

Query di P6 (dal corpo della [PR #97](https://github.com/omardeangelis/mito-micro-services/pull/97)):

```sql
-- account Azure che non verranno copiati (l'utente andrà ricollegato)
SELECT count(*) FROM "mito-deutsche_account"
WHERE provider = 'azure-ad'
  AND (id_token IS NULL OR id_token !~ '^[^.]+\.[A-Za-z0-9_-]+\.');
-- utenti con la stessa email in maiuscole diverse (restano rifiutati, come oggi)
SELECT lower(email), count(*) FROM "mito-deutsche_user"
GROUP BY lower(email) HAVING count(*) > 1;
```

Query di P7 ([[chore/migrazione-gcp]], fase P):

```sql
SELECT count(*) FROM "mito-deutsche_task_event_log" l
LEFT JOIN "mito-deutsche_operator" o ON o.id = l.actor_operator_id
WHERE l.action IN ('state_change', 'call') AND o.id IS NULL;
```

Le query sulla copia di prod passano dall'Auth Proxy, con la password di `mito_app` solo nell'ambiente:

```sh
cloud-sql-proxy --gcloud-auth --address 127.0.0.1 --port 54331 $CONN &
PGPASSWORD="$(gcloud secrets versions access latest --secret=PROD_CLOUDSQL_MITO_APP_PASSWORD --project=$P)" \
  psql -h 127.0.0.1 -p 54331 -U mito_app mito
```

## T-1: preparazione

| # | Cosa | Chi | Comandi e controlli |
|---|---|---|---|
| Q1 | `dev` fermo | O e L | Da qui nessun merge in `dev` fino alla fine della finestra. `SHA=$(git rev-parse origin/dev)` dopo `git fetch` |
| Q2 | Staging su `SHA` | L | `gh run list --workflow deploy-staging.yaml --repo $REPO --limit 1`: l'ultima run è di `SHA` e verde. Smoke test su `https://staging-crm.dbmito.it` (lo stesso di F10) |
| Q3 | `main` senza commit che `dev` non ha | L | `git log --oneline origin/dev..origin/main` vuoto, a parte i merge di `dev` già fatti. Se c'è un hotfix, prima `main` in `dev`, con il controllo delle migrazioni di `AGENTS.md`, e `SHA` si rifissa |
| Q4 | Migrazioni che il rilascio porta | L | `DEPLOYED_SHA=$(git rev-parse origin/main) npx --yes tsx@4.23.15 apps/api/gcp/plan-migrations.ts` (senza `SLACK_WEBHOOK_URL` non scrive su Slack). Rileggere l'SQL di ognuna. Il journal: `when` crescente, `prevId` di ogni snapshot uguale all'`id` della precedente |
| Q5 | Immagine e revisione di prod su `SHA` | L | Il passo P4 con `SHA`: immagine (M11), `deploy-prod.sh` sulla copia di prova. Si scrive il digest: `IMMAGINE=<repository di prod>/mito-api@sha256:<digest>` |
| Q6 | PR `dev` → `main` aperta, non unita | O | `gh pr create --repo $REPO --base main --head dev --title "Rilascio del nuovo stack"`; nel corpo la lista di Q4. CI verde |
| Q7 | La deployment di prod di oggi, per il rollback | chi ha accesso a Vercel | L'URL della deployment Current del progetto `mito-micro-services` (dashboard → Deployments, oppure `vercel inspect crm.dbmito.it`): `URL_NEXT_OGGI=<...>` |
| Q8 | Cron di GitHub sani | O | `gh run list --repo $REPO --workflow "Update Alerts PROD" --limit 3` (e gli altri tre): verdi. `gh variable list --repo $REPO` mostra `ALERT_CRON_ENABLED=true` |
| Q9 | Persone e canale | tutti | L e O disponibili per tutta la finestra; il canale della finestra aperto; la tabella dei tempi pronta |

## La finestra

L'ordine è quello della fase P di [[chore/migrazione-gcp]]: cron fermi, dati, migrazioni, merge e deploy, conversione, smoke test, go/no-go, scheduler. Fino al go (F11) ogni passo si annulla con il rollback prima del go.

### F1. Inizio

- **Chi:** O.
- **Comandi:** messaggio agli utenti: inizio della finestra. `git fetch && git rev-parse origin/dev` è uguale a `SHA`.
- **Atteso:** nessuna run in corso: `gh run list --repo $REPO --status in_progress` vuoto.
- **Tempo:** `__ min`.
- **Stop:** `origin/dev` diverso da `SHA`, o un deploy in corso.

### F2. Pausa dei cron di GitHub (passo 1 della fase P)

- **Chi:** O.
- **Comandi:**

  ```sh
  gh variable set ALERT_CRON_ENABLED --body false --repo $REPO
  gh variable list --repo $REPO
  ```

  I quattro workflow di prod (`priority-prod.yml`, `update-alert prod.yml`, `update-customer-practices prod.yml`, `delete-storage prod.yml`) partono di notte solo con `ALERT_CRON_ENABLED == 'true'`. Il lancio a mano resta possibile: nessuno lo usa durante la finestra.
- **Atteso:** `ALERT_CRON_ENABLED	false`.
- **Tempo:** `__ min`.
- **Stop:** la variabile non cambia.

### F3. Supabase di prod in sola lettura (passo 2 della fase P)

- **Chi:** L.
- **Comandi:** `node apps/api/gcp/supabase-prod-readonly.mjs on`, poi `node apps/api/gcp/supabase-prod-readonly.mjs check` (M15). Lo script esegue, sul pooler di prod in session mode:

  ```sql
  -- on: le transazioni nuove del ruolo dell'app sono in sola lettura
  ALTER ROLE postgres SET default_transaction_read_only = on;
  -- chiude le connessioni aperte del ruolo: il pooler le riapre in sola lettura
  SELECT pg_terminate_backend(pid) FROM pg_stat_activity
  WHERE usename = 'postgres' AND pid <> pg_backend_pid()
    AND backend_type = 'client backend';

  -- check, in una sessione nuova
  SHOW default_transaction_read_only;                       -- on
  UPDATE "mito-deutsche_customers" SET id = id WHERE false; -- deve fallire
  SELECT count(*) FROM pg_stat_activity
  WHERE usename = 'postgres' AND pid <> pg_backend_pid() AND state = 'active';
  ```

  `ALTER ROLE` e non `ALTER DATABASE`: un ruolo può sempre cambiare le proprie impostazioni, mentre il permesso per `ALTER DATABASE` su Supabase non è provato (B6). In più la verifica della copia confronta le impostazioni del database (`pg_db_role_setting` con `setrole = 0`) e non quelle del ruolo: con `ALTER DATABASE` direbbe "Diverso".
- **Atteso:** `on`; l'`UPDATE` fallisce con "cannot execute UPDATE in a read-only transaction"; nessuna sessione attiva oltre a quella dello script. L'app Next di oggi mostra errori a ogni salvataggio: è previsto.
- **Tempo:** `__ min`.
- **Stop:** l'`UPDATE` riesce, o restano sessioni attive dopo due tentativi. Si torna indietro con `off` (R2).

### F4. Dump, restore e verifica (passo 2 della fase P)

- **Chi:** L.
- **Comandi:**

  ```sh
  node apps/api/gcp/copy-supabase-to-prod.mjs --replace
  ```

  Lo script (M13) fa: `pg_dump -Fc --schema=public --schema=drizzle --no-owner --no-privileges` dall'host diretto della prod, con `pg_dump` 15 → `pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error` nel database `mito` dell'istanza di prod, via Auth Proxy → `ALTER DATABASE mito SET TimeZone` → `ANALYZE` → `pnpm db:copy-check:prod` (M14) → dump nel bucket d'archivio.
- **Atteso:** "Identico: <n> tabelle, <n> righe, <n> sequenze, stesso schema", con numeri vicini a quelli di P3. Dimensione e md5 del dump scritti nel canale.
- **Tempo:** `__ min` (P3: `__ min`).
- **Stop:** "Diverso", un errore di `pg_restore`, o un tempo oltre il doppio di P3. Si può rilanciare lo script: Supabase è ancora in sola lettura e la copia ricomincia da capo.

### F5. Migrazioni su Cloud SQL (passo 3 della fase P)

- **Chi:** L.
- **Comandi:**

  ```sh
  # backup on-demand prima delle migrazioni
  gcloud sql backups create --instance=$ISTANZA --project=$P --description="finestra $SHA"
  # il job delle migrazioni ha già l'immagine di SHA (T-1, Q5)
  gcloud run jobs execute mito-crm-prod-migrate --project=$P --region=$R --wait
  ```

  Applica le migrazioni di `dev` che la prod non ha, comprese quelle di better-auth (B, C1, C2, D) e, se il rilascio porta esiti-richiami-stati, `app_milestone` con la riga `calls_registry`.
- **Atteso:** nel log del job `Migrations applied: <n>`, con `n` uguale al numero di Q4. Poi, via Auth Proxy:

  ```sql
  SELECT count(*) FROM drizzle.__drizzle_migrations;            -- prima + n
  SELECT count(*) FROM "mito-deutsche_auth_account";            -- gli account Azure copiati
  SELECT * FROM "mito-deutsche_app_milestone";                  -- calls_registry, se c'è la spec
  ```

- **Tempo:** `__ min`.
- **Stop:** il job fallisce (anche con "Migrations out of order"). Niente correzioni a mano sul database: rollback prima del go.

### F6. Merge `dev` → `main` e deploy (passo 4 della fase P)

- **Chi:** O fa il merge (tramite Claude, con il controllo delle migrazioni); L e chi ha accesso a Vercel seguono il deploy.
- **Comandi:**

  ```sh
  # 1. le variabili della deployment di Next verso il backend, nel progetto di prod (P10)
  #    Production: BACKEND_URL=$URL, BACKEND_AUTH=true, BACKEND_REST=true,
  #    BETTER_AUTH_SECRET, BETTER_AUTH_URL=https://crm.dbmito.it
  # 2. il merge
  git log --oneline origin/dev..origin/main        # vuoto
  gh pr merge <numero della PR di Q6> --repo $REPO --merge
  gh run watch --repo $REPO "$(gh run list --repo $REPO --workflow deploy-production.yaml --limit 1 --json databaseId -q '.[0].databaseId')"
  ```

  Il workflow riscritto (M12) fa, in fila: CI, piano delle migrazioni (deve dire 0, già applicate in F5), backend di prod con `deploy-prod.sh` (backup, migrazioni: 0, revisione nuova, `/health`, traffico), la deployment di Next verso il backend **senza dominio**, l'app React **sul dominio**.

  Se il workflow si ferma, gli stessi passi a mano:

  ```sh
  sh apps/api/gcp/deploy-prod.sh $IMMAGINE
  # Next verso il backend, senza prendere il dominio
  vercel pull --yes --environment=production && vercel build --prod
  vercel deploy --prebuilt --prod --skip-domain     # → URL_NEXT_BACKEND
  # l'app React sul dominio
  rm -rf .vercel && vercel pull --yes --environment=production && rm -f .vercel/.env.*
  VERCEL_ENV=production VITE_SENTRY_DSN=<DSN di prod> pnpm web:build
  pnpm exec tsx apps/web/vercelOutput.ts "$URL"
  vercel deploy --prebuilt --prod                   # → URL_REACT
  ```

- **Atteso:** run verde; `URL_NEXT_BACKEND` e `URL_REACT` scritti nel canale; la deployment Current del progetto è quella dell'app React.
- **Tempo:** `__ min` (la run di staging: `__ min`).
- **Stop:** un job rosso. Il backend fallito lascia il traffico sulla revisione di prima, che nessuno usa ancora. Un'app React non deployata lascia il dominio su Next di oggi.

### F7. Controlli del backend e del dominio

- **Chi:** L.
- **Comandi:**

  ```sh
  curl -fsS $URL/health
  gcloud run services describe $SVC --project=$P --region=$R \
    --format='yaml(spec.template.spec.containers[0].env)' | grep -E 'VERCEL_ENV|APP_ENV|AUTH_TEST_LOGIN|BETTER_AUTH_URL|GCS_BUCKET|CRON_REPORT_ENV'
  curl -fsS $DOMINIO/api/auth/get-session
  curl -sI $DOMINIO/ | grep -iE 'x-frame-options|x-content-type-options|cache-control'
  curl -s -o /dev/null -w '%{http_code}\n' -X POST $URL/internal/cron/priority
  ```

- **Atteso:** `{"ok":true}`; `VERCEL_ENV=production`, nessun `APP_ENV` né `AUTH_TEST_LOGIN`, `BETTER_AUTH_URL=https://crm.dbmito.it`, il bucket di prod, `CRON_REPORT_ENV=prod`; `get-session` risponde `null` e la richiesta compare nei log di Cloud Run; `X-Frame-Options: DENY` e gli altri header di `apps/web/vercelOutput.ts`; il cron senza token risponde 401.
- **Tempo:** `__ min`.
- **Stop:** una variabile di staging sul servizio di prod, o `get-session` che non arriva al backend.

### F8. Conversione degli stati (passo 4 bis, solo se il rilascio porta esiti-richiami-stati)

- **Chi:** O lancia, L legge i conteggi.
- **Comandi:** un job in pausa non parte con `run` (nota del 2026-10-19 in [[chore/migrazione-gcp]]): si riattiva, si lancia e si rimette in pausa. Il suo orario segnaposto (1 gennaio) non scatta nel frattempo.

  ```sh
  J=mito-crm-prod-convert-contact-states
  gcloud scheduler jobs resume $J --project=$P --location=$R
  gcloud scheduler jobs run $J --project=$P --location=$R
  gcloud scheduler jobs pause $J --project=$P --location=$R
  ```

  I conteggi arrivano su `#mito-cron-prod`, e stanno in `cron_run`:

  ```sql
  SELECT run_day, status, started_at, finished_at, counters
  FROM "mito-deutsche_cron_run"
  WHERE job = 'convert-contact-states' ORDER BY started_at;
  ```

- **Atteso:** `succeeded`, nessun `ConversionLeft`. Alert orfani chiusi e contatti portati in Richiamo, Da chiamare, Non risponde, Pratica caricata dello stesso ordine di P5 (il 2026-11-01 la prod aveva 5 alert orfani, 64 contatti in Richiamo e 7.240 in Non risponde). Con più giri, si sommano i conteggi di tutti.
- **Tempo:** `__ min` (il job ha un budget di 20 minuti per giro).
- **Stop:** `ConversionLeft` con `failed` maggiore di zero: si guarda cosa resta, si corregge e si rilancia, anche lo stesso giorno UTC. Con solo `remaining` maggiore di zero (budget finito) si rilancia. Se non si chiude prima dell'ora limite: no-go.

### F9. Sentry sul backend

- **Chi:** L.
- **Comandi:** l'errore forzato di M16. `<DA DEFINIRE: comando, quando M16 è deciso>`.
- **Atteso:** in Sentry una issue nuova dal backend, Environment `production`.
- **Tempo:** `__ min`.
- **Stop:** non è un motivo di no-go da solo, ma va scritto: senza Sentry gli errori del backend si vedono solo nei log di Cloud Run.

### F10. Smoke test (passo 5 della fase P)

- **Chi:** L da ADMIN, O da OPERATORE, ognuno con il suo account Microsoft di prod.
- **Controlli** (su `https://crm.dbmito.it`, finestra anonima):
  - [ ] login Microsoft: si arriva alla dashboard con il proprio ruolo, non su `/dashboard/profile?firstTime=true` (vorrebbe dire un utente nuovo: database sbagliato);
  - [ ] lista Clienti: il totale è quello di Supabase di prod prima della finestra;
  - [ ] scheda di un cliente, Storico, note;
  - [ ] Contatti: i sei stati (se c'è la spec), «Registra chiamata» su un contatto di prova, poi lo Storico mostra la riga;
  - [ ] home di ADMIN e di OPERATORE con i numeri del giorno;
  - [ ] export: lo Scarica Excel parte, il file arriva dal bucket di prod (`gcloud storage ls gs://<bucket di prod>/export/`);
  - [ ] import: una pratica di prova, se c'è un file sicuro da caricare (`<DA DEFINIRE: file di prova dell'import in prod>`);
  - [ ] logout, e un login rifiutato di un utente disattivato (se ce n'è uno);
  - [ ] nessun errore 5xx nei log di Cloud Run: `gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="mito-crm-prod" AND httpRequest.status>=500' --project=$P --freshness=30m --limit=20`.
- **Tempo:** `__ min`.
- **Stop:** un controllo rosso che non si corregge in pochi minuti.

### F11. Go/no-go

Vedi la sezione "Go/no-go". Chi decide: L e O insieme, entro `<DA DEFINIRE: ora limite del go>`. Da qui gli utenti scrivono su Cloud SQL: il rollback a Supabase non c'è più.

### F12. Cloud Scheduler acceso, cron di GitHub spenti (passo 6 della fase P)

Lo stesso giorno, subito dopo il go: mai due scheduler insieme.

- **Chi:** L per lo scheduler, O per GitHub.
- **Comandi:**

  ```sh
  for job in priority alert update delete-export cleanup-task-event-log; do
    gcloud scheduler jobs resume mito-crm-prod-$job --project=$P --location=$R
  done
  gcloud scheduler jobs list --project=$P --location=$R \
    --format='table(name.basename(),state,schedule)'

  for w in "Update Priority PROD" "Update Alerts PROD" \
    "Update Customers and Pratices PROD" "Delete Supabase Storage PROD"; do
    gh workflow disable "$w" --repo $REPO
  done
  gh workflow list --repo $REPO --all
  ```

  Non si lanciano a mano `priority` e `alert`: prenderebbero il giorno UTC e la notte salterebbe. `update` non si rilancia mai nello stesso giorno (fa +1 all'età).
- **Atteso:** i 5 job `ENABLED` con gli orari 23:17, 23:47, 00:17, 00:47, 01:17 UTC; `convert-contact-states` `PAUSED`; i 4 workflow di prod `disabled_manually`. `ALERT_CRON_ENABLED` resta `false`.
- **Tempo:** `__ min`.
- **Stop:** un job che non si riattiva: si riprova; i workflow di GitHub restano spenti in ogni caso (dopo il go chiamerebbero `/api/cron/*` sul dominio, che ora va al backend, dove quelle rotte non ci sono).

### F13. Chiusura

- **Chi:** O.
- **Comandi:** messaggio agli utenti: il CRM è di nuovo disponibile, si rientra con Microsoft. Nel canale: l'ora del go, i tempi di ogni passo, `URL_NEXT_OGGI`, `URL_NEXT_BACKEND`, `URL_REACT`, la revisione di Cloud Run, l'id del backup di F5, md5 del dump.
- **Supabase resta in sola lettura** per almeno 2 settimane (principio "nessun dato perso" di [[chore/migrazione-gcp]]). Non è più un rollback, ma un riferimento.

## Go/no-go

Go solo se tutti sono veri:

- [ ] F4 "Identico";
- [ ] F5 con le migrazioni attese, nessun errore;
- [ ] F6 verde, l'app React sul dominio;
- [ ] F7: variabili di prod, header, `get-session` dal backend;
- [ ] F8 (se c'è la spec): nessun `ConversionLeft`, conteggi dell'ordine atteso;
- [ ] F10 tutto verde, da ADMIN e da OPERATORE;
- [ ] prima dell'ora limite;
- [ ] F9 fatto, o la sua mancanza accettata da L e O.

Altrimenti no-go: rollback prima del go.

## Rollback prima del go

Vale da F3 a F11. Cloud SQL non ha ricevuto scritture degli utenti: si torna tutti insieme alla prod di oggi. Nell'ordine:

1. **R1. Il dominio sull'app Next di oggi** (chi ha accesso a Vercel). Promuovere la deployment di Q7:

   ```sh
   vercel promote $URL_NEXT_OGGI      # o: vercel rollback $URL_NEXT_OGGI
   vercel inspect crm.dbmito.it       # la deployment è URL_NEXT_OGGI
   ```

   Controllo: il login di oggi (NextAuth, `azure-ad`) funziona. Un Instant Rollback ferma l'assegnazione automatica del dominio alle deployment nuove: va tolto con la prossima release vera.
2. **R2. Supabase di nuovo scrivibile** (L): `node apps/api/gcp/supabase-prod-readonly.mjs off`, che esegue

   ```sql
   BEGIN READ WRITE;
   ALTER ROLE postgres RESET default_transaction_read_only;
   COMMIT;
   ```

   Controllo: `check` dice `off` in una sessione nuova, e un salvataggio dall'app riesce.
3. **R3. Le variabili di Vercel di F6 tolte** dal progetto di prod (`BACKEND_URL`, `BACKEND_AUTH`, `BACKEND_REST` e quelle di better-auth). Senza, un deploy futuro di `main` prenderebbe il backend.
4. **R4. `main` com'era** (O, tramite Claude): `git revert -m 1 <commit del merge>` in una PR su `main`, così un hotfix parte dal codice di oggi. Attenzione: il push su `main` avvia il workflow di prod. Con il revert torna anche il `deploy-production.yaml` di oggi (solo Next): va unito dopo R3, e dopo il suo deploy si ricontrolla R1.
5. **R5. I cron di GitHub riaccesi** (O): `gh variable set ALERT_CRON_ENABLED --body true --repo $REPO`; se F12 era iniziato, `gh workflow enable` dei quattro.
6. **R6. Lo scheduler di prod in pausa** (L), se F12 era iniziato: `gcloud scheduler jobs pause mito-crm-prod-<job>` per i 5 job.
7. **R7. Il backend di prod resta com'è.** Nessuno lo raggiunge dal dominio. L'istanza Cloud SQL si riscrive alla prossima finestra con `--replace`.
8. **R8. Comunicazione** (O): agli utenti, il CRM è tornato com'era. Poi una nota con il passo fallito e la causa, e una data nuova.

**Tempo del rollback:** `__ min` (provato su staging: `__ min`).

## Correzione in avanti dopo il go

Dopo il go i dati nuovi stanno su Cloud SQL: tornare a Supabase li perderebbe. Si corregge in avanti.

- **C1. Solo il frontend.** Se l'app React ha un problema che blocca il lavoro, il dominio passa alla deployment di Next verso il backend, con gli stessi dati: `vercel promote $URL_NEXT_BACKEND`. Poi si corregge l'app React su `dev` → `main`, e il deploy successivo la rimette sul dominio (dopo aver tolto l'Instant Rollback). Attenzione: l'app Next scrive ancora i valori vecchi degli stati (TD13 di [[chore/roadmap-nuovo-stack]]), mentre la spec esiti-richiami-stati vuole Next spento dopo la conversione. Se Next ha servito il dominio, quando torna l'app React si rilancia `convert-contact-states` (F8), che è idempotente (AC32).
- **C2. Il backend.** Una correzione su `dev` → PR → `main`. Fino all'automazione di M12 anche a mano con `deploy-prod.sh`. Una revisione nuova che non risponde lascia il traffico sulla precedente. Per tornare a una revisione: `gcloud run services update-traffic $SVC --project=$P --region=$R --to-revisions=<revisione>=100`.
- **C3. Una migrazione sbagliata.** Una migrazione nuova che corregge, mai a mano. Il restore del backup di F5 (`gcloud sql backups restore <id> --restore-instance=$ISTANZA --backup-instance=$ISTANZA --project=$P`, come in `apps/api/gcp/RESTORE-STAGING.md`) perde ogni scrittura degli utenti dopo il backup: solo se i dati sono rovinati e gli utenti non hanno ancora lavorato. Il PITR copre 7 giorni.
- **C4. Un cron.** Un job fallito si rilancia lo stesso giorno solo se è `rerunnable` (`priority`, `alert`, `delete-export`, `cleanup-task-event-log`, `convert-contact-states`): `resume` se in pausa, `gcloud scheduler jobs run mito-crm-prod-<job> --project=$P --location=$R`. `update` mai. I cron di GitHub non sono un ripiego: le loro rotte non sono sul backend.
- **C5. Il login.** Un utente che non entra: la query di P6 sul database di Cloud SQL, poi il ricollegamento deciso a T-7.

## Controlli dopo la finestra

| Quando | Cosa | Chi |
|---|---|---|
| La notte stessa | Su `#mito-cron-prod` i riepiloghi di `priority` (23:17 UTC), `alert` (23:47), `update` (00:17), `delete-export` (00:47), `cleanup-task-event-log` (01:17), tutti riusciti. Nessuna run dei workflow di GitHub | L |
| Il mattino dopo | Login e lavoro normale di qualche utente; errori su Sentry (backend e app React); 5xx nei log di Cloud Run; connessioni a Cloud SQL sotto il limite (`gcloud sql instances describe $ISTANZA --project=$P`, Monitoring). Il "chiamante mattutino sconosciuto" dei cron di prod ([[chore/migrazione-gcp]], Rischi): se chiama ancora `/api/cron/*`, nei log di Cloud Run compare un 404 | L e O |
| Il mattino dopo | `SELECT job, run_day, status, counters FROM "mito-deutsche_cron_run" ORDER BY started_at DESC LIMIT 10;` | L |
| La prima settimana | 7 notti verdi; nessun ritorno a Next (C1); i numeri dell'export confrontati con Rosario, sapendo che le chiamate salgono (OQ5) | O |
| Dopo 2 settimane | Supabase non più necessario come riferimento: si archivia l'ultimo dump. Le dismissioni (fase 5 della roadmap) partono dopo 2–4 settimane di prod stabile, con la PR E di better-auth (T12) | L e O |

## Prova su staging

La prova chiude la voce "La finestra di prod provata su staging con il suo runbook e i tempi, compreso il rollback prima del go" del go/no-go di S6. Si fa con gli script di prod (M1–M16) dove esistono in una versione di staging, e con quelli di staging altrimenti. Lo staging non ha GitHub Actions di cron accesi, né Next: alcuni passi si provano solo in parte.

| Passo | Come si prova su staging | Attenzione |
|---|---|---|
| F1 | Uguale, con `dev` e `deploy-staging.yaml` | — |
| F2 | Solo la lettura: `gh variable list --repo $REPO`. La variabile `ALERT_CRON_ENABLED` è della prod: non si cambia | — |
| F3 | `supabase-prod-readonly.mjs` puntato su **Supabase di sviluppo** (la sorgente della copia dello staging), con `on`, `check` e `off` | Avvisare Omar prima: chi usa il database di sviluppo non salva per qualche minuto |
| F4 | `node apps/api/gcp/copy-dev-to-staging.mjs --replace` con sviluppo in sola lettura. I tempi veri della prod vengono da P3 | — |
| F5 | Backup on-demand e `gcloud run jobs execute mito-crm-staging-migrate --wait`. Dopo la copia di S5 (prod → staging) le migrazioni da applicare sono quelle vere | Senza S5 il job risponde `Migrations applied: 0`: si misura solo il tempo del job |
| F6 | `gh workflow run deploy-staging.yaml --repo $REPO --ref dev` e i tempi della run. Il workflow di prod (M12) si prova con un ramo che punta allo staging, o la prima volta in finestra | — |
| F7 | Gli stessi `curl` su `$URL` dello staging e `https://staging-crm.dbmito.it`; sul servizio di staging le variabili attese sono quelle di staging | — |
| F8 | `resume`, `run`, `pause` di `mito-crm-staging-convert-contact-states`, conteggi su Slack e in `cron_run` | Provare anche un secondo giro: deve convertire 0 righe |
| F9 | Non si prova: su staging Sentry è spento per scelta (`apps/api/src/_test/instrument.test.ts`) | — |
| F10 | Lo stesso smoke test su `https://staging-crm.dbmito.it` | — |
| F12 | `pause` e `resume` dei job `mito-crm-staging-*` di giorno, lontano dai loro orari | Rimetterli `ENABLED`: sono le notti del go/no-go |
| R1 | `vercel promote` della deployment precedente del progetto di staging, poi di nuovo l'ultima. Misurare quanto ci mette `staging-crm.dbmito.it` a cambiare | Togliere l'Instant Rollback alla fine: il prossimo deploy di staging se ne accorge (passo dell'alias), ma meglio non lasciarlo |
| R2 | `supabase-prod-readonly.mjs off` su sviluppo (con F3) | — |
| R4 | Non si prova su `main`. Si scrive il comando del revert nella nota della prova | — |
| C2 | `gcloud run services update-traffic mito-crm-staging --to-revisions=<precedente>=100`, poi `--to-latest` | — |
| C3 | Un restore di un backup di staging, come in `RESTORE-STAGING.md` (vale anche come prova del PITR di S6) | Si perde quello che lo staging ha scritto dopo il backup |

Tempi (minuti):

| Passo | Staging, data | Staging, minuti | Chi | Prod, minuti | Note |
|---|---|---|---|---|---|
| P3 (prova della prod) | | | L | | dimensione del dump: |
| F1 | | | O | | |
| F2 | | | O | | |
| F3 | | | L | | |
| F4 | | | L | | |
| F5 | | | L | | |
| F6 | | | O, L | | |
| F7 | | | L | | |
| F8 | | | O | | giri: |
| F9 | — | — | L | | |
| F10 | | | L, O | | |
| F11 | | | L, O | | |
| F12 | | | L, O | | |
| F13 | | | O | | |
| Totale fino al go | | | | | |
| Rollback prima del go | | | | | |

La finestra si fissa quando il totale fino al go, con un margine del 50%, sta prima dell'ora limite.

## Differenze fra i piani e gli script

Trovate scrivendo il runbook, da chiudere prima della prova:

- **Un job in pausa e `run`.** [[chore/migrazione-gcp]] (staging di esiti-richiami-stati) e `setup-staging.sh` dicono di lanciare `convert-contact-states` a mano restando in pausa; la nota del 2026-10-19 dice che un job in pausa non si lancia. Il runbook usa `resume`, `run`, `pause`, che funziona in entrambi i casi.
- **Vercel.** La fase P parla di due progetti di prod (React e Next) e del dominio che torna su Next; lo staging ha un solo progetto, e `deploy-production.yaml` pubblica ancora solo l'app Next con le variabili di Supabase. Un merge `dev` → `main` di oggi pubblicherebbe Next su Supabase.
- **Next dopo la conversione.** La spec esiti-richiami-stati (Constraints, "Rilascio") vuole Next spento dopo la conversione; la fase P tiene Next con `BACKEND_URL` come rollback del solo frontend. Se si usa (C1), la conversione va rilanciata.
- **Le variabili richieste dal backend in prod** (nota di "Cosa manca"): la fase P cita solo `VERCEL_ENV` e il DSN di Sentry, ma con `VERCEL_ENV=production` `@mito/env` vuole anche `SENTRY_AUTH_TOKEN` e le variabili di Azure.
- **La sola lettura di Supabase.** Il piano cita `ALTER DATABASE`; la verifica della copia confronta le impostazioni del database, quindi direbbe "Diverso". Il runbook usa `ALTER ROLE`.
- **La verifica e il dump.** `runCopyCheck.ts` accetta solo sviluppo come sorgente, e `copy-dev-to-staging.mjs` cancella il dump, mentre il piano vuole il dump finale archiviato.
- **Next su staging.** Il criterio di S6 "nei log di Vercel non ci sono più query al DB" e la deployment di Next verso il backend non si osservano più su staging, che dal 2026-10-28 ha solo l'app React.
- **`setup-staging.sh` come ricetta della prod.** Lo staging è nato da undici script, non da uno; il commento di `setup-staging.sh` cita `create-staging-db.mjs`, che è `create-staging-db-user.mjs`. `build.sh` carica solo nel repository dello staging, e il provider WIF accetta solo `refs/heads/dev`.
- **Sentry.** La prova con un errore forzato non ha una rotta sul backend (M16).
