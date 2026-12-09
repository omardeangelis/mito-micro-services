# Flow map: Pagina di errore «Ops»

> Map of [[specs/crm/pagina-errore/SPEC]]. Every requirement cites an acceptance criterion there; `SPEC.md` is the contract.
> Source: `ux-advisor` review of the prototype, now parked at `/Users/leonardodemarco/Projects/lavoro/_parcheggio/pagina-errore-prototipo/pagina-errore/` (route `/_dev/pagina-errore` once restored, see SPEC Context), 2026-12-09, verdict `proceed with decisions`.

## Goal
Chi incontra un errore capisce in una riga cosa è successo e torna al lavoro con l'azione giusta per quel caso, o passa il codice a chi lo assiste (AC3, AC4, AC6).

## Persona situations
- Operatore × una pagina di lavoro che non si disegna × durante una chiamata × PC fisso × non abituato a un CRM: «Ops.» e Riprova bastano; se l'errore continua, la riga gli dice di mandare il codice all'assistenza (AC4, AC6).
- Admin e Rosario (proprietario) × Team o Analisi × PC fisso: stesso percorso; chi apre una pagina riservata all'admin senza esserlo vede «Non hai accesso a questa pagina.» e solo Home (AC3).
- Ogni persona × rete caduta: la pagina resta dell'app e si ricarica da sola quando la rete torna (AC3).

## Entry points
- Una rotta di `apps/web` lancia un errore mentre si disegna, o una query senza dati lancia il suo errore alla rotta (AC1, AC3).
- Un errore fuori dalle rotte arriva al ripiego del `Sentry.ErrorBoundary`, fuori dal router (AC1, AC4, AC5).

## Happy path
1. La pagina si apre → «Ops.» entra con la molla, la riga dice il caso, il focus va sul titolo (AC1, AC2, AC9).
2. La persona preme Riprova → le lettere ondeggiano e la pagina si ricarica (AC4).
→ Outcome: la pagina di prima si disegna e il conteggio dei fallimenti si azzera (AC4).

## States
| Action or region | Outcome, state, or interruption | Criterion |
|---|---|---|
| Pagina | S1 errore generico | AC3 |
| Pagina | S5 servizio irraggiungibile | AC3 |
| Pagina | S6 offline: Riprova non esce dall'app, ripete la riga e tiene il focus; ricarica da sola al ritorno della rete | AC3 |
| Pagina | S6, Riprova con la rete già tornata | AC3 |
| Pagina | S7 versione nuova | AC3 |
| Pagina | S8 sessione scaduta, o account non utilizzabile o disattivato | AC3 |
| Pagina | S9 accesso negato (solo admin) | AC3 |
| Pagina | un errore che rientra in più tipi: prevale S6 | AC3 |
| Riprova | S2 in corso; doppio clic, un solo tentativo | AC4 |
| Riprova | S3 «Di nuovo online.» solo in S6, per almeno 300 ms | AC4 |
| Riprova | S4 secondo fallimento, ogni tipo e ogni punto di montaggio | AC4 |
| Riprova | S4 senza codice: la riga dice di avvisare l'assistenza | AC4 |
| Ripiego del boundary | Riprova ricarica invece di rifare lo stesso albero | AC4 |
| Home, Accedi | dal ripiego del boundary, fuori dal router | AC5 |
| Codice | Sentry spento o senza id dell'evento: nessun codice | AC6 |
| Codice | ricerca `error_code:<codice>` in Sentry | AC6 |
| Codice | copia fallita | AC8 |

## Accessibility
- All'apertura, anche dopo una ricarica, il focus va sul titolo; Tab porta alle azioni e poi al codice (AC9).
- In S6 Riprova senza rete lascia il focus su Riprova e la riga viene annunciata di nuovo (AC3).
- «Codice copiato» annunciato solo quando la copia riesce (AC8).
- Correzioni meccaniche: icone nascoste, codice da 24 px, anello intero (AC10); niente scroll orizzontale (AC11).
- Movimento ridotto: niente si sposta né gira (AC2).
- Controlli manuali ancora da fare: VoiceOver su S1, S6 e sulla copia (Constraints di SPEC).

## Persona dependencies
- Passaggio: l'operatore copia il codice, chi lo assiste cerca `error_code:<codice>` in Sentry e trova l'evento (AC6, AC8; chi è «l'assistenza»: open question 1).
