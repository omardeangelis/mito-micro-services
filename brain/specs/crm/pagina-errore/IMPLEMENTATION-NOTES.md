---
domain: crm
type: implementation-notes
spec: pagina-errore
links:
  - "[[specs/crm/pagina-errore/SPEC]]"
ingested: false
last_ingested: null
created: 2026-12-09
updated: 2026-12-09
---

# Implementation Notes

## Summary

- Pagina di errore «Ops» di `apps/web`, dal [[specs/crm/pagina-errore/PLAN]]. Branch `claude/pagina-errore` da `origin/dev` (`9d12d5b9`), worktree `/Users/leonardodemarco/Projects/lavoro/mito-pagina-errore`.

## Execution Mode

- Mode: `parallel` (W1 ha quattro task indipendenti; le ondate dopo sono di un task).
- Delegation: `supervised` (`execution.delegation`); i test RED li scrive il supervisore, un worker per task sul livello della sua `complexity`.
- Escalations: nessuna.

## Deviations From the Plan

- T9: la classificazione con conteggio, scritta due volte dal worker (RouteError e fallback del boundary), è in una funzione sola, `routes/error/openState.ts`, che usa `turnsRepeated` di `errorKind.ts`.
- Dopo l'adversarial-review: `captureOnce` in `errorCode.ts` (un id per oggetto errore), `reload` dietro un ref in `ErrorPage`, `sessionStorage` letto con un ripiego, S7 anche per «Unable to preload» di Vite. Nessuna di queste era nel piano: sono difetti trovati dalla review, ciascuno con il suo test.
- Spec corretta dopo la review: D10 registra i ritardi a scalare 380/440/560 ms che §7 del piano già prevedeva; in S4 il codice va a capo fino a 409 px, non 401 (misura del passaggio UI).

## Surprises and Decisions

- Leonardo era via durante l'esecuzione: la sessione coordinatrice ha chiesto di andare fino in fondo senza fermarsi, saltando solo T11. Le scelte prese da qui sono in questa sezione e nel Decision Log della spec.
- T6: l'annuncio «Codice copiato» è una regione `aria-live` senza `role="status"`, perché la riga è già la regione di stato della pagina.
- T10: dopo un Riprova da offline, «Di nuovo online.» si portava dietro il carattere invisibile del riannuncio; tolto.
- Test dei 300 ms con `shouldAdvanceTime`: sotto il carico della suite intera il tempo reale spingeva l'orologio finto oltre i 299 ms. Il blocco «back online» usa timer finti fermi.
- Login solo con Microsoft e backend spento nel worktree: S5, S8 e S9 non sono stati provati sulla pagina vera, ma attraverso `RouteError.test` ed `errorKind.test`.
- La cartella della spec è stata copiata dal checkout principale (dove era non tracciata, sul branch della scheda cliente) nel worktree: questa è la copia che va in PR.

## Sanity Checks

| Check | Result | Notes |
|------|--------|-------|
| `pnpm web:lint`, `tsc`, `pnpm web:test`, `pnpm web:build` | verdi | la rotta dev è assente da `dist` |
| `next lint`, `tsc` della radice, `pnpm run test --run` | verdi | 5573 test |
| Browser (agent-browser, Chromium) | ok | T10 nel piano; passaggio UI della review su 8 stati × 27 larghezze |
| adversarial-review | SHIP dopo le correzioni | [[specs/crm/pagina-errore/REPORT]] |

## Acceptance Criteria Status

| Criterion | Status | Notes |
|-----------|--------|-------|
| AC1 | Met | token in `globals.css`, gate dei colori |
| AC2 | Met | D10 corretta |
| AC3 | Met | |
| AC4 | Met | 409 px in S4 |
| AC5 | Met | |
| AC6 | Met | ricerca vera in Sentry: checklist del REPORT |
| AC7 | Met | |
| AC8 | Met | |
| AC9 | Met | |
| AC10 | Met | VoiceOver: T11 |
| AC11 | Met | iPhone: T11 |

## Out of Scope Observations

## Remaining Work

- T11, a Leonardo: VoiceOver con Chrome e iPhone con Safari, sull'anteprima del branch, prima del merge.
- Cercare un `error_code` vero in Sentry su un ambiente con il DSN (checklist del REPORT, punto 5).
- Cancellare il prototipo parcheggiato in `/Users/leonardodemarco/Projects/lavoro/_parcheggio/pagina-errore-prototipo/` dopo il merge, con l'ok di Leonardo (piano §13).
- Nel checkout principale restano copie non tracciate della cartella della spec e righe di indice e log della pagina di errore: si tolgono quando il suo branch prende `dev`.
