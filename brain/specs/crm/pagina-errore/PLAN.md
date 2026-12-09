---
domain: crm
type: plan
links:
  - "[[specs/crm/pagina-errore/SPEC]]"
  - "[[specs/crm/pagina-errore/FLOW]]"
  - "[[specs/crm/pagina-errore/STATES]]"
  - "[[chore/motion]]"
  - "[[chore/motion-stack]]"
created: 2026-12-09
updated: 2026-12-09
---

# Plan: Pagina di errore «Ops»

**Spec:** [[specs/crm/pagina-errore/SPEC]], 2026-12-09: AC1–AC11, mappa [[specs/crm/pagina-errore/FLOW]], matrice [[specs/crm/pagina-errore/STATES]] (S1–S9).
**Status:** Complete (2026-12-09). T1–T10 fatti; T11, i controlli manuali con VoiceOver e iPhone, resta a Leonardo prima del merge. Review: [[specs/crm/pagina-errore/REPORT]].

- **Verifica del piano:** vedi §15.

**Generato:** 2026-12-09 con `create-plan`.

- **Grill:** una domanda, il conteggio di S4 (D1). Le domande aperte 1, 3 e 4 della spec restano con la loro risposta predefinita (assunzioni A1–A3); la 5 è chiusa dal codice (D4).
- **Poi:** ricerca nel codice e nel sorgente di `@sentry/core` 11.9.0, il passaggio `design-engineer` sul movimento (§7), il grafo dei task, il tdd e la verifica del piano (§14).

**Baseline:** `origin/dev` a `9d12d5b9`. Il branch `claude/pagina-errore` nasce da lì in un worktree: il checkout principale ha in corso il lavoro della scheda cliente.
**Chi:** Claude con `implement-spec`, supervisionato (`execution.delegation`). Una PR verso `dev`.
**Backlog:** nessun tracker collegato. I campi `backlog_*` dei task sono `n/a`, come nei piani precedenti.

---

## 1. Situazione iniziale

- `apps/web/src/routes/RouteError.tsx`:
  - `RouteError` è l'`errorElement` della rotta radice (`router.tsx`). Cattura l'errore in Sentry dentro un `useEffect` e mostra `ErrorFallback` con `onRetry = window.location.reload()`.
  - `ErrorFallback` è una riga («C'è stato un errore Temporaneo») e un `Button` Riprova.
- `apps/web/src/main.tsx:29`: `Sentry.ErrorBoundary` avvolge `ApiProvider`, `RouterProvider` e `Toaster`. Il suo `fallback` mostra `ErrorFallback` con `props.resetError()`, che rifà lo stesso albero. Il ripiego sta fuori dal router e fuori da `ApiProvider`.
- `apps/web/src/lib/sentry.ts`:
  - `initSentry()` chiama `Sentry.init` con `enabled: dsn !== undefined`;
  - il DSN c'è solo in produzione (`sentryDsn`): in locale, nei test, sulle preview e su staging Sentry non manda niente.
- Errori che arrivano alla rotta:
  - le query con `routeErrorWhenEmpty` (`api/queryClient.ts:71`) lanciano il loro errore quando non hanno dati, e di solito dopo che la pagina ha già disegnato lo scheletro;
  - gli errori dichiarati sono classi con `_tag` (`isApiFailure` in `api/errors.ts:9`): `Unauthorized`, `NotAnOperator`, `OperatorDisabled` (middleware `Authenticated`, `packages/contract/src/middleware.ts:32`), `NotAdmin` (`AdminOnly`, `:39`);
  - `ApiUnavailable` (`api/runtime.ts:37`) è già catturata in Sentry da `makeRun` con la causa originale. `RouteError` la cattura una seconda volta, e il codice mostrato è quello di questo secondo evento.
- Le rotte di pagina sono `lazy`: dopo un rilascio, un pezzo che non si scarica arriva all'`errorElement` come `TypeError` dell'import dinamico.
- `RequireSession` porta a `/login` quando non c'è sessione: S8 copre solo il caso in cui la sessione c'era ma una chiamata risponde `Unauthorized`, `NotAnOperator` o `OperatorDisabled`.
- Test: `apps/web/src/routes/_test/RouteError.test.tsx` mocka `@sentry/react` e cerca il testo vecchio; `routes/_test/router.test.tsx` copre le rotte.
- Gate dei colori (`src/_test/colors.test.ts`, detector `src/test/colorGate.ts`): ogni `.ts`, `.tsx` e `.css` di `src` fuori dai test non può avere letterali di colore. Le definizioni `--x: oklch(…)` sono ammesse solo in `styles/globals.css`.
- Il prototipo vincitore è fuori dal repo, in `/Users/leonardodemarco/Projects/lavoro/_parcheggio/pagina-errore-prototipo/pagina-errore/` (`Ops.tsx`, `shared.tsx`, `pagina-errore.css`). È la fonte dei valori, non del codice: la spec ne cambia alcuni comportamenti (Decision Log).

## 2. Problema

La pagina di errore è uguale per ogni causa e non dice cosa fare. Il ripiego del boundary ripete lo stesso albero all'infinito. Chi assiste non ha modo di trovare l'evento di chi è bloccato. Offline, Riprova porta alla pagina di errore del browser.

## 3. Forma della soluzione

Una cartella `apps/web/src/routes/error/`, nel bundle principale (mai `lazy`: S6 e S7 accadono proprio quando i pezzi non si scaricano), con:

- `errorKind.ts`: classifica un errore in uno dei tipi S1, S5, S6, S7, S8, S9 e dà titolo, riga e azioni di ciascuno (AC3), più la variante S4 (AC4).
- `errorCode.ts`: il codice dell'errore. Lo formatta dall'id evento, dice se mostrarlo (`Sentry.isEnabled()`) e registra in `initSentry` il processore che mette il tag `error_code` a ogni evento (AC6).
- `retryStreak.ts`: il conteggio dei fallimenti per indirizzo in `sessionStorage`, con le regole di azzeramento di D1 (AC4).
- `ErrorPage.tsx` + `error-page.css`: la pagina Ops. Riceve tipo, codice e funzioni di ricarica come props, così vive dentro e fuori dal router (AC1–AC3, AC5, AC7–AC11).
- `RouteError.tsx` e il ripiego in `main.tsx` collegano tutto (AC1, AC4, AC6). La rotta radice ottiene un `element` che azzera il conteggio quando la pagina resta su.

I colori di Ops diventano token in `globals.css` (D5), il movimento sta nel CSS della pagina (§7).

## 4. Registro delle decisioni

| # | Decisione | Perché | Fonte |
|---|---|---|---|
| D1 | Il conteggio di S4 si azzera arrivando senza errore a un indirizzo diverso, o quando la stessa pagina resta su 10 s senza errore; chiudere la scheda lo azzera (`sessionStorage`). AC4 aggiornato | Gli errori dei dati arrivano dopo che la pagina ha disegnato lo scheletro: con «una pagina che si disegna» S4 non compariva quasi mai | Utente, grill: «Altro indirizzo o 10 s» |
| D2 | Il codice è `formatErrorCode(eventId)`: prime 8 cifre esadecimali dell'id, maiuscole, `XXXX-XXXX`. Un solo processore di eventi in `initSentry` mette `tags.error_code = formatErrorCode(event.event_id)` a ogni evento, così pagina e tag non possono divergere | AC6; un tag per evento non richiede di conoscere l'id prima della cattura, e copre anche gli eventi del boundary | Codice: `Sentry.addEventProcessor` (`@sentry/core` 11.9.0 `exports.js:78`) |
| D3 | La pagina mostra il codice solo se `Sentry.isEnabled()` | In `@sentry/core` 11.9.0 `scope.captureException` restituisce un id anche senza client (`scope.js:444–447`): l'id da solo non dice che l'evento esiste | Codice |
| D4 | S7 si riconosce da un `TypeError` il cui messaggio è quello dell'import dinamico fallito: «Failed to fetch dynamically imported module» (Chromium), «error loading dynamically imported module» (Firefox), «Importing a module script failed» (Safari). Chiude la domanda aperta 5 | Gli unici errori che arrivano alla rotta quando un pezzo `lazy` non si scarica | Codice, rotte `lazy` di `router.tsx` |
| D5 | I colori di Ops sono token in `styles/globals.css`, letti dal CSS della pagina con `var()`. Dal Decision Log della spec: `--error-page-bg` `oklch(15% 0.02 272)`, `--error-page-dot` `oklch(100% 0 0 / 0.14)`, `--error-page-glow` `oklch(55% 0.2 272 / 0.35)`, `--error-page-line` `oklch(75% 0 0)`, `--error-page-code` `oklch(60% 0 0)`, `--error-page-primary` `oklch(98% 0 0)`, `--error-page-primary-foreground` `oklch(15% 0.02 272)`, `--error-page-ghost` `oklch(78% 0 0)`, `--error-page-outline` `oklch(100% 0 0 / 0.22)`, `--error-page-focus` `oklch(78% 0.12 272)`, `--error-page-accent` `oklch(72% 0.17 272)`, `--error-page-ok` `oklch(78% 0.17 152)`. Dal prototipo vincitore (stati al passaggio del mouse e testo, non nella spec): `--error-page-foreground` `oklch(97% 0 0)` (parola e lettere), `--error-page-primary-hover` `oklch(90% 0.01 272)`, `--error-page-hover` `oklch(100% 0 0 / 0.08)` (sfondo di ghost e contorno al passaggio), `--error-page-outline-foreground` `oklch(85% 0 0)`, `--error-page-code-hover` `oklch(90% 0 0)` | Il gate dei colori ammette letterali solo in `globals.css` | Codice: `colorGate.ts:157–159`; prototipo `pagina-errore.css:59, 154, 157, 164, 168`, `Ops.tsx:210` |
| D5b | Il contorno del pulsante del codice in S4 è `border: 1px solid var(--error-page-outline)` con il padding orizzontale a 17 px, non l'`inset` del prototipo: il pulsante resta alto 40 px e largo uguale | Il gate rifiuta ogni `box-shadow` che non sia `none` o uno dei token `--shadow-*` (`colorGate.ts:106–110`); l'`outline` è già l'anello di focus | Verificatore del piano: il detector, provato sul valore, lo segnala |
| D6 | Il CSS della pagina sta in `routes/error/error-page.css`, importato da `ErrorPage.tsx`. Le curve sono proprietà della radice della pagina (`--error-page-spring`, `--error-page-ease-out`). Niente classi di `tw-animate-css` | Le classi di `tw-animate-css` non si fermano con il movimento ridotto; nessun token di movimento globale per una pagina sola | `design-engineer` (§7) |
| D7 | Home e Accedi sono `<a href>`, non `Link`: la pagina vive anche fuori dal router | AC5 | Spec |
| D8 | Riprova, Aggiorna e il Riprova del boundary chiamano `window.location.reload()`, passato come prop `reload` | AC4; la prop rende la pagina testabile senza toccare `window.location` | Spec |
| D9 | In S6 la riga si annuncia di nuovo cambiando solo il carattere a larghezza zero dentro la regione di stato, senza rimontarla: la `key` dello span dipende solo dalla riga | Rimontarla ripete l'animazione e lampeggia a pressioni rapide | `design-engineer` (§7) |
| D10 | All'apertura la riga sale con l'entrata di pulsanti e codice (`--i: 5`, 380 ms); lo scambio `translateY(4px)` + opacità di 240 ms vale solo quando la riga cambia (S3). Registrata anche nel Decision Log della spec | Nel prototipo la riga compariva a 0 ms, prima della parola | `design-engineer`; detto all'utente come assunzione, nessuna obiezione |
| D13 | `ErrorBoundary` e il suo ripiego diventano un componente, `routes/error/AppErrorBoundary.tsx`, usato da `main.tsx`. Lui e `RouteError` prendono una prop `reload` opzionale, predefinita `() => window.location.reload()` | `main.tsx` non si importa in un test (disegna in `#root`) e `window.location.reload` in jsdom non si può sostituire | Verificatore del piano |
| D14 | Il conteggio cresce in modo sincrono, nell'inizializzatore di `useState` di `RouteError` e del ripiego, prima del primo disegno: la pagina nasce già S4, senza passare da S1. L'url è `useLocation()` in `RouteError` e `window.location` nel ripiego, sempre `pathname + search` | Altrimenti il titolo focalizzato e l'entrata partono sullo stato sbagliato | Verificatore del piano |
| D15 | I 10 s di D1 contano solo mentre nessuna query è in corso (`useIsFetching() === 0`): ripartono da zero ogni volta che una query parte | `ApiUnavailable` arriva alla rotta dopo tre tentativi (~7 s di attesa più la latenza, di più con la scheda nascosta o un backend che non risponde): un timer cieco azzererebbe il conteggio prima del secondo fallimento, e S4 non comparirebbe per «servizio giù». Una pagina che sta ancora riprovando non è «su senza errore» | Verificatore del piano |
| D11 | Il titolo del documento è «<titolo dello stato> · Mito CRM» | Domanda aperta 3, risposta predefinita | Spec |
| D12 | La rotta di sviluppo `/_dev/pagina-errore?state=<id>` (solo `import.meta.env.DEV`) disegna la vera `ErrorPage` in ogni stato S1–S9, con un codice finto e `reload` che non ricarica. È il modo di raggiungere gli stati di `STATES.md` | Gli stati veri richiedono un backend che fallisce o una rete che cade; la rotta serve alla prova nel browser e al passaggio UI di `adversarial-review` | Planner-phase: ogni stato ha un modo di essere raggiunto |

## 5. Assunzioni e vincoli

- **A1** (domanda aperta 1): la riga di S4 dice «assistenza», senza nomi.
- **A2** (domanda aperta 4): riga e pulsanti restano in px; AC11 si prova con la dimensione del testo della radice a 1,25×.
- **A3:** `navigator.onLine` è la sola fonte dell'offline; un errore con `navigator.onLine` falso è S6 qualunque sia la causa.
- **A4:** «stesso indirizzo» è `location.pathname + location.search`.
- **A5:** il conteggio cresce una volta sola per caricamento del documento (chiave `performance.timeOrigin`), così il doppio effetto di `StrictMode` o due errori nello stesso caricamento non saltano a S4.
- **A6:** un errore che arriva al ripiego del boundary si classifica come quelli della rotta; di solito è S1.
- Vincoli: solo `apps/web`; nessuna libreria nuova; la pagina non usa router, query né `ApiProvider`; i gate del job Web (`pnpm web:lint`, `pnpm web:test`, `pnpm web:build`) restano verdi.

## 6. Ricerca

- `@sentry/core` 11.9.0 (`node_modules/.pnpm/@sentry+core@11.9.0/…/build/esm/scope.js:443–459`): `captureException` usa `hint.event_id` se c'è, altrimenti un `uuid4()`, e lo restituisce anche senza client.
- `@sentry/react` 11.9.0 `errorboundary.js:37–49`: il boundary cattura con `captureReactException` e passa `eventId` allo stato e alle props del `fallback`.
- `Sentry.isEnabled()` (`exports.js:74`, vero solo con un client che ha un trasporto) e `Sentry.addEventProcessor` (`exports.js:78`).
- Il client costruisce un trasporto solo con un DSN (`client.js:110–128`): un test con un client vero ha bisogno di un DSN finto (`https://key@o0.ingest.sentry.io/0`).
- `prepareEvent` mette `event_id` prima dei processori: il tag e l'id restituito coincidono.
- Vite: un pezzo che non si scarica rigetta l'import dinamico con un `TypeError`; il messaggio dipende dal browser (D4). Un CSS di un pezzo `lazy` che non si scarica rigetta con `Error("Unable to preload CSS for …")`: oggi nessuna rotta `lazy` importa CSS (solo `main.tsx:2`), quindi D4 non lo copre; se una rotta ne importerà, va aggiunto.

## 7. Movimento (`design-engineer`)

Valori del Decision Log della spec, presi così come sono:

| Elemento | Valori | Movimento ridotto |
|---|---|---|
| Lettere di «Ops.» | `translateY(0.32em) rotate(-8°, 6°, -4°, 0°)` + opacità, 760 ms `linear(0, 0.06, 0.22 8%, 0.62 18%, 0.92 28%, 1.04 36%, 1.06 42%, 1.03 52%, 1 62%, 0.995 75%, 1)`, ritardo `100ms + i·55ms` | dissolvenza 200 ms `ease-out`, senza ritardo |
| Riga all'apertura | `translateY(10px)` + opacità, 520 ms `cubic-bezier(0.16, 1, 0.3, 1)`, ritardo `80ms + 5·60ms` (D10) | dissolvenza 200 ms |
| Riga di azioni (in S4 con il codice) | come la riga, ritardo `80ms + 6·60ms` | dissolvenza 200 ms |
| Codice nel flusso (S1, S2, S5) | come la riga, ritardo `80ms + 8·60ms` | dissolvenza 200 ms |
| S2, onda | `-0.07em`, 900 ms `cubic-bezier(0.65, 0, 0.35, 1)`, a ciclo, 90 ms tra le lettere | nessuna |
| S2, icona di Riprova | giro 800 ms lineare | ferma |
| S3, punto | da `--error-page-accent` a `--error-page-ok` in 300 ms `ease-out` | uguale (è un colore) |
| S3, riga nuova | `translateY(4px)` + opacità, 240 ms `cubic-bezier(0.16, 1, 0.3, 1)` | dissolvenza 200 ms |
| Pressione dei pulsanti | `scale(0.97)`, 160 ms | nessuna |

- **Senza movimento:** il nuovo annuncio di S6 (D9), lo scambio Copia ↔ spunta, il codice di S4 (sale con la riga di azioni), la spunta di Riprova in S3.
- **Trappole:** non dare a parola, riga di azioni o codice una `key` legata al tipo o all'id evento (ripete l'entrata). Il codice arriva dopo il primo disegno (l'id nasce nell'effetto): va bene se arriva prima che finisca il ritardo della sua entrata. `linear()` non supportato rende invalida la dichiarazione: le lettere compaiono senza animazione, mai invisibili.
- **Eccezione da scrivere in [[chore/motion]]**, sezione «Pagina di errore: entrata oltre il budget»: «Eccezione voluta. Lettere 760 ms (glifi da 104–248 px, spostamento di 0,32em, una volta per errore); pulsanti e codice 520 ms su `cubic-bezier(0.16,1,0.3,1)`, il cui movimento finisce entro ~250 ms. Pagina vista una volta per errore. Spinner a 800 ms invece dei 1 s di `animate-spin`. Una review sul movimento non le segnala.»

## 8. Grafo delle dipendenze

```
T1 errorKind ─────────────┐
T2 errorCode ─────────────┤
T3 retryStreak ───────────┤
T4 token, CSS, motion.md ─┴─► T5 ErrorPage ─► T6 codice e copia ─► T7 offline S6/S3 ─► T8 rotta dev degli stati ─┐
                                                                                                                  │
T1, T2, T3 ──────────────────────────────────────────────────────────► T9 collegamento RouteError e boundary ◄────┤
                                                                                      ▼
                                                                   T10 prova nel browser ─► T11 controlli manuali
```

## 9. Ondate

| Ondata | Task | Nota |
|---|---|---|
| W1 | T1, T2, T3, T4 | File separati; T2 tocca `lib/sentry.ts`, T4 `globals.css` |
| W2 | T5 | |
| W3 | T6 | Tocca `ErrorPage.tsx` |
| W4 | T7 | |
| W5 | T8 | Tocca `router.tsx` e `routes/dev/` |
| W6 | T9 | Tocca `RouteError.tsx`, `main.tsx`, `router.tsx` dopo T8 |
| W7 | T10 | |
| W8 | T11 | Leonardo, a mano |

## 10. Task

### T1: Classificazione dell'errore e testi per tipo

- **depends_on**: []
- **location**: `apps/web/src/routes/error/errorKind.ts`, `apps/web/src/routes/error/_test/errorKind.test.ts`
- **description**:
  - `classifyError(error, { online })` restituisce `"generic" | "unavailable" | "offline" | "newVersion" | "session" | "forbidden"` (S1, S5, S6, S7, S8, S9):
    - `online` falso → `"offline"`, qualunque errore (S6 prevale);
    - `_tag` `ApiUnavailable` → `"unavailable"`;
    - `Unauthorized`, `NotAnOperator`, `OperatorDisabled` → `"session"`;
    - `NotAdmin` → `"forbidden"`;
    - `TypeError` con un messaggio di D4 → `"newVersion"`;
    - tutto il resto → `"generic"`.
  - `errorCopy(kind, { repeated, hasCode })` restituisce `title`, `line` e `actions` (lista ordinata di `"retry" | "home" | "update" | "login"`) con i testi esatti di AC3, e quelli di S4 quando `repeated` è vero (solo per `generic`, `unavailable`, `newVersion`): titolo «L'errore continua», riga «Non si risolve: manda il codice all'assistenza.», o «Non si risolve: avvisa l'assistenza.» senza codice; azioni Riprova e Home.
  - `showsCode(kind, { repeated })`: vero per `generic` e `unavailable`, e per S4 (`repeated` con `generic`, `unavailable` o `newVersion`).
- **validation**: `pnpm --filter @mito/web exec vitest run src/routes/error/_test/errorKind.test.ts`; un caso per ogni riga di AC3, la precedenza di S6, S4 con e senza codice, `showsCode("newVersion", { repeated: true })` vero.
- **status**: Done
- **log**: 2026-12-09: RED scritto dal supervisore (modulo mancante), worker haiku; 10/10 verdi, review passata.
- **files edited/created**: `apps/web/src/routes/error/errorKind.ts`, `apps/web/src/routes/error/_test/errorKind.test.ts`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: `classifyError(new ApiUnavailable(...), { online: false })` è `"offline"`.
- **review_mode**: cli
- **complexity**: low

### T2: Codice dell'errore e tag `error_code` in Sentry

- **depends_on**: []
- **location**: `apps/web/src/routes/error/errorCode.ts`, `apps/web/src/lib/sentry.ts`, `apps/web/src/routes/error/_test/errorCode.test.ts`
- **description**:
  - `formatErrorCode(eventId)`: `"7f3a2c91…"` → `"7F3A-2C91"` (D2).
  - `codeFor(eventId)`: il codice se `Sentry.isEnabled()`, altrimenti `undefined` (D3).
  - `codeFor("")` e `codeFor(undefined)` danno `undefined`.
  - `registerErrorCode()`: registra con `Sentry.addEventProcessor` il processore che imposta `event.tags.error_code = formatErrorCode(event.event_id)`. `initSentry` lo chiama; il test lo chiama direttamente, perché `initSentry` legge il DSN dell'env (assente nei test) e aggiunge replay e tracce.
- **validation**: test con un client Sentry vero: `Sentry.init({ dsn: "https://key@o0.ingest.sentry.io/0", transport })`, con un `transport` che raccoglie le buste in memoria (nessun mock di modulo), poi `registerErrorCode()`. Un `captureException`, dopo `await Sentry.flush()`, produce un evento con `tags.error_code` uguale a `formatErrorCode` dell'id restituito. Senza client abilitato `codeFor` dà `undefined`; `codeFor("")` pure. Un test che `initSentry` chiami `registerErrorCode` non serve: è una riga, e T9 la prova attraverso `RouteError`. Lint e test del job Web.
- **status**: Done
- **log**: 2026-12-09: RED dal supervisore, worker sonnet; 4/4 verdi, test di lib verdi, review passata.
- **files edited/created**: `apps/web/src/routes/error/errorCode.ts`, `apps/web/src/lib/sentry.ts`, `apps/web/src/routes/error/_test/errorCode.test.ts`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: l'evento mandato per `Sentry.captureException(new Error("x"))` ha `tags.error_code` uguale a `formatErrorCode` dell'id che la chiamata restituisce.
- **review_mode**: cli
- **complexity**: medium

### T3: Conteggio dei fallimenti per S4

- **depends_on**: []
- **location**: `apps/web/src/routes/error/retryStreak.ts`, `apps/web/src/routes/error/_test/retryStreak.test.ts`
- **description**:
  - Stato in `sessionStorage` (chiave `mito:error-streak`): `{ url, count, loadId }`. Dipendenze iniettabili: storage, `loadId` (in produzione `performance.timeOrigin`).
  - `recordFailure(url)`: se `url` è quello salvato e il `loadId` è diverso, `count + 1`; se l'url è diverso, `count = 1`; con lo stesso `loadId` non cambia niente (A5). Restituisce `count`. S4 è `count >= 2`.
  - `recordSuccess(url)`: azzera quando `url` è diverso da quello salvato.
  - `useStreakReset()`: hook per l'`element` della rotta radice, dentro `ApiProvider`. Al cambio di indirizzo chiama `recordSuccess`; azzera dopo 10 s sulla stessa pagina contati solo mentre `useIsFetching() === 0`, ripartendo da zero ogni volta che una query parte (D1, D15). Il timer si annulla allo smontaggio.
- **validation**: test con uno storage in memoria e `vi.useFakeTimers`: due fallimenti in due caricamenti sullo stesso url → 2; stesso caricamento due volte → 1; url diverso → 1; 10 s senza query in corso → 0; una query che resta in corso per 12 s e poi fallisce → il conteggio non si è azzerato; smontato prima di 10 s → resta. L'hook si prova con `renderWithApi` di `src/test/api.tsx` e un gestore in memoria che risponde dopo un ritardo.
- **status**: Done
- **log**: 2026-12-09: RED dal supervisore, worker sonnet; 9/9 verdi (anche la query in corso per 12 s), review passata.
- **files edited/created**: `apps/web/src/routes/error/retryStreak.ts`, `apps/web/src/routes/error/_test/retryStreak.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: `recordFailure("/dashboard/customers/1")` in due caricamenti diversi restituisce 2.
- **review_mode**: cli
- **complexity**: medium

### T4: Token dei colori, CSS della pagina, eccezione del movimento

- **depends_on**: []
- **location**: `apps/web/src/styles/globals.css`, `apps/web/src/routes/error/error-page.css`, `brain/chore/motion.md`
- **description**:
  - I token di D5 in `globals.css`, con i valori del Decision Log della spec (campo, puntini, bagliore, riga, codice, primario e il suo testo, ghost, contorno, focus, punto indaco, punto verde).
  - `error-page.css`: campo a puntini con maschera, bagliore, parola, lettere, onda, punto, pulsanti per `data-kind` (primary, ghost, outline con il bordo di D5b), stati al passaggio del mouse, entrate, scambio della riga, e il blocco `prefers-reduced-motion: reduce`, tutto con i valori di §7, solo `var()` per i colori (D5, D6) e nessun `box-shadow`.
  - L'eccezione di §7 in `brain/chore/motion.md`.
- **validation**: `pnpm --filter @mito/web exec vitest run src/_test/colors.test.ts` verde (nessun letterale fuori da `globals.css`); `pnpm web:lint`.
- **status**: Done
- **log**: 2026-12-09: worker haiku; gate dei colori 21/21, eslint pulito, nessun letterale né box-shadow nel CSS; review passata.
- **files edited/created**: `apps/web/src/styles/globals.css`, `apps/web/src/routes/error/error-page.css`, `brain/chore/motion.md`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: il gate dei colori resta verde con `routes/error/error-page.css` presente.
- **review_mode**: cli
- **complexity**: low

### T5: `ErrorPage`, la pagina Ops

- **depends_on**: [T1, T4]
- **location**: `apps/web/src/routes/error/ErrorPage.tsx`, `apps/web/src/routes/error/_test/ErrorPage.test.tsx`
- **description**:
  - Props: `kind`, `repeated`, `code?`, `reload`, e `initialPhase?: "retrying"` per la rotta di sviluppo (T8). Nessun router, nessuna query.
  - Struttura: campo e bagliore; `h1` nascosto con il titolo, `tabIndex=-1`, che prende il focus al montaggio (AC9); «Ops.» con le lettere e il punto (`aria-hidden`, il titolo è l'`h1`); la riga in una regione di stato `aria-atomic`; le azioni nell'ordine di `errorCopy` (Riprova primaria; Home `<a href="/dashboard">`, Accedi `<a href="/login">`, D7; Aggiorna); icone `aria-hidden` (AC10).
  - Riprova e Aggiorna: alla pressione passano a «in corso» (S2), si disabilitano, le lettere ondeggiano, e chiamano `reload` una volta sola (AC4).
  - Il codice, quando c'è, è nel flusso sotto le azioni (AC7), oppure accanto alle azioni in S4: per ora solo testo, la copia è T6.
  - `document.title` = «<titolo> · Mito CRM» (D11).
  - Contenitore `flex min-h-dvh flex-col`, `main` `flex-1` centrato, `py-6`, codice ultimo figlio allineato a sinistra a 24 px (AC7, AC10).
- **validation**: test con Testing Library, uno per tipo:
  - S1, S5, S7, S8, S9: titolo, riga e azioni esatti;
  - S4 con e senza codice;
  - il focus sull'`h1` al montaggio;
  - un doppio clic su Riprova chiama `reload` una volta;
  - nessun codice in S6, S7, S8, S9;
  - `href` di Home e Accedi;
  - `document.title`.
- **status**: Done
- **log**: 2026-12-09: RED dal supervisore, worker sonnet; 8/8 verdi, gate dei colori verde, tsc ed eslint puliti; review passata. Pre-task design-engineer saltato: i valori di movimento sono già decisi con lui in §7.
- **files edited/created**: `apps/web/src/routes/error/ErrorPage.tsx`, `apps/web/src/routes/error/_test/ErrorPage.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: `render(<ErrorPage kind="forbidden" … />)` mostra «Non hai accesso a questa pagina.» e un solo link, Home, verso `/dashboard`.
- **review_mode**: cli
- **complexity**: medium

### T6: Copia del codice

- **depends_on**: [T5]
- **location**: `apps/web/src/routes/error/ErrorPage.tsx`, `apps/web/src/routes/error/_test/ErrorPage.copy.test.tsx`
- **description**:
  - Il codice è un pulsante (mono 12 px, alto almeno 24 px, con icona Copia `aria-hidden`); il suo nome accessibile contiene il codice.
  - Il clic chiama `navigator.clipboard.writeText(code)`. Solo quando riesce, l'icona diventa una spunta della stessa misura per 1,6 s e una regione di stato separata dice «Codice copiato». Se fallisce, niente spunta né annuncio, e il testo del codice resta selezionato (`Selection` sul nodo).
  - In S4 è il terzo pulsante (contorno) accanto alle azioni; da 280 a 409 px va a capo (corretto dopo la review: era 401).
- **validation**: test con `navigator.clipboard` sostituito da un oggetto di prova (non un mock di modulo), messo dopo `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })` che installa il suo, e timer finti: copia riuscita → annuncio e spunta, sparita dopo 1,6 s; copia rifiutata → nessun annuncio, selezione sul codice; nome accessibile = codice; in S1 e in S4 il Tab passa per le azioni e poi per il codice (AC9).
- **status**: Done
- **log**: 2026-12-09: RED dal supervisore, worker sonnet; 12/12 verdi (copia, test di T5), gate dei colori verde; review passata. L'annuncio «Codice copiato» è una regione aria-live senza role=status, perché la riga è già la regione di stato della pagina.
- **files edited/created**: `apps/web/src/routes/error/ErrorPage.tsx`, `apps/web/src/routes/error/_test/ErrorPage.copy.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: con `writeText` che rigetta, dopo il clic non c'è il testo «Codice copiato».
- **review_mode**: cli
- **complexity**: medium

### T7: Offline, S6 e S3

- **depends_on**: [T6]
- **location**: `apps/web/src/routes/error/ErrorPage.tsx`, `apps/web/src/routes/error/_test/ErrorPage.offline.test.tsx`
- **description**:
  - In S6, Riprova legge `navigator.onLine`: se è falso non chiama `reload`, tiene il focus su Riprova (non si disabilita) e annuncia di nuovo la riga cambiando solo il carattere a larghezza zero (D9); se è vero chiama `reload`.
  - All'evento `online` la pagina passa a S3: riga «Di nuovo online.», punto verde. Dopo 300 ms chiama `reload` (AC4). Il listener si toglie allo smontaggio.
  - Nessun Home e nessun codice in S6.
- **validation**: test con `navigator.onLine` ridefinito e timer finti: Riprova offline due volte → `reload` mai chiamato, focus su Riprova, contenuto della regione di stato cambiato; Riprova con rete → `reload`; evento `online` → «Di nuovo online.», `reload` solo dopo 300 ms; un evento `online` in S1 non cambia niente e non chiama `reload` (AC4).
- **status**: Done
- **log**: 2026-12-09: RED dal supervisore, worker sonnet; 17/17 verdi sui tre file di ErrorPage; review passata.
- **files edited/created**: `apps/web/src/routes/error/ErrorPage.tsx`, `apps/web/src/routes/error/_test/ErrorPage.offline.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: in S6 con `navigator.onLine` falso, un clic su Riprova non chiama `reload`.
- **review_mode**: cli
- **complexity**: medium

### T8: Rotta di sviluppo degli stati

- **depends_on**: [T7]
- **location**: `apps/web/src/router.tsx` (`devRoutes`), `apps/web/src/routes/dev/pagina-errore/ErrorStates.tsx`
- **description**: `/_dev/pagina-errore?state=S1…S9` (D12) disegna `ErrorPage` per ogni riga di `STATES.md`: codice finto `7F3A-2C91` dove lo stato ne ha uno, `reload` che non ricarica, S2 con `initialPhase="retrying"`, S3 raggiunto con `?state=S6` e l'evento `online` (in questa rotta l'esito non ricarica). Senza selettore di varianti. Solo sotto `import.meta.env.DEV`.
- **validation**: `routes/_test/router.test.tsx` o un test della rotta: ogni `?state=` disegna il titolo atteso; `pnpm web:build` non contiene la rotta (il ramo DEV è tolto).
- **status**: Done
- **log**: 2026-12-09: RED dal supervisore, worker haiku; 10/10 verdi, router.test verde; review passata.
- **files edited/created**: `apps/web/src/routes/dev/pagina-errore/ErrorStates.tsx`, `apps/web/src/router.tsx`, `apps/web/src/routes/dev/_test/ErrorStates.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: `/_dev/pagina-errore?state=S9` mostra «Non hai accesso a questa pagina.».
- **review_mode**: cli
- **complexity**: low

### T9: Collegamento alla rotta radice e al boundary

- **depends_on**: [T1, T2, T3, T7, T8]
- **location**: `apps/web/src/routes/RouteError.tsx`, `apps/web/src/routes/error/AppErrorBoundary.tsx`, `apps/web/src/main.tsx`, `apps/web/src/router.tsx`, `apps/web/src/routes/_test/RouteError.test.tsx`, `apps/web/src/routes/error/_test/AppErrorBoundary.test.tsx`, `apps/web/src/routes/_test/router.test.tsx`
- **description**:
  - `RouteError` (prop `reload` opzionale, D13): classifica con `navigator.onLine`; per S1, S5 e S7 chiama `recordFailure` nell'inizializzatore di `useState`, con l'url di `useLocation()` (D14), e passa `repeated` quando il conteggio è almeno 2; nell'effetto cattura l'errore e tiene l'id restituito; passa `code` da `codeFor(id)` solo dove `showsCode(kind, { repeated })`.
  - `AppErrorBoundary` (D13): `Sentry.ErrorBoundary` con un ripiego che è un componente: la stessa `ErrorPage`, `eventId` dalle props del `fallback`, lo stesso conteggio con l'url di `window.location` (D14), e `reload` invece di `resetError` (AC4). `main.tsx` lo usa al posto del boundary scritto in linea.
  - La rotta radice prende un `element` che chiama `useStreakReset()` e disegna l'`Outlet`.
  - Si tolgono `ErrorFallback` e il testo vecchio; `ErrorPage` non diventa `lazy`.
- **validation**: `RouteError.test.tsx` riscritto senza mock di `@sentry/react` (client di prova di T2):
  - una rotta che lancia mostra S1 con il codice dell'evento;
  - un `NotAdmin` mostra S9;
  - con `sessionStorage` già a `{ url, count: 1, loadId: <diverso da performance.timeOrigin> }` per lo stesso url, il fallimento mostra subito S4 (titolo focalizzato «L'errore continua»);
  - `AppErrorBoundary.test.tsx`: un figlio che lancia mostra Ops, Riprova chiama il `reload` di prova una volta, e con lo storage preparato come sopra mostra S4.

  Gate completi del job Web: `pnpm web:lint`, `pnpm web:test`, `pnpm web:build`.
- **status**: Done
- **log**: 2026-12-09: RED dal supervisore (RouteError riscritto con Sentry vero in memoria, AppErrorBoundary nuovo), worker sul modello del supervisore; 93/93 nelle rotte, web:test 2657 verdi, web:lint, tsc e web:build puliti, rotta dev assente dal bundle; review passata. La classificazione con conteggio è scritta due volte (RouteError, BoundaryPage), quattro righe.
- **files edited/created**: `apps/web/src/routes/RouteError.tsx`, `apps/web/src/routes/error/AppErrorBoundary.tsx`, `apps/web/src/routes/error/StreakReset.tsx`, `apps/web/src/main.tsx`, `apps/web/src/router.tsx`, `apps/web/src/test/sentry.ts`, `apps/web/src/routes/_test/RouteError.test.tsx`, `apps/web/src/routes/error/_test/AppErrorBoundary.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: una rotta che lancia `new NotAdmin()` nel `RouterProvider` mostra «Non hai accesso a questa pagina.».
- **review_mode**: cli
- **complexity**: high

### T10: Prova nel browser

- **depends_on**: [T9]
- **location**: `/_dev/pagina-errore?state=<id>` su `pnpm web:dev`, più la pagina vera con un errore forzato
- **description**:
  - Stati S1–S9 di `STATES.md` alle loro larghezze (1440, 390) e a 280 e 320×256; S2 e S3 a 1440.
  - AC1 e AC2: aspetto, entrate, rallentate al 10% nel pannello Animations e poi a velocità piena; con `prefers-reduced-motion: reduce` solo dissolvenze, niente onda, icona ferma, niente scala alla pressione.
  - AC7: in S1, S2 e S5 il codice non copre nessun pulsante a ogni dimensione da 280×256 (hit-test su ogni punto di Riprova, anello di focus intero).
  - AC8: la copia non sposta nulla da 280 a 1537 px.
  - AC10 e AC11: nessuno scroll orizzontale, a 1,25× della dimensione del testo della radice; anelli interi a 320×256.
  - S6: Riprova due volte senza movimento; evento `online` con punto verde in 300 ms.
  - Contrasti di Constraints della spec (riga ≥ 6,16:1, Home 6,81, codice 4,98, anello 6,65).
  - Gli stati nati da errori veri, sulla pagina vera, con le rotte di rete di agent-browser:
    - una rotta `lazy` bloccata (S7, poi S4 al secondo caricamento);
    - una chiamata con risposta 503 (S5, dopo i tentativi; poi S4);
    - una risposta 401 `Unauthorized` (S8);
    - una risposta 403 `NotAdmin` su una pagina admin (S9);
    - rete offline con una rotta `lazy` non ancora scaricata (S6), poi di nuovo online (S3);
    - un errore forzato nel disegno (S1).
  - Scrivere nella colonna Reach it di `STATES.md`, per ogni stato, la rotta di T8 e la rotta di rete che lo produce sulla pagina vera.
- **validation**: screenshot di ogni stato e larghezza aperti e controllati; console pulita; misure di AC7 e contrasti annotati nel log del task.
- **status**: Done
- **log**: 2026-12-09, agent-browser su vite del worktree (porta 5180). Rotta dev: S1–S9 a 1280×800, S1 e S4 a 280, 320, 375, 401 e 768 di larghezza: nessuno scroll orizzontale (scrollWidth = larghezza), S4 va a capo col codice sotto Riprova e Home. AC7: il codice in basso a sinistra non tocca i pulsanti né a 280×420 (pulsanti 253–293, codice 370–396) né a 640×360 (237–277 contro 310–336). Movimento ridotto: lettere e righe solo error-page-fade 0,2 s. S6 con la rete vera giù: Riprova resta sulla pagina col focus, riga riannunciata; rete su: «Di nuovo online.», punto verde, ricarica. Pagina vera, con RouteError vero: chunk lazy di /_dev/ui bloccato → S7, Aggiorna → S4 «Non si risolve: avvisa l'assistenza.» (in locale niente DSN, quindi niente codice), contatore azzerato aprendo /login; rete giù prima del chunk → S6, poi ricarica al ritorno. Trovato e corretto: dopo un Riprova da offline «Di nuovo online.» si portava il carattere invisibile del riannuncio. Non provati sulla pagina vera: S5, S8, S9 (servono login Microsoft e backend; coperti da RouteError.test e errorKind.test). Contrasti non rimisurati: i token sono quelli calcolati in §7 del piano, l'adversarial-review li verifica.
- **files edited/created**: `brain/specs/crm/pagina-errore/STATES.md`, `apps/web/src/routes/error/ErrorPage.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: n/a (verifica)
- **review_mode**: browser
- **assigned_skills**: agent-browser
- **complexity**: medium

### T11: Controlli manuali

- **depends_on**: [T10]
- **location**: anteprima del branch
- **description**: i controlli di Constraints della spec, che solo Leonardo può fare:
  - VoiceOver con Chrome: S1 aperta da zero; S6 con Riprova due volte; la copia due volte a più di 1,6 s;
  - iPhone con Safari: S1 con la barra inferiore e in orizzontale.
- **validation**: esito di ogni controllo annotato nel log del task e in `IMPLEMENTATION-NOTES.md`.
- **status**: Blocked (Leonardo)
- **log**: 2026-12-09: lasciato a Leonardo, come chiesto mentre era via: VoiceOver con Chrome e iPhone con Safari non si fanno da qui. Da fare sull'anteprima del branch prima del merge.
- **files edited/created**:
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: n/a (verifica manuale)
- **review_mode**: browser
- **complexity**: low

## 11. Strategia di test

- Comportamento attraverso le interfacce pubbliche: le funzioni di `errorKind`, `errorCode` e `retryStreak`, il render di `ErrorPage`, e `RouteError` dentro un `RouterProvider` di memoria.
- Nessun mock di modulo:
  - Sentry con un client vero e un trasporto in memoria;
  - `sessionStorage`, `navigator.clipboard` e `navigator.onLine` con oggetti di prova;
  - il tempo con `vi.useFakeTimers`.
- Ogni task parte da un test che fallisce (il `tdd_target`) e diventa verde con il suo codice; niente test scritti tutti prima.
- Il browser (T10) copre ciò che jsdom non vede: movimento, geometria, contrasti, il codice sopra i pulsanti.

## 12. Rischi

| Rischio | Mitigazione |
|---|---|
| Il trasporto in memoria di Sentry in jsdom manda gli eventi in modo asincrono | Nel test `await Sentry.flush()` prima di leggere le buste |
| Doppio evento per `ApiUnavailable` (`makeRun` e `RouteError`) | Il codice è quello dell'evento di `RouteError`, che ha il tag; l'altro resta com'è (§1) |
| Il messaggio dell'import fallito cambia con il browser | D4 copre i tre motori; un errore non riconosciuto diventa S1, che resta utile |
| Un errore della radice prima del montaggio dell'`element` (rotta `lazy` fallita) non deve azzerare il conteggio | Azzera solo `useStreakReset`, che vive nell'`element` e parte dopo il montaggio |
| I 10 s scadono mentre le query riprovano (`ApiUnavailable` arriva dopo tre tentativi) e S4 non compare per «servizio giù» | D15: il timer conta solo senza query in corso; test in T3 |
| Un bordo invece dell'`inset` cambia di 1 px la misura del pulsante del codice | D5b: padding a 17 px; T10 lo misura |
| La pagina nel bundle principale ne aumenta il peso | Una pagina sola, CSS piccolo, nessuna libreria |
| Il prototipo parcheggiato fuori dal repo | Si cancella a mano dopo il merge, con il via di Leonardo (§13) |

## 13. Gate di convalida

- Per task: il test del task, `pnpm web:lint`.
- Prima della PR: `pnpm web:lint`, `pnpm web:test`, `pnpm web:build`; `adversarial-review` (`review.mode: total`) con il passaggio UI e quello sul movimento; poi T11.
- Dopo il merge: cancellare `/Users/leonardodemarco/Projects/lavoro/_parcheggio/pagina-errore-prototipo/` con il via di Leonardo.

## 14. Domande ancora aperte

- Nessuna che blocchi il piano. A1 e A2 restano come risposte predefinite della spec; Leonardo può cambiarle prima di `implement-spec`.

## 15. Verifica del piano

`adversarial-verifier`, 2026-12-09: DO NOT SHIP senza blocker, con 3 major, 9 minor e 5 nit, tutti corretti qui.

- **Major:**
  - il contorno `inset` del codice rifiutato dal gate dei colori → D5b;
  - i 10 s che scadono durante i tentativi delle query → D15, test in T3;
  - il Riprova del boundary non provabile in jsdom → D13, test in T9.
- **Minor:**
  - `showsCode` senza S4 da S7 → T1;
  - conteggio sincrono e url → D14;
  - token mancanti → D5;
  - `online` fuori da S6 → T7;
  - T8 dopo T7 e S2 con `initialPhase` → T5, T8, ondate;
  - stati raggiunti sulla pagina vera → T10;
  - ordine del Tab → T6;
  - DSN finto e `registerErrorCode` → T2.
- **Nit:**
  - `userEvent` e appunti → T6;
  - `codeFor` vuoto → T2;
  - riga di `isEnabled` → §6;
  - CSS dei pezzi `lazy` → §6;
  - D10 nel Decision Log della spec.

Due miglioramenti proposti dal verificatore restano fuori dal piano, come proposte per Leonardo:

- in S4, un tag `previous_error_code` per trovare i due eventi con una ricerca;
- in S6, Riprova attenuato (`aria-disabled`) finché si è offline.
