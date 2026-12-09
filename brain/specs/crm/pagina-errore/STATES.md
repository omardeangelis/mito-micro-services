# State matrix: Pagina di errore «Ops»

> Map of [[specs/crm/pagina-errore/SPEC]]. Every state cites an acceptance criterion there; `SPEC.md` is the contract.
> Source: state sweep of the prototype, approved by the user on 2026-12-09. Implemented: every state draws the real `ErrorPage` at the dev route `/_dev/pagina-errore?state=<id>` (`pnpm web:dev`, dev only, absent from the build; T8 of the plan) with a fake code and a reload that does nothing. In the app the states come from the real errors of the Real trigger column, through `RouteError` and `AppErrorBoundary`. The parked prototype (`/Users/leonardodemarco/Projects/lavoro/_parcheggio/pagina-errore-prototipo/`) is no longer the reference.

| id | Action or region | State | Real trigger | Source | Widths | Criterion | Reach it |
|---|---|---|---|---|---|---|---|
| S1 | Pagina | errore generico | eccezione nel disegno di una rotta, o fuori dalle rotte | `apps/web/src/routes/RouteError.tsx:12`, `apps/web/src/main.tsx:29` | 1440, 390 | AC3 | `/_dev/pagina-errore?state=S1`; reale: una rotta che lancia nel disegno |
| S2 | Riprova | in corso | `window.location.reload()` | `apps/web/src/routes/RouteError.tsx:18` | 1440 | AC4 | `/_dev/pagina-errore?state=S2`; reale: Riprova in S1 |
| S3 | Riprova | «Di nuovo online.», solo in S6 all'evento `online` | evento `online` del browser | — | 1440 | AC4 | `/_dev/pagina-errore?state=S6`, poi rete giù e su (`agent-browser set offline on`/`off`) |
| S4 | Riprova | secondo fallimento consecutivo | una ricarica dello stesso indirizzo che finisce di nuovo in S1, S5 o S7 | `apps/web/src/routes/RouteError.tsx:18`, `apps/web/src/main.tsx:30` | 1440, 390 | AC4 | `/_dev/pagina-errore?state=S4`; reale: Riprova in S1 con lo stesso errore |
| S5 | Pagina | servizio irraggiungibile | `ApiUnavailable` lanciata alla rotta | `apps/web/src/api/queryClient.ts:60`, `:71` | 1440, 390 | AC3 | `/_dev/pagina-errore?state=S5`; reale: backend spento (`/api` 502) |
| S6 | Pagina | offline | un errore qualsiasi mentre `navigator.onLine` è falso | `apps/web/src/routes/dashboard/analisi/_components/useOnline.ts:16` | 1440, 390 | AC3 | `/_dev/pagina-errore?state=S6`; reale: errore con la rete giù |
| S7 | Pagina | versione nuova | import dinamico di una rotta `lazy` fallito, online | `apps/web/src/router.tsx` (rotte `lazy`) | 1440, 390 | AC3 | `/_dev/pagina-errore?state=S7`; reale: un chunk `lazy` che non si carica, online |
| S8 | Pagina | sessione scaduta o account non utilizzabile | `Unauthorized`, `NotAnOperator`, `OperatorDisabled` lanciati alla rotta | `apps/web/src/api/errors.ts:28`, `packages/contract/src/middleware.ts:32` | 1440, 390 | AC3 | `/_dev/pagina-errore?state=S8`; reale: sessione scaduta su una rotta |
| S9 | Pagina | accesso negato | `NotAdmin` lanciato alla rotta | `packages/contract/src/middleware.ts:39` | 1440, 390 | AC3 | `/_dev/pagina-errore?state=S9`; reale: un operatore su una rotta riservata agli admin |
