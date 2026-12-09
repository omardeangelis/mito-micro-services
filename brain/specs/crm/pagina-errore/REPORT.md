---
domain: crm
type: review
scope: spec
spec: pagina-errore
review_target: "spec implementation"
base_ref: origin/dev (9d12d5b9)
head_ref: claude/pagina-errore (working tree)
verdict: ship
review_impact: critical
human_in_loop: true
links:
  - "[[specs/crm/pagina-errore/RUBRIC]]"
  - "[[specs/crm/pagina-errore/SPEC]]"
  - "[[specs/crm/pagina-errore/PLAN]]"
  - "[[specs/crm/pagina-errore/FLOW]]"
  - "[[specs/crm/pagina-errore/IMPLEMENTATION-NOTES]]"
ingested: false
last_ingested: null
created: 2026-12-09
updated: 2026-12-09
---

# Review Report: Pagina di errore «Ops»

## Verdict

**SHIP** · impact: critical

La prima tornata dava DO NOT SHIP: cinque MAJOR, su v1, v2, v3 (insieme a v4), v5 e v7. Sono tutti corretti prima del merge. Un verificatore nuovo, in un contesto pulito, ha ricontrollato le correzioni e ha dato SHIP: 1731 test verdi, tsc ed eslint puliti. L'unico MINOR che aveva segnalato, un test mancante, è stato aggiunto: il test fallisce senza la correzione e passa con essa. Restano i controlli umani della checklist.

## Coverage

- Rubric passes run: 7/7. v3 e v4 sul modello più forte, gli altri sul modello intermedio. Poi un ricontrollo delle correzioni, sul modello intermedio.
- Passes skipped or failed: nessuno.
- UI pass: eseguito su http://localhost:5180/_dev/pagina-errore?state=S1…S9, solo Chromium 153. La sonda `contrast` non legge i colori `oklch()`, quindi il verificatore ha misurato i contrasti con una conversione a sRGB su canvas. `axe.sh` e i dispositivi non sono stati eseguiti.

## Findings

| Severity | Concern (verifier) | Location | Problem | Required fix / evidence | Durable? |
|----------|--------------------|----------|---------|-------------------------|----------|
| MAJOR | v3 + v4: mount point, telemetria (AC6) | `apps/web/src/routes/RouteError.tsx` (effetto di cattura) | Lo stesso oggetto errore rimontato (Indietro/Avanti su una query fallita in cache) veniva catturato di nuovo. Sentry non manda nulla, ma restituisce un id nuovo: la pagina mostrava un codice che nessun evento ha. | **Corretto.** `captureOnce` in `errorCode.ts` tiene l'id per ogni oggetto errore in una WeakMap. Test: «shows the code of the event it sent when the same error comes back». | no |
| MAJOR | v5: interazioni (AC4, S3) | `apps/web/src/routes/error/ErrorPage.tsx` (effetto `online`) | L'effetto dipendeva da `reload`, che il default di `RouteError` ricrea a ogni render. Il cleanup cancellava il timer dei 300 ms e la pagina restava su «Di nuovo online.». | **Corretto.** `reload` passa da un ref e l'effetto dipende solo da `[offline]`. Test con un rerender tra l'evento e i 300 ms. | no |
| MAJOR | v2: contatore S4 (AC4) | `apps/web/src/routes/error/retryStreak.ts` (`resolveDeps`) | Dove lo storage è bloccato, leggere `window.sessionStorage` lancia `SecurityError`. Pagina di errore, fallback e rotta radice cadevano. | **Corretto.** `tabStorage()` ripiega su uno storage che non tiene nulla. Test con il getter che lancia. | no |
| MAJOR | v1: classificazione (AC3, S7, OQ5) | `apps/web/src/routes/error/errorKind.ts` | Il preload di Vite fallito (`Error("Unable to preload CSS for …")`, non un `TypeError`) finiva in S1 invece che in S7. | **Corretto.** Riconosce `/^unable to preload /i` su ogni `Error`. Test su CSS e dipendenze, online e offline. | no |
| MAJOR | v7: movimento (AC2, D10) | `SPEC.md` Decision Log, `brain/chore/motion.md` | Il Decision Log diceva 380 ms di ritardo per riga, pulsanti e codice. Il CSS, come prevede §7 del piano, scala a 380/440/560 ms. | **Corretto nella spec.** D10 e `motion.md` registrano `80ms + i·60ms`. Il codice non cambia. | no |
| MINOR | v6: UI (AC4) | riga delle azioni in S4 | Il codice va a capo fino a 409 px (409,5 px di contenuto), non fino ai 401 della spec. | **Corretto nella spec**, con una riga nel Decision Log: l'andare a capo è un reflow corretto. | no |
| MINOR | v3: gate | `apps/web/src/routes/dev/_test/ErrorStates.test.tsx` | Test instabile: `online` partiva prima che il listener fosse attaccato. | **Corretto.** Il test aspetta `document.title`, che si imposta nello stesso commit. | no |
| MINOR | v5: copia (AC8) | `ErrorPage.tsx` (CodeButton) | Una copia fallita entro 1,6 s da una riuscita lasciava la spunta. | **Corretto,** con un test (ricontrollo). | no |
| MINOR | v5: AC9 | `errorKind.ts` (riga di S4) | Il codice arriva dopo il primo disegno, così in S4 la riga cambia da «avvisa l'assistenza» a «manda il codice» e viene annunciata due volte. | Accettato: il Decision Log dice già che il codice compare dopo il primo disegno. È un candidato di miglioramento. | sì |
| MINOR | v7: movimento | `ErrorPage.tsx` | Riprova entro ~1,2 s dall'apertura passa all'onda mentre le lettere entrano ancora. | Accettato: Riprova ricarica la pagina. | no |
| MINOR | v2: contatore | `retryStreak.ts` (`useStreakReset`) | Una pagina che richiede dati più spesso di 10 s non azzera mai il conteggio per tempo. | Accettato. L'azzeramento su un altro indirizzo resta; il caso è raro nell'app. | sì |
| NIT | v1 | `openState.ts` | La regola di conteggio era duplicata da `turnsRepeated`. | **Corretto:** `openState` usa `turnsRepeated`. | no |
| NIT | v4 | `src/test/sentry.ts` | Il client di test non ha le integrazioni di default, e i processori si accumulano tra un test e l'altro. | Nessuno: il processore è idempotente e la deduplicazione è stata sondata senza errori. | no |
| NIT | v5 | `ErrorPage.tsx` (`writeText`) | Un'eccezione sincrona di `writeText` non seleziona il codice. | Nessuno: l'API restituisce una promessa. | no |
| NIT | v7 | `error-page.css` | Con il movimento ridotto resta la transizione di colore del punto (300 ms). | È voluto: cambia solo il colore, nulla si sposta. | no |

## What passed

| Concern (verifier) | Evidence |
|--------------------|----------|
| v1: classificazione | S6 vince su tutto. I `_tag` coincidono con le classi di `packages/contract/src/errors.ts` e `api/runtime.ts`. Titoli, righe, azioni e visibilità del codice seguono AC3. Home e Accedi sono `<a>` semplici. Nessun cambiamento all'auth. |
| v2: contatore | La chiave è `pathname+search`, per scheda. Contano solo S1, S5 e S7. Un caricamento conta una volta, anche con StrictMode. Il conteggio si azzera su un altro indirizzo e dopo 10 s, e due download falliti danno S4. |
| v3: mount point | `StreakReset` disegna l'Outlet e i 15 test del router passano. Entrambi i punti mostrano Ops, senza doppi report tra rotta, boundary e handler di root. Riprova del boundary ricarica. ErrorPage funziona senza router. La pagina è nel bundle d'ingresso e la rotta dev è assente dalla build. |
| v4: telemetria | Il tag è uguale alla stringa mostrata (sorgente di `prepareEvent`). Non ci sono dati personali e non c'è codice senza DSN. Il processore è registrato dopo `init` e tocca solo `tags`. L'indirizzo nel sessionStorage è già noto a Sentry e alla cronologia. |
| v5: interazioni | Un solo tentativo per un doppio clic. «Di nuovo online.» solo in S6. Riprova offline tiene il focus e riannuncia. La copia annuncia solo quando riesce e una seconda copia dopo 1,6 s riannuncia. Il focus va sul titolo e il Tab passa dalle azioni al codice. |
| v6: UI | 8 stati × 27 larghezze da 280 a 1537 px × altezze 256 e 800 × font 1 e 1,25: niente scroll orizzontale, niente sovrapposizioni, anelli di focus interi, icone `aria-hidden`, codice alto 25,5 px, «Ops.» a 24 px dal bordo. Contrasti: riga 6,16, Home 6,81, codice 4,98, anello 6,65. La copia non sposta nulla. |
| v7: movimento | La molla `linear()` delle lettere (760 ms), la salita (520 ms), l'onda, lo spinner, lo scambio e il punto rispettano i valori. Ogni animazione ha la sua regola per il movimento ridotto. Le eccezioni oltre i 300 ms sono in `motion.md`. |
| Ricontrollo | I difetti 1–6 sono risolti e coperti da test: 1731 test, tsc ed eslint puliti, nessun difetto nuovo. |

## Per-concern verdicts

| Pass | Charter | Verdict | Rationale |
|------|---------|---------|-----------|
| v1 | Classificazione e stati | DO NOT SHIP → corretto | Il preload di Vite finiva in S1. Corretto e testato. |
| v2 | Contatore di S4 | DO NOT SHIP → corretto | Uno storage bloccato faceva cadere la pagina. Corretto e testato. |
| v3 | Mount point e raggio d'azione | DO NOT SHIP → corretto | La seconda cattura dello stesso errore mostrava un codice orfano. Corretto e testato. |
| v4 | Telemetria Sentry | DO NOT SHIP → corretto | Stessa causa di v3. |
| v5 | Interazioni | DO NOT SHIP → corretto | Il timer dei 300 ms veniva cancellato. Corretto e testato. |
| v6 | UI | SHIP | Un solo MINOR sul numero di AC4, corretto nella spec. |
| v7 | Movimento | DO NOT SHIP → corretto | D10 non registrava i ritardi a scalare. Corretta la spec. |
| ricontrollo | Le correzioni dei sei difetti | SHIP | Restava un test mancante, aggiunto. |

## Human Review Checklist

1. Sul branch, da `apps/web`, eseguire i gate di AGENTS.md: `pnpm web:lint`, `pnpm web:test`, `pnpm web:build`, e dalla radice `SKIP_ENV_VALIDATION=true pnpm exec next lint`, `pnpm exec tsc --noEmit`, `pnpm run test --run`. Esito atteso: tutti verdi.
2. Con `pnpm web:dev`, aprire `/_dev/pagina-errore?state=S1`…`S9` e confrontare ogni stato con `STATES.md`. Esito atteso: titoli, righe e azioni come in AC3.
3. VoiceOver con Chrome (Constraints, T11 del piano):
   - S1 aperta da zero: viene letto il titolo, poi Tab porta a Riprova;
   - S6: VO+Spazio due volte su Riprova, la riga viene letta due volte;
   - la copia del codice, due volte a più di 1,6 s: «Codice copiato» viene letto ogni volta.
4. iPhone con Safari: S1 con la barra inferiore e in orizzontale. Esito atteso: niente tagliato e il codice non copre Riprova.
5. Sull'anteprima o in staging con il DSN di Sentry, forzare un errore. Copiare il codice mostrato e cercare `error_code:<codice>` in Sentry. Esito atteso: si trova un solo evento, quello dell'errore.
6. Dopo il merge, dare l'ok per cancellare il prototipo parcheggiato in `/Users/leonardodemarco/Projects/lavoro/_parcheggio/pagina-errore-prototipo/`.

## Acceptance criteria check (case B)

| Criterion | Met / Unmet / Blocked | Notes |
|-----------|-----------------------|-------|
| AC1 | Met | Valori via token, gate dei colori verde, misurato da v6. |
| AC2 | Met | v7, con D10 corretta. |
| AC3 | Met | v1, dopo la correzione del preload di Vite. |
| AC4 | Met | v2, v3 e v5, dopo le correzioni; il numero di S4 è corretto in 409 px. |
| AC5 | Met | v1 e v3. |
| AC6 | Met | v4, dopo `captureOnce`. La ricerca vera in Sentry è il punto 5 della checklist. |
| AC7 | Met | v6, da 280×256. |
| AC8 | Met | v5 e v6. |
| AC9 | Met | v5. La riga di S4 annunciata due volte resta come candidato di miglioramento. |
| AC10 | Met | v6. Il controllo con VoiceOver è il punto 3 della checklist. |
| AC11 | Met | v6, anche a 1,25×. Il controllo su iPhone è il punto 4 della checklist. |

## Feature-improvement candidates

| Candidate (verifier) | Evidence | Who gains | Size | Outcome |
|----------------------|----------|-----------|------|---------|
| v5: dare il codice a S4 prima del primo disegno, così la riga viene annunciata una volta | `errorKind.ts`, riga di S4 | chi usa lo screen reader | small | proposto |
| v4: un `captureOnce` usato anche da `PanelBoundary` e `ContactsError` | `PanelBoundary.tsx:26`, `ContactsError.tsx:29` | assistenza | small | proposto |
| v4: limitare il tag `error_code` agli eventi di errore | `errorCode.ts` | assistenza | small | proposto |
| v3: `RouteError` chiama `forgetFailedQueries`, così Indietro/Avanti richiede di nuovo i dati | `queryClient.ts:76-85` | operatori | small | proposto |
| v6: bordo del pulsante del codice in S4 più marcato (1,92:1) | `globals.css`, `--error-page-outline` | tutti | small | proposto |
| v7: il ritardo d'entrata in una variabile `--delay` invece che derivato da `--i` | `error-page.css` | chi mantiene | small | proposto |

## Notes for docs-maintenance

- Durable findings to fold into `brain/tech-debt/crm/pagina-errore.md`:
  - la riga di S4 annunciata due volte (il codice arriva dopo il primo disegno);
  - l'azzeramento per tempo che non scatta su pagine che richiedono dati più spesso di 10 s.
- Domain pages that should backlink this review: le pagine del dominio crm sulla gestione degli errori di `apps/web`, se ci sono.
