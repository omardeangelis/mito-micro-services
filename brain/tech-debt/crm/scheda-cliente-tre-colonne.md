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

## Dai 1280 px «Pratiche Cliente» si sposta quando la scheda arriva

Scoperto il 2026-12-09, con i titoli nello scheletro (miglioria «Titoli delle sezioni già nello scheletro»).

- Sotto i 1280 px i quattro titoli dello scheletro stanno al pixel dove stanno nella pagina caricata (misurato a 1024 e 1279 px sullo stato `completo`), come vuole AC29.
- Dai 1280 px coincidono «Anagrafica», «Stato del cliente» e «Note»; «Pratiche Cliente» scende di 58 px a 1280 e 1440 px, perché lì la card dello stato del cliente più comune va a capo ed è alta 255 px invece di 197. A 1920 px coincide.

**Effetto oggi:** a 1280–1440 px il titolo «Pratiche Cliente» scende una volta quando la scheda arriva. Prima dei titoli si spostava allo stesso modo il blocco grigio.
**Correzione:** un'altezza della card di stato per la colonna stretta (per esempio con una container query sulla colonna), misurata nel browser.

