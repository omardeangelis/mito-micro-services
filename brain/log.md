---
domain: _root
type: index
links: []
created: 2026-09-24
updated: 2026-11-04
---

# Brain — Log

Append-only ingest/spec log. Newest first. Cap at 50 entries; drop the oldest when over.

<!-- Entries are appended by create-spec (spec creation) and docs-maintenance (ingest). Format:

## [2026-12-09] implement | Scheda cliente a tre colonne
- Spec: [[specs/crm/scheda-cliente-tre-colonne/SPEC]] → implemented
- Plan: T1–T12 Complete; note: [[specs/crm/scheda-cliente-tre-colonne/IMPLEMENTATION-NOTES]]
- Audit: AC1–AC35 Met; revisione SHIP al giro 5; checklist umana prima del merge

## [2026-12-09] review | Scheda cliente a tre colonne (giri 2–5)
- Report: [[specs/crm/scheda-cliente-tre-colonne/REPORT]]
- Scope: spec
- Verdict: SHIP
- Impact: critical
- Verifiers: v1 al giro 4, v2 al 3, v3 al 2, v4 al 5; AC29 emendato da Leonardo (sotto i 1280 px Pratiche e Note seguono i dati)

## [2026-12-09] review | Scheda cliente a tre colonne
- Report: [[specs/crm/scheda-cliente-tre-colonne/REPORT]]
- Scope: spec
- Verdict: DO NOT SHIP
- Impact: critical
- Verifiers: 8 (1 blocker, 6 major)

## [2026-12-09] plan | Scheda cliente a tre colonne
- Created plan: [[specs/crm/scheda-cliente-tre-colonne/PLAN]] (G0, T1–T12, 8 onde)
- Domain: crm
- Status: Planned

## [2026-12-09] spec | Scheda cliente a tre colonne (revisioni del prototipo)
- Updated spec: [[specs/crm/scheda-cliente-tre-colonne/SPEC]] (AC32–AC35 nuovi; AC3, AC5, AC6, AC13, AC16–AC23, AC28–AC31 rivisti)
- Flow: [[specs/crm/scheda-cliente-tre-colonne/FLOW]]
- States: [[specs/crm/scheda-cliente-tre-colonne/STATES]]
- Domain: crm
- Status: Draft

## [2026-12-08] spec | Scheda cliente a tre colonne
- Created spec: [[specs/crm/scheda-cliente-tre-colonne/SPEC]]
- Domain: crm
- Status: Draft

## [2026-11-10] implement | Andamenti delle chiamate
- Updated: [[specs/crm/andamenti-chiamate/SPEC]] implemented, [[specs/crm/andamenti-chiamate/PLAN]] Complete (T1–T17), [[specs/crm/andamenti-chiamate/IMPLEMENTATION-NOTES]] con l'audit dei criteri; [[specs/crm/andamenti-chiamate/REPORT]] SHIP al giro 2, i cinque MAJOR corretti; [[tech-debt/crm/andamenti-chiamate]] aggiornato (a 375 px restano solo i bersagli)

## [2026-11-10] review | Andamenti delle chiamate
- Created: [[specs/crm/andamenti-chiamate/RUBRIC]], [[specs/crm/andamenti-chiamate/REPORT]]: DO NOT SHIP, impatto critical, 9 verificatori, 0 BLOCKER, 5 MAJOR (AC20 il 29 febbraio senza «—»; righe della sezione della home che traboccano quando vanno a capo; gruppo dei periodi fuori dalla scheda sotto ~564 px; transizione sulla voce dei periodi; pulse senza variante ridotta); checklist umana

## [2026-11-10] plan | Andamenti delle chiamate
- Created: [[specs/crm/andamenti-chiamate/PLAN]], G0 e T1–T17 in 11 onde; D1 di Omar (prima delle 08 le classifiche dell'admin mostrano ieri 11–19, AC24 aggiornato); verifica DO NOT SHIP al giro 1 (4 MAJOR), correzioni nel piano

## [2026-11-10] spec | Andamenti delle chiamate: domande chiuse
- Updated: [[specs/crm/andamenti-chiamate/SPEC]], OQ1–OQ10 chiuse da Omar. Cambiano rispetto ai default: 30 giorni in home per settimana (`group=week`), barre verticali senza prototipo, prima delle 08 «Vedi ieri» attraverso il confronto «Periodo precedente» (AC11, AC24)

## [2026-11-10] spec | Andamenti delle chiamate in home e «Oggi» in Analisi
- Created spec: [[specs/crm/andamenti-chiamate/SPEC]]
- Domain: crm
- Status: Draft
- Verifica: DO NOT SHIP al primo giro (1 BLOCKER: 30 giorni descritti «come Analisi» ma Analisi li raggruppa per settimana; 7 MAJOR), SHIP al secondo dopo le correzioni
- Supera o integra home-admin AC1, AC3, AC36; export-chiamate AC12–AC14, AC16–AC19 per `apps/web`; pagina-analisi AC9–AC11, AC13–AC15, AC19, AC30, AC32 (da annotare dopo l'approvazione)

## [2026-11-05] implement | Home dell'admin
- Implemented: [[specs/crm/home-admin/SPEC]], G0 e T1–T16 del [[specs/crm/home-admin/PLAN]] con worker supervisionati; note in [[specs/crm/home-admin/IMPLEMENTATION-NOTES]]; debito in [[tech-debt/crm/home-admin]]
- Review: [[specs/crm/home-admin/REPORT]] ([[specs/crm/home-admin/RUBRIC]]): critical, 11 passaggi, DO NOT SHIP con quattro MAJOR, secondo giro su un rilievo; corretti tutti tranne AC32 sul foglio, che è una decisione di Omar. Restano la checklist e i controlli NVDA e VoiceOver
- OQ13 corretto anche per la pagina della Wave

## [2026-11-04] implement | Import e assegnazione della Wave
- Implemented: [[specs/crm/assegnazione-wave/SPEC]], 22 task del [[specs/crm/assegnazione-wave/PLAN]] in onde parallele con worker supervisionati; note in [[specs/crm/assegnazione-wave/IMPLEMENTATION-NOTES]]
- Consegnati: traccia `import_run_customer` con la ricostruzione di D14, `wave_operation` per l'idempotenza, cinque endpoint del gruppo `import`, pagina `/dashboard/import/:id` con flusso, panoramica, riassegnazione e «Proroga», ordine della coda per scadenza; prototipo `import-wave` tolto
- Revisione: [[specs/crm/assegnazione-wave/REPORT]], 10 verificatori, DO NOT SHIP per 4 MAJOR → corretti; seconda verifica su tre punti → chiusi; ship dopo le correzioni
- Tech debt: [[tech-debt/crm/assegnazione-wave]]

## [2026-11-03] plan | Import e assegnazione della Wave
- Created plan: [[specs/crm/assegnazione-wave/PLAN]]: 22 task in 11 onde, una PR verso `dev`
- Decisioni di Omar: la pagina esce da sola, senza home-admin, con la modalità «riga del team» sull'indirizzo (D1); l'ordine della coda nel servizio condiviso, che nessun Next in prod eseguirà (D2)
- Scelte chiave: traccia `import_run_customer` scritta dall'import e ricostruita per le Wave vecchie; cinque endpoint nel gruppo `import`, solo `HttpApi`; assegnazione e spostamento in una transazione su un insieme con `retryOnDeadlock`, idempotenti con `wave_operation`; candidati dello spostamento come istantanea; divisioni e giorni in `@mito/domain`; `xs` a 24 px
- Verifica: tre giri, DO NOT SHIP → correzioni (controllo di `move` con `is_active`, lock di tutti i Senza operatore, istantanea dei candidati, ciclo fra i task della pagina, falsi del web, pagina rimontata cambiando Wave) → ultimo major corretto come indicato dal revisore

## [2026-11-03] spec | Import e assegnazione della Wave
- Created spec: [[specs/crm/assegnazione-wave/SPEC]]
- Flow: [[specs/crm/assegnazione-wave/FLOW]]
- Domain: crm
- Status: Draft
- Dal prototipo `apps/web/src/prototypes/import-wave/` (Schede + Anello doppio), con le revisioni ux-advisor e ui-reviewer; decisioni di Omar: passo dei richiami tolto, nessun tipo Wave/Promozione, «Proroga» dopo uno spostamento su una Wave scaduta; la scadenza proposta resta oggi + 30, perché «data_scadenza» del file riguarda la pratica e l'import non l'ha mai letta
- Evolutiva accettata: [[feature-improvement/crm/assegnazione-wave]] (scadenza dei clienti presa da «data_scadenza» del file)
- Aggiornate [[specs/crm/home-admin/SPEC]] e [[specs/crm/home-admin/FLOW]]: il riquadro «Assegna», le parti di una Wave e OQ2, OQ3, OQ10, OQ12 passano alla spec nuova, le decisioni sul riquadro sono segnate come superate; «fermo» diventa «inattivo»
- Controllo di qualità `adversarial-verifier`: due giri DO NOT SHIP, bloccanti e maggiori corretti

## [2026-11-03] chore | Import e assegnazione della Wave
- Nuova nota: [[chore/crm/design-import-e-assegnazione-wave]], brief di `/prototype` per il flusso dalla fine di un import Wave all'assegnazione, e base della spec che lo seguirà
- Decisioni di Omar: assegnazione e traccia dei clienti per import escono da [[specs/crm/home-admin/SPEC]] verso una spec nuova; nella vista per operatore si riassegnano Da chiamare e Non risponde; scadenza della Wave obbligatoria, da oggi + 30 giorni; «oggi» dell'operatore da esplorare come quota giornaliera o slot settimanali; prima il prototipo, poi i file veri per «Codice/Descrizione Iniziativa», poi la spec
- Evolutiva accettata: [[feature-improvement/crm/_unscoped]] (liste promozionali generate dalla piattaforma)

## [2026-11-02] implement | Esiti, richiami e stati del contatto
- Implementata: [[specs/crm/esiti-richiami-stati/SPEC]], 20 task su 20, con i 33 criteri soddisfatti; branch `claude/esiti-richiami-stati`
- Review: [[specs/crm/esiti-richiami-stati/REPORT]], con 13 verificatori. Al primo giro DO NOT SHIP:
  - riquadro animato con reduced motion;
  - priorità 120 fino alla notte;
  - massiva con lo stato libero;
  - web offline in pausa;
  - riga bloccata dopo l'esito incerto.

  Corretti con un test ciascuno, poi SHIP. Restano 23 MINOR durevoli per `docs-maintenance` e la checklist umana prima dell'unione e del rilascio
- Dopo la review, scelte di Omar: Richiamo scaduto nella conversione accettato (AC31 e Decision Log); il dialogo della massiva non chiede più degli alert dei contatti in coda; il conteggio delle chiamate senza operatore va fra i compiti prima della finestra in [[chore/migrazione-gcp]]

## [2026-11-02] plan | Esiti, richiami e stati del contatto
- Created plan: [[specs/crm/esiti-richiami-stati/PLAN]]: 20 task in 10 onde, una PR verso `dev`, ogni task con `tsc` verde su tutti i pacchetti
- Decisioni tecniche D1–D18; D1 (prima la PR di `claude/personas` in `dev`, poi il branch) aspetta la conferma di Omar
- Scelte chiave: `registerCall` e `removeCallback` solo `HttpApi`; un `requestId` per pressione senza ritentativi nel browser; entrata in uso scritta da una migrazione (`calls_registry`); conversione come job lanciato a mano, fuori dal passaggio notturno; le funzioni vecchie del dominio restano per Next
- Verifica: tre giri, DO NOT SHIP → correzioni (contratto spezzato per task, Next che compila, reset dei test) → ultimo major corretto come indicato dal revisore

## [2026-11-02] spec | Esiti, richiami e stati del contatto
- Created spec: [[specs/crm/esiti-richiami-stati/SPEC]] (33 AC, 7 domande aperte con default), D1 + D2 + D6 di [[chore/crm/design-home-e-richiami]], prerequisito di [[specs/crm/home-operatore/SPEC]] e [[specs/crm/home-admin/SPEC]]
- Domain: crm
- Status: Draft
- Sei stati con etichette italiane, «Registra chiamata» con quattro esiti e rifiuti in ordine (prima «già lavorato»), l'alert scaduto aperto finché non si lavora, il selettore ridotto a «Pratica caricata» (che chiude l'alert) e alla riapertura, l'assegnazione massiva senza `followup`, chiamate e tassi uguali ovunque, conversione in due passi (prima gli alert orfani, poi i contatti) che si può rilanciare
- Scelta di Omar: il dettaglio e la lista riusano i pulsanti della home dell'operatore, senza prototipo; l'import resta in home-admin. Nessuna revisione UX o UI, nessun `FLOW.md`
- Verifica: tre passaggi, l'ultimo SHIP. Il primo ha trovato «Pratica caricata» che lasciava l'alert aperto, i rifiuti senza ordine e la conversione che saltava dei contatti
- Scelte di Omar su OQ6 e OQ7: la «X» apre «Togli il richiamo», che chiede il nuovo stato esplicitamente e non è una chiamata; «Contattato il» è l'ora dell'ultima chiamata, Non risponde compreso. Verifica mirata: SHIP
- Domande 1–5 chiuse con i default (Omar, «Sì, i default»); la 5 (dire a Rosario che i numeri salgono) resta un compito prima del rilascio

## [2026-11-02] spec | Home: revisioni ux-advisor e ui-reviewer integrate
- [[specs/crm/home-operatore/SPEC]]: da 40 a 52 AC, nuovo [[specs/crm/home-operatore/FLOW]]. Prima, cinque modifiche al prototipo «Lavora da qui», approvate da Omar: la riga lavorata resta al suo posto chiusa (il doppio clic registrava l'esito sul cliente seguente), la bozza di «Richiamare» resta, il riquadro si apre a sinistra, il link «Vedi le chiamate», le colonne con il telefono sotto il nome (Cliente era larga 0 px a 1024). Verifica: quattro passaggi, l'ultimo SHIP
- [[specs/crm/home-admin/SPEC]]: da 36 a 50 AC, nuovo [[specs/crm/home-admin/FLOW]], prototipo «Wave in testa» non modificato. «Assegna» da una riga del team parte con «Quanti» vuoto, esito incerto con un solo messaggio e la stessa conferma contata una volta, contrasto della barra, colonna «Assegna» fissa. Verifica: sei passaggi, l'ultimo SHIP
- Comune alle due: l'esito incerto non dice mai «non registrata» e lo stesso invio ripetuto non conta due volte; OQ14 (posizione degli avvisi) aperta per [[specs/crm/design-system-web/SPEC]], con default in alto a destra, insieme al contrasto del ToggleGroup e al Select
- Revisioni salvate accanto ai prototipi (`UX-REVIEW.md`, `UI-REVIEW.md`). Prossimo passo: `create-plan`, dopo la spec «Esiti, richiami e stati del contatto»
- Scelte di Omar sulle decisioni prese dagli agenti: esito incerto in **versione semplice** nelle due home (conta una volta solo lo stesso invio ripetuto; il raro doppio dopo una scrittura in ritardo è accettato), 15 secondi di attesa massima per una chiamata, barra «Avanzamento» con il separatore di 2 px, colonna «Assegna» fissa, testi nuovi approvati
- Home admin: «fermo» si conta su 7 **giorni lavorati** (giorni in cui almeno una persona del team ha chiamato), non di calendario. Dopo una chiusura dell'azienda nessuno risulta fermo; chi è in ferie mentre il team lavora sì, fino alla prima chiamata

## [2026-11-01] spec | Home: chiuse le domande aperte
- [[specs/crm/home-admin/SPEC]]: tutte le 13 chiuse. Il team diventa «Dettaglio giornaliero» con i gruppi «Operatori» e «Admin», e anche gli admin ricevono contatti; l'export «Chiamate per operatore» resta in home (AC36); ogni import tiene l'elenco dei suoi clienti
- [[specs/crm/home-operatore/SPEC]]: tutte le 11 chiuse, con i default
- Tasso di appuntamento sulle risposte ovunque: corretto D6 in [[chore/crm/design-home-e-richiami]]
- Prossimo passo: la revisione di `ux-advisor` e `ui-reviewer` sui due prototipi, prima di `create-plan`

## [2026-11-01] spec | Home dell'admin («Wave in testa»)
- Created spec: [[specs/crm/home-admin/SPEC]]
- Domain: crm
- Status: Draft
- Dal prototipo vincitore `apps/web/src/prototypes/home-admin/`. Decisioni di Omar: spec separata da quella dell'operatore, si implementa dopo «Esiti, richiami e stati del contatto», «Secondo il ritmo» come divisione di partenza, gli ultimi 4 import Wave (Promozioni comprese)
- Verifica: tre passaggi dell'`adversarial-verifier`, tutti DO NOT SHIP. Corretti 2 blocker (le parti dell'import, le regole di «Pareggia i carichi») e i major, fra cui le parti contro OQ13, i quattro casi di AC25 e una sola regola per «Pareggia». 13 domande aperte per Omar

## [2026-11-01] spec | Home dell'operatore («Lavora da qui»)
- Created spec: [[specs/crm/home-operatore/SPEC]]
- Domain: crm
- Status: Draft
- Dal prototipo vincitore `apps/web/src/prototypes/home-operatore/`. Si implementa dopo «Esiti, richiami e stati del contatto»; l'admin apre la stessa vista dei suoi richiami da «Lavorali» della sua home
- Verifica: SHIP dell'`adversarial-verifier` dopo 5 major corretti. 11 domande aperte per Omar

## [2026-10-31] personas | Prima stesura delle personas
- [[personas]]: Rosario (proprietario), Admin, Operatore; `paths.personas` in `brain.config.json` punta alla pagina, così `ux-advisor`, `create-spec` e `prototype` la leggono.
- Rosario entra come `ADMIN`; tutti lavorano solo da PC fisso. Aperto: quanti admin e operatori.

## [2026-10-30] implement | Pagina Analisi: legenda e note nel riquadro, SHIP
- Decisione di Omar su AC19: le note stanno nel riquadro del grafico, alto quanto lo scheletro; il quinto giro porta lì anche la legenda, che a 768 px spostava la pagina.
- Sesto giro di [[specs/crm/pagina-analisi/REPORT]]: SHIP, minori corretti. Spec `implemented`, piano Complete; resta la checklist umana prima del rilascio.

## [2026-10-30] implement | Pagina Analisi: classifiche ai primi 8
- Decisione di Omar su AC19: le classifiche degli operatori mostrano i primi 8, il resto nella tabella e nel file; spec aggiornata in AC4, AC19, AC25 e nel Decision Log.
- Quarto giro di [[specs/crm/pagina-analisi/REPORT]]: corretta la nota sotto lo stato vuoto e rafforzati i test; resta aperta una decisione, le note sotto il grafico che spostano «Dati del grafico» ([[specs/crm/pagina-analisi/IMPLEMENTATION-NOTES]] § Per Omar).

## [2026-10-30] review | Pagina Analisi in `apps/web`
- Report: [[specs/crm/pagina-analisi/REPORT]] (caso B, 11 passaggi, poi due giri sulle correzioni)
- Domain: crm
- Verdict: do-not-ship nei tre giri. Il giro 1 aveva 3 blocker e 4 major, il giro 2 2 major, il giro 3 2 major. Tutto corretto tranne AC19 sulle classifiche, che aspetta una decisione di Omar
- Tech debt: [[tech-debt/crm/pagina-analisi]]

## [2026-10-30] implement | Pagina Analisi in `apps/web`
- Notes: [[specs/crm/pagina-analisi/IMPLEMENTATION-NOTES]] (parallelo a wave, supervisionato; T1–T19 fatti, prototipo cancellato, nulla committato)
- Domain: crm

## [2026-10-30] plan | Pagina Analisi in `apps/web`
- Plan: [[specs/crm/pagina-analisi/PLAN]] (una PR, 19 task e un gate in 10 wave; verifica DO NOT SHIP, 0 blocker, 8 major e 11 minor, corretti)
- Domain: crm
- Decisioni tecniche D1–D18: regole di calendario nel dominio, serie per giorno dal server, quattro endpoint `HttpApi`, conservazione di 25 mesi, job di pulizia negli scheduler

## [2026-10-29] review | Design system di `apps/web` con la palette Indaco notte
- Report: [[specs/crm/design-system-web/REPORT]] (caso B, 7 passaggi, poi due giri di verifica delle correzioni)
- Domain: crm
- Verdict: do-not-ship nei tre giri. Il giro 1 aveva 2 blocker e 10 major, il giro 2 5 major in parte, il giro 3 solo il gate dei colori (AC2). Tutto corretto; le correzioni del giro 3 non sono passate da un verificatore indipendente
- Tech debt: [[tech-debt/crm/design-system-web]]

## [2026-10-29] plan | Design system di `apps/web` con la palette Indaco notte
- Plan: [[specs/crm/design-system-web/PLAN]] (una PR, 23 task e un gate in 9 wave; verifica DO NOT SHIP, 1 blocker e 4 major, corretti)
- Domain: crm
- Spec: tre significati di colore aggiunti all'appendice B dopo la verifica ("Risolvi alert", esito del dialog di assegnazione, area di trascinamento dell'import)

## [2026-10-29] spec | Design system di `apps/web` con la palette Indaco notte
- Created spec: [[specs/crm/design-system-web/SPEC]]
- Domain: crm
- Status: Draft
- OQ2 chiusa da Omar lo stesso giorno: switch spento su `control`, bordo dei campi invariato; confronto prototipo/spec in `specs/crm/design-system-web/confronto-indaco-notte.html`
- OQ1 chiusa da Omar: l'eccezione a R6, F2 e F3 vale per il solo aspetto, senza l'approvazione di Leonardo; annotata in [[chore/migrazione-frontend-react]] accanto a R6

## [2026-10-27] chore | Migrazione Effect: debito chiuso e stato allineato a `dev`
- Pagina: [[chore/migrazione-effect]]; anche [[domains/crm/concepts/operatore]], [[domains/crm/crm-contract]], [[domains/crm/flows/export-chiamate-per-operatore-admin]], [[tech-debt/crm/export-chiamate]], [[chore/migrazione-gcp]]
- In `dev` il 2026-10-26 e 2026-10-27: PR #98 e #103 (`server-only`), #104 (Sentry sul backend), #100 (TD3 a, b), #102 (TD7), #105 e #106 (TD10 b, c), #101 (ogni utente è un operatore); del passo 8 #94, #96, #97 e #99. Prima del merge, gate e prova nel browser su `mito_local` sul codice di tutte le PR insieme
- Debito: TD3, TD7 e TD11 (u) `[CLOSED]`; TD10 (b), (c), (e) `[CLOSED]`, (a) proposta di chiusura da confermare con Leonardo; TD6 aperta solo per `@sentry/nextjs` in `api/trpc.ts` (passo 8). Il FOLLOW-UP sull'admin senza riga operatore di export-chiamate si chiude come "non si fa"
- Regola nuova: ogni utente è un operatore (decisione di Omar del 2026-10-26). In prod il 2026-10-26: 0 utenti senza operatore, 0 note senza chat, chat più lunga 20 note
- Stato dei passi: passo 1 in `dev` con la PR #62 (tranne la P2), passo 6 con la PR #95, passo 7 fatto con export-chiamate e `services/export/files.ts`. Per la fase P: il servizio Cloud Run di prod vuole `VERCEL_ENV=production` e `NEXT_PUBLIC_SENTRY_DSN`

## [2026-10-26] plan | Login e sessione su better-auth, contesto tRPC su Effect
- Plan: [[specs/crm/auth-better-auth/PLAN]] (5 PR, 15 task e 4 gate; verifica DO NOT SHIP, corretta)
- Domain: crm

## [2026-10-26] spec | Login e sessione su better-auth, contesto tRPC su Effect
- Created spec: [[specs/crm/auth-better-auth/SPEC]]
- Domain: crm
- Status: Draft

## [2026-10-26] review | Router `analytics` su Effect, con le correzioni della dashboard (passo 6)
- Report: [[specs/crm/analytics-effect/REPORT]]; rubric: [[specs/crm/analytics-effect/RUBRIC]]
- Scope: spec
- Verdict: DO NOT SHIP al giro 1 (`54da3e2`: il selettore del periodo non seguiva la pagina dopo una navigazione nel client); al giro 2 v3 prima DO NOT SHIP (la chiave della correzione mandava il fuoco sul `body`), poi SHIP dopo `ab8b2c3`; v4 SHIP sulla storia riscritta. SHIP su `0c3d384`, gate completi verdi
- Impact: critical; la revisione dei permessi di Leonardo resta umana. La prova nel browser su `mito_local` l'ha fatta l'orchestratore dopo il giro 2: verde, con un difetto (Next dava il fuoco a `main` dopo la scelta del periodo) corretto in `a44ed77`; poi, su richiesta di Omar, i problemi della UI trovati sono corretti in `2f583e6` (la navigazione scartata) e `1f13227` (la sezione) e riprovati nel browser; resta il layout sotto i 768 px, di tutta l'app
- Verifiers: 6 al giro 1 (0 blocker, 1 major), 3 passate al giro 2 (0 blocker, 1 major corretto); il FOLLOW-UP sulla navigazione scartata è corretto in `2f583e6`, senza un verificatore rilanciato

## [2026-10-26] plan | Router `analytics` su Effect, con le correzioni della dashboard (passo 6 della migrazione)
- Spec: [[specs/crm/analytics-effect/SPEC]], piano: [[specs/crm/analytics-effect/PLAN]]
- 19 task e G0 in una PR con tre round: caratterizzazione delle 5 procedure con chiamanti (risposte, middleware, tipi, con i mutanti sul codice di oggi), refactor in `services/analytics/` con le 3 procedure senza chiamanti tolte, poi le correzioni da un test rosso (contratto del router e permessi, finestre dal `Clock`, una pratica contata una volta e solo le finanziate, "Contatti con esito", card, periodo non valido, refusi) e `insertChatToOperatorSchema` tolto
- Verifica del piano: DO NOT SHIP, 0 blocker, 2 major (finestra di confronto senza prove, tipo `string | number`), 7 minor e 5 nit, tutti corretti
- Debito della migrazione: TD11 (S1–S9 chiuse dalla PR, una voce `[PREVISTO]` sull'utente senza riga operatore); revisione obbligatoria di Leonardo

## [2026-10-26] spec | Router `analytics` su Effect, con le correzioni della dashboard (passo 6 della migrazione)
- Created spec: [[specs/crm/analytics-effect/SPEC]]
- Domain: crm
- Status: Draft
- Decisioni di Omar: le correzioni nello stesso branch, come ultimo round dopo il refactor; "Contatti con esito" conta la coda attuale; una pratica conta una volta, per chi ha un cliente; le medie si rinominano "per pratica"

## [2026-10-26] merge | Import di clienti e pratiche: catena A–G in `dev`
- [PR #77](https://github.com/omardeangelis/mito-micro-services/pull/77), #78, #81, #82, #85, #88, #89 e la spec #74 unite in `dev` su richiesta di Leonardo, ognuna con la CI verde; migrazione `20261025014131_import_run` approvata da Leonardo su `staging-db` e applicata; coda `mito-crm-staging-import` creata da Leonardo dal Mac (T12a)
- Passo 3 fatto (§4 di [[chore/migrazione-effect]]); TD10 (d) chiusa, perché `/api/export/importError` è tolta. `dev` → `main` fermo fino al go/no-go ([[chore/migrazione-gcp]]). T0 e T12b, la prova su staging, rimandati da Leonardo alla fine della migrazione ([[specs/crm/import-pratiche/PLAN]])

## [2026-10-26] ingest | Import di clienti e pratiche, riscritto
- Source: [[specs/crm/import-pratiche/SPEC]]
- Flows written: 2 ([[domains/crm/flows/nuovo-import-con-anteprima]], [[domains/crm/flows/esecuzione-di-un-import-confermato]])
- Concepts written: 3 ([[domains/crm/concepts/import]], [[domains/crm/concepts/riga-dell-import]], [[domains/crm/concepts/riconoscimento-dei-clienti-nell-import]]), più una sezione in [[domains/crm/concepts/regola-dei-lock]]
- Review ingested: [[specs/crm/import-pratiche/REPORT]] (5 rilievi durevoli in [[tech-debt/crm/import-pratiche]])

## [2026-10-26] review | Import di clienti e pratiche, PR A–G
- Report: [[specs/crm/import-pratiche/REPORT]]; rubric: [[specs/crm/import-pratiche/RUBRIC]]
- Scope: spec
- Verdict: DO NOT SHIP su `bb956d6`; tutti i BLOCKER e MAJOR corretti dopo, in B, E e F
- Impact: critical
- Verifiers: 4 (1 blocker, 8 major)

## [2026-10-26] merge | Router `supabase` e `supabaseClient`: PR B del passo 5 in `dev`
- [PR #91](https://github.com/omardeangelis/mito-micro-services/pull/91) unita in `dev` (`25ba9de`) con la CI verde, senza l'approvazione di Leonardo, su richiesta di Omar (D22): il router `supabase` tolto, le route di export su `services/export/files.ts`, `supabaseClient` fuori dal contesto tRPC
- Passo 5 fatto (§4 di [[chore/migrazione-effect]]); TD10 `[OPEN]` anche per (d) ed (e); [[specs/crm/chat-storage-effect/SPEC]] implemented. Restano GB2, bloccato fino alla [PR #90](https://github.com/omardeangelis/mito-micro-services/pull/90), e `docs-maintenance` sulla cartella

## [2026-10-26] review | Router `supabase` e `supabaseClient`, PR B: rilanci di v4
- Report: [[specs/crm/chat-storage-effect/REPORT]] (giro PR B, rilanci)
- Scope: spec
- Verdict: SHIP
- Impact: critical
- Verifiers: v4 rilanciato 4 volte sui documenti di GB2, poi una verifica delle correzioni (0 blockers, 0 major). GB2 bloccato: B6 di [[chore/migrazione-gcp]] non dà al backend di staging le variabili di login

## [2026-10-25] review | Router `supabase` e `supabaseClient`, PR B del passo 5
- Report: [[specs/crm/chat-storage-effect/REPORT]] (giro PR B)
- Scope: spec
- Verdict: DO NOT SHIP
- Impact: critical
- Verifiers: 7 (0 blockers, 2 major: GB2 e la nota sulla topologia di staging smentiti da `next.config.js`)

## [2026-10-25] merge | Router `chat`: PR A del passo 5 in `dev`
- [PR #86](https://github.com/omardeangelis/mito-micro-services/pull/86) unita in `dev` (`bd37efa`): il router `chat` su Effect, con l'invio di una nota in una transazione con il lock del cliente; porta anche `b72cd3e` (L3 su `HttpApi`)
- TD10 in [[chore/migrazione-effect]] §7: `[OPEN]` (a), (b), (c) e (f); (d) ed (e) restano `[PREVISTO]` fino alla PR B. Righe di L2 e del §5 aggiornate

## [2026-10-25] review | Router `chat` su Effect, PR A del passo 5
- Report: [[specs/crm/chat-storage-effect/REPORT]]
- Scope: spec
- Verdict: SHIP
- Impact: critical
- Verifiers: 5 (0 blockers, 0 major; 2 minor, fra cui i writer dell'import che riscrivono `customers.chat_id` senza lock, preesistenti)

## [2026-10-25] implement | Router `chat` su Effect, PR A del passo 5
- Spec: [[specs/crm/chat-storage-effect/SPEC]] (approvata con il lancio di `implement-spec`), note: [[specs/crm/chat-storage-effect/IMPLEMENTATION-NOTES]]
- Branch `claude/chat-effect`, non pushato: caratterizzazione (`6341cf0`), invio di una nota in `sendCustomerMessage` con transazione e lock del cliente (`ed8bce2`), server action e procedure senza chiamanti (`2bf79c7`), servizi e traduttore unico (`b202bdf`, `8abb525`), `simplify` (`83b20f7`)
- Gate della PR A: tipi uguali a `2b284b4`, 30 mutanti uccisi, CI verde in un worktree senza `.env*`, prova nel browser su `mito_local`
- Resta: merge di `dev`, PR verso `dev` quando Omar la chiede, poi T9b e la PR B

## [2026-10-25] plan | Router `chat` su Effect e router `supabase` tolto (passo 5 della migrazione)
- Spec: [[specs/crm/chat-storage-effect/SPEC]], piano: [[specs/crm/chat-storage-effect/PLAN]]
- 16 task in due PR, dopo il gate G0, verificati dall'`adversarial-verifier` (DO NOT SHIP, 0 blocker, 2 major, corretti; AC17 (b) della SPEC corretto): PR A (`chat`: caratterizzazione di middleware, letture, invio e messaggi degli errori; invio in un servizio con transazione e lock del cliente; server action e procedure senza chiamanti; un solo traduttore), PR B (route di export su `services/export/files.ts`, router `supabase` e `supabaseClient` tolti), e una PR di documenti dopo ognuna
- Debito della migrazione: TD10 `[PREVISTO]` in [[chore/migrazione-effect]]
- La PR B parte da `dev` dopo il merge della A e ha la revisione di Leonardo

## [2026-10-25] spec | Router `chat` su Effect e router `supabase` tolto (passo 5 della migrazione)
- Created spec: [[specs/crm/chat-storage-effect/SPEC]]
- Domain: crm
- Status: Draft
- Decisioni di Omar: il router `supabase` si toglie e le due route di export chiamano `Storage`; l'invio di una nota prende il lock del cliente

## [2026-10-25] decision | Migrazione Effect: L3 su `HttpApi`
- Decisione di Omar: L3 passa da Effect RPC a `HttpApi` di Effect, perché i prossimi obiettivi sono togliere tRPC e avere una SPA in React 19 ([[chore/migrazione-effect]] §3)
- La SPA usa solo `HttpApi`; l'app Next.js resta su tRPC, e tRPC si toglie quando l'app Next.js si spegne
- Le route REST di import ed export diventano gruppi della stessa API (§6, ora 9 route invece di 13); nota e D1 di [[chore/migration_plan]] aggiornate

## [2026-10-25] merge | Pratiche: passo 4 in `dev`
- [PR #83](https://github.com/omardeangelis/mito-micro-services/pull/83) unita in `dev` (`eba251b`): passo 4 della migrazione a Effect e correzioni di TD9
- TD9 in [[chore/migrazione-effect]] §7: `[OPEN]` solo (k) (l'import, B1), le altre `[CLOSED 2026-10-25]`; righe del §4, §5 e dei livelli L1, L2 aggiornate

## [2026-10-25] review | Pratiche: rilancio sulle correzioni
- Review: [[specs/crm/pratiche-effect/REPORT]], `4ca830c..bef07ae`, v1, v3, v4, v5 rilanciati
- SHIP, impact critical: M1–M3 corretti e provati coi mutanti; M4 solo in parte (il `customerId` vuoto non è distinto dalla FK)
- B1 resta debito accettato; il piano del debito va allargato alle rotte REST dell'import
- 5 MINOR (test di id vuoti e partita IVA, righe vecchie delle note, m6 e m7)

## [2026-10-25] implement | Pratiche: correzioni della seconda review
- Spec: [[specs/crm/pratiche-effect/IMPLEMENTATION-NOTES]], commit `8d3d33c`
- M1–M4 corretti: "Cliente non trovato" nel form, input dei clienti collegati ristretto alle colonne del form, test di validazione, ordine delle regioni provato su postgres-js
- B1 lasciato come debito (decisione di Omar): TD9 (k) riaperta per `import.updateExistingPractices`, in [[tech-debt/crm/gestione-operatori]]
- Gate locali: tsc, ESLint, suite completa con Postgres (3383 test)

## [2026-10-25] review | Pratiche: correzioni di TD9 (giro 2)
- Report: [[specs/crm/pratiche-effect/REPORT]]
- Scope: spec
- Verdict: DO NOT SHIP
- Impact: critical
- Verifiers: 5 (1 blockers, 4 major)

## [2026-10-25] implement | Pratiche: stranezze di TD9 corrette
- `pratiche.createPratica` sostituisce `insertPratica` e `connectPraticaAndCustomer`: una transazione, errori `PRACTICE_EXISTS` e `CUSTOMER_EXISTS`
- `getPraticaById` `operatorProcedure` e `NOT_FOUND`; regioni e alert ordinati; `id` obbligatorio, niente `operatorId` né risposta grezza nelle due scritture del dettaglio
- Pagine: [[chore/migrazione-effect]] (TD9 `[CLOSED 2026-10-25]`), [[tech-debt/crm/gestione-operatori]], [[specs/crm/pratiche-effect/IMPLEMENTATION-NOTES]]

## [2026-10-25] implement | Pratiche: email e telefono del cliente, via l'assegnazione massiva
- Corretto l'input dell'id del cliente in `CustomerSection.tsx` (`type="hidden"`), con un test del componente
- Tolta l'assegnazione massiva delle pratiche: dialog, server action, store, `pratiche.bulkAssignPractices`, `assignPractices`; TD9 (k) senza oggetto
- Pagine: [[tech-debt/crm/pratiche-effect]], [[tech-debt/crm/gestione-operatori]], [[chore/migrazione-effect]]

## [2026-10-25] review | Router `pratiche` e letture di `task` su Effect (passo 4)
- Report: [[specs/crm/pratiche-effect/REPORT]], rubric: [[specs/crm/pratiche-effect/RUBRIC]]
- Verdict: SHIP · critical · human checklist (7 punti). Al primo giro v7 DO NOT SHIP per AC14 (numeri di riga in [[tech-debt/crm/filtri-sql-sicuri]]), corretto e rilanciato
- 7 passi (permessi, `bulkHandleTask`, scritture, SQL del client, letture, validità dei test, controlli statici): nessun BLOCKER; due test aggiunti dopo la review, verdi anche sulla base

## [2026-10-25] implement | Router `pratiche` e letture di `task` su Effect (passo 4)
- Spec: [[specs/crm/pratiche-effect/SPEC]] (implemented), note: [[specs/crm/pratiche-effect/IMPLEMENTATION-NOTES]]
- Branch `claude/pratiche-effect`, non pushato: caratterizzazione (`7c5c77d`), rimozione delle 5 procedure senza chiamanti, servizi `services/practice/` e `services/contact/{queries,bulkHandleTask}.ts`, adapter
- Mutanti: 47 sul codice inline e 45 sui servizi, tutti uccisi; tipi delle 20 procedure uguali a `5b61b3f`; gate di CI verdi in locale; prova nel browser su `mito_local`
- Debito: TD9 `[PREVISTO]` in [[chore/migrazione-effect]]; [[tech-debt/crm/pratiche-effect]] nuovo (bug della UI già presenti)

## [2026-10-25] plan | Router `pratiche` e letture di `task` su Effect (passo 4 della migrazione)
- Spec: [[specs/crm/pratiche-effect/SPEC]] (rivista dopo la verifica: DO NOT SHIP, 0 blocker, 3 major; AC7 e AC9 corretti dopo la verifica del piano), piano: [[specs/crm/pratiche-effect/PLAN]]
- 13 task in una PR, dopo il gate G0, verificati dall'`adversarial-verifier` (DO NOT SHIP, 1 blocker, 5 major, corretti): caratterizzazione di letture, scritture, middleware delle 20 procedure e ordine di `bulkHandleTask`, con i mutanti sul codice inline; `*.pg.test.ts` sulle `update`; rimozione delle 5 procedure senza chiamanti; servizi in `services/practice/`, `services/contact/` e `services/customer/profile.ts`; gate con confronto dei tipi, mutanti, prova nel browser e review
- Debito della migrazione: TD9 `[PREVISTO]` in [[chore/migrazione-effect]]
- Nessuna revisione obbligatoria di Leonardo (Omar, 2026-10-25)

## [2026-10-25] spec | Router `pratiche` e letture di `task` su Effect (passo 4 della migrazione)
- Created spec: [[specs/crm/pratiche-effect/SPEC]]
- Domain: crm
- Status: Draft

## [2026-10-24] ingest | Router `customer` su Effect (passo 2 della migrazione)
- Source: [[specs/crm/customer-effect/SPEC]]
- Flows written: 1 ([[domains/crm/flows/controllo-dei-duplicati-di-un-cliente-nuovo]]); aggiornato [[domains/crm/flows/filtro-avanzato-di-clienti-e-pratiche]] (percorso del traduttore, AC16)
- Concepts written: 1 ([[domains/crm/concepts/codici-del-cliente]]); aggiornato [[domains/crm/concepts/filtro-avanzato]] (percorso)
- Review ingested: [[specs/crm/customer-effect/REPORT]] (3 rilievi durevoli in [[tech-debt/crm/customer-effect]], uno già chiuso)

## [2026-10-24] implement | Router `customer` su Effect (passo 2 della migrazione)
- Spec: [[specs/crm/customer-effect/SPEC]] → `implemented`; note: [[specs/crm/customer-effect/IMPLEMENTATION-NOTES]]; review: [[specs/crm/customer-effect/REPORT]] (SHIP dopo le correzioni; prima DO NOT SHIP, 0 blocker)
- Caratterizzazione prima del refactor (`dac26d9`), poi utility in `shared/`, servizi `profile`, `list`, `queries`, `filterOptions`; le 18 procedure sono adapter. Gate di CI e prova nel browser su `mito_local` verdi
- La review ha rafforzato i test in tre giri (input parziali, ordine, righe estranee, parametri di `getAllCustomers`, `id` inesistenti); TD8 resta `[PREVISTO]` fino al merge
- Da fare: `docs-maintenance` (percorsi delle pagine del dominio, AC16), PR verso `dev`

## [2026-10-24] plan | Router `customer` su Effect (passo 2 della migrazione)
- Spec: [[specs/crm/customer-effect/SPEC]] (rivista dopo la verifica: DO NOT SHIP, 0 blocker, 5 major), piano: [[specs/crm/customer-effect/PLAN]]
- 11 task in una PR, dopo il gate G0, verificati dall'`adversarial-verifier` (DO NOT SHIP, 0 blocker, 2 major, corretti): caratterizzazione di risposte, righe intere, righe scritte, errori e middleware delle 18 procedure con i mutanti sul codice inline, `*.pg.test.ts` sulle `update` senza `id`, utility in `shared/`, servizi `list`, `queries`, `filterOptions`, `profile`, gate con mutanti, prova nel browser e review
- Debito della migrazione: TD8 `[PREVISTO]` in [[chore/migrazione-effect]]
- G0 chiuso: SPEC approvata da Omar il 2026-10-24, con D7 (test sulle procedure), D9 (codice morto tolto), D10 (niente zod nei servizi, tipi con nome del dominio ammessi) e D11 (niente revisione obbligatoria di Leonardo)

## [2026-10-24] spec | Router `customer` su Effect (passo 2 della migrazione)
- Created spec: [[specs/crm/customer-effect/SPEC]]
- Domain: crm
- Status: Draft

## [2026-10-24] ingest | Filtri avanzati sicuri di Clienti e Pratiche
- Source: [[specs/crm/filtri-sql-sicuri/SPEC]]
- Flows written: 1
- Concepts written: 2
- Review ingested: [[specs/crm/filtri-sql-sicuri/REPORT]] (6 righe durevoli, già nel tech debt: solo corrispondenza)

## [2026-10-24] review | Filtri avanzati sicuri di Clienti e Pratiche
- Report: [[specs/crm/filtri-sql-sicuri/REPORT]]
- Scope: spec
- Verdict: SHIP
- Impact: critical
- Verifiers: 7 (0 blockers, 0 major; 8 minor)

## [2026-10-24] plan | Filtri avanzati sicuri di Clienti e Pratiche
- Spec: [[specs/crm/filtri-sql-sicuri/SPEC]] (aggiornata alla baseline post-PR6, OQ2 e OQ3 chiuse, AC12 nuovo), piano: [[specs/crm/filtri-sql-sicuri/PLAN]]
- 9 task in una PR, dopo il gate G0 (SPEC approvata da Omar): caratterizzazione e passaggio a Effect di `getAllPratiche`, modulo di dominio con le mappe chiuse, traduttore con parametri legati, test di sfruttamento rossi prima, mutanti M1–M5, prova su Postgres reale, A/B nel browser
- Decisioni di Omar: tutta la migrazione va in prod insieme, con PR6; `getAllPratiche` su Effect in questa PR; SPEC approvata con `=` esatto sui decimali (D16); deployment vecchi di Vercel sotto Standard Protection in G3
- Gate di qualità: DO NOT SHIP al primo giro (1 blocker, 7 major), corretti nel piano senza un secondo giro, per scelta di Omar
- OQ1 chiusa: nessuna traccia di uso della falla in `pg_stat_statements` di prod (dal 2024-06-13) né in Sentry

## [2026-10-24] plan | Import di clienti e pratiche, riscritto
- Plan: [[specs/crm/import-pratiche/PLAN]]
- 22 task in 7 PR (A caratterizzazione, B dominio, C schema, D coda Cloud Tasks, E servizio, F UI, G rimozione) più due prove su staging
- Scelta di Leonardo: l'import confermato gira in una coda Cloud Tasks
- Gate: primo giro DO NOT SHIP (2 blocker), secondo DO NOT SHIP (3 major, nessun blocker); tutti corretti senza terzo giro

## [2026-10-23] spec | Import di clienti e pratiche, riscritto
- Created spec: [[specs/crm/import-pratiche/SPEC]]
- Domain: crm
- Status: Draft
- Gate di qualità (charter di `adversarial-verifier` in un agente a contesto pulito, 2 giri): primo giro DO NOT SHIP (2 blocker, 4 major), secondo giro DO NOT SHIP (1 blocker e 1 major rimasti, 1 major nuovo); tutti corretti senza terzo giro (budget di 2 tentativi): date seriali di Excel aggiunte a OQ2, attesa delle scritture concorrenti, uguaglianza di AC32 limitata alla conversione di una riga
- 7 domande aperte per Leonardo, con i default

## [2026-10-23] ingest | Export chiamate per operatore, solo admin
- Source: [[specs/crm/export-chiamate/SPEC]]
- Flows written: 2
- Concepts written: 3
- Review ingested: [[specs/crm/export-chiamate/REPORT]]

## [2026-10-23] review | Export chiamate T6–T8 (PR #66 + #67)
- Report: [[specs/crm/export-chiamate/REPORT]] (seconda sezione)
- 3 pass (permessi su Opus, UI su Sonnet, rimozione su Haiku): SHIP dopo la correzione di 1 MAJOR e 2 MINOR
- Follow-up sui permessi dello storage in [[tech-debt/crm/export-chiamate]]

## [2026-10-23] review | Export chiamate T1–T5 (PR #65)
- Rubric: [[specs/crm/export-chiamate/RUBRIC]]; report: [[specs/crm/export-chiamate/REPORT]]
- 3 pass, tutti SHIP; corretti due rilievi (test AC21, ordine tra omonimi), due in [[tech-debt/crm/export-chiamate]]
- PR di permessi: la rivede Leonardo

## [2026-10-23] plan | Export chiamate per operatore, solo admin
- Plan: [[specs/crm/export-chiamate/PLAN]]
- 12 task in 4 PR (A: #61; B: dominio, servizio, procedura; C+D: UI e rimozione del vecchio export)
- Gate: SHIP al secondo giro

## [2026-10-23] spec | Export chiamate per operatore, solo admin
- Created spec: [[specs/crm/export-chiamate/SPEC]]
- Domain: crm
- Status: Draft

## [2026-10-23] ingest | Sicurezza del deploy di staging
- Source: [[specs/crm/sicurezza-deploy-staging/SPEC]]
- Flows written: 2 (deploy-di-staging, pulizia-dei-backup-di-staging)
- Concepts written: 2 (migrazioni-nuove-del-deploy, backup-di-deploy)
- Review ingested: none

## [2026-10-23] implement | sicurezza-deploy-staging
- PR A (#69) unita. PR B (#70) in merge. PR C e D nei branch `…-deploy-approval` e `…-backup-cleanup`
- Deviazioni dal piano: la label `deployed-sha` si legge dalla revisione che serve il traffico; il ruolo del backup è in `setup-deploy-backup.sh`, con `backupRuns.list`; niente environment `staging-backups`, la pulizia si lega al `job_workflow_ref` del suo workflow (D11)

## [2026-10-23] plan | sicurezza-deploy-staging
- Spec: [[specs/crm/sicurezza-deploy-staging/SPEC]], piano: [[specs/crm/sicurezza-deploy-staging/PLAN]]
- 4 PR: A controlli sulle migrazioni, B avvisi Slack, C approvazione e backup, D pulizia settimanale dei backup
- Decisioni: migrazioni nuove calcolate dal repo (label `deployed-sha` sul servizio), environment `staging-db` per l'approvazione, ruoli custom per backup e pulizia, scadenza dell'approvazione di GitHub (30 giorni) da confermare
- Gate di qualità (charter di `adversarial-verifier` inline): 2 major e 1 minor corretti, SHIP

## [2026-10-23] spec | Sicurezza del deploy di staging
- Created spec: [[specs/crm/sicurezza-deploy-staging/SPEC]]
- Domain: crm
- Status: Draft
- Gate di qualità (`adversarial-verifier`, eseguito inline perché l'agente non è disponibile in questa sessione): nessun blocker; corretti la run annullata nei messaggi Slack, chi avvia la run a mano e il comportamento della coda dei deploy durante l'attesa dell'approvazione

## [2026-10-23] ingest | Gestione operatori: user e operator su Effect, disattivazione da admin
- Source: [[specs/crm/gestione-operatori/SPEC]]
- Flows written: 4
- Concepts written: 3
- Review ingested: [[specs/crm/gestione-operatori/REPORT]] (finding durevoli già nel debito o corretti; contabilità in [[tech-debt/crm/gestione-operatori]])
- Primo ingest del dominio: [[domains/crm/crm]] e [[domains/crm/crm-contract]]. Spec `implemented` sui branch, tranne la P2; audit di accettazione e checklist per gli umani in [[specs/crm/gestione-operatori/IMPLEMENTATION-NOTES]]

## [2026-10-23] implement | Gestione operatori — PR 5, correzioni del quarto giro
- [[specs/crm/gestione-operatori/REPORT]] (round PR 5, quarto giro → Correzioni dopo il quarto giro): cb51313 su `-pr5`, MAJOR e MINOR del quarto giro corretti; layout verificato dal vivo, nessun quinto giro per decisione di Omar ("e poi basta")

## [2026-10-23] review | Gestione operatori — PR 5, quarto giro
- Report: [[specs/crm/gestione-operatori/REPORT]] (round PR 5, quarto giro)
- Scope: spec
- Verdict: DO NOT SHIP. Il focus iniziale di `ExportDialog` è corretto; il padding simmetrico dell'header, con il testo a 1,25 e un nome lungo a 280 px, allarga la griglia della Dialog e i controlli escono dal riquadro
- Impact: critical
- Verifiers: 3 (0 blocker, 1 major, 5 minor, 3 nit; 2 SHIP e 1 DO NOT SHIP)

## [2026-10-23] review | Gestione operatori — PR 5, terzo giro
- Report: [[specs/crm/gestione-operatori/REPORT]] (round PR 5, terzo giro)
- Scope: spec
- Verdict: DO NOT SHIP. I 2 MAJOR del secondo giro sono chiusi; il focus iniziale nuovo della Dialog condivisa non riconosce la lista dei tab che passa il focus al tab attivo, e in `ExportDialog` salta la scelta del tipo di export
- Impact: critical
- Verifiers: 4 (0 blocker, 1 major, 9 minor, 4 nit; 3 SHIP e 1 DO NOT SHIP)

## [2026-10-23] review | Gestione operatori — PR 5, secondo giro
- Report: [[specs/crm/gestione-operatori/REPORT]] (round PR 5, secondo giro)
- Scope: spec
- Verdict: DO NOT SHIP. I 5 MAJOR del primo giro sono chiusi; la passata sui primitivi condivisi trova i bottoni del footer attaccati in `AlertCloseConfirmDialog` e `CustomerHandoverDialog` da 640 px in su, e la X del toast di successo a 2,10:1 sul verde nuovo
- Impact: critical
- Verifiers: 5 (0 blocker, 2 major, 9 minor, 4 nit; 3 SHIP e 2 DO NOT SHIP)

## [2026-10-22] review | Gestione operatori — PR 5, disattivazione UI, primo giro
- Report: [[specs/crm/gestione-operatori/REPORT]] (round PR 5, primo giro)
- Scope: spec
- Verdict: DO NOT SHIP. Il dialog si blocca se la chiamata al server action viene rifiutata; una modifica di ruolo in sospeso sopravvive alla disattivazione del suo operatore; tre contrasti sotto 4,5:1 (messaggio d'errore, toast di successo, bottone `destructive`)
- Impact: critical
- Verifiers: 4 (0 blocker, 5 major, 9 minor, 2 nit; 2 SHIP e 2 DO NOT SHIP)

## [2026-10-22] review | Gestione operatori — PR 4, disattivazione backend, secondo giro
- Report: [[specs/crm/gestione-operatori/REPORT]] (round PR 4, primo e secondo giro)
- Scope: spec
- Verdict: DO NOT SHIP al primo giro (5 MAJOR: log e spostamenti da statement diversi, "Assegna a te" fuori dalla regola dei lock, failpoint troppo presto, ordine dei lock senza test, deviazione di AC9), SHIP al secondo dopo le correzioni di a0b45b4. Gate completi verdi (2643 test con i `*.pg.test.ts`)
- Impact: critical; revisione di Leonardo, prova su staging e OQ2 prima della prod restano umane
- Verifiers: 7 al primo giro, 2 al secondo (v4, v7: 0 blocker, 0 major, 3 minor, 2 nit; 22 mutanti presi)

## [YYYY-MM-DD] ingest | <spec title>
- Source: [[specs/<domain>/<spec>/SPEC]]
- Flows written: <count>
- Concepts written: <count>
-->


## [2026-10-27] review | Effect 4, PR 2 (vitest 5)
- Report: [[specs/crm/effect-4/REPORT]]
- Scope: spec
- Verdict: DO NOT SHIP
- Impact: critical
- Verifiers: 4 (1 blocker, 4 major; il blocker e due major sullo script di AC5, corretti in `ff0c648`)

## [2026-10-27] review | Effect 4, PR 1 (Effect 4)
- Report: [[specs/crm/effect-4/REPORT]]
- Scope: spec
- Verdict: DO NOT SHIP
- Impact: critical
- Verifiers: 8 (1 blocker, 2 major, tutti sullo script di AC5; 7 passate su 8 SHIP)

## [2026-10-27] review | Effect 4, PR 3 (@effect/vitest)
- Report: [[specs/crm/effect-4/REPORT]]
- Scope: spec
- Verdict: DO NOT SHIP
- Impact: critical
- Verifiers: 11 (0 blocker, 5 major: un test con fibre staccate sotto `it.effect`, AC5 allargato senza la firma di Omar, `AGENTS.md`, il §8, le tabelle `each` per nome nello script; 9 passate su 11 SHIP)

## [2026-10-28] review | Effect 4, PR 4 (lo stile di Effect 4)
- Report: [[specs/crm/effect-4/REPORT]]
- Scope: spec
- Verdict: DO NOT SHIP
- Impact: critical
- Verifiers: 10 (0 blocker, 1 major: gli span di `Effect.fn` consumano l'orologio a passi di `apply.db.test.ts` e svuotano un test di D8; 9 passate su 10 SHIP)

## [2026-10-28] spec | Login di better-auth da due frontend sullo stesso backend
- Created spec: [[specs/crm/auth-due-frontend/SPEC]]
- Domain: crm
- Status: Approved
- Quality gate: adversarial-verifier, DO NOT SHIP alla prima stesura (0 blocker, 6 major: schema da `x-forwarded-proto`, glob nell'elenco, AC2 contro `emptyStringAsUndefined`, prefisso `__Secure-` con il `baseURL` dinamico, OQ1, `api:smoke` senza elenco); tutti recepiti nella stesura corrente
- Approvata da Leonardo il 2026-10-28

## [2026-10-28] merge | Effect 4, PR 4 (lo stile di Effect 4)
- PR: [#121](https://github.com/omardeangelis/mito-micro-services/pull/121) in `dev`, CI verde (Lint, Test, Build, Web)
- Spec: [[specs/crm/effect-4/SPEC]]; il punto 1.1 di [[chore/roadmap-nuovo-stack]] è chiuso
- Il codice della fase 2 di HttpApi arrivato da `dev` è passato allo stile della PR 4 nello stesso merge
- Resta AC15 su staging

## [2026-10-30] spec | Pagina Analisi in `apps/web`
- Created spec: [[specs/crm/pagina-analisi/SPEC]]
- Flow: [[specs/crm/pagina-analisi/FLOW]]
- Domain: crm
- Status: Draft
- Fonte: prototipo «Esplora · tabella» (`apps/web/src/prototypes/analisi/`, `/_dev/prototypes/analisi`), review `ux-advisor` e `ui-reviewer` del 2026-10-30
- Quality gate: adversarial-verifier, SHIP al giro 4. Prima, tre volte DO NOT SHIP:
  - giro 1: voce «Analisi» già usata dalla home; pulizia del registro creduta attiva;
  - giro 2: confronto per settimana che entrava nella finestra stessa;
  - giro 3: confronto per mese a fine mese.
  Tutti recepiti.
- 2026-10-30, domande aperte chiuse da Omar: conservazione 25 mesi con pulizia in R10, grafici delle chiamate dell'operatore nel tempo, voce «Home», solo `ADMIN` e `OPERATORE`, nomi lunghi con i puntini, portatili e testo al 125% sostenuti. Quality gate: SHIP al giro 5, con le tre correzioni minori recepite.

## [2026-10-31] chore | Profilo dello stack per il movimento
- Created: [[chore/motion-stack]], dall'adattamento allo stack di `design-engineering`
- Stack: React 19.3.1 sul web (SPA con Vite e React Router 8.5), ambito `apps/web`; l'app Next.js alla radice resta fuori
- Nessuna libreria di movimento installata: Radix e `tw-animate-css` per entrata e uscita, `motion-reduce:` per componente
- Da confermare: la variante `starting:` di Tailwind 4.3 e `viewTransition` di React Router 8.5; due decisioni aperte sulle dipendenze (Motion, Sonner e Vaul)

## [2026-10-31] spec | Toast di `apps/web` con Sonner
- Created: [[specs/crm/toast-sonner/SPEC]] (Draft, 37 criteri), da Sonner al posto del Toast di Radix; Vaul e Next.js fuori
- Decisioni di Omar: resa di Sonner con i colori dei token, F8, tutti i toast educati, Esc, pausa e focus di Sonner senza gestori nostri sopra; unica eccezione AC34/AC35 (toast utilizzabili con una Sheet o una Dialog aperta). shadcn ha deprecato il suo Toast su Radix e indica Sonner
- Quality gate: quattro giri di `adversarial-verifier`, l'ultimo DO NOT SHIP con tutti i rilievi corretti

## [2026-10-31] plan | Toast di `apps/web` con Sonner
- Created: [[specs/crm/toast-sonner/PLAN]]: 11 task in 4 ondate (contenitore e stile, sei migrazioni per area in parallelo, via Radix con divieto ESLint, poi browser, lettori di schermo di Omar e brain); decisioni tecniche D1–D13 da rivedere con Omar
- Movimento: quello di Sonner senza modifiche; la regola di Sonner basta per il movimento ridotto (verificato sul `dist` di 2.0.8)
- Verifica del piano: DO NOT SHIP con 1 blocker (doppio contenitore e regione senza nome in `ImportStatus.test.tsx`), 4 major e 6 minor, tutti corretti

## [2026-10-31] implement | Toast di `apps/web` con Sonner
- Implemented: [[specs/crm/toast-sonner/SPEC]]: i toast di `apps/web` sono di Sonner 2.0.8, senza più il Toast di Radix; provati nel browser (T10) AC4–AC12, AC15–AC17, AC19, AC20, AC22–AC24, AC31, AC33–AC35
- Brain aggiornato: [[specs/crm/design-system-web/SPEC]] (note sui criteri superati, AC24 con sei file), [[specs/crm/pagina-analisi/SPEC]] AC8, [[chore/motion]] (annuncio dei toast, movimento di Sonner), [[chore/motion-stack]] rigenerato, [[chore/migrazione-frontend-react]] e le voci sui toast del tech-debt chiuse

## [2026-10-31] review | Toast di `apps/web` con Sonner
- Review: [[specs/crm/toast-sonner/REPORT]] ([[specs/crm/toast-sonner/RUBRIC]]): DO NOT SHIP, critical, 8 passaggi. Blocker: l'apertura della pila con F8 anima senza una decisione in [[chore/motion]]. Major: le durate di 8 s senza test; `@radix-ui/react-toast` fuori dal divieto ESLint
- Secondo giro: corretti il blocker e i due major, più il buco del gate dei colori sulle variabili di Sonner; v1, v7 e v8 rilanciati, ship. Resta per Omar la copertura delle durate chiamata per chiamata

## [2026-11-05] review | Home dell'operatore
- Review: [[specs/crm/home-operatore/REPORT]] ([[specs/crm/home-operatore/RUBRIC]]): critical, 5 passaggi, DO NOT SHIP con sei MAJOR. Secondo giro su un MAJOR. Corretti tutti, l'ultimo senza terzo giro. Restano i controlli VoiceOver di Omar

## [2026-12-09] spec | Pagina di errore «Ops»
- Created spec: [[specs/crm/pagina-errore/SPEC]]
- Flow: [[specs/crm/pagina-errore/FLOW]]
- States: [[specs/crm/pagina-errore/STATES]]
- Domain: crm
- Status: Draft
- Gate: `adversarial-verifier` DO NOT SHIP senza blocker (6 major, 11 minor, 1 nit): corretti tutti nella spec, nella mappa e nella matrice

## [2026-12-09] plan | Pagina di errore «Ops»
- Created plan: [[specs/crm/pagina-errore/PLAN]] (11 task, 8 ondate)
- Spec aggiornata: AC4 (azzeramento del conteggio di S4, scelta dell'utente) e Decision Log (entrata della riga)
- Gate: `adversarial-verifier` DO NOT SHIP senza blocker (3 major, 9 minor, 5 nit): corretti tutti nel piano

## [2026-12-09] implement | Pagina di errore «Ops»
- Spec: [[specs/crm/pagina-errore/SPEC]] (implemented)
- Plan: [[specs/crm/pagina-errore/PLAN]] (T1–T10 fatti, T11 manuale a Leonardo)
- Notes: [[specs/crm/pagina-errore/IMPLEMENTATION-NOTES]]

## [2026-12-09] review | Pagina di errore «Ops»
- Report: [[specs/crm/pagina-errore/REPORT]]
- Scope: spec
- Verdict: SHIP (dopo le correzioni)
- Impact: critical
- Verifiers: 7 + 1 ricontrollo (0 blockers, 5 major corretti)
