---
domain: crm
type: review-rubric
scope: spec
spec: scheda-cliente-tre-colonne
links:
  - "[[specs/crm/scheda-cliente-tre-colonne/REPORT]]"
created: 2026-12-09
updated: 2026-12-09
---

# Review Rubric: Scheda cliente a tre colonne

## Change set under review

- **Scope:** spec implementation
- **Target:** working tree of branch `claude/spec-scheda-cliente` (uncommitted), `apps/web/src`
- **Compared:** `9d12d5b9` → working tree
- **Files touched:** 47 across domains: crm

## Routing rubric (review-classifier output)

```json
{
  "taskType": "ui",
  "secondaryType": "feature",
  "domainsTouched": ["crm"],
  "adversarialVerifiers": {
    "count": 8,
    "passes": [
      { "id": "v1", "charter": "UI pass: apply the ui-review skill's bar and probes (seven classes, evidence gate, falsification pass) to the rendered customer page at http://localhost:5173/_dev/scheda-cliente/customer-1?state=<id> across the STATES.md matrix (33 states), against AC12–AC16, AC17, AC18–AC19, AC20, AC21, AC22–AC23, AC26–AC28, AC29–AC31, AC34 (rendered live regions) and AC35. Static UI only.", "complexity": "high" },
      { "id": "v2", "charter": "Motion-craft pass: the exit-confirmation AlertDialog overlay/content enter-exit (fade+zoom, duration-200) and the LoadingSpinner with motion-reduce, against the design-engineering review bar: reduced motion, enter/exit symmetry, duration/easing against the tokens. No layout, no target size.", "complexity": "low" },
      { "id": "v3", "charter": "R6 shared-component scope: every change to a module used outside the customer page is behind a page-scoped prop with the old default kept, except the two approved sidebar fixes in DashboardLayout; CustomerChat*, DashboardLayout, InputWithCopy, date-picker, DashboardShell/AppLoading, lib/navigation, BlackListBadge, CustomersTable, CustomerPraticaTable/CustomersPraticaSection; deleted CustomerSheet has no importers.", "complexity": "high" },
      { "id": "v4", "charter": "Exit guard and navigation flow: useExitGuard (useBlocker predicate, beforeunload + cleanup) and close/Esc/back against AC2–AC5 and AC32; only unsaved edits block; proceed/cancel settle the blocker; no false block after save or on the page's own state navigations; Esc does not both close and dismiss; focus after close/back per AC34.", "complexity": "high" },
      { "id": "v5", "charter": "Customer page read side: src/api hooks only; loading/not-found/read-error branches and precedence (AC29–AC31); title, sections, empty states (AC1, AC6–AC11); alert date/time in Europe/Rome incl. DST and midnight (AC17); operator first (AC18); Stato del cliente (AC19); practice ID links (AC20); today's outcomes unchanged (AC33).", "complexity": "medium" },
      { "id": "v6", "charter": "Form write paths not regressed: CustomerForm, CustomerCreateContact, CustomerContactSummary keep payloads, Schema validation, mutations, invalidations and outcomes identical to 9d12d5b9; the dirty state read by the exit guard is correct and resets after save.", "complexity": "medium" },
      { "id": "v7", "charter": "Dev route build boundary: /_dev/scheda-cliente/:id only under import.meta.env.DEV; pnpm web:build output free of routes/dev/scheda-cliente, test/fakeBackend and their strings; no imports of them outside routes/dev and tests; no next/*, @trpc/*, @/api/runtime, effect/http(-api) outside src/api; pnpm web:lint passes.", "complexity": "medium" },
      { "id": "v8", "charter": "Test-suite integrity: the test/api.tsx → test/fakeBackend.ts move keeps renderWithApi; no module or fetch mocks; new and rewritten tests assert the ACs they name; removed assertions drop no coverage the spec keeps; pnpm web:test passes.", "complexity": "medium" }
    ]
  },
  "taskComplexity": "high",
  "reviewImpact": "critical",
  "humanInLoop": true,
  "nextStep": "Run v1–v8 in parallel (v1, v3, v4 strongest; v5–v8 balanced; v2 fast); the report ends with a human checklist: R6 by eye on the contact detail page and one other page, the dev route absent from the bundle, the exit guard by hand (edit, then close, Esc, back, reload; cancel and proceed), the three gates green."
}
```

Charters shortened from the classifier's wording; their meaning is unchanged.

## Classifier rationale

No generic risk surface is touched (no auth, payments, schema, secrets, CI). The escalation to critical comes from two project constraints: R6 (only this page may change before the prod release, while the diff edits shared components used by every page and by the contact detail page) and the dev route with its in-memory backend, which must not ship in the production build. The `useBlocker` + `beforeunload` guard is subtle router behaviour that can trap users or lose edits. UI and motion get their own passes; read and write paths are split because `CustomerForm` changed by 193 lines; the move of the test harness underpins every `apps/web` test.

## Overrides applied

None.

## Verification plan (derived)

| Pass | Charter | Complexity | Model tier |
|------|---------|------------|------------|
| v1 | UI pass on the rendered states | high | strongest (inherit) |
| v2 | Motion-craft pass | low | fast (haiku) |
| v3 | R6 shared-component scope | high | strongest (inherit) |
| v4 | Exit guard and navigation | high | strongest (inherit) |
| v5 | Read side against the spec | medium | balanced (sonnet) |
| v6 | Write paths not regressed | medium | balanced (sonnet) |
| v7 | Dev route build boundary | medium | balanced (sonnet) |
| v8 | Test-suite integrity | medium | balanced (sonnet) |
