---
domain: crm
type: feature-improvement
spec: scheda-cliente-tre-colonne
links:
  - "[[specs/crm/scheda-cliente-tre-colonne/SPEC]]"
created: 2026-12-09
updated: 2026-12-09
---

# Feature improvements — Scheda cliente a tre colonne

## Il dialogo di uscita dice «salvataggio in corso» mentre un salvataggio è in volo
- **Status:** done (2026-12-09, branch `claude/scheda-cliente-rifiniture`)
- **Proposed:** 2026-12-09, by adversarial-review (v4, v6) during the review of the implementation; accepted by the user
- **Observed:** a dialog opened while «Salva» is pending says the changes «andranno perse», even when the save then succeeds (`apps/web/src/routes/dashboard/customers/detail/_components/useExitGuard.tsx:93-105`)
- **Improvement:** while a save is in flight the dialog says the save is in progress (or waits for it) instead of warning about a loss that may not happen
- **Why it matters:** operators on slow connections don't discard work that is about to be saved, or wait without knowing why
- **Size:** small
- **Spec:** none

## L'«Elenco note» vuoto non prende il Tab
- **Status:** done (2026-12-09, branch `claude/scheda-cliente-rifiniture`)
- **Proposed:** 2026-12-09, by adversarial-review (v1) during the review of the implementation; accepted by the user
- **Observed:** in the state `chat-vuota` the region «Elenco note» is focusable with nothing inside (agent-browser snapshot, `region "Elenco note" focusable`, no children)
- **Improvement:** the note list takes the Tab stop only when it has notes to scroll
- **Why it matters:** keyboard and screen-reader users skip an empty stop on the way to the note field
- **Size:** small
- **Spec:** none

## Titoli delle sezioni già nello scheletro
- **Status:** done (2026-12-09, branch `claude/scheda-cliente-rifiniture`)
- **Proposed:** 2026-12-09, by adversarial-review (UI pass, giro 4) during la revisione di scheda-cliente-tre-colonne; accepted by the user
- **Observed:** lo scheletro della pagina non ha h2 per 400–1200 ms a ogni caricamento (`CustomerPageSkeleton.tsx`), anche se i quattro titoli sono testi fissi.
- **Improvement:** lo scheletro mostra già «Anagrafica», «Stato del cliente», «Pratiche Cliente» e «Note» sopra i segnaposto.
- **Why it matters:** i titoli compaiono sempre, anche al primo caricamento, e chi usa un lettore di schermo trova le sezioni subito.
- **Size:** small
- **Spec:** none

## Valore intero di «Provenienza» a portata d'occhio
- **Status:** done (2026-12-09, branch `claude/scheda-cliente-rifiniture`)
- **Proposed:** 2026-12-09, by adversarial-review (UI pass, giro 4) during la revisione di scheda-cliente-tre-colonne; accepted by the user
- **Observed:** con il carattere al 125% il valore si accorcia fino a «pos…» a 1024 px e a «post v…» da 1280 a 1440 (`CustomerForm.tsx`, selettore «Provenienza»).
- **Improvement:** un tooltip, o un `title`, con il valore intero.
- **Why it matters:** chi ingrandisce il carattere legge la provenienza senza aprire il selettore.
- **Size:** small
- **Spec:** none

## Avviso quando una nota non parte mentre si esce
- **Status:** done (2026-12-09, branch `claude/scheda-cliente-rifiniture`)
- **Proposed:** 2026-12-09, by adversarial-review (giro 3, conferma all'uscita) during la revisione di scheda-cliente-tre-colonne; accepted by the user
- **Observed:** se l'invio di una nota fallisce con la conferma d'uscita aperta, la pagina esce in silenzio; la nota resta «non inviata» e l'operatore lo scopre solo tornando (`useExitGuard.tsx`, sonda R4).
- **Improvement:** un avviso del tipo «Nota non inviata, la ritrovi nella scheda» all'uscita.
- **Why it matters:** l'operatore sa subito che la nota non è partita e non la dà per inviata.
- **Size:** small
- **Spec:** none

## Focus sul titolo passando da un cliente all'altro
- **Status:** done (2026-12-09, branch `claude/scheda-cliente-rifiniture`)
- **Proposed:** 2026-12-09, by adversarial-review (giro 4, conferma all'uscita) during la revisione di scheda-cliente-tre-colonne; accepted by the user
- **Observed:** con «indietro» dritto dalla scheda di un cliente a quella di un altro, dopo «Esci senza salvare» il focus resta su `<body>`: il titolo non prende il focus perché `hasTitle` non cambia (`CustomerHeader.tsx`, sonda P4).
- **Improvement:** il focus va sul titolo del nuovo cliente anche quando la pagina resta montata.
- **Why it matters:** chi usa la tastiera o un lettore di schermo sa di essere su un altro cliente.
- **Size:** small
- **Spec:** none
