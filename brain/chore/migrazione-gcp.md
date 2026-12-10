---
domain: platform
title: Backend, DB, storage e cron su GCP
type: piano
status: in_progress
last_updated: 2026-12-10
---

# Backend, DB, storage e cron su GCP

Decisioni del 2026-10-14, del 2026-10-18 e del 2026-10-19:

- DB, storage e cron passano da Supabase e GitHub Actions a Google Cloud.
- **Tutto il codice server esce dall'app Next.js e va in un backend su Cloud Run**, che espone le stesse API: le 76 procedure tRPC, le route REST di import ed export, l'auth e i cron. Next.js resta su Vercel come solo frontend.
- Lo storage passa da `gcs-storage-kit`, un kit riusabile ricavato da sevedemo-backend.
- **La PR7 del piano Contatti entra in questo piano** ([[specs/crm/sezione-contatti/PLAN]], D12 e D24): un Postgres 15 vero nella CI e in Docker, con un database locale `mito_local` costruito dalle migrazioni. Prima di B6 servono T7.1 e T7.1b, per provare migrazioni, dump e script di verifica senza toccare sviluppo.

Questo piano sostituisce le decisioni D8 e D9 (Railway) e la fase 2 (Express) di [[chore/migration_plan]].

## Principi

- **Prima tutto lo staging, poi la prod**, dopo un go/no-go con criteri scritti.
- **`dev` → `main` resta fermo fino al go/no-go** (conferma di Leonardo del 2026-10-26, prima del merge della catena dell'import su `dev`). L'import nuovo toglie il vecchio ([[specs/crm/import-pratiche/PLAN]], PR G #89): `main` non lo riceve prima dei test su staging (T12b).
- **Su staging un passo alla volta, ognuno acceso da una variabile d'ambiente; in prod tutto insieme, in una sola finestra** (R10 di [[chore/roadmap-nuovo-stack]], 2026-10-27). Fino ad allora anche la prod passava al backend un pezzo per volta (tRPC, REST, auth, cron, DB), mai due nella stessa notte.
- **Il backend ospita il codice esistente, non lo copia.** Importa gli stessi file di `src/server/**` e `src/app/api/**`: le modifiche di Omar valgono subito per entrambi e non c'è niente da tenere allineato a mano. I file si spostano fisicamente in `api/` solo alla fine, quando Next non li usa più, in un momento concordato con Omar.
- **Stesso contratto:** stessi path, stessi nomi di procedura, input, output e codici di errore. I test esistenti restano verdi con le stesse asserzioni.
- **Nessun dato perso:** dump verificato tabella per tabella, Supabase in sola lettura come rollback per almeno 2 settimane, dump finale archiviato.
- **Le variabili tengono il nome attuale** durante la migrazione. La rinomina viene dopo.
- **Mai aggiornamenti di dipendenze nella stessa release di un cutover** ([[chore/manutenzione-dipendenze]]).

## Lavorare in parallelo con Omar

- Prima di ogni task: `git fetch`, confronto con `origin/dev` e lettura delle PR aperte. Il 2026-10-18 il `dev` locale era 64 commit indietro.
- Branch brevi da `origin/dev`, PR piccole, `dev` unito nel branch prima di aprire la PR. Mai tenere un branch aperto per giorni.
- File caldi, da annunciare a Omar prima di toccarli: `package.json` e `pnpm-lock.yaml` (ogni dipendenza), `src/server/api/trpc.ts`, `src/trpc/server.ts`, `next.config.js`, `src/server/auth.ts`, `src/env.js`.
- Regole per il codice nuovo, da scrivere in `AGENTS.md` (le leggono anche gli agent di Omar) e da far rispettare con ESLint dove si può:
  - niente `next/*`, `next-auth` o `@/trpc/server` dentro `src/server/**` (eccezione temporanea: `src/server/auth.ts`);
  - le operazioni nuove sono procedure tRPC: niente nuove route handler né server action con logica dentro;
  - i servizi nuovi in Effect, con le dipendenze come `Context.Tag`.
- PR7 tocca `package.json`, `pnpm-lock.yaml`, `.github/workflows/ci.yml`, `vitest.config.ts` e `src/test/db.ts`; W1 tocca i primi due. Si fanno una alla volta, W1 per prima perché è già avviata.

## Architettura target

```
browser ──► crm.dbmito.it (Vercel: Next.js, solo frontend)
              │  rewrite beforeFiles: /api/trpc, /api/import, /api/export, /api/auth, /api/user
              ▼
            mito-api su Cloud Run (mito-crm-staging / mito-crm-prod, europe-west3) ──► Cloud SQL (socket Unix)
              ▲                                └─► GCS (gcs-storage-kit, ADC)
            Cloud Scheduler (OIDC) → /internal/cron/*  ──► Slack
```

- **Stesso dominio grazie alle rewrite di Vercel.** I cookie restano first-party, non serve CORS, l'URI di Azure non cambia e **non serve toccare il DNS**, che dipende da una società esterna. Le rewrite stanno in `beforeFiles`: le route esistenti di Next altrimenti avrebbero la precedenza. Si accendono solo se `BACKEND_URL` è impostata.
- **I server component e le server action** (16 + 11, tutti passano da `@/trpc/server`) chiamano il backend via HTTP, inoltrando il cookie, quando `BACKEND_URL` è impostata. Cambia `src/trpc/server.ts`, più chi legge il codice di un errore: via HTTP sta in `data`, non nel `TRPCError` di `cause` (in B2 solo `deleteMessage`; `readContactError` legge già le due forme). `revalidatePath` resta in Next.
- **Region `europe-west3`** (Francoforte), la stessa dell'attuale Supabase: nessun passo intermedio peggiora la latenza fra backend e DB.
- **Un solo progetto GCP, `mito-crm` ("Mito CRM"), con staging e prod affiancati come in sevedemo** (decisione di Leonardo, 2026-10-18). Li separano le risorse, non il progetto:
  - un servizio Cloud Run per ambiente, `mito-crm-staging` e `mito-crm-prod`, ciascuno con il proprio service account;
  - i segreti `STAGING_*` e `PROD_*`, mai senza prefisso, leggibili solo dal service account del proprio ambiente;
  - bucket e istanze Cloud SQL separati;
  - nessun ruolo di progetto ai service account dei servizi;
  - la prod si aggiorna solo da `main`.

  `mito-api` resta il nome del codice in `api/` e dell'immagine.

### Backend `mito-api`

- **Dove:** cartella `api/` nello stesso repo, senza spostare l'app Next. Dipendenze nel `package.json` della radice, così c'è un solo lockfile. Bundle con esbuild:
  - alias `@/` → `src/`;
  - condition `react-server`, così `server-only` non blocca il bundle;
  - alias `@sentry/nextjs` → un adattatore su `@sentry/node`.
- **HTTP: Hono** (`@hono/node-server`). Route handler e tRPC (`fetchRequestHandler`) usano già `Request`/`Response` standard: Hono li monta così come sono, mentre Express richiederebbe una conversione a ogni richiesta. I test esistenti già eseguono le route handler in Node, con `new NextRequest(url)`.
- **Contesto tRPC:** `createTRPCContext` riceve la sessione invece di chiamare `getServerAuthSession`. Next gli passa la sua, il backend la ricava dal cookie di NextAuth. Stessa forma: `{ user: { name, email, image, id }, expires }`.
- **Auth:** NextAuth v4 resta, ma eseguita nel backend: lo stesso `NextAuth(authOptions)` con la firma del Pages Router, adattata a `Request`/`Response` in `apps/api/src/auth.ts` (`next-auth/core` non è esportato dal pacchetto). Stesse tabelle, cookie, callback e provider (`azure-ad`): il client `next-auth/react` non si accorge di niente. Il passaggio ad Auth.js v5 è un'ondata a parte, dopo.
- **Cron (`apps/api/src/cron/`):** `POST /internal/cron/<job>` sul backend, fuori da `/api`, quindi nessuna rewrite di Vercel ci arriva. Lo chiama Cloud Scheduler con un token OIDC del suo service account. Il backend verifica firma di Google (solo RS256), scadenza, audience e email verificata del service account (`CRON_OIDC_AUDIENCE`, `CRON_OIDC_SERVICE_ACCOUNT`); senza le due variabili rifiuta ogni chiamata. Dentro:
  - **un run per job e giorno UTC**, nella tabella `cron_run`, con vincolo unico (job, giorno). Fa anche da lock: due chiamate insieme eseguono un run solo, e niente `pg_try_advisory_lock`, che con il pooler di Supabase resterebbe su una connessione condivisa. Una seconda chiamata nello stesso giorno risponde "già girato" e non esegue niente;
  - un run fallito si ripete lo stesso giorno ("Force run" dalla console) solo per i job che non fanno niente due volte. `update` mai: fa +1 all'età a ogni lancio;
  - zero retry nello scheduler, `TZ=UTC`;
  - `alert` riprende dentro il backend il ciclo di `alert.js` (chiamate fino a esaurire gli alert, nuovo tentativo sui falliti dopo 10 s);
  - riepilogo su Slack di ogni chiamata, riuscita, fallita o saltata, con soli conteggi (come il `cronReport` di sevedemo); i fallimenti vanno anche su Sentry;
  - i corpi dei job sono in `src/server/services/cron/`, usati anche dalle route di Next finché esistono.
  - **Orari UTC invariati:** priority 23:17, alert 23:47, customers e practices 00:17, pulizia export 00:47. In più la pulizia del registro alle 01:17, che nessun cron di GitHub lancia (conservazione 25 mesi, [[specs/crm/pagina-analisi/SPEC]] AC16). L'ordine conta: priority va prima di alert.
  - Cloud Monitoring avvisa su Slack se un job non parte o va in errore.
- **DB:** `postgres.js` come oggi. Su Cloud Run si collega via socket Unix (`INSTANCE_UNIX_SOCKET`, come sevedemo), in locale tramite Cloud SQL Auth Proxy. Pool fisso per istanza, `min-instances=1`.
- **Effect:** l'infrastruttura nuova (sessione, storage, verifica OIDC, report dei cron, Slack) è fatta di servizi Effect con un Layer ciascuno. Le route Hono restano async semplici e mappano gli errori in un punto solo.
- **Build e deploy (`apps/api/gcp/`):**
  - `build.sh` costruisce l'immagine con Cloud Build, come service account `mito-crm-build`. L'immagine va in Artifact Registry (`mito-crm`) con il commit come tag. Lo script si ferma se dovesse caricare un file `.env`, che `.gcloudignore` già esclude.
  - `deploy-staging.sh` la mette su `mito-crm-staging`, con i valori presi dai segreti.
  - `setup-staging.sh` registra le risorse create una volta sola, e fa da ricetta per la prod.
  - **Deploy automatico, da decidere:**
    - un trigger di Cloud Build collegato a GitHub, come in sevedemo (push su `dev` → staging, `main` → prod). Serve che Omar autorizzi l'app Cloud Build sul repo;
    - oppure GitHub Actions con Workload Identity Federation.

### Storage: `gcs-storage-kit`

Un progetto a sé (`~/Desktop/lavoro/gcs-storage-kit`), da copiare in ogni progetto che usa GCS. Si copia `src/` e si installano `effect` e `@google-cloud/storage`.

- **Interfaccia:** servizio Effect `Storage` con upload, download, exists, remove, removeByPrefix (rifiuta il prefisso vuoto), list, signedDownloadUrl e signedUploadUrl (V4).
- **Implementazioni:** Layer GCS, Layer in memoria per i test, facciata Promise per il codice senza Effect.
- **Configurazione** passata in modo esplicito. Credenziali: ADC su Cloud Run, oppure JSON del service account.
- **README** con i comandi gcloud: bucket con UBLA e Public Access Prevention, CORS, lifecycle, ruoli IAM (`storage.objectAdmin`, più `iam.serviceAccountTokenCreator` per firmare con le ADC).
- **Da sevedemo:** l'interfaccia Effect e gli errori tipizzati. Corretti tre difetti: errore lanciato all'import, dotenv caricato da un path sbagliato, `emptyBucket` che svuota tutto.
- **In MITO:**
  - l'upload dal browser passa a un URL firmato generato dal backend. Oggi usa la anon key di Supabase, che è nel bundle: chiunque abbia la chiave può caricare file;
  - il download resta lato server;
  - un Layer Supabase resta disponibile per la prod finché non si sposta lo storage, così le route REST possono passare al backend prima dello storage.

## Fasi

### Fase S — staging

| # | Cosa | Chi | Dipende da |
|---|---|---|---|
| S0 | Dominio `staging-crm.dbmito.it` (CNAME presso la società DNS). Serve solo per il collaudo finale e per Azure sullo staging | società DNS | — |
| S1 | Fondamenta GCP: progetto `mito-crm`, billing, API abilitate, Artifact Registry, Secret Manager, deploy automatico da GitHub, service account per ambiente, bucket GCS di staging | Leonardo (console, billing) + Opus (script `gcloud` versionati) | — |
| K | `gcs-storage-kit` | Haiku + review di Opus | — |
| T | Test di caratterizzazione di update, delete, cleanup e refreshPriorities | Haiku + review di Opus | — |
| B1 | `createTRPCContext` riceve la sessione (PR piccola, prima di tutto il resto) + scheletro di `api/`: Hono, tRPC montato, sessione dal cookie, health, Dockerfile, job di CI | Opus + Haiku | — |
| B2 | **Spike, il rischio maggiore:** `mito-api` su Cloud Run staging (ancora su Supabase di sviluppo), rewrite di Vercel per `/api/trpc`, `src/trpc/server.ts` via HTTP. Si verificano streaming (`httpBatchStreamLink`), cookie, timeout e dimensione del body attraverso la rewrite. Se la rewrite non regge: dominio `api.` (serve la società DNS) | Opus | S1, B1 |
| B3 | Route REST di import, export e `user` sul backend + storage con il kit (bucket GCS di staging) + upload con URL firmato | Opus + Haiku | B2, K |
| B4 | Auth: NextAuth v4 eseguita nel backend, rewrite di `/api/auth` con `BACKEND_AUTH`. Da qui Next non tocca più il DB. Codice fatto il 2026-10-20 (note di esecuzione) | Opus | B2 |
| B5 | Cron sul backend + Cloud Scheduler + Slack; poi vengono tolti i workflow cron di GitHub per lo staging | Opus + Haiku | T, B2 |
| W1 | Drizzle 0.45 / kit 0.31 ([[chore/manutenzione-dipendenze]]) | Haiku + review di Opus | — |
| PR7 | PR7 del piano Contatti: T7.1 (servizio `postgres:15` in CI e in Docker, harness `*.pg.test.ts` su un database `mito_test_<casuale>`, `PUSHED_SCHEMA` in un modulo suo) e T7.1b (`mito_local` con `db:local:up`, `db:local:reset` e `db:local:migrate`). T7.2 (concorrenza dei Contatti) e T7.1c (seeder di Contatti) restano a Omar, a bassa priorità | Opus (T7.1, T7.1b) + Omar (T7.2, T7.1c) | W1 |
| B6 | DB: Cloud SQL di staging, dump del DB Supabase di sviluppo, script di verifica, backend via socket Unix, locale via Auth Proxy. Fatti il 2026-10-20 istanza, copia e verifica (note di esecuzione); il backend passa a Cloud SQL dopo B4. Il login del backend è in `dev` dal 2026-10-27, con la [PR #90](https://github.com/omardeangelis/mito-micro-services/pull/90): `login-staging.sh` salva i secret `STAGING_AZURE_AD_*` e `STAGING_SENDGRID_*`, e `deploy-staging.sh` li passa con `AUTH_ALLOWED_EMAILS`. Poi si accende `BACKEND_AUTH`. Con better-auth (PR C2 di `brain/specs/crm/auth-better-auth/PLAN.md`) il deploy passa anche il secret `STAGING_BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (il frontend) e `AUTH_TEST_LOGIN=true`. Il secret va creato prima del merge della C2, con lo stesso valore del progetto Vercel di staging: `sh apps/api/gcp/login-staging.sh BETTER_AUTH_SECRET` chiede solo quello | Opus + Leonardo | B4, W1, PR7 (T7.1, T7.1b) |
| S5 | Copia prod → staging (sotto) | Opus + Leonardo | ok del committente |
| S6 | Osservazione per almeno 2 settimane, prove di rollback e di restore PITR → go/no-go | tutti | B1–B6 |

K, T, B1 e W1 partono subito e in parallelo. B2 aspetta solo S1. PR7 parte dopo W1, e prima di B6.

#### Staging: la conversione degli stati dei contatti (esiti-richiami-stati)

Il job `convert-contact-states` porta i contatti ai sei stati ([[specs/crm/esiti-richiami-stati/SPEC]], AC31; D11 e A4 del piano). Non ha un orario: `apps/api/gcp/setup-staging.sh` lo descrive con un orario segnaposto (1 gennaio) e lo mette in pausa, e si lancia a mano. Su staging lo crea e lo lancia Omar, dopo un giro di prova sulla copia dei dati. Il progetto è `mito-crm` e la regione `europe-west3`, come nello script:

```sh
# crea il job (se lo script non l'ha già fatto), poi lo mette in pausa
gcloud scheduler jobs create http mito-crm-staging-convert-contact-states \
  --project=mito-crm --location=europe-west3 --schedule="0 0 1 1 *" --time-zone=Etc/UTC \
  --uri=<URL del backend di staging>/internal/cron/convert-contact-states --http-method=POST \
  --oidc-service-account-email=<service account dello scheduler> --oidc-token-audience=<URL del backend di staging> \
  --attempt-deadline=30m --max-retry-attempts=0
gcloud scheduler jobs pause mito-crm-staging-convert-contact-states --project=mito-crm --location=europe-west3

# lancio a mano
gcloud scheduler jobs run mito-crm-staging-convert-contact-states --project=mito-crm --location=europe-west3
```

`<URL del backend di staging>` e il service account sono quelli di `setup-staging.sh` (`$URL`, `$SCHED`): meglio eseguire lo script, che li ha già. Il job risponde con i conteggi di quanto ha convertito (risposta della chiamata, da cercare nei log di Cloud Run).
- Il job **fallisce con `ConversionLeft`** se, dopo il giro, ci sono righe non convertite o rimaste da lavorare (`failed` o `remaining` maggiori di zero nell'errore): si guarda cosa resta, si corregge e si rilancia. Anche un giro fallito registra i conteggi di quanto ha convertito, in `cron_run.counters` e nel riepilogo su Slack. Il totale di un rilascio è quindi la somma dei giri del giorno.
- Si può **rilanciare con `run` anche lo stesso giorno UTC**: la guardia `cron_run` salta un secondo giro riuscito dello stesso giorno, ma il job è `rerunnable` e un giro fallito non la consuma. La conversione è idempotente (AC32): un secondo giro su dati già convertiti non cambia niente.

### Fase P — prod

Dal 2026-10-27 la prod passa tutta insieme, in una sola finestra serale (R10 di [[chore/roadmap-nuovo-stack]]). Fino ad allora questo piano la accendeva un passo per notte: tRPC, REST, auth, storage, cron, DB. I comandi, passo per passo, sono nel runbook [[chore/runbook-finestra-prod]].

**Prima della finestra:**
- il redirect Azure di prod per better-auth e la query di controllo degli account sul database di prod (G3 di [[specs/crm/auth-better-auth/PLAN]]);
- le variabili del servizio Cloud Run di prod e del progetto Vercel di prod. **Un solo progetto Vercel** (decisione del 2026-12-10), `mito-micro-services`, che ha il dominio `crm.dbmito.it`: la prod pubblica solo l'app React, e nessuna deployment di Next. Le variabili di better-auth vanno solo sul servizio Cloud Run: `BETTER_AUTH_SECRET`, un secret nuovo per la prod (almeno 32 caratteri, `PROD_BETTER_AUTH_SECRET` da `login-prod.sh`), e `BETTER_AUTH_URL`, il dominio di prod (`deploy-prod.sh`). L'app React legge solo `BACKEND_ORIGIN` e `VITE_SENTRY_DSN`, dall'environment GitHub `production`; il progetto Vercel non riceve variabili. `AUTH_TEST_LOGIN` in prod non si imposta: con `true` accende il login di prova via email (OQ6 di [[specs/crm/auth-better-auth/SPEC]]);
- il runbook della finestra con i comandi, provato su staging con i tempi (checklist di S6): scritto il 2026-12-10, [[chore/runbook-finestra-prod]]. Gli script di prod che elenca in "Cosa manca prima della prova" (M1–M16) sono tutti in `dev` dal 2026-12-10 ([PR #167](https://github.com/omardeangelis/mito-micro-services/pull/167), [#168](https://github.com/omardeangelis/mito-micro-services/pull/168), [#169](https://github.com/omardeangelis/mito-micro-services/pull/169), [#170](https://github.com/omardeangelis/mito-micro-services/pull/170)). Resta la prova su staging;
- **l'avviso a Rosario** (OQ5 di [[specs/crm/esiti-richiami-stati/SPEC]]), da parte di Omar: con la spec esiti-richiami-stati le chiamate dell'export e i tassi di risposta e di appuntamento **salgono**, perché ogni «Registra chiamata» è una chiamata. Esempio da dargli: due «Non risponde» di fila oggi sono una chiamata, da ora sono due; e i tassi senza chiamate non si mostrano più come 0%. Il confronto con i mesi scorsi va fatto tenendone conto;
- **il conteggio delle chiamate senza operatore** (MINOR v8 di [[specs/crm/esiti-richiami-stati/REPORT]]), sulla copia dei dati di produzione (S5): le righe del registro con un operatore nullo o cancellato si vedono nello Storico ma non contano nell'export e in Analisi. Se sono zero il rilievo si chiude, altrimenti Omar decide prima del rilascio:

  ```sql
  SELECT count(*) FROM "mito-deutsche_task_event_log" l
  LEFT JOIN "mito-deutsche_operator" o ON o.id = l.actor_operator_id
  WHERE l.action IN ('state_change', 'call') AND o.id IS NULL;
  ```
- lo scheduler di prod crea anche il job `convert-contact-states`, in pausa per sempre e da lanciare a mano (qui sotto, passo 4 bis), come su staging;
- lo scheduler di prod crea anche il job `cleanup-task-event-log`, alle 01:17 UTC (pulizia del registro, conservazione 25 mesi, [[specs/crm/pagina-analisi/SPEC]] AC16), in pausa come gli altri fino al passo 6.

**La finestra:**
1. pausa dei cron di GitHub;
2. Supabase in sola lettura, connessioni chiuse; dump → restore su Cloud SQL di prod → verifica identica (DB: dettagli, sotto);
3. le migrazioni di `dev` non ancora in prod, su Cloud SQL, comprese quelle di better-auth;
4. merge `dev` → `main` e deploy (`deploy-production.yaml`): il backend di prod su Cloud SQL, GCS e better-auth; l'app React sul dominio, con le rewrite verso il backend. Nessuna deployment di Next;
4 bis. **solo se il rilascio porta la spec esiti-richiami-stati** (nell'ordine): le migrazioni (comprese `app_milestone` e la riga `calls_registry`, che fissa l'entrata in uso, D12) sono già state applicate al passo 3; **deploy** del passo 4; **lancio di `convert-contact-states`** (`gcloud scheduler jobs run` sul job di prod); **controllo dei conteggi** che il job restituisce o registra in `cron_run.counters`, sommati se i giri sono più di uno (alert orfani chiusi, in produzione 5 il 2026-11-01; contatti portati in Richiamo, Da chiamare, Non risponde, Pratica caricata; in produzione 64 in Richiamo e 7.240 in Non risponde) e assenza di `ConversionLeft`; solo dopo, lo smoke test. Se il job fallisce con `ConversionLeft` si corregge e si rilancia, anche lo stesso giorno;
5. smoke test da ADMIN e da OPERATORE, poi go/no-go;
6. Cloud Scheduler acceso e cron di GitHub spenti, lo stesso giorno: mai due scheduler insieme.

**Rollback:**
- prima del go: Supabase di nuovo scrivibile, il dominio di nuovo sulla deployment di Next di oggi (promozione con l'Instant Rollback di Vercel: Supabase è ancora la sorgente dei dati), i cron di GitHub riaccesi. Cloud SQL non ha ancora ricevuto scritture degli utenti;
- dopo il go si corregge in avanti, perché tornare a Supabase perderebbe i dati scritti su Cloud SQL. Next non è più un rollback: la sua deployment di oggi legge Supabase. Per il frontend resta la promozione di una deployment precedente dell'app React (decisione del 2026-12-10).

Le dismissioni arrivano 2–4 settimane dopo.

**Sentry sul backend di prod.** Dalla [PR #104](https://github.com/omardeangelis/mito-micro-services/pull/104) `apps/api/src/instrument.ts` inizializza Sentry, ma solo dove `isProduction` (`packages/env/src/index.js`) è vero. Fuori da un bundle Next lo decidono `VERCEL_ENV` (o `NEXT_PUBLIC_VERCEL_ENV`) uguale a `production` e `APP_ENV` diverso da `staging`. Per questo il servizio Cloud Run di prod deve avere, dalla finestra:
- `VERCEL_ENV=production`, e nessun `APP_ENV=staging`;
- `NEXT_PUBLIC_SENTRY_DSN`, lo stesso DSN del progetto Vercel di prod.

`deploy-prod.sh` li passa tutti e due ([PR #169](https://github.com/omardeangelis/mito-micro-services/pull/169)). Senza uno dei due il backend non manda errori a Sentry. La prova con un errore forzato si fa nella finestra, prima del go, con `POST /internal/sentry-check` (#169, passo F9 del runbook), che accetta solo il token OIDC dello scheduler di prod. Su staging Sentry è spento per scelta (`apps/api/src/_test/instrument.test.ts`): la stessa chiamata risponde `"sentry":"off"`.

## DB: dettagli

- Cloud SQL edizione Enterprise, Postgres 15 come Supabase (prod è su 15.6) e come il servizio di PR7, ruolo `mito_app`, backup automatici + PITR, deletion protection, HA solo in prod.
- **Lo schema di Cloud SQL nasce dal dump, mai dalle migrazioni.** Su un Postgres vuoto le migrazioni non partono senza i due pezzi di `PUSHED_SCHEMA` (tech-debt "Le migrazioni non ricostruiscono lo schema di produzione", in [[tech-debt/crm/sezione-contatti]]). Dopo il restore, `drizzle.__drizzle_migrations` arriva con il dump e `db:migrate` applica solo le migrazioni nuove.
- **Prova generale in locale, prima di creare l'istanza** (con il Postgres di PR7):
  - dump del DB di sviluppo (mai della prod) → `db:local:reset` → `pg_restore` in `mito_local` → script di verifica contro sviluppo, in sola lettura: deve dare identico;
  - fa emergere senza costi quello che un Postgres senza Supabase non ha: ruoli `anon` e `authenticated`, estensioni, policy, oggetti fuori da `public` e `drizzle`;
  - lo script di verifica ha un suo `*.pg.test.ts` in CI (`copyCheck.pg.test.ts`): una copia di un database `mito_test_*` (`CREATE DATABASE ... TEMPLATE`) dà identico, e un valore cambiato, una riga in più, una sequenza avanzata, una tabella, un indice o un'impostazione del database in più danno diverso.
- Ogni migrazione nuova, anche quelle del backend (come `cron_run`), passa prima da `db:local:migrate`, poi da sviluppo. Dopo B6, da sviluppo a Cloud SQL di staging.
- Copia dei dati: `pg_dump -Fc --schema=public --schema=drizzle --no-owner --no-privileges` → `pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error` → `ANALYZE` → script di verifica (`pnpm db:copy-check:dev`, `src/server/db/scripts/copyCheck.ts`). Il risultato deve essere "Identico". Lo script confronta:
  - conteggi e checksum md5 delle righe di ogni tabella (comprese quelle di `drizzle.__drizzle_migrations`);
  - sequence ed enum;
  - colonne, indici e vincoli;
  - le impostazioni del database.

  Per sviluppo → staging è un solo comando, `node apps/api/gcp/copy-dev-to-staging.mjs [--replace]`. Le regole che ne sono uscite:
  - **`pg_dump` mai attraverso il pooler.** Imposta `search_path = ''` per la sua sessione, e in transaction mode resterebbe su un backend che usa l'app. Si usa l'host diretto (`db.<ref>.supabase.co:5432`, utente `postgres`), che è solo IPv6.
  - **`pg_dump` e `pg_restore` della versione 15**, dall'immagine `postgres:15`. Il `pg_restore` 18 di Homebrew manda `SET transaction_timeout`, che Postgres 15 rifiuta, e un archivio del 18 non si apre con il 15. Docker su Mac non ha IPv6: un relay su 127.0.0.1 inoltra all'host diretto, con TLS da un capo all'altro.
  - **`--clean --if-exists`**, perché il dump contiene `CREATE SCHEMA public`.
  - **Il fuso.** Supabase ha `ALTER DATABASE postgres SET TimeZone = 'Europe/Rome'`, e le date delle sessioni ne dipendono. Il dump degli schemi non lo porta: va rifatto su ogni copia (`mito` su Cloud SQL, `mito_local` con `db:local:reset`), e la verifica lo controlla.
  - **Ruoli ed estensioni di Supabase.** `public` non usa né `anon` e `authenticated` né le funzioni di `extensions`: il restore parte da un Postgres vuoto senza errori. Il ruolo `postgres` di Supabase ha `search_path` con `extensions`, che all'app non serve.
- Il DB nella finestra di prod (fase P): pausa dei cron → Supabase in sola lettura, connessioni chiuse → dump → restore → verifica → variabile del DB su `mito-api` prod → smoke test → go/no-go → ripartono i cron, su Cloud Scheduler.
  - Rollback prima del go: quello della fase P, con Supabase di nuovo scrivibile.
  - Il metodo per la sola lettura si prova in B6: il ruolo `postgres` di Supabase potrebbe non avere il permesso per `ALTER DATABASE`.
- Dopo B4 solo il backend si collega al DB: lo spike sulla connettività Vercel → Cloud SQL non serve più.

## Copia prod → staging (S5)

Lo script è `apps/api/gcp/copy-prod-to-staging.ts` ([PR #170](https://github.com/omardeangelis/mito-micro-services/pull/170), sanitizzazione v3):

```sh
pnpm exec tsx apps/api/gcp/copy-prod-to-staging.ts                 # la copia, pseudonimizzata
pnpm exec tsx apps/api/gcp/copy-prod-to-staging.ts --print-sql     # solo l'SQL della sanitizzazione, senza connettersi
pnpm exec tsx apps/api/gcp/copy-prod-to-staging.ts --rollback      # lo staging di nuovo sul database di prima
```

`--keep-customer-data` lascia i dati reali dei clienti (le credenziali vanno comunque): solo con l'ok del committente.

- **Chi e dove:** solo Leonardo, a mano, dalla radice di un checkout pulito di `origin/dev` (lo script controlla che le migrazioni siano quelle di `origin/dev`), con Docker acceso, `gcloud` autenticato e `cloud-sql-proxy`, lontano dagli orari dei cron dello staging. Legge la prod solo da `.env.prod.local`, e si ferma se esiste `.env.production.local`.
- **I dati grezzi restano sul Mac.** Finché la prod è su Supabase non c'è una risorsa GCP di prod dove clonarla, e l'istanza dello staging la leggono il suo service account, il suo deployer e i suoi backup (PITR compreso). I dati grezzi stanno in due posti, tutti e due tolti dallo script, anche con Ctrl-C: il dump, un file con permessi 600 in una cartella temporanea, cancellato appena restaurato; un Postgres 15 avviato per questo giro su 127.0.0.1, con una password casuale, i cui dati sono un volume anonimo che `docker rm --volumes` cancella. Sullo staging arriva solo la copia sanitizzata.
- **I passi:**
  1. i controlli (env, migrazioni di `origin/dev`, comandi);
  2. il `TimeZone` del database di Supabase, che il dump non porta;
  3. `pg_dump` 15 di `public` e `drizzle` dall'host diretto della prod, restore nel container;
  4. le migrazioni di `dev` che la prod non ha, con `applyMigrations` (il codice del job delle migrazioni), **prima** della sanitizzazione: sugli `id_token` veri, così `20261026174632_auth_data` collega gli account Azure a better-auth come farà nella finestra. Lo script stampa quante e in quanto tempo: è il tempo vero delle migrazioni sui dati di prod;
  5. la sanitizzazione (`apps/api/gcp/lib/sanitize.ts`, versionata) e le sue verifiche: righe uguali alla sorgente (le tabelle svuotate vuote), nessuna credenziale rimasta, nessun valore personale uguale al suo originale (per hash). Un errore ferma tutto qui, e lo staging non cambia;
  6. `pg_dump` della copia sanitizzata → un database nuovo dell'istanza di staging, `mito_s5_<stamp>`, con lo stesso `TimeZone` → `ANALYZE` → deve essere identico alla copia sanitizzata (l'impronta di `db:copy-check`). Il container si cancella;
  7. lo scambio: `mito` diventa `mito_prev_<stamp>`, la copia diventa `mito`. Il backend perde le connessioni per un momento e si ricollega;
  8. il job `mito-crm-staging-migrate`, che applica quello che l'immagine deployata ha oltre `origin/dev`, di solito niente;
  9. il conteggio delle chiamate senza operatore (MINOR v8 di [[specs/crm/esiti-richiami-stati/REPORT]], fase P).
- **Dopo lo script, a mano:**
  - la conversione degli stati, come al passo F8 del runbook ([[chore/runbook-finestra-prod]]): i dati di prod hanno ancora gli stati vecchi. Vale come prova di F8 sui dati veri:

    ```sh
    J=mito-crm-staging-convert-contact-states
    gcloud scheduler jobs resume $J --project=mito-crm --location=europe-west3
    gcloud scheduler jobs run $J --project=mito-crm --location=europe-west3
    gcloud scheduler jobs pause $J --project=mito-crm --location=europe-west3
    ```

    I conteggi arrivano su `#mito-cron-staging` e in `cron_run.counters`; nessun `ConversionLeft`;
  - lo smoke test su `https://staging-crm.dbmito.it` e l'esito su Slack;
  - quando lo staging sulla copia va bene, `DROP DATABASE "mito_prev_<stamp>";` via Auth Proxy, come `mito_app` (lo script stampa il nome).
- **Lo scambio interrotto.** Se una sessione di un altro ruolo tiene `mito`, lo scambio riprova per circa 60 s, poi si ferma lasciando `mito` aperto. Un Ctrl-C durante lo scambio lo ferma alla sua istruzione successiva, aspetta che si assesti (fino a 20 s), poi riapre `mito` (o lo rimette al suo posto) e dice dove si era fermato; dopo un Ctrl-C il job delle migrazioni non parte. Se non riesce a riaprire `mito`, stampa il comando da dare come `mito_app`: `ALTER DATABASE "mito" CONNECTION LIMIT -1`.
- **Sempre, anche con `--keep-customer-data` (le credenziali):** svuotate `session`, `verificationToken`, `auth_session` e `auth_verification`; a `NULL` i token di `account` (e il suo `session_state`) e di `auth_account` (e la sua `password`).
- **Dati dei clienti:** pseudonimi con una chiave casuale di ogni copia, mai salvata: lo stesso valore ha lo stesso pseudonimo dentro una copia, e ogni copia ha pseudonimi diversi. Restano identici volumi, importi, stati, le altre date e gli ID del CRM. **Deciso il 2026-12-10 da Leonardo: la copia nello staging è pseudonimizzata.**
  - `customers`: `name`, `surname` (senza spazi ai lati), `fullname`, `fiscal_code`, `vat_code`, `email` (`cliente.<hex>@example.com`), `phone_number` (`000` e 7 cifre), `address`; `birthday_date` lo stesso anno e un altro giorno (`age` non cambia);
  - gli identificativi della finanziaria, `customers.temp_id` (NDG) e `practices.pratica_id`: un valore estratto con la chiave, della stessa forma carattere per carattere (cifra per cifra, maiuscola per maiuscola, minuscola per minuscola; il resto, accentate comprese, resta). Una tabella di corrispondenza della copia li tiene unici e mai uguali a un valore originale, e si cancella nella stessa transazione. `customers_to_pratiche.pratica_id` segue; `unique_hash` si ricalcola come fa l'import (md5 del `temp_id` nuovo e dell'id) dove era quello dell'import;
  - `messages.content` e `alert.message` diventano "Testo pseudonimizzato <hash8>";
  - `import_upload` e `import_upload_part` si svuotano;
  - lo staff (`user`, `operator`) resta com'è, con nomi ed email veri, per entrare.

  Ogni colonna di `public` è classificata in `sanitize.ts`: una colonna non classificata, o un identificativo senza uno pseudonimo possibile, ferma la copia.
- **La prova del committente su staging:** entra con Microsoft (Azure) e con il link via email, come oggi (lo staging ha il login di prova, `AUTH_TEST_LOGIN=true`). Dopo la copia gli utenti della prod esistono nel database dello staging, quindi `AUTH_ALLOWED_EMAILS` non li blocca: la lista serve solo a chi non c'è. Prima il committente deve poter aprire lo staging (Attività manuali).
- **Rispetto al piano di prima** (istanza temporanea fra le risorse di prod, bucket di passaggio): sostituito dal container sul Mac finché la prod è su Supabase. Restano i principi: sanitizzazione versionata, verifica prima di toccare lo staging, un database nuovo e lo scambio, le migrazioni di `dev`.
- L'app non contatta i clienti (l'unico invio verso l'esterno è l'email di login), quindi lo staging con questi dati non raggiunge nessuno.

## Collaudo dei dati veri su staging (prima della prova del cliente)

Due controlli chiesti da Omar, da fare dopo S5 e prima che il committente provi lo staging (Attività manuali). Si lanciano dal Mac, in un checkout di `origin/dev`, con il database dello staging raggiunto via Auth Proxy su `127.0.0.1`: entrambi gli script rifiutano un host diverso da `localhost` o `127.0.0.1` (`@mito/db/localDsn`), non leggono file `.env` né `NODE_ENV` e aprono la sessione con `default_transaction_read_only`. Il proxy, per tutti e due:

```sh
cloud-sql-proxy --gcloud-auth --address 127.0.0.1 --port 54330 mito-crm:europe-west3:mito-crm-staging &
# … i comandi sotto …
kill %1
```

### La home sui dati veri (PR #172)

Lo sweep delle home (`apps/api/gcp/home-sweep.ts`, spec home-admin e home-operatore) si lancia due volte: subito dopo la copia, sugli stati vecchi della prod, e dopo `convert-contact-states` (sezione S5, "Dopo lo script, a mano").

```sh
PGPASSWORD="$(gcloud secrets versions access latest --secret=STAGING_CLOUDSQL_MITO_APP_PASSWORD --project=mito-crm)" \
  pnpm exec tsx apps/api/gcp/home-sweep.ts postgres://mito_app@127.0.0.1:54330/mito --days 30
```

- **Cosa fa:** per ogni persona del team e per la vista dell'admin, alle 19:00 di Roma di ognuno degli ultimi N giorni e adesso, chiama i servizi di `GET /api/v1/home/*`, poi la pagina di ogni Wave completata. Solo letture: la sessione è in sola lettura, lo script lo verifica prima di partire e ogni lettura è in una transazione `READ ONLY`.
- **Opzioni:** `--days` (14 di default, oggi compreso), `--timeout-ms` (30000), `--slowest` (15 letture più lente).
- **Il report:**
  - `ERRORI`: le letture fallite, con i loro input (un `DbError` 57014 è lo `statement_timeout`);
  - `VALORI IMPOSSIBILI`: NaN, negativi, date fuori dal 2000–2100, tassi fuori da 0–100%, totali che non tornano;
  - `Dati da guardare`: non sono errori, spiegano cosa vedrà il cliente (utenti senza riga `operator`, persone senza nome, contatti con stati vecchi, richiami con l'anno scritto male, richiami scaduti, Wave senza scadenza);
  - le letture più lente, e per ogni lettura mediana, p95, massimo e risposta più grande: da guardare oltre ~2 s o ~1 MB.
- **Esito:** l'ultima riga è `ESITO: OK` (exit 0) o `ESITO: PROBLEMI` (exit 1, almeno un errore o un valore impossibile). Prima della conversione gli stati vecchi in `Dati da guardare` sono attesi; dopo, devono essere 0.
- La PR ha già corretto le due cose che lo sweep ha trovato sui dati veri: le scadenze dei richiami con un anno prima del 1893 davano 500 su "Richiami da fare" e sul dettaglio giornaliero, e le persone senza nome nella home ora si chiamano «Senza nome».

### L'import non-wave sui dati veri (PR #173)

Il formato Standard ("pratiche erogate": colonne `PRATICA`, `CLIENTE`, `CODICE_FISCALE_CLI`, …) passa dalla stessa pipeline della Wave (anteprima, upload, Cloud Tasks, `applyImport` in una transazione) e scrive pratiche con `is_wave = false`, clienti con `source = 'internal'` e il ruolo Intestatario. La PR ha corretto i valori che scriveva sbagliati (numeri lunghi in notazione esponenziale, giorno e mese scambiati nei formati Excel non di default, anni a 2 cifre, codice fiscale minuscolo o con spazi salvato come P.IVA, spazi intorno a pratica e codice cliente, zeri iniziali del CAP, importi scritti all'italiana, `SITUAZIONE` con maiuscole o spazi, `PRODOTTO` vuoto che sovrascriveva con "01"). Il controllo su staging confronta un import finito con il suo file: `pnpm import:check` (`src/server/db/scripts/runImportCheck.ts`) rilegge il file come l'ha letto l'import e cerca nel database ogni scrittura del piano, in una transazione `repeatable read read only`. Stampa solo numeri di riga, ID pratica e id cliente, mai nomi o codici fiscali.

1. **Il file di prova: decisione aperta.** Con la sanitizzazione v3 anche `temp_id` e `pratica_id` dello staging sono pseudonimi, quindi un file reale (anche pseudonimizzato) non riconosce più nessun cliente: le sue righe finirebbero scartate come conflitti e porterebbe dati veri sullo staging. Le due strade:
   - (a) un file costruito dai dati dello staging: un export nel formato Standard, con alcuni valori cambiati (prova gli aggiornamenti) e righe nuove (prova gli inserimenti);
   - (b) una copia S5 con `--keep-customer-data`, solo con l'ok del committente.
2. Nella pagina Import dello staging: caricare il file, annotare i numeri dell'anteprima, scaricare il report degli errori.
3. Confermare. Nello storico i numeri devono essere quelli dell'anteprima (AC23 di [[specs/crm/import-pratiche/SPEC]]); annotare l'id dell'import.
4. Subito, prima di un altro import o dei cron della notte, che cambierebbero i dati confrontati: il proxy, come sopra.
5. Il controllo:

   ```sh
   PGPASSWORD="$(gcloud secrets versions access latest --secret=STAGING_CLOUDSQL_MITO_APP_PASSWORD --project=mito-crm)" \
     pnpm import:check <file.xlsx> <id dell'import> postgres://mito_app@127.0.0.1:54330/mito
   ```

   Si ferma se l'import non esiste, se il file non si legge o se il suo formato non è quello dell'import; avvisa se il nome del file è diverso.
6. La lettura: `Esito: nessuna differenza fra il file e il database` è OK; ogni riga `ERRORE:` è una differenza (exit 1); le righe `Attenzione:` sono casi da guardare a mano.

### Decisioni aperte prima della prova del cliente

Dalla home (PR #172):

- [ ] I richiami con l'anno scritto male: correggerne i dati prima del go-live (lo sweep li conta in `Dati da guardare`).
- [ ] Gli utenti ADMIN o OPERATORE senza riga `operator`: senza, ogni lettura della home dà 400 e non vedono l'app. Crearle prima della prova.
- [ ] «Senza nome» anche nelle pagine della Wave e delle assegnazioni, non solo nella home.
- [ ] Un limite alle righe di "Richiami da fare", se una persona ne ha migliaia di scaduti.
- [ ] Le due cifre "Da chiamare" (per cliente e per contatto) sono diverse per spec: confermarlo al committente, o cambiare la spec.

Dall'import non-wave (PR #173):

- [ ] Le date scritte come testo: oggi si leggono mese/giorno.
- [ ] Gli importi ambigui, come "1,234" o "1.234".
- [ ] Una pratica già legata a un altro cliente: oggi il file le aggiunge un secondo Intestatario.
- [ ] Sugli aggiornamenti: lo Standard mette `is_wave = false` anche su pratiche nate da una Wave, una `SITUAZIONE` vuota ricalcola lo stato, Reddito e Tasso vuoti scrivono 0.
- [ ] I dati già importati con i difetti corretti dalla PR: se e come ripulirli.
- [ ] Gli zeri iniziali di P.IVA e ID.
- [ ] Il file di prova per lo staging (passo 1 sopra): (a) o (b).

## Go/no-go dello staging (S6)

- [ ] **API:** tutte le pagine funzionano passando dal backend; nei log di Vercel non ci sono più query al DB.
- [ ] **Auth:** login Azure e via email, logout, scadenza della sessione, utente nuovo creato con il suo operatore.
- [ ] **Storage:** export caricato con URL firmato e scaricato; il cron di pulizia svuota `export/`; il bucket rifiuta l'accesso anonimo.
- [ ] **DB:** script di verifica identico; 2 settimane senza errori; connessioni sotto il limite; restore PITR provato.
- [ ] **Cron:** 7 notti di fila verdi con i conteggi attesi su Slack; un fallimento forzato fa scattare l'alert; un secondo lancio in parallelo si ferma da solo (provato anche in CI: due `startRun` contemporanei su Postgres vero, con l'harness di PR7); un secondo `update` nello stesso giorno viene saltato.
- [ ] **La finestra di prod** (fase P) provata su staging con il suo runbook e i tempi, compreso il rollback prima del go.
- [ ] **Prova della prod:** dump della prod restaurato nell'istanza prod, verifica identica, tempi misurati.

## Attività manuali

- [ ] **Società DNS:** CNAME `staging-crm`, con il valore indicato da Vercel.
- [x] **GCP:** progetto `mito-crm` con il billing collegato e `gcloud` autenticato come info@spatalo.tech (2026-10-18).
- [ ] **GCP:** budget alert sul progetto `mito-crm`.
- [ ] **Vercel:** `BACKEND_URL` nel solo progetto di staging, per accendere la rewrite (B2).
- [ ] **Slack:** webhook per `#mito-cron-staging` e `#mito-cron-prod`.
- [ ] **Committente:** ok sulla copia pseudonimizzata della prod nello staging (pseudonimizzata per scelta di Leonardo, 2026-12-10).
- [ ] **Leonardo, prima della prova del committente:** l'accesso allo staging. Oggi `https://staging-crm.dbmito.it` risponde 302 verso `vercel.com/sso-api`: la Deployment Protection di Vercel è accesa su "All Deployments" ([[chore/staging-vercel]]). Va spenta per il dominio di produzione del progetto di staging, o ristretta alle deployment di preview. Il passo "Check the staging project" di `deploy-staging.yaml` vuole "All Deployments" e altrimenti ferma il deploy: va cambiato insieme, con una PR. Poi il controllo che `https://staging-crm.dbmito.it/api/auth/callback/microsoft` sia un redirect URI dell'app Azure usata dallo staging.
- [ ] **Omar e Leonardo, dopo S5 e prima della prova del committente:** i due controlli e le decisioni aperte di "Collaudo dei dati veri su staging".
- [ ] **Committente, dopo S5:** la prova sullo staging, con il login Microsoft (Azure) e con il link via email, come oggi. Con gli utenti copiati dalla prod `AUTH_ALLOWED_EMAILS` non lo blocca.
- [ ] **Omar:** condividere questo piano e le regole per il codice nuovo.
- [ ] **Prod:** ogni lettura o dump della prod lo fa o lo autorizza Leonardo, ogni volta.

## Rischi

- **Rewrite di Vercel** (B2): timeout del proxy, dimensione del body, streaming. È la prima cosa da provare. Se non regge, si usa il dominio `api.` con cookie sul dominio padre, e serve la società DNS.
  - In locale, con `next start` e la rewrite verso `mito-crm-staging`, regge: risposte di Cloud Run, batch in streaming identico alla chiamata diretta, body da 3 MB.
  - Resta da provare su Vercel.
- **Stesso DB per Vercel staging e backend** (B2): il backend trova solo le sessioni del suo DB. Il progetto Vercel di staging ha un Supabase suo, diverso da quello di prod (il workflow lo controlla), e `mito-crm-staging` usa quello di `.env.development.local`. Prima di accendere la rewrite va verificato che coincidano.
- **Auth nel backend** (B4): l'adattatore di `apps/api/src/auth.ts` riproduce quello di NextAuth per il Pages Router. Va provato in staging con Azure ed email prima della prod.
- **Lavoro in parallelo con Omar:** conflitti sui file caldi. Si gestiscono con PR piccole e il codice condiviso, non copiato.
- **Cron non idempotente** (`updateCustomerAge`): lock, registro per giorno, zero retry, mai due scheduler insieme.
- **Il chiamante mattutino sconosciuto dei cron di prod** (sessione del 2026-10-13 in `brain/specs/crm/sezione-contatti/PLAN.md`).
- **Costi:** `min-instances=1` per ambiente e HA del DB in prod. Cloud SQL di staging è `db-g1-small` (core condiviso, 1,7 GB), zonale, con 10 GB di SSD, backup e PITR: qualche decina di euro al mese. Per la prod la scelta del tipo va fatta con le misure dello staging.
- **Limite di 12 funzioni del piano Hobby di Vercel:** il 2026-10-19 il deploy di staging da `dev` è fallito con "No more than 12 Serverless Functions can be added to a Deployment on the Hobby plan". Lo staging resta sul deploy precedente; anche il prossimo rilascio di prod è a rischio. Decisione aperta: piano Pro per il team `spatalos-projects`, o meno funzioni. **Per il rilascio non vale più (2026-12-10):** lo staging dal 2026-10-28 e la prod dalla finestra pubblicano solo l'app React, statica e senza funzioni (R9 di [[chore/roadmap-nuovo-stack]]).

## Dismissioni (dopo 2–4 settimane di prod stabile)

- Workflow cron e secret di GitHub, Telegram.
- Route handler e codice server dentro Next, con lo spostamento fisico in `api/` concordato con Omar.
- `@supabase/supabase-js` e il Layer Supabase, rinomina delle variabili, progetti Supabase (dopo l'archiviazione dei dump).

## Note di esecuzione

- 2026-10-18: `origin/dev` era 64 commit avanti rispetto al `dev` locale (lavoro di Omar sui Contatti). La PR di W0 è stata riallineata e i gate rieseguiti (1029 test).
- 2026-10-18, staging su GCP:
  - creato il progetto `mito-crm` al posto di `mito-staging`/`mito-prod`. `mito-staging`, creato prima, è stato eliminato e si può recuperare per 30 giorni;
  - S1 fatto in parte: billing, API, Artifact Registry, Secret Manager, service account. Mancano il deploy automatico e il bucket GCS (B3);
  - B2: `mito-api` gira su `mito-crm-staging` con il DB di sviluppo. Leonardo ha caricato i segreti con `apps/api/gcp/load-staging-secrets.mjs`, che legge solo `.env.development.local` e non stampa i valori;
  - B2: la rewrite e `@/trpc/server` via HTTP sono nella PR di B2.
- 2026-10-18, B5 (cron sul backend):
  - la migrazione `20261018195740_cron_run` aggiunge solo la tabella `cron_run` e il suo enum. In prod arriva con il primo rilascio successivo e resta inutilizzata fino alla fase P;
  - `db:generate` produce sempre anche `ALTER TABLE customers ... SET DEFAULT '<id casuale>'`, perché lo schema usa `default(nanoid())`. Va tolta a mano, e nello snapshot va lasciato il valore precedente, come nelle migrazioni dal 2026-09;
  - i job di Cloud Scheduler dello staging nascono in pausa (`setup-staging.sh`). I workflow GitHub di staging girano solo a mano, quindi non c'è un secondo scheduler;
  - `cleanupTaskEventLog` ha la route sul backend, ma nessuno scheduler: oggi non lo lancia nessun workflow.
- **2026-10-30:** la pulizia del registro ha ora un job di Cloud Scheduler, `cleanup-task-event-log` alle 01:17 UTC: in pausa nello staging (`setup-staging.sh`), da accendere in prod nella finestra di R10, con la conservazione di 25 mesi ([[specs/crm/pagina-analisi/SPEC]], AC16).
- 2026-10-19, B5:
  - PR #24 su `dev`; la migrazione `cron_run` è applicata solo al DB di sviluppo, con un controllo che il progetto Supabase non fosse quello della prod;
  - `mito-crm-staging` gira con l'immagine `mito-api:6c091bc` (revisione `00003`): `/health` 200, i cron rispondono 401 senza un token valido dello Scheduler;
  - creati il service account `mito-crm-scheduler-staging` e i 4 job (`priority`, `alert`, `update`, `delete-export`), in pausa;
  - un lancio a mano di ciascuno (un job in pausa non si può lanciare: va riattivato, lanciato e rimesso in pausa), tutti `succeeded` in `cron_run`:
    - `priority` 6,2 s;
    - `alert` 16,8 s, 267 alert trovati e processati;
    - `update` 4,1 s, 0 pratiche e 42 clienti;
    - `delete-export` 0,7 s, 3 file eliminati.

    Il primo ha risposto in 20,8 s, perché l'istanza si è avviata a freddo in circa 15 s;
  - i job sono stati riattivati la sera stessa, e da lì contano le 7 notti del go/no-go. Gli esiti vanno solo nei log finché manca il webhook di Slack.
- 2026-10-20:
  - prima notte dei job: `priority` e `alert` `skipped`, come previsto. Il giorno di `cron_run` è quello UTC, e i lanci a mano del 19 lo avevano già preso. `update` (43 clienti) e `delete-export` (1 file) `succeeded`. Le 7 notti piene contano dalla notte tra il 20 e il 21;
  - W1 su staging (PR #27): `mito-crm-staging` gira con l'immagine `mito-api:40cdbcd` (revisione `00004`), costruita da `dev` con `apps/api/gcp/build.sh`. `/health` 200. Un lancio a mano di `update` e `delete-export` risponde `skipped` senza cambiare `cron_run`. `priority` e `alert` non si lanciano a mano: prenderebbero il giorno UTC e salterebbero la notte;
  - il deploy di staging su Vercel da `dev` fallisce ancora per il limite di 12 funzioni del piano Hobby.
  - PR7, T7.1 e T7.1b (PR #30, su `dev`): i test `*.pg.test.ts` girano su Postgres 15 (servizio della CI, `docker-compose.yml` in locale), ognuno su un database `mito_test_<casuale>` che elimina alla fine. `db:local:reset` e `db:local:migrate` costruiscono `mito_local` dalle migrazioni con i pezzi di `PUSHED_SCHEMA` (`src/server/db/pushedSchema.ts`), con lo stesso schema dell'harness PGlite. Il guard sul DSN (`src/server/db/localDsn.ts`) serve anche agli script di B6 che lavoreranno su un Postgres locale. Il dettaglio è nel log dei due task in [[specs/crm/sezione-contatti/PLAN]].
  - B6, prova generale in locale:
    - il DB di sviluppo è Postgres 15.6, 116 MB, con 103 MB in `public`. Ha 16 tabelle in `public`, 13 righe in `drizzle.__drizzle_migrations`, e in `public` nessuna policy, RLS, funzione o trigger;
    - dump di `public` e `drizzle` dall'host diretto: 19 MB in 15 s. Restore in `mito_local`: 2 s, senza errori;
    - `db:copy-check:dev` dà "Identico": 17 tabelle, 421.747 righe, 10 sequenze, stesso schema. Con un valore cambiato a mano dà "Diverso" ed esce con 1.
  - B6, Cloud SQL di staging:
    - istanza `mito-crm-staging` (`mito-crm:europe-west3:mito-crm-staging`): Postgres 15, Enterprise, `db-g1-small`, zonale. Ha backup alle 03:00 UTC, PITR di 7 giorni e protezione dalla cancellazione. L'IP pubblico non ha reti autorizzate e il certificato client è obbligatorio, quindi entrano solo i connettori. I comandi sono in `apps/api/gcp/setup-staging.sh`;
    - l'utente `mito_app` viene da `apps/api/gcp/create-staging-db-user.mjs`. La sua password esiste solo nel secret `STAGING_CLOUDSQL_MITO_APP_PASSWORD`;
    - il database `mito` (di `mito_app`, `TimeZone = 'Europe/Rome'`) viene da `node apps/api/gcp/copy-dev-to-staging.mjs --replace`: dump in 13 s, restore in 25 s, verifica "Identico";
    - dopo B4: il backend su Cloud SQL via socket Unix (sotto, "B6, il backend su Cloud SQL"). Servono il ruolo `cloudsql.client` al service account di `mito-crm-staging` (con una condizione sull'istanza, perché non riceva ruoli su tutto il progetto), il secret della password leggibile solo da quel service account, e una copia fresca subito prima del passaggio. Prima di B4 il login di Vercel staging e il backend userebbero due database diversi;
    - restano da provare: un restore PITR (go/no-go S6) e il modo di mettere Supabase in sola lettura (runbook della prod).
  - B4 (auth sul backend):
    - `/api/auth/*` sul backend esegue lo stesso `NextAuth(authOptions)` della route di Next, con la firma del Pages Router (`apps/api/src/auth.ts`): `next-auth/core` non è fra gli `exports` del pacchetto, quindi non si importa. `/api/auth/user` è la route di Next montata così com'è;
    - la rewrite di `/api/auth` si accende con `BACKEND_AUTH=true`, insieme a `BACKEND_URL` (`next.config.js`): è un passo a sé, dopo tRPC;
    - con `BACKEND_URL` le pagine che leggono la sessione sul server (login e pagina iniziale della dashboard) la chiedono al backend (`/api/auth/session`, `src/trpc/pageSession.ts`): così, dopo B6, Next non legge più la tabella delle sessioni;
    - **`NEXTAUTH_URL` del backend deve essere l'indirizzo pubblico del frontend** (`https://staging-crm.dbmito.it`), non quello di Cloud Run: NextAuth ne ricava callback, link delle email, redirect e il prefisso `__Secure-` dei cookie. Oggi `deploy-staging.sh` passa l'URL di Cloud Run: va cambiato prima di accendere `BACKEND_AUTH` (insieme a B6, dopo la PR del webhook Slack che tocca la riga accanto). Il login Azure dello staging resta legato al dominio, quindi al CNAME di S0;
    - il bundle del backend importa `next/server.js` (alias in `apps/api/build.mjs`): `next` non ha `exports` e Node risolve i suoi sottopercorsi solo con l'estensione.
  - B3a (route REST sul backend, storage ancora su Supabase):
    - `apps/api/src/rest.ts` monta le route handler di import, export e `user/preferences` sugli stessi path, con lo stesso file: ogni richiesta diventa una `NextRequest`. Un metodo che la route non esporta risponde 405, una handler che non risponde niente 500, come in Next;
    - la rewrite si accende con `BACKEND_REST=true`, insieme a `BACKEND_URL`: `/api/import`, `/api/export` e `/api/user`;
    - nel backend `@/trpc/server` è `apps/api/src/shims/trpcServer.ts` (alias in `apps/api/build.mjs` e in `vitest.config.ts`): lo stesso `api`, con le procedure eseguite nel processo (`src/trpc/inProcessLink.ts`, condiviso con Next) e la sessione della richiesta. Quello vero usa `cache` della build server di React e `next/headers`, che fuori da Next non esistono.
  - B6, il backend su Cloud SQL (codice pronto, da eseguire):
    - `src/server/db/index.ts` si collega al socket Unix di `INSTANCE_UNIX_SOCKET` (`/cloudsql/<istanza>/.s.PGSQL.5432`), passato come `path`: i due punti del nome dell'istanza, in un host, postgres.js li leggerebbe come porte. Senza la variabile niente cambia;
    - `apps/api/gcp/staging-db-access.sh`, una volta: `cloudsql.client` al service account `mito-crm-staging` con una condizione sull'istanza, e lettura del secret `STAGING_CLOUDSQL_MITO_APP_PASSWORD` solo a quel service account;
    - `deploy-staging.sh` monta l'istanza (`--add-cloudsql-instances`), usa `mito_app` sul database `mito` con la password del suo secret, e passa `NEXTAUTH_URL=https://staging-crm.dbmito.it` (B4);
    - il login del backend: con `BACKEND_AUTH` lo fa il backend, che senza le variabili di Azure e di SendGrid non ha nessun provider (`packages/server/src/betterAuth/`). `apps/api/gcp/login-staging.sh`, una volta, chiede `AZURE_AD_*`, `SENDGRID_*` e `BETTER_AUTH_SECRET` senza mostrarle (con dei nomi come argomenti chiede solo quelli), con gli stessi valori dell'ambiente Production del progetto Vercel di staging ([[chore/staging-vercel]], passo 4), e le salva nei secret `STAGING_<nome>`, leggibili solo dal service account `mito-crm-staging`. `deploy-staging.sh` li passa a ogni deploy, con `AUTH_ALLOWED_EMAILS` uguale a quella del progetto Vercel di staging (`info@sevedemo.com,info@spatalo.tech`). Lo script va lanciato prima del merge che porta questi secret in `deploy-staging.sh`: senza, quel deploy fallisce al passo della revisione e il traffico resta sulla revisione di prima;
    - ordine: `staging-db-access.sh` e `login-staging.sh` → copia fresca `node apps/api/gcp/copy-dev-to-staging.mjs --replace` → build e `deploy-staging.sh` dell'immagine con B3a e B4 → `/health` e un lancio a mano di `update` (deve rispondere `skipped`, perché la copia porta con sé `cron_run`). Da lì il progetto Vercel di staging va acceso con `BACKEND_URL`, `BACKEND_AUTH` e `BACKEND_REST` insieme: Next non deve più leggere Supabase di sviluppo per le sessioni. Dopo il deploy di Vercel, `GET https://staging-crm.dbmito.it/api/auth/get-session` senza cookie risponde `null`, e la richiesta compare nel log delle richieste di Cloud Run. Con better-auth `/api/auth/providers` di NextAuth risponde 404;
    - rollback: `deploy-staging.sh` della revisione precedente (`gcloud run services update-traffic --to-revisions=<revisione>=100`).
- 2026-12-10, la prod:
  - la PR D di better-auth ([PR #166](https://github.com/omardeangelis/mito-micro-services/pull/166)) è in `dev`, unita prima di G2 per decisione di Leonardo: G2 si fa sullo staging finale. Da lì NextAuth non c'è più, e nessuno script di `apps/api/gcp/` passa `NEXTAUTH_*`;
  - gli script di prod di [[chore/runbook-finestra-prod]] sono in `dev`: le risorse (M1–M7, [PR #167](https://github.com/omardeangelis/mito-micro-services/pull/167)), il deploy da GitHub Actions con `deploy-production.yaml` (M8, M9, M11, M12, [PR #168](https://github.com/omardeangelis/mito-micro-services/pull/168)), `deploy-prod.sh` e `/internal/sentry-check` (M10, M16, [PR #169](https://github.com/omardeangelis/mito-micro-services/pull/169)). La copia e la sola lettura di Supabase (M13–M15) e la copia prod → staging (S5) sono arrivate con la [PR #170](https://github.com/omardeangelis/mito-micro-services/pull/170). Il deploy di prod è GitHub Actions con Workload Identity Federation, come quello dello staging: un pool suo, `github-prod`, che accetta solo `refs/heads/main`;
  - deciso un solo progetto Vercel di prod, con la sola app React: il rollback prima del go promuove la deployment di Next di oggi, dopo il go si corregge in avanti (fase P, "Rollback");
  - S5: la copia nello staging è pseudonimizzata (scelta di Leonardo); il committente prova lo staging con Microsoft e con il link via email (sezione "Copia prod → staging").
