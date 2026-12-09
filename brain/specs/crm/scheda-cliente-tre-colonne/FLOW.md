---
domain: crm
type: flow
links:
  - "[[specs/crm/scheda-cliente-tre-colonne/SPEC]]"
  - "[[personas]]"
created: 2026-12-09
updated: 2026-12-09
ingested: false
last_ingested: null
---

# Flow map: Scheda cliente a tre colonne

> Mappa di [[specs/crm/scheda-cliente-tre-colonne/SPEC]]. Ogni requisito cita un criterio di accettazione: il contratto è `SPEC.md`.
> Fonte: revisione `ux-advisor` del prototipo in `apps/web/src/routes/dev/scheda-cliente/` (`/_dev/scheda-cliente`), 2026-12-09, verdetto `proceed with decisions` al secondo giro.

## Goal
L'operatore vede insieme l'anagrafica, lo stato del contatto con l'alert, le pratiche e le note di un cliente. Li aggiorna e torna da dove era partito senza perdere niente. Il segnale che ha funzionato: i quattro titoli si vedono all'apertura anche su un portatile (AC13), e uscire non fa perdere le modifiche (AC32).

## Persona situations
- **Operatore, a metà di una telefonata, su un portatile 1366 × 768.** Corregge il telefono, scrive una nota e preme Esc o «Chiudi» per tornare alla lista. Prima di uscire gli viene chiesto se perdere le modifiche (AC5, AC32). Le quattro sezioni si vedono senza scorrere (AC13).
- **Operatore, cliente senza operatore, arrivato dalla lista Clienti.** Trova «Assegna a te» in cima ad Anagrafica, senza scorrere (AC18). Dopo averlo usato, «Crea contatto» compare nella colonna centrale (AC19, AC34).
- **Operatore, cliente di un collega.** Vede il nome del collega in cima ad Anagrafica (AC18) e può lasciargli una nota (AC21).
- **Admin.** Vede le stesse sezioni, e in più «Passaggio di consegne» in cima ad Anagrafica (AC18, AC25).
- **Chi usa tastiera e lettore di schermo.** Arriva al titolo all'apertura (AC7), poi all'operatore prima dei campi (AC18). Apre ogni pratica da tastiera (AC20) e scorre le note con le frecce (AC28).

## Entry points
- Una riga della lista Clienti, «Apri scheda cliente» nel dettaglio del contatto, la lista Contatti e il suo menu, il cliente nella pratica, la tabella Blacklist, un link diretto, il salvataggio di un cliente o di una pratica nuova (AC2).
- Ruoli: OPERATORE e ADMIN, con i permessi di oggi (AC25).

## Happy path
1. Apre la scheda → pagina intera con il nome del cliente come titolo, e il focus sul titolo (AC1, AC3, AC7).
2. Guarda le tre colonne → Anagrafica, Stato del cliente con l'alert, Pratiche Cliente e Note, senza scorrere la pagina (AC12, AC13, AC17, AC26).
3. Corregge un campo e preme «Salva» → avviso di successo, il titolo si aggiorna e il focus resta in Anagrafica (AC3, AC18, AC34).
4. Scrive una nota e preme «Commenta» → la nota compare in fondo all'elenco (AC21, AC27).
5. Apre una pratica dal suo ID → la pagina della pratica (AC20).
6. Preme «Chiudi» o Esc → torna alla pagina da cui era arrivato (AC5, AC6).
→ Esito: i dati sono salvati, la nota è nella chat e l'operatore è di nuovo dove era (AC4–AC6).

**Rami:**
- **Cliente senza operatore:** «Assegna a te», il focus va sull'operatore, poi «Crea contatto» e il focus su «Gestisci contatto» (AC18, AC19, AC34).
- **Cliente senza chat:** «Avvia una chat», poi il focus nel campo della nota (AC10, AC34).

## States
| Action or region | Outcome, state, or interruption | Criterion |
|---|---|---|
| Pagina | caricamento, anche lento: si può già uscire | AC29 |
| Pagina | cliente che non esiste | AC30 |
| Pagina | lettura fallita | AC31 |
| Pagina | sessione scaduta, rete assente | AC33 |
| Intestazione | in blacklist, in revisione, non in blacklist | AC22–AC24 |
| Intestazione | cliente senza nome, nome lungo | AC3 |
| «Salva» | riuscito | present |
| «Salva» | fallito, reddito non valido | AC33 |
| «Assegna a te», «Passaggio di consegne» | rifiutato | AC33 |
| Stato del cliente | alert aperto, senza messaggio, scaduto, assente | AC17 |
| «Crea contatto» | conflitto con un collega | AC19 |
| Stato del cliente | nessun contatto, non lo si può creare | AC11 |
| Pratiche Cliente | nessuna pratica, molte pratiche, colonna stretta o larga | AC9, AC20 |
| «Aggiungi Pratica» | attivo solo con il contatto in «Pratica caricata» | AC33 |
| «Commenta» | invio fallito | AC21, AC33 |
| Note | eliminazione fallita, chat non avviata, autori non letti, chat vuota | AC33 |
| Note | molte note | AC27, AC28 |
| Uscita | Esc in un campo | AC5 |
| Uscita | «Chiudi», Esc, «Clienti», barra laterale, indietro con modifiche non salvate | AC32 |
| Uscita | ricarica o chiusura della scheda del browser con modifiche non salvate | AC32 |
| Uscita | selettore, menu o dialogo aperti: Esc chiude solo quelli | AC5 |
| Avvisi | un avviso copre «Commenta» finché è a schermo | open question 9 |

## Accessibility
- **Ordine del Tab:** titolo → «Chiudi» → Anagrafica (operatore e sue azioni, poi i campi, poi «Salva») → colonna centrale («Gestisci contatto» o «Crea contatto», poi le pratiche) → Note (elenco, poi campo e «Commenta») (AC7, AC18, AC20, AC28).
- **Focus dopo ogni azione:** dopo «Salva» sul titolo di Anagrafica; dopo «Assegna a te» sull'operatore; dopo «Crea contatto», anche in conflitto, su «Gestisci contatto»; dopo l'ultimo «Carica altri messaggi» sulla prima nota caricata (AC19, AC34).
- **Dialoghi e selettori:** il focus entra, Esc chiude solo il dialogo e il focus torna al pulsante che lo ha aperto. La conferma di uscita ha il focus su «Resta sulla scheda» (AC5, AC32, AC34).
- **Annunci:** «Contatto creato», il nuovo operatore, il numero di note caricate (AC34).
- **Correzioni della revisione UX:** AC34. **Correzioni della revisione UI:** AC35.
- **Da verificare a mano con un lettore di schermo:** i passi sono nei Constraints della spec.

## Persona dependencies
- Un collega che crea il contatto o assegna il cliente mentre la scheda è aperta cambia quello che la scheda mostra all'aggiornamento (AC19, AC33).
- Le note sono condivise con il dettaglio del contatto (AC21).
