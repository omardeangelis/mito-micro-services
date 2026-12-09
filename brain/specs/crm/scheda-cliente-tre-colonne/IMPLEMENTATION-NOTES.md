---
domain: crm
type: implementation-notes
spec: scheda-cliente-tre-colonne
links:
  - "[[specs/crm/scheda-cliente-tre-colonne/SPEC]]"
ingested: false
last_ingested: null
created: 2026-12-09
updated: 2026-12-09
---

# Implementation Notes

## Summary

- In corso: la scheda cliente a pagina intera, in tre colonne, in `apps/web`.

## Execution Mode

- Mode: `parallel`, onda per onda come §8 del piano.
- Delegation: `supervised` (`brain.config.json`): un worker per task sul livello della sua `complexity`; i test RED e la revisione sono dell'orchestratore.
- Escalations: nessuna finora.

## Deviations From the Plan

- T12: `DashboardShell.tsx` e `AppLoading.tsx` sono cambiati, contro il rischio del piano «`DashboardShell` non si tocca»: l'altezza del riquadro passa da `calc(100dvh-16px)` a `calc(100dvh-1rem)`. Al carattere normale è lo stesso valore, quindi nessuna pagina cambia; a 1,25× la finestra non scorre più di 4 px (AC35). ~~Vale per tutte le pagine.~~ Dopo la revisione (v3, R6) Leonardo ha deciso il 2026-12-09: solo sulla scheda cliente. `CustomerPage` esporta `handle = { sheetFollowsFont: true }`, `DashboardShell` lo legge con `useMatches`; le altre pagine e `AppLoading` restano a `calc(100dvh-16px)`.
- T12: il prototipo è cancellato (`VarianteA.tsx`, `SchedaClientePrototype.tsx`, rotta `/_dev/scheda-cliente-prototipo`); resta la rotta di sviluppo della pagina vera con gli stati.

- G0: `origin/dev` non aveva commit in più (merge non servito). Il prototipo della pagina d'errore dell'altra sessione (`routes/dev/pagina-errore/` e la sua rotta) è stato spostato, su decisione di Leonardo, in `~/Projects/lavoro/_parcheggio/pagina-errore-prototipo/` (con `ROUTE.txt`, il pezzo di `router.tsx` da rimettere).

## Surprises and Decisions

- T12: il paragrafo dell'operatore era nominato con `aria-labelledby`, che su un `<p>` non vale (axe, `aria-prohibited-attr`): ora contiene «Operatore, » nascosto a vista e si legge una volta sola.
- T6: D6 partiva da un presupposto sbagliato: `InputWithCopy` ha quattro utenti, tre nella pagina pratica. `copyLabel` è facoltativo e la pagina pratica tiene il nome di oggi; il debito è in [[tech-debt/crm/scheda-cliente-tre-colonne]].

- T1: `rifiuto-assegnazione` è un cliente **senza operatore**: `canSelfAssign` (`packages/domain/src/contact/permissions.ts`) mostra «Assegna a te» solo per un cliente libero, quindi il rifiuto è il caso «sembrava libero, un collega l'ha preso». Lo stato `tante-note` del prototipo (che univa alert lungo e 8 pratiche) è stato diviso in `alert-lungo`, `tante-pratiche` e `tante-note`.
- T1: `offline` riusa il meccanismo di `errore-lettura`: il `fetch` del backend finto non distingue un errore di rete da un 500 (il client li ritenta tutti e due).
- T1: `test/customers.ts` ha un interruttore nuovo, `updateError`, per far fallire «Salva» con `Unauthorized` (`sessione-scaduta`).
- Onda 5: due asserzioni di `CustomerPage.test.tsx` contraddicevano la spec approvata. AC66 voleva assente «Il cliente non ha un contatto attivo», che AC11 ora richiede; il clic su «P-1» trovava due elementi, perché elenco e tabella stanno tutti e due nel DOM (D12). Le ha aggiornate l'orchestratore.
- T9: la colonna Note della pagina non è più una fermata del Tab: lo è «Elenco note», che dentro scorre. Altrimenti c'erano due fermate di fila con quasi lo stesso nome.
- T7: il tipo di `alert` del riepilogo accetta `message` facoltativo invece di `ContactDetail["alert"]` intero, per non cambiare i test di oggi che passano solo `deadline`.

- Correzioni del primo giro di revisione ([[specs/crm/scheda-cliente-tre-colonne/REPORT]]), fatte dall'orchestratore, ognuna con il suo test rosso prima:
  - dialogo di uscita: le animazioni hanno `motion-safe:` (`motion-safe:data-[state=open]:animate-in`, `motion-safe:data-[state=closed]:animate-out`), `duration-200` anche sull'overlay. Un primo `motion-reduce:animate-none` non funzionava: perde contro i selettori `data-[state]`, che pesano di più (secondo giro, v2); il CSS servito ha `enter` ed `exit` solo in `(prefers-reduced-motion: no-preference)`;
  - AC4: l'indirizzo della lista resta nello stato della voce di cronologia, che le sostituzioni della pagina conservano (vedi il quarto giro sotto);
  - AC31/AC8: `useCustomerPractices` porta alla pagina d'errore della rotta (`routeErrorWhenEmpty`); il titolo «Pratiche Cliente» e «Aggiungi Pratica» ci sono anche mentre le pratiche caricano;
  - AC34: dopo «Salva» il focus va al titolo anche se il bottone disabilitato l'ha perso (`focusIsLost()`);
  - AC32: i valori inviati, non quelli dopo la risposta, diventano i valori iniziali: un campo cambiato durante il salvataggio resta da salvare;
  - AC34: con la conferma aperta, una seconda navigazione non sovrascrive il punto a cui tornare;
  - AC35: `DatePickerFormItem` ha `labelClassName` (predefinito `mb-1`, gli altri form uguali); la scheda passa `""`;
  - riga del titolo di «Pratiche Cliente» con `flex-wrap`; colonna Anagrafica con `xl:rounded-bl-[11px]`; `InputWithCopy` rimette il testo nascosto (`{copyLabel}`); tolto il secondo `<Toaster />` dalla rotta di sviluppo;
  - test dell'alert a mezzanotte di Roma, nel giorno dell'ora legale e con la scadenza che passa a scheda aperta.
- Secondo giro (v4): se il salvataggio in corso riesce con la conferma aperta, il dialogo restava aperto e il titolo ripiegava su «Hai una nota non inviata» senza note. Ora, quando non resta niente da perdere con la navigazione fermata, la pagina esce dove l'utente aveva chiesto (`blocker.proceed()` in un effetto). Resta proposta ([[feature-improvement/crm/scheda-cliente-tre-colonne]]) solo il testo «salvataggio in corso» mentre la richiesta è in volo.
- Terzo giro (v1): la pagina aspetta operatori e pratiche (`usePageOperators` in `api/operator.ts`, con `routeErrorWhenEmpty`; `useCustomerPractices`), e una loro lettura fallita porta alla pagina d'errore (AC31). Sotto i 1280 px lo scheletro ha le altezze della pagina caricata: Anagrafica 28.5rem (il modulo è sempre alto uguale), Stato e Pratiche quelle del cliente più comune (contatto con alert, tre pratiche: 197 e 232 px a 1024). Misurato a 1024×768: Stato a 540 e Note a 1001 sia nello scheletro sia nella pagina. Per un cliente con altre quantità (nessun contatto, nessuna o molte pratiche) Note si sposta ancora quando arrivano i dati, perché la sua posizione dipende proprio da quei dati. «Provenienza» finisce con i puntini (`truncate`), e la riga del titolo «Note» ha l'altezza del contatore anche mentre carica.
- Secondo giro (v1): la pagina aspetta anche gli operatori prima di lasciare lo scheletro (Anagrafica non compare più senza titolo e la colonna non salta di 136 px a 1024); la colonna Note mostra l'h2 «Note» sopra lo scheletro mentre le note caricano (AC8); la griglia impilata ha `content-start xl:content-normal`, così fra le sezioni restano 16 px anche in una finestra alta (AC16); il selettore «Provenienza» ha `w-full min-w-0` e resta nella sua cella con «post vendita» (AC16).
- Quarto giro (v4): l'indirizzo della lista vive solo nello stato della voce di cronologia, senza `sessionStorage`. Le sostituzioni della pagina lo portano con sé: «Carica altri messaggi» (`setSearchParams` con `state`), «Aggiungi Pratica» verso `/connect` e il ritorno dopo il salvataggio (`useRouter().replace` ora accetta `state`). Così regge un rimontaggio, due giri di «Aggiungi Pratica» e il ritorno con «indietro» da un'altra pagina; un cliente riaperto senza passare dalla lista porta alla lista intera, e all'uscita dall'account non resta niente da pulire. «Esci senza salvare» e l'uscita automatica non chiamano `proceed` due volte (`leaving.current`).
- Secondo giro (v2): `motion-reduce:animate-none` non bastava; vedi sopra e `brain/chore/motion.md`.
- `router.test.tsx`: l'asserzione del link diretto a `/dashboard/customers/customer-1` aspetta «Rossi Mario» invece di «Scheda Cliente», perché il titolo è ora «Cognome Nome» (AC3).

## Sanity Checks

| Check | Result | Notes |
|------|--------|-------|
| Onda 2: `vitest src/routes/dev src/_test/colors.test.ts src/components/layout` | 49 passati | rieseguito dall'orchestratore |
| Onda 2: browser 1440 su `/_dev/scheda-cliente/customer-1` | ok | stati aperti, rifiuto con avviso, barra laterale con misure uguali |
| Onda 5: `pnpm web:lint`, `tsc --noEmit`, `vitest` di tutta `apps/web` | puliti, 186 file e 2649 test passati | rieseguiti dall'orchestratore dopo le cinque consegne |
| Onda 6: `pnpm web:lint`, `tsc --noEmit`, `vitest` di tutta `apps/web` | puliti, 186 file e 2664 test passati | rieseguiti dall'orchestratore |
| Correzioni della revisione: `pnpm web:lint`, `tsc --noEmit`, `vitest` di tutta `apps/web`, `pnpm web:build` | puliti, 187 file e 2694 test passati, build ok | |
| Correzioni della revisione: browser `completo` a 1100×800 e a 1280×585 con carattere a 1,25× | ok | «Data di nascita» a y=418 come Provincia, Sede, Reddito; «Aggiungi Pratica» dentro la scheda; finestra senza scorrimento |
| Onda 5: browser `tante-note`, `caricamento`, `non-trovato` a 1024×768, 1280×585, 1920×1080 | ok | nessuno scorrimento della finestra da 1280; colonne uguali nello scheletro e nella pagina |

## Acceptance Criteria Status

| Criterion | Status | Notes |
|-----------|--------|-------|
| AC1 | Met — revisione | v5: title «Cognome Nome» / «Cliente senza nome». |
| AC2 | Met — revisione | v4. |
| AC3 | Met — revisione | v4, v8 (`router.test.tsx` title). |
| AC4 | Met — revisione giro 5) | v4: the list address lives in the history entry, and the page's own replaces carry it; probes under StrictMode with real clicks (load more, two `/connect` trips, back from another page, remount). |
| AC5 | Met — revisione | v4: Esc precedence, typing fields, history fallback. |
| AC6 | Met — revisione | v4: back asks, «Esci» returns. |
| AC7 | Met — revisione | v5. |
| AC8 | Met — revisione giro 4) | v1: the page waits for operators and practices; the Note title shows while the notes load. |
| AC9 | Met — revisione | v5. |
| AC10 | Met — revisione | v5, v3. |
| AC11 | Met — revisione | v5, v8. |
| AC12 | Met — revisione | v1: sidebar open and closed. |
| AC13 | Met — revisione | v1: 1280×585, 1366×657. |
| AC14 | Met — revisione | v1. |
| AC15 | Met — revisione | v1: stacked at 1024 and 1279, 16 px gaps. |
| AC16 | Met — revisione giro 4) | v1: 16 px stacked gaps in tall windows too; «Provenienza» stays in its cell and ends with an ellipsis. |
| AC17 | Met — revisione | v1, v5 (tests thin: MINOR). |
| AC18 | Met — revisione | v1, v6. |
| AC19 | Met — revisione | v5, v6. |
| AC20 | Met — revisione | v1, v5. |
| AC21 | Met — revisione | v1, v4. |
| AC22 | Met — revisione | v1: 7.1:1. |
| AC23 | Met — revisione | v1: 6.31:1. |
| AC24 | Met — revisione | v3, v8. |
| AC25 | Met — revisione | v1 (`admin` state), v8. |
| AC26 | Met — revisione | v1. |
| AC27 | Met — revisione | v1. |
| AC28 | Met — revisione | v1: Tab and PageDown at 1280 and 1920. |
| AC29 | Met — revisione giro 4, amended) | v1: no move from 1280 px; below it the header, Anagrafica and Stato stay put (±0.3 px at 1.25×), and Pratiche and Note follow the data, as amended by Leonardo. |
| AC30 | Met — revisione | v1, v5. |
| AC31 | Met — revisione giro 4) | v1: failed operators or practices reads show the route error with «Riprova». |
| AC32 | Met — revisione giro 5) | v4: a save that succeeds while the confirmation is open leaves; edits made during the save keep the dialog. |
| AC33 | Met — revisione | v5, v6, v8. |
| AC34 | Met — revisione giro 2) | v6: «Salva» focus proven in Chromium; v4: focus returns after two exits in a row. |
| AC35 | Met — revisione giro 2) | v1: «Data di nascita» row aligned; no window scroll at 1.25× font. |

Fonte: la tabella dei criteri di [[specs/crm/scheda-cliente-tre-colonne/REPORT]], dopo il giro 5; i test dei criteri sono in `apps/web/src/routes/dashboard/customers/_test/`, `components/custom/notes/_test/` e `routes/dev/scheda-cliente/_test/`. AC29 è nella forma emendata il 2026-12-09.

## Out of Scope Observations

- T11 (worker): i link della barra laterale non hanno `aria-current="page"` come quelli delle impostazioni, e le icone del pulsante della barra non sono `aria-hidden`. Fuori dalle due correzioni approvate.

## Remaining Work

- 
