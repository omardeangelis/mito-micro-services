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

**Stato: bozza, non ancora provata.** Va provata su staging con i tempi (sezione "Prova su staging") prima del go/no-go di S6. Dal 2026-12-10 tutti gli script di prod (M1–M16) sono in `dev`, con le PR #167, #168, #169 e #170: la sezione "Cosa manca prima della prova" dice cosa fa ognuno.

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
  URL=<DA DEFINIRE: URL del servizio di prod, stampato da setup-prod.sh in P1, sul modello di https://mito-crm-staging-869830994359.europe-west3.run.app>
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
| `<DA DEFINIRE: istanza Cloud SQL di prod>` | quasi tutti i passi | Il nome e il tipo (da scegliere con le misure dello staging, per esempio `db-custom-2-7680`): i due argomenti di `setup-prod.sh`, che crea l'istanza con HA regionale, PITR e protezione dalla cancellazione. Il nome è anche l'argomento di `create-prod-db-user.mjs`, `prod-db-access.sh` e `setup-deploy-backup-prod.sh`, e `INSTANCE_NAME` di `deploy-prod.sh` |
| `<DA DEFINIRE: URL del servizio di prod>` | rewrite, OIDC dei cron, dell'import e del controllo di Sentry | Lo stampa `setup-prod.sh` (P1). Va in `URL` di `deploy-prod.sh` e, uguale, in `BACKEND_ORIGIN` (sotto) |
| `<DA DEFINIRE: bucket GCS di prod>` | deploy del backend | Sul modello di `mito-crm-staging-storage`: l'argomento di `storage-prod.sh` e `BUCKET` di `deploy-prod.sh` |
| `<DA DEFINIRE: DSN di Sentry del backend>` | deploy del backend | `SENTRY_DSN` di `deploy-prod.sh`, che il servizio riceve come `NEXT_PUBLIC_SENTRY_DSN`: il DSN del progetto Vercel di prod |
| `<DA DEFINIRE: AUTH_ALLOWED_EMAILS di prod>` | deploy del backend | `AUTH_ALLOWED_EMAILS` di `deploy-prod.sh`. Può restare vuota: in prod nessun indirizzo entra se non è già nel database |
| `BACKEND_ORIGIN` | variabile dell'environment GitHub `production` (P1), letta da `deploy-production.yaml` (M12) | L'URL https del servizio, senza path: dove le rewrite di Vercel mandano `/api` (`apps/web/vercelOutput.ts`). Lo stampa `setup-ci-deploy-prod.sh` |
| `VITE_SENTRY_DSN` | variabile dell'environment GitHub `production` (P1), letta da `deploy-production.yaml` (M12) | Il DSN del progetto Sentry di prod, scritto nel build dell'app React. Senza, il workflow si ferma prima del build |
| `PROD_DB_REVIEWERS` | `setup-ci-deploy-prod.sh` (P1) | I login GitHub che approvano le migrazioni di prod (environment `production-db`), separati da spazi. Obbligatoria: lo script non ne presume nessuno |
| `<DA DEFINIRE: bucket d'archivio del dump finale>` | passi P3, F4 | Il piano vuole il dump finale archiviato. È `--archive-bucket` di `copy-supabase-to-prod.ts`, che non lo crea né ne cambia i permessi: va creato prima di P3, cifrato e leggibile solo da Leonardo |
| `<DA DEFINIRE: canale della finestra>` | tutti i passi | Dove si annunciano inizio e fine dei passi |

I valori `DA_DEFINIRE` in cima a `apps/api/gcp/deploy-prod.sh` (`INSTANCE_NAME`, `URL`, `BUCKET`, `SENTRY_DSN`, `AUTH_ALLOWED_EMAILS`) si scrivono in una PR su `dev` prima di P4, dopo P1, che dà l'URL. Finché ne manca uno lo script si ferma senza toccare niente. SendGrid in prod non serve: il link via email esiste solo con il login di prova (`packages/server/src/betterAuth/config.ts`), che in prod è spento, e `deploy-prod.sh` non passa secret `SENDGRID_*`.

### Il frontend su Vercel

Deciso il 2026-12-10: **un solo progetto Vercel**, `mito-micro-services`, che ha già il dominio `crm.dbmito.it`. La prod pubblica solo l'app React (`apps/web`): nessuna deployment di Next in prod, né sul dominio né senza.
- Il dominio non si sposta mai, quindi niente attesa per i certificati.
- Prima del go il rollback è la promozione della deployment di Next di oggi (Instant Rollback, R1): legge ancora Supabase, che è la sorgente dei dati fino al go. Le variabili di un progetto Vercel valgono solo per le deployment create dopo, e la finestra non ne cambia nessuna.
- Dopo il go si corregge in avanti (C1): la deployment di Next di oggi non è più un rollback, perché legge Supabase e non i dati scritti su Cloud SQL.
- Il workflow di prod (M12) punta il dominio sulla deployment nuova con `vercel alias set` a ogni deploy, anche con un Instant Rollback attivo, e controlla con l'API di Vercel dove punta.

## Cosa manca prima della prova

Gli script di prod stanno in `apps/api/gcp/`, sul modello di quelli dello staging. Dal 2026-12-10 sono tutti in `dev`. Quelli che prendono l'istanza, il bucket o i revisori come argomento si fermano senza: nessun valore di prod è scritto dentro, tranne in cima a `deploy-prod.sh` (sezione "Valori da definire").

| # | File | Sul modello di | Cosa fa |
|---|---|---|---|
| M1 | `apps/api/gcp/setup-prod.sh <istanza> <tipo>` | `setup-staging.sh` | **Fatto** ([PR #167](https://github.com/omardeangelis/mito-micro-services/pull/167)). Le risorse di prod: service account `mito-crm-prod` e servizio Cloud Run `mito-crm-prod` (immagine di esempio di Google, pubblico con `--no-invoker-iam-check` come lo staging); scheduler `mito-crm-scheduler-prod` con i 6 job `mito-crm-prod-*` creati in pausa (i 5 dei cron e `convert-contact-states`); l'istanza Cloud SQL (Postgres 15, Enterprise, `--availability-type=REGIONAL`, backup alle 03:00 UTC, PITR di 7 giorni, protezione dalla cancellazione). Nessun secret: li creano gli script che seguono, ognuno con il suo lettore. Si può rilanciare: salta le risorse che ci sono già (il servizio non torna all'immagine di esempio, i job restano come sono). Stampa l'URL del servizio |
| M2 | `apps/api/gcp/create-prod-db-user.mjs <istanza>` | `create-staging-db-user.mjs` | **Fatto** (#167). L'utente `mito_app` dell'istanza di prod, password solo nel secret `PROD_CLOUDSQL_MITO_APP_PASSWORD`. Si ferma se il secret c'è già |
| M3 | `apps/api/gcp/prod-db-access.sh <istanza>` | `staging-db-access.sh` | **Fatto** (#167). `cloudsql.client` a `mito-crm-prod` con la condizione sull'istanza, lettura del secret della password |
| M4 | `apps/api/gcp/login-prod.sh` | `login-staging.sh` | **Fatto** (#167). I secret `PROD_AZURE_AD_CLIENT_ID`, `PROD_AZURE_AD_CLIENT_SECRET`, `PROD_AZURE_AD_TENANT_ID` e `PROD_BETTER_AUTH_SECRET` (nuovo, almeno 32 caratteri), chiesti senza eco. L'opzione `--sendgrid` non si usa: `deploy-prod.sh` non passa SendGrid |
| M5 | `apps/api/gcp/storage-prod.sh <bucket>` | `storage-staging.sh` | **Fatto** (#167). Il bucket GCS di prod (UBLA, nessun accesso pubblico), CORS solo su `https://crm.dbmito.it`, `export/` cancellato da GCS dopo un giorno, lettura e scrittura solo a `mito-crm-prod`. Un secondo giro si ferma al bucket, che c'è già |
| M6 | `apps/api/gcp/setup-import-queue.sh prod` | `setup-import-queue.sh` | **Fatto** (#167): l'ambiente è l'argomento (senza, staging). La coda `mito-crm-prod-import` e il service account `mito-crm-import-tasks-prod` |
| M7 | `apps/api/gcp/slack-webhook-prod.sh` | `slack-webhook-staging.sh` | **Fatto** (#167). Il secret `PROD_CRON_SLACK_WEBHOOK_URL` per `#mito-cron-prod`, dato subito al servizio con una revisione nuova |
| M8 | `PROD_DB_REVIEWERS="<login> <login>" sh apps/api/gcp/setup-ci-deploy-prod.sh` | `setup-ci-deploy.sh` | **Fatto** ([PR #168](https://github.com/omardeangelis/mito-micro-services/pull/168)). Dopo `setup-prod.sh`, con `gh` di un amministratore del repo. Gli environment GitHub `production` e `production-db` (solo `main`; `production-db` con i revisori di `PROD_DB_REVIEWERS`); il pool WIF `github-prod` con il solo provider `mito-crm-prod` (solo `refs/heads/main` del repo); il deployer `mito-crm-deployer-prod`, con `iam.serviceAccountUser` su `mito-crm-prod` e nessun ruolo su tutto il progetto; il repository di immagini `mito-crm-prod` (restano le ultime 20, le altre si cancellano dopo 90 giorni); il job `mito-crm-prod-migrate`. Stampa le variabili dell'environment `production`. La parte GCP si ferma alla prima risorsa che c'è già |
| M9 | `apps/api/gcp/setup-deploy-backup-prod.sh <istanza>` | `setup-deploy-backup.sh` | **Fatto** (#168). Il ruolo `mitoProdBackupCreator` al deployer di prod, solo sull'istanza di prod: crea e legge i backup, non li ripristina né li cancella |
| M10 | `apps/api/gcp/deploy-prod.sh <immagine>@sha256:<digest>` | `deploy-staging.sh` | **Fatto** ([PR #169](https://github.com/omardeangelis/mito-micro-services/pull/169)). Il deploy per digest sul servizio di prod, con gli stessi passi dello staging (backup con `BACKUP=1`, job delle migrazioni, revisione senza traffico, `/health` sull'URL del tag, poi il traffico) e l'etichetta `deployed-sha` con `COMMIT_SHA`. Cambia rispetto allo staging: niente `AUTH_TEST_LOGIN`, niente `NEXT_PUBLIC_APP_ENV=staging`; `VERCEL_ENV=production`, `NEXT_PUBLIC_SENTRY_DSN`, `CRON_REPORT_ENV=prod`, `BETTER_AUTH_URL=https://crm.dbmito.it`, `BETTER_AUTH_ALLOWED_HOSTS=crm.dbmito.it`, `--min-instances=1`. Nessun secret `PROD_SENDGRID_*`, `PROD_SUPABASE_*` o `PROD_NEXTAUTH_SECRET`. I valori `DA_DEFINIRE` in cima vanno scritti in una PR prima di P4: finché mancano lo script si ferma |
| M11 | `apps/api/gcp/build.sh mito-crm-prod` | `build.sh` | **Fatto** (#168): il repository è l'argomento (senza, staging), e lo script stampa il comando di `deploy-prod.sh` con il digest. Serve per l'immagine di prova di T-7 e di T-1 |
| M12 | `.github/workflows/deploy-production.yaml`, riscritto | `deploy-staging.yaml` | **Fatto** (#168). A ogni push su `main`, un deploy alla volta e mai interrotto (`concurrency` senza `cancel-in-progress`): CI; piano delle migrazioni contro l'etichetta `deployed-sha` della revisione che serve il traffico di prod (`plan-migrations.ts` con `DEPLOY_ENVIRONMENT=prod`); approvazione nell'environment `production-db`, solo se ci sono migrazioni; `deploy-prod.sh` (con il backup solo se ci sono migrazioni); l'app React sul dominio (`pnpm web:build` con `VERCEL_ENV=production`, `VITE_SENTRY_DSN` e, se c'è, `SENTRY_AUTH_TOKEN`, senza `VITE_APP_ENV` e `VITE_AUTH_TEST_LOGIN`; `pnpm exec tsx apps/web/vercelOutput.ts "$BACKEND_ORIGIN"`; `vercel deploy --prebuilt --prod`; `vercel alias set` su `crm.dbmito.it` e controllo con l'API); messaggio su Slack in ogni caso. Nessuna deployment di Next. Prima del build controlla il progetto Vercel: `BACKEND_ORIGIN` e `VITE_SENTRY_DSN` impostate, progetto diverso da quello dello staging, `crm.dbmito.it` suo dominio, verificato, sull'ambiente Production, senza redirect. Il merge `dev` → `main` lo avvia |
| M13 | `pnpm exec tsx apps/api/gcp/copy-supabase-to-prod.ts --instance <istanza> --archive-bucket <bucket> [--replace]` | `copy-dev-to-staging.mjs` | **Fatto** ([PR #170](https://github.com/omardeangelis/mito-micro-services/pull/170)). Con Docker acceso, `gcloud` e `cloud-sql-proxy`. Legge la prod solo da `.env.prod.local`, e si ferma se esiste `.env.production.local`. Il `TimeZone` del database di Supabase, letto dalla sorgente → `pg_dump` 15 dall'host diretto, tramite un relay su 127.0.0.1 → dimensione e md5 del dump, e il suo caricamento in `gs://<bucket>/supabase-prod-<stamp>.dump` mentre gira il restore → `mito` creato se manca (di `mito_app`, password da `PROD_CLOUDSQL_MITO_APP_PASSWORD`, Auth Proxy su 127.0.0.1:54331), con lo stesso `TimeZone`; se ha già delle tabelle si ferma, salvo `--replace` → `pg_restore` → `ANALYZE` → `pnpm db:copy-check:prod` (M14) → md5 dell'oggetto caricato. Il dump locale si cancella solo se l'oggetto ha lo stesso md5; altrimenti resta sul Mac e lo script ne stampa il percorso. Il bucket non lo crea |
| M14 | `pnpm db:copy-check:prod [copia]` (`src/server/db/scripts/runCopyCheck.ts` con `NODE_ENV=production`) | `db:copy-check:dev` | **Fatto** (#170). La sorgente è la prod, letta solo da `.env.prod.local` tramite `loadEnv`; la copia deve stare su questa macchina (127.0.0.1, come l'Auth Proxy), con la password in `PGPASSWORD`. Lo lancia solo Leonardo, mai un agente (regola di `AGENTS.md` su `NODE_ENV=production`); `copy-supabase-to-prod.ts` lo lancia da sé |
| M15 | `pnpm exec tsx apps/api/gcp/supabase-prod-readonly.ts on\|off\|check [--target prod\|dev]` | — | **Fatto** (#170). Mette Supabase in sola lettura e chiude le connessioni (`on`), lo rimette scrivibile (`off`), o guarda soltanto (`check`). Sempre dall'host diretto, mai dal pooler: ogni connessione è un backend suo, e il controllo vede l'impostazione nuova. `on` e `off` finiscono con il controllo, in una sessione nuova, ed escono con 1 se non è quello atteso. `--target prod` (il predefinito) legge solo `.env.prod.local`; `--target dev` legge `.env.development.local`, per la prova su staging. Nessuna credenziale sullo schermo. L'SQL è al passo F3 |
| M16 | `POST /internal/sentry-check` (`apps/api/src/sentryCheck.ts`) | — | **Fatto** (#169). Fuori da `/api`, quindi nessuna rewrite di Vercel ci arriva; accetta solo il token OIDC dello scheduler di prod, come i cron. Manda a Sentry un errore `SentryCheck` con `ErrorReporter`, la strada dei fallimenti dei cron, e aspetta al più 5 s che parta. Risponde `{"reported":true,"sentry":"sent"}` (o `"timeout"`, o `"off"` se Sentry è spento); 401 senza un token valido; 503 senza `CRON_OIDC_*`. Il comando è al passo F9 |

**Nota sulle variabili richieste dal backend (M10).** Risolta con la #169 e la #166. Il backend importa `@mito/env`, che valida le variabili all'avvio. `NEXTAUTH_SECRET` e `NEXTAUTH_URL` non esistono più (PR D). `SENTRY_AUTH_TOKEN` lo vuole solo `next.config.js`, nel build di produzione di Next. `SUPABASE_KEY` e `NEXT_PUBLIC_SUPABASE_URL` servono solo senza `GCS_BUCKET`, cioè con lo storage su Supabase. Con `VERCEL_ENV=production` il backend di prod richiede le tre variabili di Azure e `NEXT_PUBLIC_SENTRY_DSN`; better-auth vuole `BETTER_AUTH_SECRET` (almeno 32 caratteri) e `BETTER_AUTH_URL`; il database `SUPABASE_DB_CONNECTION_STRING` e `SUPABASE_MITO_PSW`. `deploy-prod.sh` li passa tutti.

## Prerequisiti

Tutti spuntati prima di fissare la data.

- [ ] Go/no-go di S6 con la sua checklist ([[chore/migrazione-gcp]]), tranne la voce "finestra provata su staging", che si chiude con la sezione "Prova su staging".
- [ ] Fase 3 della roadmap finita.
- [x] PR D di better-auth in `dev` (T11): [PR #166](https://github.com/omardeangelis/mito-micro-services/pull/166) del 2026-12-10, unita prima di G2 per decisione di Leonardo.
- [ ] G2 confermato da Leonardo, sullo staging finale (con la PR D già dentro).
- [x] M1–M12 e M16 in `dev`, con i gate di CI verdi: PR #167, #168, #169 del 2026-12-10.
- [x] M13–M15 in `dev`, con i gate di CI verdi: [PR #170](https://github.com/omardeangelis/mito-micro-services/pull/170) del 2026-12-10.
- [ ] I valori `DA_DEFINIRE` di `deploy-prod.sh` in `dev` (sezione "Valori da definire").
- [ ] Le risorse di prod create (T-7, passo P1) e la prova della prod fatta (T-7, passo P3).
- [ ] La prova su staging fatta, con i tempi scritti.
- [ ] Nessun aggiornamento di dipendenze nel rilascio ([[chore/manutenzione-dipendenze]]).
- [x] Le decisioni aperte di [[chore/migrazione-gcp]] sul frontend, chiuse il 2026-12-10: un solo progetto Vercel, e in prod solo l'app React, statica, senza funzioni. Il limite di 12 funzioni del piano Hobby riguardava la deployment di Next, che in prod non c'è più.
- [ ] Webhook Slack di `#mito-cron-prod`.
- [ ] Budget alert sul progetto `mito-crm`.
- [ ] Il rate limit di better-auth dietro la rewrite di Vercel e Cloud Run verificato su staging (TD14 di [[chore/roadmap-nuovo-stack]]).
- [ ] La copia della prod nello staging (S5 di [[chore/migrazione-gcp]]) e la prova del committente sullo staging. Prima della prova il committente deve poter aprire `https://staging-crm.dbmito.it`, che oggi risponde 302 verso `vercel.com/sso-api`: la Deployment Protection di Vercel è accesa su "All Deployments" ([[chore/staging-vercel]]). Leonardo la spegne per il dominio di produzione del progetto di staging, o la restringe alle deployment di preview. Il passo "Check the staging project" di `deploy-staging.yaml` vuole "All Deployments" e altrimenti ferma il deploy: va cambiato insieme, con una PR. Leonardo controlla anche che `https://staging-crm.dbmito.it/api/auth/callback/microsoft` sia un redirect URI dell'app Azure dello staging.
- [ ] Il collaudo dei dati veri su staging, prima della prova del committente: lo sweep delle home prima e dopo `convert-contact-states`, il controllo dell'import non-wave e le decisioni aperte (sezione "Collaudo dei dati veri su staging" di [[chore/migrazione-gcp]]).

## T-7: preparazione

| # | Cosa | Chi | Comandi e controlli |
|---|---|---|---|
| P1 | Risorse di prod | L (il passo 8 vuole anche `gh` di un amministratore del repo, e le variabili del passo 9 le imposta un amministratore) | Nell'ordine, con `TIPO` e `BUCKET` della sezione "Valori da definire": 1. `sh apps/api/gcp/setup-prod.sh $ISTANZA $TIPO` (crea i 6 job dello scheduler in pausa; stampa l'URL del servizio, che diventa `URL`; si può rilanciare); 2. `node apps/api/gcp/create-prod-db-user.mjs $ISTANZA`; 3. `sh apps/api/gcp/prod-db-access.sh $ISTANZA`; 4. `sh apps/api/gcp/login-prod.sh` (le tre variabili di Azure e `BETTER_AUTH_SECRET` di almeno 32 caratteri; senza `--sendgrid`, perché `deploy-prod.sh` non passa SendGrid); 5. `sh apps/api/gcp/storage-prod.sh $BUCKET`; 6. `sh apps/api/gcp/setup-import-queue.sh prod`; 7. `sh apps/api/gcp/slack-webhook-prod.sh`; 8. `PROD_DB_REVIEWERS="<login> <login>" sh apps/api/gcp/setup-ci-deploy-prod.sh`, poi `sh apps/api/gcp/setup-deploy-backup-prod.sh $ISTANZA`; 9. le variabili dell'environment GitHub `production` che `setup-ci-deploy-prod.sh` stampa: `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_DEPLOYER_SERVICE_ACCOUNT`, `BACKEND_ORIGIN` (uguale a `URL`) e `VITE_SENTRY_DSN`, più il secret facoltativo `SENTRY_AUTH_TOKEN` (le source map dell'app React su Sentry). Nessun secret di Supabase o di NextAuth in prod. Controllo: `gcloud scheduler jobs list --project=$P --location=$R` mostra i 6 job `mito-crm-prod-*` in `PAUSED`; `gh variable list --env production --repo $REPO` mostra le quattro variabili |
| P2 | Redirect Azure di prod (G3) | L o O, chi amministra l'app su Entra ID | Aggiungere `https://crm.dbmito.it/api/auth/callback/microsoft` alla registrazione dell'app di prod. Il redirect di oggi (`.../callback/azure-ad`) resta fino alla fine delle dismissioni |
| P3 | Prova della prod (checklist di S6) | L | `pnpm exec tsx apps/api/gcp/copy-supabase-to-prod.ts --instance $ISTANZA --archive-bucket <bucket d'archivio> --replace`, **senza** sola lettura: misura dump, restore e verifica. La verifica deve dire "Identico". Scrivere dimensione del dump e tempi: sono la stima del passo F4 |
| P4 | Deploy di prova del backend | L | Prima: i valori `DA_DEFINIRE` di `deploy-prod.sh` in `dev` (sezione "Valori da definire"). Poi, da un checkout pulito di `origin/dev`: `sh apps/api/gcp/build.sh mito-crm-prod` (M11), che stampa il comando, e `COMMIT_SHA=$(git rev-parse HEAD) sh apps/api/gcp/deploy-prod.sh <immagine>@sha256:<digest>`. Applica le migrazioni sulla copia di P3 e porta su la revisione. Controlli: `curl -fsS $URL/health` → `{"ok":true}`; `curl -fsS $URL/api/auth/get-session` → `null`; `curl -s -o /dev/null -w '%{http_code}\n' -X POST $URL/internal/sentry-check` → 401. Nessun traffico arriva: il dominio non ha ancora le rewrite |
| P5 | Conversione di prova (esiti-richiami-stati) | O | Sulla copia di P4: il passo F8. I conteggi sono l'ordine di grandezza atteso per la finestra |
| P6 | Query di controllo degli account (G3) | L | Sul database di prod, in sola lettura (o sulla copia di P3). Se i conteggi non sono zero, si decide con Leonardo come ricollegare quegli utenti prima della finestra ([[specs/crm/auth-better-auth/PLAN]], T2) |
| P7 | Chiamate senza operatore (MINOR v8 di [[specs/crm/esiti-richiami-stati/REPORT]]) | L esegue, O decide | Sulla copia di P3. Se zero, il rilievo si chiude |
| P8 | Avviso a Rosario (OQ5) | O | Chiamate e tassi salgono: due «Non risponde» di fila oggi sono una chiamata, da ora due; i tassi senza chiamate non si mostrano più come 0% |
| P9 | Avviso agli utenti | O | Data e ora della finestra; il CRM non sarà disponibile; dopo, tutti rientrano con Microsoft (le sessioni di oggi non valgono più, AC20 di better-auth) |
| P10 | Il progetto Vercel di prod | chi ha accesso a Vercel | Nessuna variabile da aggiungere o togliere: in prod non c'è una deployment di Next, e l'app React legge solo `VITE_SENTRY_DSN` e `BACKEND_ORIGIN` dall'environment GitHub `production` (P1). Controllo, lo stesso che il workflow fa prima del build: `crm.dbmito.it` è un dominio del progetto `mito-micro-services`, verificato, sull'ambiente Production, senza redirect (progetto → Settings → Domains) |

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
| Q4 | Migrazioni che il rilascio porta | L | `DEPLOYED_SHA=$(git rev-parse origin/main) DEPLOY_ENVIRONMENT=prod npx --yes tsx@4.23.15 apps/api/gcp/plan-migrations.ts` (senza `SLACK_WEBHOOK_URL` non scrive su Slack; senza `DEPLOY_ENVIRONMENT` il riepilogo dice "staging"). Rileggere l'SQL di ognuna. Il journal: `when` crescente, `prevId` di ogni snapshot uguale all'`id` della precedente |
| Q5 | Immagine e revisione di prod su `SHA` | L | Il passo P4 con `SHA`: `sh apps/api/gcp/build.sh mito-crm-prod` su un checkout pulito di `SHA`, poi `COMMIT_SHA=$SHA sh apps/api/gcp/deploy-prod.sh $IMMAGINE` sulla copia di prova, con `IMMAGINE=europe-west3-docker.pkg.dev/mito-crm/mito-crm-prod/mito-api@sha256:<digest>`. `COMMIT_SHA` mette l'etichetta `deployed-sha` alla revisione: il piano del workflow in F6 confronta le migrazioni con quella. Senza, il piano le elencherebbe tutte e chiederebbe un'approvazione per applicarne 0. Il job delle migrazioni resta con l'immagine di `SHA`, per F5 |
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
- **Comandi:** `pnpm exec tsx apps/api/gcp/supabase-prod-readonly.ts on` (M15). Lo script esegue, sull'host diretto di prod, mai sul pooler:

  ```sql
  -- on, in una transazione READ WRITE: le transazioni nuove del ruolo dell'app sono in sola lettura
  ALTER ROLE postgres SET default_transaction_read_only = on;
  -- chiude le connessioni aperte del ruolo: il pooler le riapre in sola lettura
  SELECT pg_terminate_backend(pid) FROM pg_stat_activity
  WHERE usename = 'postgres' AND pid <> pg_backend_pid()
    AND backend_type = 'client backend';

  -- il controllo, in una sessione nuova (anche da solo, con check)
  SHOW default_transaction_read_only;                       -- on
  UPDATE "mito-deutsche_customers" SET id = id WHERE false; -- deve fallire
  SELECT count(*) FROM pg_stat_activity
  WHERE usename = 'postgres' AND pid <> pg_backend_pid() AND state = 'active';
  ```

  `ALTER ROLE` e non `ALTER DATABASE`: un ruolo può sempre cambiare le proprie impostazioni, mentre il permesso per `ALTER DATABASE` su Supabase non è provato (B6). In più la verifica della copia confronta le impostazioni del database (`pg_db_role_setting` con `setrole = 0`) e non quelle del ruolo: con `ALTER DATABASE` direbbe "Diverso".
- **Atteso:** la riga "default_transaction_read_only = on; scrittura rifiutata; 0 sessioni attive oltre a questa", uscita 0. L'app Next di oggi mostra errori a ogni salvataggio: è previsto.
- **Tempo:** `__ min`.
- **Stop:** uscita 1 (non è in sola lettura), o sessioni attive anche dopo due `check` (`pnpm exec tsx apps/api/gcp/supabase-prod-readonly.ts check`). Si torna indietro con `off` (R2).

### F4. Dump, restore e verifica (passo 2 della fase P)

- **Chi:** L.
- **Comandi:**

  ```sh
  pnpm exec tsx apps/api/gcp/copy-supabase-to-prod.ts --instance $ISTANZA \
    --archive-bucket <bucket d'archivio> --replace
  ```

  Lo script (M13) fa, in fila: il `TimeZone` del database di Supabase; `pg_dump -Fc --schema=public --schema=drizzle --no-owner --no-privileges` dall'host diretto della prod, con `pg_dump` 15; dimensione e md5 del dump, e il suo caricamento nel bucket d'archivio mentre gira il restore; `mito` con lo stesso `TimeZone` (`ALTER DATABASE mito SET TimeZone`); `pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error` nel database `mito` dell'istanza di prod, via Auth Proxy; `ANALYZE`; `pnpm db:copy-check:prod` (M14); l'md5 dell'oggetto caricato.
- **Atteso:** "Identico: <n> tabelle, <n> righe, <n> sequenze, stesso schema", con numeri vicini a quelli di P3; poi "Dump archiviato: gs://…, <dimensione>, md5 <hex>", da scrivere nel canale.
- **Tempo:** `__ min` (P3: `__ min`).
- **Stop:** "Diverso", un errore di `pg_restore`, o un tempo oltre il doppio di P3. Si può rilanciare lo script: Supabase è ancora in sola lettura e la copia ricomincia da capo. Se il dump non è archiviato, lo script lo dice, esce con 1 e stampa dove resta sul Mac: caricarlo a mano nel bucket d'archivio, poi cancellarlo.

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
- **Atteso:** nel log del job `Migrations applied: <n>`, con `n` uguale al numero di Q4. Il piano del workflow in F6 dirà quindi 0, senza approvazione. Poi, via Auth Proxy:

  ```sql
  SELECT count(*) FROM drizzle.__drizzle_migrations;            -- prima + n
  SELECT count(*) FROM "mito-deutsche_auth_account";            -- gli account Azure copiati
  SELECT * FROM "mito-deutsche_app_milestone";                  -- calls_registry, se c'è la spec
  ```

- **Tempo:** `__ min`.
- **Stop:** il job fallisce (anche con "Migrations out of order"). Niente correzioni a mano sul database: rollback prima del go.

### F6. Merge `dev` → `main` e deploy (passo 4 della fase P)

- **Chi:** O fa il merge (tramite Claude, con il controllo delle migrazioni); L e chi ha accesso a Vercel seguono il deploy. Un revisore dell'environment `production-db` è pronto, se il piano chiede un'approvazione.
- **Comandi:**

  ```sh
  git log --oneline origin/dev..origin/main        # vuoto
  gh pr merge <numero della PR di Q6> --repo $REPO --merge
  gh run watch --repo $REPO "$(gh run list --repo $REPO --workflow deploy-production.yaml --limit 1 --json databaseId -q '.[0].databaseId')"
  ```

  Il workflow (M12) fa, in fila: CI; piano delle migrazioni contro `deployed-sha` della revisione di Q5 (deve dire 0, già applicate in F5, quindi niente approvazione); backend di prod con `deploy-prod.sh` (niente backup senza migrazioni, migrazioni: 0, revisione nuova, `/health`, traffico); l'app React **sul dominio**, con `vercel alias set` e il controllo dell'API di Vercel; il messaggio su Slack. Nessuna deployment di Next.

  Se il workflow si ferma, gli stessi passi a mano:

  ```sh
  COMMIT_SHA=$(git rev-parse origin/main) sh apps/api/gcp/deploy-prod.sh $IMMAGINE
  # l'app React sul dominio
  rm -rf .vercel && vercel pull --yes --environment=production && rm -f .vercel/.env.*
  VERCEL_ENV=production VITE_SENTRY_DSN=<DSN di prod> pnpm web:build
  pnpm exec tsx apps/web/vercelOutput.ts "$URL"
  vercel deploy --prebuilt --prod                   # → URL_REACT
  vercel alias set $URL_REACT crm.dbmito.it
  ```

- **Atteso:** run verde; `URL_REACT` scritto nel canale; `vercel inspect crm.dbmito.it` mostra la deployment dell'app React.
- **Tempo:** `__ min` (la run di staging: `__ min`).
- **Stop:** un job rosso. Il backend fallito lascia il traffico sulla revisione di prima, che nessuno usa ancora. Un'app React non deployata lascia il dominio su Next di oggi.

### F7. Controlli del backend e del dominio

- **Chi:** L.
- **Comandi:**

  ```sh
  curl -fsS $URL/health
  gcloud run services describe $SVC --project=$P --region=$R \
    --format='yaml(spec.template.spec.containers[0].env)' | grep -E 'VERCEL_ENV|APP_ENV|AUTH_TEST_LOGIN|BETTER_AUTH_URL|GCS_BUCKET|CRON_REPORT_ENV|NEXT_PUBLIC_SENTRY_DSN'
  curl -fsS $DOMINIO/api/auth/get-session
  curl -sI $DOMINIO/ | grep -iE 'x-frame-options|x-content-type-options|cache-control'
  curl -s -o /dev/null -w '%{http_code}\n' -X POST $URL/internal/cron/priority
  curl -s -o /dev/null -w '%{http_code}\n' -X POST $URL/internal/sentry-check
  ```

- **Atteso:** `{"ok":true}`; `VERCEL_ENV=production`, nessun `APP_ENV` né `AUTH_TEST_LOGIN`, `BETTER_AUTH_URL=https://crm.dbmito.it`, il bucket di prod, `CRON_REPORT_ENV=prod`, il DSN di Sentry presente; `get-session` risponde `null` e la richiesta compare nei log di Cloud Run; `X-Frame-Options: DENY` e gli altri header di `apps/web/vercelOutput.ts`; il cron e il controllo di Sentry senza token rispondono 401.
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
- **Comandi:** l'errore forzato di M16, con il token OIDC dello scheduler di prod: un job usa e getta, lanciato una volta e cancellato.

  ```sh
  J=mito-crm-prod-sentry-check
  gcloud scheduler jobs create http $J --project=$P --location=$R \
    --schedule="0 0 1 1 *" --time-zone=UTC --http-method=POST \
    --uri=$URL/internal/sentry-check \
    --oidc-service-account-email=mito-crm-scheduler-prod@mito-crm.iam.gserviceaccount.com \
    --oidc-token-audience=$URL --attempt-deadline=60s --max-retry-attempts=0
  gcloud scheduler jobs run $J --project=$P --location=$R
  gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=$SVC AND httpRequest.requestUrl:\"/internal/sentry-check\"" \
    --project=$P --limit=1 --freshness=10m --format='value(httpRequest.status)'   # 200
  gcloud scheduler jobs delete $J --project=$P --location=$R --quiet
  ```

  In alternativa, se L ha `roles/iam.serviceAccountTokenCreator` sul service account dello scheduler (nessuno script lo dà), la risposta si legge direttamente:

  ```sh
  curl -s -X POST -H "Authorization: Bearer $(gcloud auth print-identity-token \
    --impersonate-service-account=mito-crm-scheduler-prod@mito-crm.iam.gserviceaccount.com \
    --audiences=$URL --include-email)" $URL/internal/sentry-check
  ```

- **Atteso:** risposta 200, `{"reported":true,"sentry":"sent"}`. In Sentry una issue `SentryCheck` "Sentry check of the backend (runbook-finestra-prod, F9): not a fault", Environment `production`, con `details.check` = `sentry`: la si segna risolta. `"sentry":"off"` vuol dire `VERCEL_ENV` o il DSN mancanti (F7); `"timeout"` che l'evento era ancora in coda dopo 5 s.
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
- **Comandi:** messaggio agli utenti: il CRM è di nuovo disponibile, si rientra con Microsoft. Nel canale: l'ora del go, i tempi di ogni passo, `URL_NEXT_OGGI`, `URL_REACT`, la revisione di Cloud Run, l'id del backup di F5, md5 del dump.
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

   Controllo: il login di oggi (NextAuth, `azure-ad`) funziona. Un Instant Rollback ferma l'assegnazione automatica del dominio alle deployment nuove, ma il workflow di prod nuovo (M12) forza l'alias a ogni deploy: fino a R4 nessun push su `main`, che riporterebbe il dominio sull'app React.
2. **R2. Supabase di nuovo scrivibile** (L): `pnpm exec tsx apps/api/gcp/supabase-prod-readonly.ts off`, che esegue

   ```sql
   BEGIN READ WRITE;
   ALTER ROLE postgres RESET default_transaction_read_only;
   COMMIT;
   ```

   e poi il controllo in una sessione nuova. Atteso: "default_transaction_read_only = off; scrittura accettata", uscita 0. Poi un salvataggio dall'app di oggi riesce.
3. **R3. Vercel: niente da togliere.** La finestra non aggiunge variabili al progetto di prod (P10).
4. **R4. `main` com'era** (O, tramite Claude): `git revert -m 1 <commit del merge>` in una PR su `main`, così un hotfix parte dal codice di oggi. Il push su `main` avvia il workflow del commit del revert, cioè il `deploy-production.yaml` di oggi (solo Next, su Supabase): quel workflow non fa `vercel alias set`, quindi con l'Instant Rollback di R1 la sua deployment non prende il dominio. Dopo il suo deploy si ricontrolla R1.
5. **R5. I cron di GitHub riaccesi** (O): `gh variable set ALERT_CRON_ENABLED --body true --repo $REPO`; se F12 era iniziato, `gh workflow enable` dei quattro.
6. **R6. Lo scheduler di prod in pausa** (L), se F12 era iniziato: `gcloud scheduler jobs pause mito-crm-prod-<job>` per i 5 job.
7. **R7. Il backend di prod resta com'è.** Nessuno lo raggiunge dal dominio. L'istanza Cloud SQL si riscrive alla prossima finestra con `--replace`.
8. **R8. Comunicazione** (O): agli utenti, il CRM è tornato com'era. Poi una nota con il passo fallito e la causa, e una data nuova.

**Tempo del rollback:** `__ min` (provato su staging: `__ min`).

## Correzione in avanti dopo il go

Dopo il go i dati nuovi stanno su Cloud SQL: tornare a Supabase li perderebbe. Si corregge in avanti.

- **C1. Solo il frontend.** In prod non c'è un'app Next verso il backend. Se l'app React ha un problema che blocca il lavoro, si corregge su `dev` → `main`, oppure si promuove una deployment precedente dell'app React (`vercel promote <URL>`): il deploy successivo del workflow riprende il dominio con `vercel alias set`. **Mai la deployment di Next di oggi (`URL_NEXT_OGGI`) dopo il go:** legge Supabase, che non ha i dati scritti su Cloud SQL.
- **C2. Il backend.** Una correzione su `dev` → PR → `main`, che il workflow (M12) porta in prod. A mano, se il workflow non va: `build.sh mito-crm-prod` e `COMMIT_SHA=<commit> sh apps/api/gcp/deploy-prod.sh <immagine>`. Una revisione nuova che non risponde lascia il traffico sulla precedente. Per tornare a una revisione: `gcloud run services update-traffic $SVC --project=$P --region=$R --to-revisions=<revisione>=100`.
- **C3. Una migrazione sbagliata.** Una migrazione nuova che corregge, mai a mano. Il restore del backup di F5 (`gcloud sql backups restore <id> --restore-instance=$ISTANZA --backup-instance=$ISTANZA --project=$P`, come in `apps/api/gcp/RESTORE-STAGING.md`) perde ogni scrittura degli utenti dopo il backup: solo se i dati sono rovinati e gli utenti non hanno ancora lavorato. Il PITR copre 7 giorni.
- **C4. Un cron.** Un job fallito si rilancia lo stesso giorno solo se è `rerunnable` (`priority`, `alert`, `delete-export`, `cleanup-task-event-log`, `convert-contact-states`): `resume` se in pausa, `gcloud scheduler jobs run mito-crm-prod-<job> --project=$P --location=$R`. `update` mai. I cron di GitHub non sono un ripiego: le loro rotte non sono sul backend.
- **C5. Il login.** Un utente che non entra: la query di P6 sul database di Cloud SQL, poi il ricollegamento deciso a T-7.

## Controlli dopo la finestra

| Quando | Cosa | Chi |
|---|---|---|
| La notte stessa | Su `#mito-cron-prod` i riepiloghi di `priority` (23:17 UTC), `alert` (23:47), `update` (00:17), `delete-export` (00:47), `cleanup-task-event-log` (01:17), tutti riusciti. Nessuna run dei workflow di GitHub | L |
| Il mattino dopo | Login e lavoro normale di qualche utente; errori su Sentry (backend e app React); 5xx nei log di Cloud Run; connessioni a Cloud SQL sotto il limite (`gcloud sql instances describe $ISTANZA --project=$P`, Monitoring). Il "chiamante mattutino sconosciuto" dei cron di prod ([[chore/migrazione-gcp]], Rischi): se chiama ancora `/api/cron/*`, nei log di Cloud Run compare un 404 | L e O |
| Il mattino dopo | `SELECT job, run_day, status, counters FROM "mito-deutsche_cron_run" ORDER BY started_at DESC LIMIT 10;` | L |
| La prima settimana | 7 notti verdi; nessun promote di una deployment precedente (C1); i numeri dell'export confrontati con Rosario, sapendo che le chiamate salgono (OQ5) | O |
| Dopo 2 settimane | Supabase non più necessario come riferimento: si archivia l'ultimo dump. Le dismissioni (fase 5 della roadmap) partono dopo 2–4 settimane di prod stabile, con la PR E di better-auth (T12) | L e O |

## Prova su staging

La prova chiude la voce "La finestra di prod provata su staging con il suo runbook e i tempi, compreso il rollback prima del go" del go/no-go di S6. Si fa con gli script di prod (M1–M16) dove esistono in una versione di staging, e con quelli di staging altrimenti. Lo staging non ha GitHub Actions di cron accesi, né Next: alcuni passi si provano solo in parte.

| Passo | Come si prova su staging | Attenzione |
|---|---|---|
| F1 | Uguale, con `dev` e `deploy-staging.yaml` | — |
| F2 | Solo la lettura: `gh variable list --repo $REPO`. La variabile `ALERT_CRON_ENABLED` è della prod: non si cambia | — |
| F3 | `pnpm exec tsx apps/api/gcp/supabase-prod-readonly.ts on --target dev`, poi `check --target dev` e `off --target dev`: **Supabase di sviluppo**, la sorgente della copia dello staging | Avvisare Omar prima: chi usa il database di sviluppo non salva per qualche minuto |
| F4 | `node apps/api/gcp/copy-dev-to-staging.mjs --replace` con sviluppo in sola lettura. I tempi veri della prod vengono da P3 | — |
| F5 | Backup on-demand e `gcloud run jobs execute mito-crm-staging-migrate --wait`. Il job risponde di solito `Migrations applied: 0`: la copia di S5 applica le migrazioni di `dev` prima di arrivare sullo staging. Il tempo vero delle migrazioni sui dati di prod è quello che S5 stampa ("Migrazioni di dev applicate: <n> (<s> s)") | Il job da solo misura solo il proprio giro |
| F6 | `gh workflow run deploy-staging.yaml --repo $REPO --ref dev` e i tempi della run. Il workflow di prod (M12) gira solo da `main` (gli environment `production` e `production-db` non fanno entrare altri branch): la prima volta è in finestra. `deploy-staging.yaml` ha gli stessi passi (piano, approvazione, deploy del backend, app React con l'alias) | — |
| F7 | Gli stessi `curl` su `$URL` dello staging e `https://staging-crm.dbmito.it`; sul servizio di staging le variabili attese sono quelle di staging | — |
| F8 | `resume`, `run`, `pause` di `mito-crm-staging-convert-contact-states`, conteggi su Slack e in `cron_run`. Si fa subito dopo la copia di S5, che porta sullo staging i dati di prod con gli stati vecchi: è la prova di F8 sui dati veri, con conteggi dello stesso ordine di quelli della finestra | Provare anche un secondo giro: deve convertire 0 righe |
| F9 | Gli stessi comandi con `mito-crm-staging-sentry-check`, `mito-crm-scheduler-staging@mito-crm.iam.gserviceaccount.com`, `SVC=mito-crm-staging` e l'URL dello staging. Su staging Sentry è spento per scelta (`apps/api/src/_test/instrument.test.ts`), quindi la risposta è `{"reported":true,"sentry":"off"}`: si provano la rotta, il token e i comandi, non l'arrivo su Sentry | Cancellare il job alla fine |
| F10 | Lo stesso smoke test su `https://staging-crm.dbmito.it` | — |
| F12 | `pause` e `resume` dei job `mito-crm-staging-*` di giorno, lontano dai loro orari | Rimetterli `ENABLED`: sono le notti del go/no-go |
| R1 | `vercel promote` della deployment precedente del progetto di staging, poi di nuovo l'ultima. Misurare quanto ci mette `staging-crm.dbmito.it` a cambiare | Togliere l'Instant Rollback alla fine: il prossimo deploy di staging se ne accorge (passo dell'alias), ma meglio non lasciarlo |
| R2 | `pnpm exec tsx apps/api/gcp/supabase-prod-readonly.ts off --target dev` (con F3) | — |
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
| F9 | | | L | | |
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
- **La sola lettura di Supabase.** Il piano cita `ALTER DATABASE`; la verifica della copia confronta le impostazioni del database, quindi direbbe "Diverso". Il runbook e `supabase-prod-readonly.ts` (M15) usano `ALTER ROLE`. Resta da provare su Supabase di sviluppo (F3 e R2 della prova su staging).
- **Next su staging.** Il criterio di S6 "nei log di Vercel non ci sono più query al DB" non si osserva più su staging, che dal 2026-10-28 ha solo l'app React.
- **`setup-staging.sh` come ricetta della prod.** Lo staging è nato da undici script, non da uno. `setup-staging.sh` non si rilancia (si ferma alla prima risorsa che c'è già, come dice il suo commento) e ha l'URL dello staging e i file in `/tmp` scritti dentro; il commento cita `create-staging-db.mjs`, che è `create-staging-db-user.mjs`. La prod non lo copia: ha gli script M1–M9, e `setup-prod.sh` si rilancia e legge l'URL dal servizio.

Chiuse il 2026-12-10:
- **Vercel.** Un solo progetto, solo l'app React in prod (decisione del 2026-12-10, "Il frontend su Vercel"), e `deploy-production.yaml` riscritto (M12): un merge `dev` → `main` non pubblica più Next su Supabase.
- **Next dopo la conversione.** In prod non c'è più un'app Next verso il backend: la spec esiti-richiami-stati, che vuole Next spento dopo la conversione, e la fase P ora coincidono, e la conversione non va rilanciata (C1).
- **Le variabili richieste dal backend in prod.** Risolte con la #169 e la #166 (nota di "Cosa manca").
- **`build.sh` e il provider WIF.** `build.sh` prende il repository come argomento (M11), e la prod ha un pool WIF suo che accetta solo `refs/heads/main` (M8).
- **Sentry.** La prova con un errore forzato ha la sua rotta, `/internal/sentry-check` (M16, F9).
- **La verifica e il dump** ([PR #170](https://github.com/omardeangelis/mito-micro-services/pull/170)). `runCopyCheck.ts` accetta anche la prod come sorgente (`db:copy-check:prod`, M14), e `copy-supabase-to-prod.ts` (M13) archivia il dump e cancella la copia locale solo quando l'oggetto archiviato ha il suo md5.
- **Lo scenario di S5** (#170). Il piano voleva un'istanza temporanea e un bucket di passaggio fra le risorse di prod. Finché la prod è su Supabase non c'è una risorsa GCP di prod dove clonarla: `copy-prod-to-staging.ts` tiene i dati grezzi solo sul Mac di Leonardo, in un Postgres 15 usa e getta, e sullo staging arriva solo la copia sanitizzata ([[chore/migrazione-gcp]], S5).
