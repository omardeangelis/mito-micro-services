---
domain: _root
type: concept
links:
  - "[[specs/crm/toast-sonner/SPEC]]"
  - "[[specs/crm/scheda-cliente-tre-colonne/SPEC]]"
created: 2026-12-09
updated: 2026-12-09
---

# UI review: project knowledge

Read before every UI review: by `ui-reviewer`, and by the UI pass of `adversarial-review` through the `ui-review` skill.

## Project bar

_Yours to write: minimum width, target-size standard (24 px by default; 44 or 48 px when the project is touch-first), the engines and devices you support, and the design-system rules the review enforces. Until then the reviewer's defaults apply._

## Component traps

## Kept examples

## Suppressed findings

- Un avviso (toast di Sonner) in basso a destra copre i comandi sotto di lui mentre è a schermo, per esempio «Commenta» nella scheda cliente dopo un «Crea contatto» in conflitto · `[data-sonner-toaster]`, da 1024 px, ogni pagina di `apps/web` · la posizione in basso a destra è AC8 di [[specs/crm/toast-sonner/SPEC]] e il limite è accettato (Omar, 2026-11-04; confermato da Leonardo, domanda 9 di [[specs/crm/scheda-cliente-tre-colonne/SPEC]]) (2026-12-09)
