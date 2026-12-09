---
domain: crm
type: review
scope: spec
spec: scheda-cliente-tre-colonne
review_target: "spec implementation"
base_ref: 9d12d5b9
head_ref: working tree of claude/spec-scheda-cliente (uncommitted)
verdict: ship
review_impact: critical
human_in_loop: true
links:
  - "[[specs/crm/scheda-cliente-tre-colonne/RUBRIC]]"
  - "[[specs/crm/scheda-cliente-tre-colonne/SPEC]]"
  - "[[specs/crm/scheda-cliente-tre-colonne/PLAN]]"
  - "[[specs/crm/scheda-cliente-tre-colonne/FLOW]]"
  - "[[specs/crm/scheda-cliente-tre-colonne/IMPLEMENTATION-NOTES]]"
ingested: false
last_ingested: null
created: 2026-12-09
updated: 2026-12-09
---

# Review Report: Scheda cliente a tre colonne

## Verdict

**SHIP** · impact: critical · after five rounds (2026-12-09)

Round 1 was DO NOT SHIP (1 BLOCKER, 6 MAJOR). Every BLOCKER and MAJOR was fixed with a test, and each failing pass was re-run until it returned SHIP: v2 at round 3, v3 at round 2, v4 at round 5, v1 at round 4. One v1 finding at round 4 was resolved in the spec, not in code: Leonardo amended AC29 for the stacked layout (see the round log). Because the impact is critical, the Human Review Checklist below must be completed before merge.

Round 1 verdict, kept for the record: DO NOT SHIP. Strongest objection (v4): AC4 was unmet because the page's own replaces dropped the list state.

## Coverage

- Rubric passes run: 8/8 — v1, v3, v4 on the strongest model (inherited); v5, v6, v7, v8 on Sonnet; v2 on Haiku.
- Passes skipped or failed: none.
- UI pass: ran on `http://localhost:5173/_dev/scheda-cliente/customer-1?state=<id>`, all 33 states of `STATES.md`, Chromium (agent-browser 0.27.0, headless, DPR 1), widths 1024–1920 and the five laptop sizes, sidebar open and closed. Not covered: WCAG 1.4.4/1.4.12, mobile Safari, `hit-area` probe (controls under 24 px listed by hand); the `contrast` probe crashes on oklch, measured by canvas conversion plus axe.
- Not covered by any pass: VoiceOver, Safari, the browser's own `beforeunload` prompt.

## Findings

| Severity | Concern (verifier) | Location | Problem | Required fix / evidence | Durable? |
|----------|--------------------|----------|---------|-------------------------|----------|
| BLOCKER | v2 — motion | `customers/detail/_components/useExitGuard.tsx:115,117` | The exit dialog's overlay and content animate (fade + zoom) with no `motion-reduce` variant; the deferral in `brain/chore/motion.md` covers the shared `Dialog` and the PR3 modals, not this new dialog. | `motion-reduce:animate-none` on overlay and content (or a dated deferral for this surface in `motion.md`). | no |
| MAJOR | v4 — exit/navigation | `CustomerHeader.tsx:43-47`, `components/custom/notes/CustomerChat.tsx:213-220` | AC4: «Carica altri messaggi» (`setSearchParams`, `replace`) drops `location.state`, so «Clienti» loses the list's filters/sort/page. Same loss through «Aggiungi Pratica» → `/connect` → back. | Carry `location.state` through the page's own navigations; test: load more notes, then check the «Clienti» href. | no |
| MAJOR | v5 — read side | `apps/web/src/api/customer.ts:282-286`, `CustomersPraticaSection.tsx:24-25` | AC31/AC8: a failed practices read never reaches the route error; «Pratiche Cliente» stays a skeleton forever, without its title, with only a toast. Pre-existing, but in the contract. | `routeErrorWhenEmpty` on `useCustomerPractices` (or the practices in the `ready` gate); test with a failing practices read. | no |
| MAJOR | v6 — write paths | `CustomerForm.tsx` ≈183 | AC34: focus to the Anagrafica title after «Salva» requires `activeElement === saveButton` after the await, but the button is disabled while pending; jsdom keeps focus on a disabled button, Chromium may drop it to `body`. Unproven, not shown broken. | Use `focusIsLost()` as well as the exact match, or show in Chromium that focus lands on the title after a keyboard «Salva». | no |
| MAJOR | v1 — UI | `components/custom/date-picker/index.tsx` ≈98 (`FormLabel className="mb-1"`) | AC35 «Data di nascita allinea i campi in alto»: at 1024–1279 px the button starts at y=422, the other fields at y=418; from 1280 the label-field gap is 25 px vs 21. | Drop `mb-1` behind a page-scoped prop (`labelClassName`) so the other forms keep it. | no |
| MAJOR | v3 — R6 scope | `routes/dashboard/DashboardShell.tsx:21`, `routes/AppLoading.tsx:12` | `calc(100dvh-16px)` → `calc(100dvh-1rem)` changes every page at non-default text size (4 px shorter at 1.25×); the spec approves only the two sidebar fixes for all pages. | Explicit approval added to SPEC Constraints, or apply the new height only on `/dashboard/customers/:id` (Leonardo, 2026-12-09: only on the customer page). | no |
| MINOR | v4 | `useExitGuard.tsx:66-77` | A second navigation while the dialog is open re-runs the predicate and overwrites `returnTo` with «Resta sulla scheda»; after «Resta» focus is on `body` (probe). | Save `returnTo` only on the transition into `blocked`. | no |
| MINOR | v4 | `CustomerForm.tsx:189-192` | Edits typed while a save is in flight become the new baseline (`getValues()` after the await): the guard lets them go unsent. Root cause pre-existing. | Use the submitted `data` as the baseline. | no |
| MINOR | v4 | `useExitGuard.tsx:93-105` | A dialog opened during a pending save still says «andranno perse» after the save succeeds. | Reset the blocker when `unsaved` turns false while blocked. | no |
| MINOR | v1 | `CustomersPraticaSection.tsx` header row | At 1.25× font, 1280–1302 px, «Aggiungi Pratica» protrudes 3 px past the card border. | `flex-wrap gap-y-2` on the row, as the «Stato del cliente» header has. | no |
| MINOR | v1 | Anagrafica column, sheet `.rounded-sheet` | The sheet's rounded corner cuts ~4 px of the column's focus ring bottom-left. | `xl:rounded-bl-[…]` on the column. | no |
| MINOR | v2 | `useExitGuard.tsx:115,117` | Exit as long as enter (200 ms); overlay 150 ms vs content 200 ms; built-in `ease`. Inherited from `ui/dialog.tsx`. | `duration-200` on the overlay; the rest tracked in `sezione-contatti.md` debt. | yes |
| MINOR | v5 | `CustomerContactSummary.alert.test.tsx` | AC17 tests have no Rome-midnight, DST or frozen-at-mount case (implementation looks correct). | Add the three cases. | no |
| MINOR | v6 | `CustomerForm.tsx:148-158` | `hasFormChanged` recomputes only because `watch()` returns a new object; feeds the guard now. | A test on the guard state after save. | no |
| MINOR | v8 | tests | Negative assertions that pass with the feature removed (no-alert box, Esc in a field, AC24 no badge), each backed by a positive elsewhere; `router.test.tsx:248` title assertion changed («Scheda Cliente» → «Rossi Mario», AC3). | Note the AC3 title change in IMPLEMENTATION-NOTES. | no |
| NIT | v3 | `InputWithCopy.tsx` | The `sr-only` text inside the button was removed for every caller; the accessible name (aria-label) is unchanged. | Render `<span className="sr-only">{copyLabel}</span>` for strict parity. | no |
| NIT | v1 | `routes/dev/scheda-cliente/SchedaCliente.tsx:48` | Second `<Toaster />` in the harness (axe `landmark-unique`). Dev only. | Remove it. | no |
| NIT | v4 | `useExitGuard.tsx:83`, `CustomerHeader.tsx:19-21` | `beforeunload` without `returnValue = ""` (old WebKit); an open tooltip counts as a layer, so the first Esc only closes it. | Optional. | no |
| NIT | v6, v8 | `CustomerForm.tsx` import `it`; `CustomerChat.test.tsx:560` `stubGlobal(ResizeObserver)`; `alert.test` `setSystemTime` without fake timers | Naming and jsdom stubs, all working. | Optional. | no |

## What passed

| Concern (verifier) | Evidence |
|--------------------|----------|
| v1 — UI | All 33 states open; three columns from 1280 (sidebar open and closed), stacked below, no window scroll anywhere, no horizontal overflow 1024–1920; AC13 headings visible at 1280×585 and 1366×657; practices list/table switch and «Pratica <ID>» names; badges with text (7.1:1, 6.31:1); «Elenco note» takes Tab and scrolls with PageDown; skeleton geometry matches; not-found and error views; live regions announce «Operatore: …», «Contatto creato», «5 note caricate»; 40-control Tab walk with visible rings; axe: no contrast violation. |
| v2 — motion | Motion justified for a rare destructive confirm; composite-only (opacity, scale); classes match `ui/dialog.tsx`; spinner `motion-reduce:animate-none` wins. |
| v3 — R6 | `CustomerChat*` unchanged without `layout="column"` (class strings run through the project's tailwind-merge); `DashboardLayout` only the two sidebar fixes, same geometry; date-picker, navigation, `BlackListBadge`, `CustomersTable` defaults identical; `CustomerSheet` has no importers; 81 files / 1072 tests of the other pages green with no assertion changed. |
| v4 — exit guard | Blocks only real losses on a pathname change; no stuck `blocked`; no false block after save; `beforeunload` removed when clean or unmounted; the note store cannot leak between customers; Esc precedence; focus back to «Chiudi»/«Clienti»; history fallback; one blocker. 58/58 tests. |
| v5 — read side | Hooks only; not-found wins over skeleton; four of five reads reach the route error; title fallback; Rome formatters and «scaduto» frozen at mount; AC11/AC19 rules; AC20 hrefs; 185/185 customer tests. |
| v6 — write paths | Payload, schema, resolver, mutation, toasts unchanged; `FormControl` keeps registration; date value unchanged; unsaved state true on edit, false after save and revert; focus moves never on failure. |
| v7 — build boundary | `/_dev/` routes only in the `import.meta.env.DEV` branch; `pnpm web:build` OK; no state ids, `breakBackend`, fixture names or `_dev/` in `dist/`; no forbidden imports; `pnpm web:lint` clean. |
| v8 — tests | `renderWithApi` contract and exports preserved (`export *` from `fakeBackend`); no module or fetch mocks added; every changed assertion maps to a criterion; 2680/2682, the 2 failures in `ConnectCustomerPage.test.tsx` (not in the diff) pass 10/10 alone. |

## Per-concern verdicts

| Pass | Charter | Verdict | Rationale |
|------|---------|---------|-----------|
| v1 | UI pass on the 33 states | DO NOT SHIP | One AC35 bullet unmet (date-picker row 4 px low, 1024–1279). |
| v2 | Motion-craft | DO NOT SHIP | New dialog motion without a reduced-motion path. |
| v3 | R6 shared-component scope | DO NOT SHIP | Shell height change reaches every page at non-default text size, not approved. |
| v4 | Exit guard and navigation | DO NOT SHIP | AC4 lost after the page's own replace navigations. |
| v5 | Read side | DO NOT SHIP | Failed practices read: permanent skeleton, no route error (AC31). |
| v6 | Write paths | DO NOT SHIP | AC34 «Salva» focus proven only in jsdom. |
| v7 | Dev route build boundary | SHIP | Nothing of the dev route or fake backend in the bundle. |
| v8 | Test-suite integrity | SHIP | Contract kept, no mocks, assertions justified. |

## Human Review Checklist

1. **R6 by eye.** With `pnpm web:dev`, open the contact detail page (`/dashboard/contatti/:id`) and the customers list: notes, sidebar and page height look as on `main`. Then, at browser text 125 %, one page other than the customer sheet: either the height difference was approved (and written in the SPEC Constraints) or it is gone.
2. **Bundle.** `pnpm web:build`, then `grep -rE "scheda-cliente|fakeBackend|breakBackend|_dev/" apps/web/dist`: no hits.
3. **Exit guard by hand**, on the real page: edit a field, then in turn «Chiudi», Esc on the title, browser back, «Clienti», reload. Each in-app exit asks; «Resta» keeps the page and returns focus; «Esci senza salvare» leaves; reload shows the browser's own prompt. After a successful «Salva» nothing asks.
4. **AC4.** From a filtered list on page 2, open a customer, click «Carica altri messaggi», then «Clienti»: the list keeps its filters, sort and page.
5. **Reduced motion.** With «Riduci movimento» on in the OS, open the exit dialog: it appears and closes without zoom or fade.
6. **Practices read failure.** In the dev route, make the practices read fail: the page shows «C'è stato un errore Temporaneo» with «Riprova», not a grey block.
7. **«Salva» focus in Chromium.** Focus «Salva» with Tab, press Enter: after the toast the focus is on the «Anagrafica» title.
8. **Manual checks no pass covered:** VoiceOver on Safari (operator read once, announcements, «Elenco note» region), Safari layout at 1280×585.
9. **Gates green:** `pnpm web:lint`, `pnpm --filter @mito/web exec tsc --noEmit -p .`, `pnpm web:test`, `pnpm web:build`.

## Acceptance criteria check (case B)

| Criterion | Met / Unmet / Blocked | Notes |
|-----------|-----------------------|-------|
| AC1 | Met | v5: title «Cognome Nome» / «Cliente senza nome». |
| AC2 | Met | v4. |
| AC3 | Met | v4, v8 (`router.test.tsx` title). |
| AC4 | Met (round 5) | v4: the list address lives in the history entry, and the page's own replaces carry it; probes under StrictMode with real clicks (load more, two `/connect` trips, back from another page, remount). |
| AC5 | Met | v4: Esc precedence, typing fields, history fallback. |
| AC6 | Met | v4: back asks, «Esci» returns. |
| AC7 | Met | v5. |
| AC8 | Met (round 4) | v1: the page waits for operators and practices; the Note title shows while the notes load. |
| AC9 | Met | v5. |
| AC10 | Met | v5, v3. |
| AC11 | Met | v5, v8. |
| AC12 | Met | v1: sidebar open and closed. |
| AC13 | Met | v1: 1280×585, 1366×657. |
| AC14 | Met | v1. |
| AC15 | Met | v1: stacked at 1024 and 1279, 16 px gaps. |
| AC16 | Met (round 4) | v1: 16 px stacked gaps in tall windows too; «Provenienza» stays in its cell and ends with an ellipsis. |
| AC17 | Met | v1, v5 (tests thin: MINOR). |
| AC18 | Met | v1, v6. |
| AC19 | Met | v5, v6. |
| AC20 | Met | v1, v5. |
| AC21 | Met | v1, v4. |
| AC22 | Met | v1: 7.1:1. |
| AC23 | Met | v1: 6.31:1. |
| AC24 | Met | v3, v8. |
| AC25 | Met | v1 (`admin` state), v8. |
| AC26 | Met | v1. |
| AC27 | Met | v1. |
| AC28 | Met | v1: Tab and PageDown at 1280 and 1920. |
| AC29 | Met (round 4, amended) | v1: no move from 1280 px; below it the header, Anagrafica and Stato stay put (±0.3 px at 1.25×), and Pratiche and Note follow the data, as amended by Leonardo. |
| AC30 | Met | v1, v5. |
| AC31 | Met (round 4) | v1: failed operators or practices reads show the route error with «Riprova». |
| AC32 | Met (round 5) | v4: a save that succeeds while the confirmation is open leaves; edits made during the save keep the dialog. |
| AC33 | Met | v5, v6, v8. |
| AC34 | Met (round 2) | v6: «Salva» focus proven in Chromium; v4: focus returns after two exits in a row. |
| AC35 | Met (round 2) | v1: «Data di nascita» row aligned; no window scroll at 1.25× font. |

## Feature-improvement candidates

| Candidate (verifier) | Evidence | Who gains | Size | Outcome |
|----------------------|----------|-----------|------|---------|
| v4/v6 — the exit dialog says «salvataggio in corso» instead of «andranno perse» while a save is pending | `useExitGuard.tsx:93-105` | operators on slow networks | small | recorded |
| v1 — the empty «Elenco note» drops its Tab stop when there are no notes | `chat-vuota` snapshot: focusable region with no children | keyboard users | small | recorded |

## Notes for docs-maintenance

- Durable findings to fold into `brain/tech-debt/crm/scheda-cliente-tre-colonne.md`: the dialog timing (exit = enter, overlay 150 ms vs content 200 ms, built-in `ease`), inherited from `ui/dialog.tsx`, unless fixed with the BLOCKER. The rest are to be fixed before ship.
- Domain pages that should backlink this review: the crm customer-sheet flow page, once ingested.

## [Round: 2026-12-09] Rounds 2–5

| Pass | Round 2 | Round 3 | Round 4 | Round 5 |
|---|---|---|---|---|
| v1 UI | DO NOT SHIP: AC8 titles while loading, AC16 gaps, «Provenienza» | DO NOT SHIP: operators failure gave a permanent skeleton (regression), stacked skeleton jump, late practices | DO NOT SHIP: AC29 below 1280 px not reachable in code; spec amended | — |
| v2 motion | DO NOT SHIP: `motion-reduce:animate-none` lost to `data-[state]` | SHIP (`motion-safe:`; `brain/chore/motion.md`) | — | — |
| v3 R6 scope | SHIP (two misplaced doc comments, fixed) | — | — | — |
| v4 exit guard | DO NOT SHIP: AC32 dialog stayed open with a false title after a save succeeded | DO NOT SHIP: list address lost on remount | DO NOT SHIP: list lost after replace, leave, back | SHIP (MINOR: no test of the row's `state.list`, added and mutation-checked) |
| v5, v6 | SHIP | — | — | — |

What changed in the code, by round:
- **Round 2.**
  - Auto-proceed when nothing is left to lose.
  - Storage guarded.
  - Two-exits focus test.
  - Note title while loading.
  - `content-start` on the stacked grid.
  - «Provenienza» `w-full`.
- **Round 3.**
  - The page also waits for the operators.
  - A list-address module, later removed.
- **Round 4.**
  - The list address moved from `sessionStorage` to `history.state`, carried by the page's replaces («Carica altri messaggi», «Aggiungi Pratica» and back).
  - `usePageOperators` with `routeErrorWhenEmpty`.
  - Practices in the ready gate.
  - Stacked skeleton heights.
  - «Provenienza» ellipsis.
  - Steady Note title row.
- **Round 5.**
  - Row-click test for `state.list`.
  - AC29 amended in `SPEC.md`, with a Decision Log entry.
  - Anagrafica skeleton `calc(28.25rem+4px)`.

Gates after the last change: `pnpm web:lint`, `tsc`, vitest 187 files / 2704 tests, `pnpm web:build`, all green.

Left open, not blocking:
- The shared shadcn `FormItem` sets `aria-describedby` to ids that do not exist. This was there before the change.
- The skeleton has no h1, flagged by axe best-practice only.
- Improvement candidates of the verifiers, not yet put to Leonardo: section titles in the page skeleton; a `title` with the full «Provenienza» value.

