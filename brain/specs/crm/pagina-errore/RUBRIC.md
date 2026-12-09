---
domain: crm
type: review-rubric
scope: spec
spec: pagina-errore
links:
  - "[[specs/crm/pagina-errore/REPORT]]"
  - "[[specs/crm/pagina-errore/SPEC]]"
created: 2026-12-09
updated: 2026-12-09
---

# Review Rubric: Pagina di errore «Ops»

## Change set under review

- **Scope:** spec implementation
- **Target:** branch `claude/pagina-errore` (worktree, non committato)
- **Compared:** `origin/dev` (9d12d5b9) → working tree
- **Files touched:** 24 in `apps/web/src` più i file di `brain/`, dominio: crm

## Routing rubric (review-classifier output)

```json
{
  "taskType": "feature",
  "secondaryType": "ui",
  "domainsTouched": ["crm"],
  "adversarialVerifiers": {
    "count": 7,
    "passes": [
      { "id": "v1", "charter": "Error classification and per-state routing against SPEC AC3, AC5 and AC6 code visibility (errorKind.ts, openState.ts): S6 wins whenever offline; _tag mapping ApiUnavailable->S5, NotAdmin->S9, Unauthorized/NotAnOperator/OperatorDisabled->S8; chunk-load detection for S7 against real browser messages and vite:preloadError (Open Question 5); exact AC3 title/line/actions per state, code only in S1, S2, S4, S5; Home /dashboard and Accedi /login as full loads from both mount points; no session or permission logic changed.", "complexity": "medium" },
      { "id": "v2", "charter": "S4 repeat-failure counter against SPEC AC4 (retryStreak.ts, openState.ts, StreakReset.tsx): key pathname+search per tab; only S1/S5/S7 count; one load counts once incl. StrictMode double initializer; reset on another address or 10 s idle (useIsFetching gate vs late data errors); two failed downloads give S4; sessionStorage missing or throwing degrades silently.", "complexity": "medium" },
      { "id": "v3", "charter": "Mount-point integration and blast radius: StreakReset renders an Outlet; RouteError and AppErrorBoundary render ErrorPage; one capture per error per mount point (StrictMode, no double report); boundary Riprova reloads (AC4); ErrorPage needs no router or data context; /_dev/pagina-errore only under import.meta.env.DEV and absent from the production bundle.", "complexity": "high" },
      { "id": "v4", "charter": "Telemetry/PII (Sentry) against SPEC AC6: error_code tag equals the shown code (XXXX-XXXX); tagging every event type is harmless, no personal data; no code without DSN or event id, late code matches the captured event; processor registered after init and changes nothing else; streak path+query in sessionStorage carries no new personal data.", "complexity": "high" },
      { "id": "v5", "charter": "ErrorPage interaction behaviour against SPEC AC4 (S2, S3, S6), AC8, AC9, functional only: single attempt on double click; S1/S4/S5/S7 reload, never 'Di nuovo online.'; S6 Riprova reloads only online, else keeps focus, stays enabled, re-announces; online event through S3 >= 300 ms then reload, cleanup; copy success-only check and announcement, visible text stays the code, failure selects the code, second copy after 1.6 s announces again; focus on title at open, Tab actions then code.", "complexity": "medium" },
      { "id": "v6", "charter": "UI pass: ui-review bar and probes on ErrorPage markup, error-page.css (non-motion), the 18 tokens in globals.css and ARIA/labels/icons, at /_dev/pagina-errore?state=S1..S9; plus AC1 (tokens, colour gate), AC7 (code never covers a button from 280x256), AC4 (S4 code as third button wrapping at 280-401), AC8 (no layout shift on copy, name contains visible text), AC10 (icons aria-hidden, code target >= 24 px, focus ring whole, Ops clear of the top edge), AC11 (no horizontal scroll at 280-1537 px, also 1.25x root font), contrast floors line 6.16, Home 6.81, code 4.98, ring 6.65.", "complexity": "medium" },
      { "id": "v7", "charter": "Motion-craft pass: design-engineer review bar on keyframes, transitions, easing, durations and staged entrance (error-page.css, ErrorPage.tsx) against SPEC AC2 and the Decision Log motion rows; reduced-motion rule for every animation; over-300 ms exceptions recorded in brain/chore/motion.md.", "complexity": "medium" }
    ]
  },
  "taskComplexity": "high",
  "reviewImpact": "critical",
  "humanInLoop": true,
  "nextStep": "Run 7 independent adversarial-verifier passes in parallel (strongest model for v3 and v4, balanced for the rest); v6 and v7 on the running dev surface; then a human checklist including the SPEC Constraints manual checks (VoiceOver+Chrome, iPhone Safari) and a real error_code search in Sentry on the DSN-enabled deployment."
}
```

Le charter sono riassunte dal JSON del classificatore; il testo integrale di ciascuna è nel brief del suo verificatore.

## Rationale

`critical` per la telemetria (un processore globale di Sentry che etichetta ogni evento, e un codice tratto dall'id dell'evento mostrato all'utente) e per il raggio d'azione: il boundary attorno a tutta l'app e un nuovo elemento della rotta radice. La checklist umana serve comunque per i controlli manuali di Constraints (VoiceOver, iPhone). L'auth entra solo come mappatura errore→testo, dentro v1. Il contatore di S4 ha un passaggio a sé perché ha stato proprio. UI e movimento sono divisi per righe cambiate.

## Overrides

Nessuno.
