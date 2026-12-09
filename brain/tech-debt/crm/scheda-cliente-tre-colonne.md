---
domain: crm
type: tech-debt
links:
  - "[[specs/crm/scheda-cliente-tre-colonne/SPEC]]"
  - "[[specs/crm/scheda-cliente-tre-colonne/IMPLEMENTATION-NOTES]]"
created: 2026-12-09
updated: 2026-12-09
---

# Tech debt: Scheda cliente a tre colonne

## I pulsanti di copia della pagina pratica si chiamano «Toggle password visibility»

Scoperto in T6, preesistente.

- `InputWithCopy` ha quattro utenti, non uno come diceva D6 del piano: la scheda cliente e la pagina pratica (`pratiche/detail/_components/CustomerSection.tsx`, due campi, e `PracticeGeneralForm.tsx`, uno).
- `copyLabel` è facoltativo: la scheda passa «Copia codice fiscale», la pagina pratica tiene il nome di oggi, perché prima del rilascio cambia solo la scheda (R6).

**Effetto oggi:** un lettore di schermo legge «Toggle password visibility» sui tre pulsanti di copia della pagina pratica.
**Correzione:** passare `copyLabel` nei tre punti (per esempio «Copia codice fiscale», «Copia email», «Copia ID pratica»), poi rendere la prop obbligatoria.

## La data dei moduli del cliente nuovo e della pratica nuova è in inglese

Scoperto in T6, preesistente (D5).

- `DatePickerFormItem` riceve `locale` solo dalla scheda cliente. Gli altri moduli mostrano ancora «January 1st, 1980».

**Correzione:** passare `locale={it}` anche lì, o renderlo il default del componente.
