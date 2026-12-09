---
domain: crm
type: plan
links:
  - "[[specs/crm/scheda-cliente-tre-colonne/SPEC]]"
  - "[[specs/crm/scheda-cliente-tre-colonne/FLOW]]"
  - "[[specs/crm/scheda-cliente-tre-colonne/STATES]]"
  - "[[specs/crm/sezione-contatti/SPEC]]"
  - "[[specs/crm/toast-sonner/SPEC]]"
  - "[[specs/crm/design-system-web/SPEC]]"
  - "[[chore/roadmap-nuovo-stack]]"
  - "[[chore/migrazione-frontend-react]]"
created: 2026-12-09
updated: 2026-12-09
---

# Plan: Scheda cliente a tre colonne

**Spec:** [[specs/crm/scheda-cliente-tre-colonne/SPEC]], 2026-12-09, draft. Criteri AC1–AC35, con `FLOW.md` e `STATES.md` (33 stati). Tutte le domande aperte sono chiuse.
**Status:** Complete (2026-12-09): T1–T12 fatte, revisione SHIP al giro 5, 35 criteri su 35 rispettati (AC29 emendato).
**Generato:** 2026-12-09 con `create-plan`.
- **Grill:** due domande a Leonardo. Gli stati si aprono su una rotta di sviluppo che mostra la pagina vera (D1). Spec e piano li approva lui (D2). Le altre scelte si chiudono leggendo il codice (§4).
- **Motion:** `design-engineer` non gira. La spec non chiede animazioni; la conferma di uscita usa il `Dialog` del design system con le sue.
- **Schema:** nessuna migrazione, quindi nessun advisor dati.

**Baseline:** `claude/spec-scheda-cliente`, uguale a `origin/dev` (9d12d5b9), con il lavoro della spec e del prototipo non ancora committato.
**Chi:** Claude con `implement-spec`, supervisionato (`execution.delegation: supervised`). Il piano finisce in una PR verso `dev`. Omar la rivede, con l'eccezione a R6 spiegata nella descrizione.
**Backlog:** nessun tracker collegato. I campi `backlog_*` dei task sono `n/a`, come nei piani precedenti.

---

## 1. Situazione iniziale

- **Come si apre la scheda oggi.**
  - `/dashboard/customers/:id` è una rotta sorella della lista, non annidata: `router.tsx:76-97`, `Component` lazy di `routes/dashboard/customers/CustomerPage.tsx`. La lista quindi si smonta, e la Sheet (`detail/_components/CustomerSheet.tsx`) si apre sopra un'area vuota.
  - Esc, lo sfondo e la X chiamano `useHistoryBack` (`lib/hooks/useHistoryBack.ts:18-20`): torna indietro con `navigate(-1)` se `history.state.idx > 0`, altrimenti va alla lista.
- **Le quattro sezioni** sono componenti già portati: `CustomerFormSection`/`CustomerForm` (578 righe), `CustomerContactSummary`, `CustomerCreateContact`, `CustomersPraticaSection` con `CustomerPraticaTable`, e `CustomerChatSection`/`CustomerChat` in `components/custom/notes/`.
- **Caricamento ed errori.**
  - Mentre carica, la pagina mostra uno `Skeleton` alto 80 fuori dalla Sheet (`CustomerPage.tsx:68`).
  - Per un cliente che non esiste lancia un errore (`:48`), che arriva a `RouteError.tsx`: «C'è stato un errore Temporaneo» con «Riprova».
- **Il prototipo approvato** è in `apps/web/src/routes/dev/scheda-cliente/`, alla rotta `/_dev/scheda-cliente?state=<id>`.
  - `VarianteA.tsx` ridisegna la pagina sopra i componenti veri, con override CSS.
  - `states.ts` descrive gli stati.
  - `test/fakeBackend.ts` (`fakeRuntime`, non committato) fa girare il backend in memoria nel browser. È stato estratto da `test/api.tsx`.
- **Test.** Solo vitest con jsdom, nessun test e2e.
  - `customers/_test/CustomerPage.test.tsx` (498 righe) e `_test/page.tsx` (`renderCustomers`, router di dati).
  - `components/custom/notes/_test/CustomerChat.test.tsx` (2043 righe).
  - `routes/_test/router.test.tsx:248` si aspetta il testo «Scheda Cliente».
  - `fakeCustomers` (`test/customers.ts:191`) ha già gli interruttori per gli esiti: `updateFails`, `assignError`, `handoverError`, `createContactError`, `failingOperator`, `holdNotes`, i gate.
- **Nel working tree:**
  - `router.tsx` ha anche la rotta `/_dev/pagina-errore` di un'altra sessione;
  - `test/api.tsx` e `test/customers.ts` hanno l'estrazione in `fakeBackend.ts`.

## 2. Problema

Bisogna portare in `apps/web` la scheda della spec: una pagina intera in tre colonne con le sezioni di oggi. In più ci sono le modifiche approvate delle revisioni:
- l'operatore in cima;
- le pratiche in elenco quando lo spazio è stretto;
- la conferma all'uscita;
- «Cliente non trovato»;
- l'alert scaduto;
- le correzioni di tastiera, lettore di schermo e misure.

Il dettaglio del contatto, che usa gli stessi componenti delle note, non deve cambiare. Ogni stato della matrice si deve poter aprire sulla pagina vera.

## 3. Forma della soluzione

- **Pagina.**
  - `CustomerPage` diventa una pagina intera dentro `DashboardShell`: intestazione su una riga, poi una griglia a tre colonne da 1280 px, una sotto l'altra sotto i 1280.
  - La Sheet si cancella.
  - Le sezioni restano i componenti di oggi, con le modifiche fatte nei componenti stessi. Gli override CSS del prototipo non entrano nel codice.
- **Rotta di sviluppo** (D1). `/_dev/scheda-cliente/:id?state=<id>` mostra la `Component` vera di `CustomerPage` sul backend in memoria. Esiste solo in sviluppo. Il prototipo resta, finché la pagina vera non lo sostituisce, su `/_dev/scheda-cliente-prototipo`. Si committa in T1 (`SchedaClientePrototype.tsx`, `VarianteA.tsx`), perché il `router.tsx` committato lo importa, e si cancella in T12. `STATES.html`, `states/*.png` e lo `STATES.md` del prototipo non si committano mai.
- **Uscita.**
  - Un hook della pagina fa da guardia all'uscita, con `useBlocker` di React Router 8.5 e `beforeunload`.
  - Ha due sorgenti di «modifiche che andrebbero perse»: il form di Anagrafica e il campo della nota.
  - Blocca solo quando cambia il percorso: «Carica altri messaggi» cambia solo la query `limit`, e non deve bloccare.
- **Annunci.** La pagina ha una zona `role=status` sua, come `ContactSheet.tsx:222-235`, esposta con un contesto (`useCustomerAnnounce`). Anagrafica e Stato del cliente ci scrivono l'operatore nuovo e «Contatto creato». Le note annunciano le note caricate con la loro zona di oggi (`CustomerNotes`, `CustomerChat.tsx:106-141`), che c'è anche nel dettaglio del contatto.

## 4. Decision ledger

### Di Leonardo (2026-12-09)

- **D1. La rotta di sviluppo per gli stati.** Gli stati della matrice si aprono su `/_dev/scheda-cliente/:id?state=<id>`, che mostra la pagina vera sul backend in memoria, solo in sviluppo. È il «Reach it» di `STATES.md`.
- **D2. Chi approva.** Spec e piano li approva Leonardo. Omar li rivede con la PR verso `dev`.

### Tecniche (questo piano)

- **D3. Il badge con il testo solo nella scheda.** `BlackListBadge` riceve una prop `withText`, e solo l'intestazione della scheda la usa. Restano solo con l'icona la lista Contatti, il dettaglio del contatto e la pratica: la spec li esclude (Non-Goals, R6).
- **D4. Le note cambiano solo nella scheda.**
  - `CustomerChatSection` e `CustomerChat` ricevono una prop `layout="column"` per la scheda: senza fisarmonica, titolo h2, elenco «Elenco note» che riempie la colonna, campo alto 56 px.
  - Tutte le correzioni delle note stanno dietro la prop: i livelli dei titoli (h2 «Note», h3 per «Inizia una nuova chat» e per gli autori), l'anello del focus intero, il testo lungo che va a capo, il focus e l'annuncio dopo «Carica altri messaggi».
  - Il dettaglio del contatto non passa la prop e resta com'è (Non-Goals, R6), con gli h4 e gli h6 di oggi. I test di `CustomerChat.test.tsx` restano verdi con le stesse asserzioni, compresi gli `h6` di `:219-252`.
- **D5. La data in italiano e il campo stretto solo nella scheda.** `DatePickerFormItem` riceve `locale` e `className` per il pulsante. `CustomerForm` passa `it` e `min-w-0 w-full`. I moduli del cliente nuovo e della pratica nuova restano come sono (R6); il loro inglese va nel debito.
- **D6. Il nome del pulsante di copia.** `InputWithCopy` ha un solo utente, `CustomerForm.tsx:311`. Riceve `copyLabel`, obbligatorio, e la scheda passa «Copia codice fiscale». L'asserzione di `InputWithCopy.test.tsx:20` («Toggle password visibility») si riscrive con il nome nuovo.
- **D7. L'operatore in cima, nel markup.** In `CustomerForm` il blocco dell'operatore va sopra «Nome» a ogni larghezza. Il contenitore delle azioni si mostra solo quando ce n'è almeno una.
- **D8. I nomi dei campi.** Ogni `Input` di `CustomerForm` va dentro `FormControl`, così `FormLabel htmlFor` punta al campo. Il campo nascosto `id`, oggi etichettato «Nome», perde l'etichetta. `fieldOf` di `CustomerPage.test.tsx:70-81` passa a `getByLabelText`.
- **D9. Il link «Clienti».** La riga della lista apre la scheda con `state: { list: <url della lista> }`. «Clienti» usa quell'URL, se c'è, altrimenti `/dashboard/customers` (AC4). «Chiudi» ed Esc restano `useHistoryBack` (AC5).
- **D10. «Cliente non trovato».** Quando `getCustomerById` risponde `null`, `CustomerPage` mostra una vista sua dentro la pagina, senza lanciare un errore. Una lettura fallita lancia ancora un errore e arriva a `RouteError` (AC31).
- **D11. L'alert scaduto.** La scadenza si confronta con l'ora di apertura della scheda. Il riquadro non si aggiorna da solo mentre la pagina è aperta (AC17).
- **D12. L'elenco delle pratiche.** È un componente nuovo, `CustomerPracticeList`, accanto a `CustomerPraticaTable`. Cambia con un container query sullo spazio interno della colonna (`@container`, 680 px). Nella tabella la cella ID diventa un `Link` «Pratica <id>», e la riga resta cliccabile.
- **D13. Il focus di «Crea contatto».** `CustomerCreateContact` cerca «Gestisci contatto» dentro la pagina (`[data-customer-page]`), non più dentro `[role=dialog]` (`:103`).
- **D14. La barra laterale.** `DashboardLayout` mette i `<li>` dentro gli `<ul>` e i link dentro i `<li>`. Il pulsante che apre e chiude la barra prende un nome: «Chiudi barra laterale» o «Apri barra laterale». Sono le due correzioni approvate, valgono per tutte le pagine (domanda 11 della spec), e non ce ne sono altre.

### Assunzioni

- Il backend finto può rispondere 401 (`fakeBackend.ts`, `error: Unauthorized`). Lo stato `sessione-scaduta` è «pagina aperta, poi 401 su "Salva"»: si vede l'avviso di oggi «Sessione scaduta: accedi di nuovo» (`api/errors.ts:28-29`). Un 401 già all'apertura finisce in `RouteError`, come una lettura fallita (`queryClient.ts:71-75`).
- `offline` si apre come `errore-lettura`: un errore di rete invece di un 500.

### Ancora aperte

Nessuna.

## 5. Assunzioni e vincoli

- **Dove si cambia.** Solo `apps/web`: nessun endpoint, nessun file di `packages/`, nessuna migrazione.
- **Gate.** Sono quelli del job Web: `pnpm web:lint`, `pnpm web:test`, `pnpm web:build`.
- **R6.** Cambia solo quello che la spec elenca (Context 1–11). Ogni componente condiviso cambia solo dietro una prop, salvo D14. `DashboardShell.tsx`, la cornice di ogni pagina, non cambia: l'altezza della scheda è del suo contenitore.
- **Nel working tree.** La rotta `/_dev/pagina-errore` in `router.tsx` e la cartella `routes/dev/pagina-errore/` sono di un'altra sessione, e anche loro fanno fallire il gate dei colori (`oklch` scritti a mano). G0 chiede a Leonardo se spostarle fuori dal branch o committarle dopo averle fatte passare dal gate: qui non c'è `git add -p`.
- **Il prototipo.** `VarianteA.tsx` e `SchedaClientePrototype.tsx` si committano in T1 e si cancellano in T12. `STATES.html`, `states/*.png` e lo `STATES.md` del prototipo non si committano mai, e T1 li cancella. Il gate dei colori (`src/_test/colors.test.ts`) legge tutto quello che c'è in `apps/web/src`, anche i file non committati, e fallisce sui loro 28 percorsi. Il loro contenuto è già nella spec (Decision Log, `STATES.md`) e si può rigenerare.
- **Le cartelle `.claude/agent-memory/` dentro la cartella della spec** sono memorie degli agenti e restano fuori dalla PR.

## 6. Findings dal codice

- **React Router 8.5** con un router di dati (`createBrowserRouter` dentro Sentry, `lib/sentry.ts:52-53`): `useBlocker` c'è. Nell'app non ci sono ancora blocchi della navigazione.
- **«Salva».** `CustomerForm` non usa `isDirty`: confronta `form.watch()` con `initialValuesRef` (`:77-109`). Lo stesso confronto dice se ci sono modifiche non salvate.
- **Il testo mai inviato della nota** vive solo nello stato del `Textarea`. Il testo di un invio fallito è in sessionStorage (`unsentNote.ts`, chiave `mito:nota-non-inviata:<id>`).
- **«Carica altri messaggi»** cambia la query `limit` con `replace` (`CustomerChat.tsx:191-199`).
- **Gli input senza nome.** Gli `Input` fuori da `FormControl` non hanno nome: `components/ui/form.tsx:105-111` dà l'`id` solo ai figli di `FormControl`.
- **La data.** `DatePickerFormItem` usa `format(value, "PPP")` senza locale (`components/custom/date-picker/index.tsx:73-132`). Il pulsante ha `min-w-[240px]` (`:100`).
- **L'intestazione della Sheet** ha già il modello da seguire in `ContactSheet.tsx:192-238`: «Chiudi», focus sul titolo, zone di stato.
- **`InputWithCopy`** ha un solo utente, `CustomerForm.tsx:311`; il suo test si aspetta «Toggle password visibility» (`InputWithCopy.test.tsx:20`).
- **Il frame di prova.** `renderCustomers` monta come `errorElement` un `<p>errore della rotta</p>` (`_test/page.tsx:42`), non `RouteError`. La fixture del cliente è Mario Rossi (`customerOf()`), quindi il titolo nei test è «Rossi Mario».
- **Gli spazi fra le sezioni** vengono dal `mt-8` di ogni sezione: `CustomerForm.tsx:249`, `CustomersPraticaSection.tsx:27,37`, `CustomerCreateContact.tsx:127`, `CustomerContactSummary.tsx:54`.
- **Il badge della blacklist** (`BlackListBadge.tsx`) è solo un'icona, senza nome. Lo usano anche `ContactDetailHeader`, `ContactColumns` e la pratica.
- **La barra laterale.** In `DashboardLayout.tsx:88-173` gli `<a>` stanno dentro `<ul>` senza `<li>`. Il pulsante che chiude la barra non ha nome (`:190-205`).

## 7. Ricerca esterna

- **`useBlocker` di React Router.**
  - Con `shouldBlock({ currentLocation, nextLocation })` blocca solo quando cambia `pathname`.
  - Lo stato `blocked` apre il dialogo, poi `proceed()` o `reset()`.
  - Non blocca la ricarica né la chiusura della scheda del browser: per quelle serve `beforeunload`.

## 8. Grafo delle dipendenze

```
G0 ─ T1 ─ T2 ─ T3 ─┬─ T4 ──────┐
                   ├─ T5 ─ T6 ─┤
                   ├─ T7 ──────┤
                   ├─ T8 ──────┼─ T10 ─ T12
                   └─ T9 ──────┘
G0 ─ T11 ──────────────────────────────┘
```

| Onda | Task |
|---|---|
| 1 | G0 |
| 2 | T1, T11 |
| 3 | T2 |
| 4 | T3 |
| 5 | T4, T5, T7, T8, T9 |
| 6 | T6 |
| 7 | T10 |
| 8 | T12 |

- **Chi scrive gli stessi file.**
  - Nell'onda 5 solo T4 scrive `CustomerPage.tsx` e `_test/CustomerPage.test.tsx`.
  - T5 e T6 scrivono `CustomerForm.tsx` e `_test/CustomerPage.anagrafica.test.tsx`, per questo vanno in sequenza.
  - T7 scrive `_test/CustomerPage.stato.test.tsx`, T8 i suoi test in `detail/_components/_test/`, T9 `CustomerChat.test.tsx`.
- **I test degli stati.** T1 crea l'aiuto comune `routes/dev/scheda-cliente/_test/openState.tsx` e `states.test.tsx`. Poi ogni task ha il suo file: `states.pagina.test.tsx` (T4), `states.stato.test.tsx` (T7), `states.uscita.test.tsx` (T10).
- **Gli aiuti dei test della pagina** (`open`, `backendWith`, `withContact`, `fieldOf`, `focusStaysOn`, oggi in `CustomerPage.test.tsx:28-88`) li sposta T3 in `customers/_test/customerPage.ts`, da solo nell'onda 4. T4, T5 e T7 li importano.
- **Chi crea i contenitori.**
  - T2 crea la pagina e la zona degli annunci.
  - T3 crea le colonne e passa già `layout="column"` alle note, con la prop dichiarata e ancora senza effetto in `CustomerChatSection`.
  - Così T5 e T7–T9 non toccano `CustomerPage.tsx`, e T4 è il solo a farlo nella sua onda.

## 9. Task

### G0: Piano approvato
- **depends_on**: []
- **location**: `brain/specs/crm/scheda-cliente-tre-colonne/{SPEC,PLAN}.md`
- **description**:
  - Leonardo approva spec e piano (D2).
  - `implement-spec` porta la spec a `status: approved`, unisce `origin/dev` nel branch se ha commit in più e controlla le migrazioni (qui nessuna).
  - Chiede a Leonardo cosa fare della rotta `/_dev/pagina-errore` dell'altra sessione e della sua cartella: spostarle fuori dal branch, o committarle dopo che passano il gate dei colori (§5).
- **validation**: frontmatter `approved`; merge senza conflitti.
- **status**: Done
- **log**: 2026-12-09: approvato da Leonardo; spec `approved`; `origin/dev` senza commit in più; prototipo della pagina d'errore spostato fuori dal repo (decisione di Leonardo).
- **files edited/created**: `SPEC.md` (frontmatter)
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: n/a
- **review_mode**: cli
- **complexity**: low

### T1: Rotta di sviluppo sulla pagina vera (D1; il «Reach it» di tutti gli stati)
- **depends_on**: [G0]
- **location**: `apps/web/src/test/fakeBackend.ts`, `test/api.tsx`, `test/customers.ts` (l'estrazione del prototipo), `apps/web/src/routes/dev/scheda-cliente/` (`states.ts`, una `Harness` nuova, `SchedaClientePrototype.tsx`, `VarianteA.tsx`, `_test/openState.tsx`, `_test/states.test.tsx`; si cancellano `STATES.html`, `STATES.md`, `states/`), `apps/web/src/router.tsx`
- **description**:
  - Si cancellano `STATES.html`, `states/*.png` e lo `STATES.md` del prototipo (§5).
  - Si committa l'estrazione di `fakeRuntime` in `test/fakeBackend.ts`. `renderWithApi` non cambia comportamento.
  - **La rotta di sviluppo.**
    - `/_dev/scheda-cliente/:id` (solo con `import.meta.env.DEV`) mostra la `Component` vera di `CustomerPage` dentro `ApiProvider`, sul backend in memoria.
    - La cornice è quella del prototipo: `DashboardLayout` e il contenitore della pagina, senza `RequireSession` né `ImportStatusProvider`, che porterebbero al login o chiamerebbero endpoint che il backend finto non ha.
    - Legge lo stato da `?state=<id>`.
    - Il prototipo passa a `/_dev/scheda-cliente-prototipo`, e i suoi file si committano (§5).
  - **Gli stati.** `states.ts` riprende tutti gli id di [STATES.md](STATES.md). Aggiunge gli stati che il prototipo non aveva:
    - `rifiuto-assegnazione` (`assignError`);
    - `nota-non-eliminata` e `chat-non-avviata` (le risposte trattenute di `holdNotes`);
    - `alert-scaduto` (la scadenza è ieri);
    - `nome-lungo`;
    - `senza-pratiche`;
    - `sessione-scaduta` (la pagina si apre, poi il backend risponde 401 a «Salva»: vedi le Assunzioni);
    - `offline` (errore di rete);
    - `uscita-con-modifiche` ed `esc-in-campo` (la pagina `completo`, più l'azione).
  - **Un test di vitest** (`routes/dev/scheda-cliente/_test/states.test.tsx`, con l'aiuto `_test/openState.tsx`) apre ogni stato con `renderWithApi`. Controlla solo i dati che il backend serve: un nome, il valore di un campo, la condizione dello stato. Mai la Sheet, il badge o il comportamento di Esc, che T2 cambia. T4, T7 e T10 aggiungono i loro file (§8).
- **validation**:
  - `pnpm web:test`, con `src/_test/colors.test.ts` verde; `pnpm web:lint`, `pnpm web:build`;
  - `dist` non contiene `scheda-cliente` né `fakeBackend`;
  - nel browser ogni `?state=` si apre sulla pagina di oggi, con la Sheet;
  - la console è pulita.
- **status**: Done
- **log**: 2026-12-09: worker sonnet, revisione passata al primo giro. RED → GREEN (`states.test.tsx`); `colors.test.ts` verde; lint, tsc, build ok, `dist` pulito; browser 1440: stati aperti sulla pagina di oggi, rifiuto con avviso. Deviazione: `rifiuto-assegnazione` è un cliente senza operatore (`canSelfAssign` non mostra «Assegna a te» per il cliente di un altro); `offline` riusa la lettura fallita.
- **files edited/created**: `routes/dev/scheda-cliente/{backend.ts,SchedaCliente.tsx,states.ts,SchedaClientePrototype.tsx,_test/openState.tsx,_test/states.test.tsx}` (cancellati `STATES.html`, `STATES.md`, `states/`), `router.tsx`, `test/customers.ts` (`updateError`), `test/fakeBackend.ts`, `test/api.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: Il test degli stati: con lo stato `rifiuto-assegnazione`, «Assegna a te» mostra l'avviso con il motivo.
- **review_mode**: mixed
- **complexity**: medium

### T2: La pagina intera, l'intestazione e la navigazione (AC1–AC7, AC22–AC25; D3, D9, D13)
- **depends_on**: [T1]
- **location**: `routes/dashboard/customers/CustomerPage.tsx`, nuovo `detail/_components/CustomerHeader.tsx`, `CustomerSheet.tsx` (si cancella), `customers/_components/BlackListBadge.tsx` (`withText`), `CustomersTable.tsx` e `lib/navigation.ts` (`push` con uno `state` facoltativo, per lo stato `list` di D9), `CustomerCreateContact.tsx:103` (D13), nuovo `detail/_components/announce.tsx` (`useCustomerAnnounce`), test in `customers/_test/CustomerPage.test.tsx`, `routes/_test/router.test.tsx:248`
- **description**:
  - **Pagina.** Pagina intera con `data-customer-page`, senza Sheet né sfondo scuro.
  - **Intestazione.**
    - Su una riga, da 1024 a 1920 px: «Clienti ›», poi il titolo h1 «Cognome Nome» o «Cliente senza nome», accorciato con i puntini.
    - Poi il badge con il testo, con `shrink-0`.
    - A destra «Chiudi» con la X.
  - **Navigazione.**
    - All'apertura il focus va sull'h1.
    - Esc e «Chiudi» usano `useHistoryBack`. Esc non esce se il focus è in un campo in cui si scrive, o se c'è un menu, un selettore o un dialogo aperto.
    - «Clienti» segue D9.
  - **Annunci.** Una zona `role=status` della pagina, con `useCustomerAnnounce`.
  - **Struttura provvisoria.** Le sezioni restano una sotto l'altra: le colonne arrivano con T3.
- **validation**:
  - `pnpm web:test`; casi in `CustomerPage.test.tsx`:
    - nessun `role=dialog` all'apertura (AC1);
    - il titolo «Rossi Mario» della fixture e «Cliente senza nome» (AC3); un nome salvato aggiorna il titolo;
    - il badge con il testo visibile, per `blacklisted` e per `review`, e niente per `whitelisted` (AC22–AC24);
    - il focus sull'h1 (AC7);
    - Esc nel campo «Telefono» resta; Esc fuori va alla lista, o indietro (AC5);
    - Esc con il dialogo del passaggio di consegne aperto chiude solo il dialogo;
    - «Clienti» con lo stato `list` apre la lista con i suoi filtri (AC4);
    - ADMIN e OPERATORE vedono le stesse sezioni (AC25).
  - `router.test.tsx:248` aggiornato: «Rossi Mario» al posto di «Scheda Cliente».
  - AC2: i link verso la scheda non cambiano. Restano verdi i test di oggi di `CustomersTable`, `ContactColumns`, `ContactRowActions`, `ContactsEmptyState`, `ContactDetailHeader`, `BlacklistTable`, della pratica e dei moduli nuovi (`replace` dopo il salvataggio).
  - Nel browser: `completo`, `blacklist`, `revisione`, `senza-nome` e `nome-lungo`, a 1024 e 1920 px. L'intestazione resta su una riga.
- **status**: Done
- **log**: 2026-12-09: worker sonnet, revisione passata al primo giro. RED → GREEN (2 casi dell'orchestratore + 11 del worker); `customers`, `contatti`, `routes/_test`, `routes/dev`: 567 test verdi; browser a 1024 e 1920 (`completo`, `blacklist`, `revisione`, `senza-nome`, `nome-lungo` e un titolo forzato più lungo): una riga, titolo con i puntini, badge e «Chiudi» interi, focus sull'h1.
- **files edited/created**: `CustomerPage.tsx`, nuovi `detail/_components/{CustomerHeader,announce}.tsx`, cancellato `CustomerSheet.tsx`, `BlackListBadge.tsx` (`withText`), `CustomersTable.tsx`, `lib/navigation.ts` (`state`), `CustomerCreateContact.tsx`, `_test/CustomerPage.test.tsx`, `routes/_test/router.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: Aprendo `/dashboard/customers/customer-1` non c'è nessun `dialog`, e l'h1 «Rossi Mario» ha il focus.
- **review_mode**: mixed
- **complexity**: medium

### T3: Le tre colonne e lo scorrimento (AC8, AC12–AC16, AC26, AC28 colonne; AC35 «Colonne» e «Carattere a 1,25×»)
- **depends_on**: [T2]
- **location**: `CustomerPage.tsx` (la griglia, e `layout="column"` alle note), `components/custom/notes/CustomerChatSection.tsx` (solo la prop dichiarata), `customers/_test/customerPage.ts` (gli aiuti dei test spostati da `CustomerPage.test.tsx:28-88`), il `mt-8` delle sezioni (`CustomerForm.tsx:249`, `CustomersPraticaSection.tsx:27,37`, `CustomerCreateContact.tsx:127`, `CustomerContactSummary.tsx:54`), test in `CustomerPage.test.tsx`. `DashboardShell.tsx` non si tocca.
- **description**:
  - **Da 1280 px.**
    - La griglia è `minmax(280px,320px) | minmax(0,1fr) | minmax(300px,360px)`.
    - Ogni colonna scorre per conto suo; la finestra no.
    - Le colonne sono posizionate, così il `<select>` nascosto di «Provenienza» non esce dalla sua colonna.
  - **Zone.** Le colonne sono zone con nome: «Anagrafica», «Stato del cliente e pratiche», «Note». Si raggiungono con il Tab, e il loro anello del focus si vede intero.
  - **Sotto i 1280 px.**
    - Le sezioni stanno una sotto l'altra, nell'ordine Anagrafica, Stato, Pratiche, Note, con 16 px fra l'una e l'altra.
    - Scorre la pagina.
  - **Titoli.** I quattro titoli ci sono sempre (AC8). I casi vuoti arrivano con T7, T8 e T9.
  - **Carattere a 1,25×.** La finestra non scorre a 1280 × 585.
- **validation**:
  - `pnpm web:test`; casi:
    - le tre zone con il loro nome (AC35);
    - l'ordine delle sezioni nel DOM (AC15).
  - Nel browser, con `completo` e `tante-note`, a 1024 × 768, 1280 × 585, 1366 × 657, 1440 × 900, 1536 × 730 e 1920 × 1080, con la barra aperta e chiusa:
    - `document.documentElement.scrollHeight <= innerHeight` da 1280 px;
    - nessuno scorrimento orizzontale a 1024;
    - i quattro titoli visibili all'apertura a 1280 × 585 e 1366 × 657 (AC13);
    - l'anello del focus intero;
    - il carattere a 1,25× a 1280 × 585.
- **status**: Done
- **log**: 2026-12-09: worker sonnet, revisione passata con una correzione banale dell'orchestratore: sotto 1280 px le sezioni erano a 32 px (padding verticale delle due colonne sommato), ora `py-2 xl:py-4` e la griglia `py-2 xl:py-0`, 16 px. RED → GREEN; browser con `tante-note`, barra aperta: nessuno scorrimento della finestra da 1280×585 a 1920×1080, titoli visibili all'apertura a 1280×585 e 1366×657, colonne 320/362/360 a 1280, anello del focus interno (2 px, offset −2) visibile intero; a 1024×768 sezioni impilate a 16 px e nessuno scorrimento orizzontale. Il test d'ordine (AC15) usa ancore provvisorie finché T8 e T9 non danno i titoli fissi.
- **files edited/created**: `CustomerPage.tsx`, `CustomerHeader.tsx` (solo le classi di `<header>`), `CustomerChatSection.tsx` (prop `layout` dichiarata), `CustomerForm.tsx`, `CustomersPraticaSection.tsx`, `CustomerCreateContact.tsx`, `CustomerContactSummary.tsx` (via i `mt-8`), nuovo `_test/customerPage.tsx`, `_test/CustomerPage.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: La pagina ha tre zone con nome, «Anagrafica», «Stato del cliente e pratiche» e «Note», in quest'ordine.
- **review_mode**: mixed
- **complexity**: medium

### T4: Caricamento, cliente non trovato, lettura fallita (AC29–AC31; D10)
- **depends_on**: [T3]
- **location**: `CustomerPage.tsx`, nuovo `detail/_components/CustomerPageSkeleton.tsx`, nuovo `detail/_components/CustomerNotFound.tsx`, test in `CustomerPage.test.tsx`, `routes/dev/scheda-cliente/_test/states.pagina.test.tsx` (`caricamento`, `non-trovato`)
- **description**:
  - **Scheletro.**
    - Mostra l'intestazione vera, alta uguale, con «Clienti» e «Chiudi» già attivi; il titolo è uno scheletro.
    - Sotto ci sono le colonne di T3, o le sezioni una sotto l'altra.
    - Esc funziona già.
  - **Cliente non trovato.** Con `null` compare «Cliente non trovato» e il link «Torna a Clienti».
  - **Lettura fallita.** Resta com'è, con `RouteError`.
- **validation**:
  - `pnpm web:test`; casi:
    - con `customerGate`, «Chiudi» ed Esc escono (AC29);
    - con `null`, «Cliente non trovato» e il link alla lista (AC30); sostituisce il test di `:112` («errore della rotta»);
    - un 500 arriva all'errore della rotta («errore della rotta» nel frame di prova, AC31).
  - Nel browser: `caricamento`, `non-trovato` ed `errore-lettura` a 1440 e 1024. Fra lo scheletro e la pagina, l'intestazione e le colonne non si spostano. `errore-lettura` mostra «C'è stato un errore Temporaneo» di `RouteError`.
- **status**: Done
- **log**: 2026-12-09: worker haiku, revisione passata. RED → GREEN. Browser 1280×585: lo scheletro ha l'intestazione vera alta 51 px con «Clienti» e «Chiudi» e le colonne 320/362/360, uguali alla pagina caricata; `non-trovato` mostra «Cliente non trovato» con «Torna a Clienti». Il testo sotto il titolo («Il cliente non esiste, per esempio perché è stato cancellato.») è del worker.
- **files edited/created**: `CustomerPage.tsx`, `CustomerHeader.tsx` (variante di caricamento e di cliente non trovato), nuovi `CustomerPageLayout.tsx`, `CustomerPageSkeleton.tsx`, `CustomerNotFound.tsx`, `_test/CustomerPage.test.tsx`, nuovo `routes/dev/scheda-cliente/_test/states.pagina.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: Un cliente che il server dà come `null` mostra «Cliente non trovato» con un link «Torna a Clienti» a `/dashboard/customers`.
- **review_mode**: mixed
- **complexity**: low

### T5: Anagrafica in colonna, con l'operatore in cima (AC14, AC16 campi, AC18; D7; esito di AC33: assegnazione rifiutata)
- **depends_on**: [T3]
- **location**: `detail/_components/CustomerForm.tsx`, `CustomerFormSection.tsx`, test nuovi in `customers/_test/CustomerPage.anagrafica.test.tsx`
- **description**:
  - **Operatore.**
    - Il blocco dell'operatore è il primo del form, sotto il titolo e prima di «Nome», a ogni larghezza (D7).
    - Una linea lo separa dai campi.
    - Il contenitore delle azioni c'è solo con almeno un'azione.
  - **Campi.**
    - Da 1280 px le righe di tre campi vanno su una colonna, e le coppie restano affiancate: Nome/Cognome, CAP/Comune, Provincia/Sede, Ambito/Provenienza.
    - Nessun campo si sovrappone o è tagliato da 1280 a 1920.
- **validation**:
  - `pnpm web:test`; casi:
    - nell'ordine del DOM «Operatore» e «Assegna a te» vengono prima di «Nome» (AC18);
    - senza azioni, nessun contenitore vuoto;
    - un'assegnazione rifiutata mostra l'avviso con il motivo e poi l'operatore attuale (AC33);
    - chiuso il dialogo «Passaggio di consegne» con Esc, il focus torna al suo pulsante (AC34);
    - i test di assegnazione e del passaggio di consegne restano uguali.
  - Nel browser:
    - `senza-operatore`, `altro-operatore`, `admin` e `rifiuto-assegnazione` a 1024 e da 1280 a 1920;
    - «Assegna a te» visibile all'apertura a 1280 × 585;
    - il Tab arriva alle azioni prima di «Nome».
- **status**: Done
- **log**: 2026-12-09: worker sonnet, revisione passata. RED → GREEN. Browser: l'operatore e «Passaggio di consegne» in cima ad Anagrafica, il pulsante finisce a 234 px a 1280×585; nessun campo esce dalla sua sezione a 1024, 1280 e 1920. «Data di nascita» è ancora in inglese: è T6.
- **files edited/created**: `CustomerForm.tsx`, `_test/CustomerPage.anagrafica.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: In un cliente senza operatore, il primo pulsante dopo l'h2 «Anagrafica» nell'ordine del Tab è «Assegna a te», prima del campo «Nome».
- **review_mode**: mixed
- **complexity**: medium

### T6: Anagrafica accessibile (AC16 data, AC34 «Salva» e operatore, AC35 «Anagrafica»; esiti di AC33 di Anagrafica; D5, D6, D8)
- **depends_on**: [T5]
- **location**: `CustomerForm.tsx`, `components/custom/input/InputWithCopy.tsx` (`copyLabel`), `components/custom/date-picker/index.tsx` (`locale`, `className`), test in `customers/_test/CustomerPage.anagrafica.test.tsx`, `CustomerPage.test.tsx` (`fieldOf` → `getByLabelText`), `InputWithCopy.test.tsx:20` (asserzione riscritta)
- **description**:
  - **Nomi dei campi.** Ogni campo ha come nome la sua etichetta (D8). Il pulsante di copia si chiama «Copia codice fiscale» (D6).
  - **Data di nascita.** È in italiano («1 gennaio 1980»), con il pulsante largo quanto la cella (D5), e la sua riga allinea i campi in alto.
  - **Operatore.** Il lettore legge l'operatore una volta sola, come «Operatore, <nome>». Dopo «Assegna a te» il focus va sull'operatore e il nome viene annunciato con `useCustomerAnnounce`.
  - **Dopo «Salva»** premuto da tastiera, il focus va sul titolo «Anagrafica».
  - **Esiti di oggi.**
    - Un salvataggio fallito: «Il servizio non risponde, riprova tra poco», le modifiche restano e «Salva» resta attivo.
    - Un reddito non valido: il focus va sul campo, con il messaggio.
- **validation**:
  - `pnpm web:test`; casi:
    - `getByLabelText` trova ogni campo;
    - «Copia codice fiscale»;
    - «1 gennaio 1980»;
    - il focus sul titolo dopo «Salva» con Invio;
    - l'annuncio dopo «Assegna a te»;
    - l'esito fallito e il reddito non valido (AC33);
    - chiusi con Esc il selettore «Provenienza» e il calendario della data di nascita, il focus torna al loro pulsante (AC34).
  - Nei moduli del cliente nuovo e della pratica nuova la data resta com'è.
  - Nel browser:
    - `salvataggio-fallito` e `completo` a 1024 e 1280 × 585;
    - il reddito non valido si porta in vista;
    - la data non esce dalla cella da 1024 a 1279.
- **status**: Done
- **log**: 2026-12-09: worker sonnet; il worker si è fermato perché `InputWithCopy` ha quattro utenti, non uno (D6). L'orchestratore ha reso `copyLabel` facoltativo, con il nome di oggi come default, così la pagina pratica non cambia (R6); il test di oggi di `InputWithCopy` resta com'era e un caso nuovo prova `copyLabel`. Il resto è passato in revisione. RED → GREEN. Browser `completo`: «1 gennaio 1980», con il pulsante dentro la sezione a 1024, 1279 e 1280×585. Il lettore legge il nome del paragrafo dell'operatore, «Operatore», e il suo testo; la lettura di VoiceOver resta fra i controlli a mano.
- **files edited/created**: `CustomerForm.tsx`, `components/custom/input/InputWithCopy.tsx` + `_test/InputWithCopy.test.tsx` (caso nuovo), `components/custom/date-picker/index.tsx`, `_test/customerPage.tsx` (`fieldOf`), `_test/CustomerPage.anagrafica.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: `getByLabelText("Telefono")` trova il campo del telefono nella scheda.
- **review_mode**: mixed
- **complexity**: medium

### T7: Stato del cliente e l'alert (AC11, AC14 stato, AC17, AC19; AC34 «Crea contatto»; AC35 badge a 1,25×; D11)
- **depends_on**: [T3]
- **location**: nuovo `detail/_components/CustomerAlertBox.tsx`, `CustomerContactSummary.tsx` (il tipo della prop `alert` si allarga al messaggio, `:24`; `CustomerPage.tsx:81` passa già tutto l'alert), `CustomerCreateContact.tsx`, test nuovi in `customers/_test/CustomerPage.stato.test.tsx`, `detail/_components/_test/CustomerContactSummary*.test.tsx`, `routes/dev/scheda-cliente/_test/states.stato.test.tsx` (`alert-scaduto`)
- **description**:
  - **Campi.** I quattro campi del riepilogo vanno su due colonne quando lo spazio della sezione è sotto i 560 px, su quattro sopra (container query). Il badge dello stato va a capo.
  - **Riquadro dell'alert.** Toni ambra. Dice «Alert di <giorno della settimana> <giorno> <mese> alle ore <hh:mm>» nel fuso di Roma, aggiunge «· scaduto» se la scadenza è già passata all'apertura (D11), e ha il messaggio sotto, che va a capo.
  - **Senza contatto creabile.** Il titolo h2 «Stato del cliente» e «Il cliente non ha un contatto attivo» (AC11).
  - **«Crea contatto».**
    - Dopo un successo il focus va su «Gestisci contatto» e viene annunciato «Contatto creato».
    - In conflitto: l'avviso di oggi, poi il riepilogo del collega e il focus su «Gestisci contatto».
- **validation**:
  - `pnpm web:test`; casi:
    - il riquadro con la scadenza futura, passata e senza messaggio;
    - niente riquadro senza alert (AC17);
    - AC11;
    - successo e conflitto con il focus e l'annuncio (AC19, AC34);
    - dopo «Assegna a te» su un cliente senza operatore, il Tab dalla zona «Stato del cliente e pratiche» arriva a «Crea contatto» (AC34).
  - Nel browser:
    - `completo`, `alert-lungo`, `alert-senza-messaggio`, `alert-scaduto`, `senza-alert`, `vuoto`, `altro-operatore` e `crea-contatto-fallito`, alle loro larghezze;
    - i campi non si sovrappongono a 1280, 1440 e 1920 (AC14);
    - il badge a 1,25×.
- **status**: Done
- **log**: 2026-12-09: worker sonnet, revisione passata. RED → GREEN. Il tipo di `alert` in `CustomerContactSummary` è `deadline` più `message` facoltativo, perché i test di oggi passano solo `deadline`. L'orchestratore ha aggiornato l'asserzione di AC66 in `CustomerPage.test.tsx`, che voleva assente «Il cliente non ha un contatto attivo», ora richiesto da AC11. Browser 1280×585: riquadro ambra con giorno, ora e messaggio.
- **files edited/created**: nuovo `CustomerAlertBox.tsx`, `CustomerContactSummary.tsx`, `CustomerCreateContact.tsx`, nuovi `_test/CustomerPage.stato.test.tsx`, `detail/_components/_test/CustomerContactSummary.alert.test.tsx`, `routes/dev/scheda-cliente/_test/states.stato.test.tsx`; `_test/CustomerPage.test.tsx` (asserzione di AC66)
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: Con `vi.setSystemTime(new Date("2026-12-09T10:00:00Z"))` e un alert aperto con scadenza `2026-12-08T08:00:00Z`, la scheda mostra «Alert di martedì 8 dicembre alle ore 09:00 · scaduto».
- **review_mode**: mixed
- **complexity**: medium

### T8: Pratiche Cliente, elenco e tabella (AC9, AC20; AC33 «Aggiungi Pratica»; AC35 «Pratiche Cliente»; D12)
- **depends_on**: [T3]
- **location**: `detail/_components/CustomersPraticaSection.tsx`, `CustomerPraticaTable.tsx`, nuovo `CustomerPracticeList.tsx`, test nuovi in `detail/_components/_test/`
- **description**:
  - **Titolo.** «Pratiche Cliente» e «Aggiungi Pratica» ci sono sempre. Senza pratiche c'è anche «Il Cliente non ha ancora nessuna pratica» (AC9).
  - **Sotto i 680 px di spazio interno: l'elenco** (D12). Per ogni pratica:
    - il link «Pratica <ID>» e il badge del prodotto, che va a capo;
    - sotto, attenuati, «<Stato> · Liquidazione <gg/mm/aaaa> · <Ruolo>».
  - **Da 680 px: la tabella.**
    - La cella ID è un link, e la riga resta cliccabile.
    - Quando scorre è una zona «Pratiche Cliente» raggiungibile con il Tab.
    - «Data Liquidazione» è allineata.
  - **«Aggiungi Pratica»** è attivo solo con il contatto in «Pratica caricata», come oggi.
- **validation**:
  - `pnpm web:test`; casi:
    - l'elenco con il link e la seconda riga;
    - la tabella con il link della cella ID;
    - il messaggio senza pratiche;
    - «Aggiungi Pratica» attivo solo in «caricato».
  - Nel browser, con `tante-pratiche`, `senza-pratiche` e `contatto-caricato`:
    - elenco a 1280, 1366 e 1440 con la barra aperta; tabella a 1024 e 1920;
    - Tab e Invio aprono la pratica in tutte e due le forme;
    - il badge a 1,25× a 1280 × 585 non fa scorrere la colonna in orizzontale.
- **status**: Done
- **log**: 2026-12-09: worker sonnet, revisione passata. RED → GREEN. L'orchestratore ha aggiornato «le pratiche del cliente aprono la loro pagina» in `CustomerPage.test.tsx`: elenco e tabella sono tutti e due nel DOM, quindi il clic va sul link «Pratica P-1». Browser: a 1280 si vede l'elenco e la tabella è nascosta; a 1024 e 1920 si vede la tabella, senza scorrimento orizzontale.
- **files edited/created**: `CustomersPraticaSection.tsx`, `CustomerPraticaTable.tsx`, nuovo `CustomerPracticeList.tsx`, `detail/_components/_test/CustomersPraticaSection.test.tsx`; `_test/CustomerPage.test.tsx` (clic sul link)
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: Ogni pratica ha un link «Pratica 0013120» a `/dashboard/pratiche/0013120`, nella tabella e nell'elenco.
- **review_mode**: mixed
- **complexity**: medium

### T9: Note in colonna (AC10, AC21, AC27, AC28 note; AC34 note; AC35 «Note»; esiti di AC33 delle note; D4)
- **depends_on**: [T3]
- **location**: `components/custom/notes/CustomerChatSection.tsx`, `CustomerChat.tsx` (`layout="column"`), `CollassableItem.tsx` se serve, test in `components/custom/notes/_test/CustomerChat.test.tsx` (casi nuovi; quelli di oggi restano uguali). `CustomerPage.tsx` no: la prop la passa già T3.
- **description**:
  - **Colonna.** Con `layout="column"`: niente fisarmonica, h2 «Note» con il conteggio, h3 per «Inizia una nuova chat» e per gli autori.
  - **Elenco.**
    - Da 1280 px è una zona «Elenco note» che riempie l'altezza della colonna e si scorre con il Tab e le frecce.
    - Il campo è alto 56 px e resta in fondo.
    - «Nota non inviata, riprova» sta sotto il campo senza coprirlo.
  - **«Carica altri messaggi».** A ogni caricamento la zona di stato delle note (`CustomerNotes`) annuncia il numero di note caricate. Quando il pulsante sparisce, il focus va sulla più vecchia delle note appena caricate.
  - **Sempre con la prop:**
    - gli anelli del focus di «Elimina nota», del campo e di «Commenta» si vedono interi;
    - un testo senza spazi va a capo;
    - dopo «Avvia una chat» il focus va nel campo della nota.
  - **Esiti di oggi:** invio, eliminazione e avvio della chat falliti, autori non letti, chat vuota.
  - **Senza la prop** il dettaglio del contatto resta com'è.
- **validation**:
  - `pnpm web:test`; tutti i test di oggi di `CustomerChat.test.tsx` restano uguali, più casi nuovi:
    - con `layout="column"`, nessun pulsante della fisarmonica e un h2 «Note»;
    - la zona «Elenco note» con `tabIndex=0`;
    - l'annuncio e il focus dopo l'ultimo «Carica altri messaggi»;
    - con `chatId: null`: h2 «Note», h3 «Inizia una nuova chat» e «Avvia una chat» (AC8, AC10);
    - il focus nel campo dopo «Avvia una chat»;
    - senza la prop, gli h4 e gli h6 di oggi.
  - Nel browser:
    - `tante-note`, `chat-vuota`, `senza-chat`, `nota-non-inviata`, `nota-non-eliminata`, `chat-non-avviata` e `autori-non-letti`, a 1280 × 585 e 1920 × 1080;
    - l'elenco scorre da tastiera;
    - il campo resta visibile;
    - il dettaglio del contatto è come prima.
- **status**: Done
- **log**: 2026-12-09: worker inherit, revisione passata. RED → GREEN; senza la prop restano l'accordion, h4 e h6. L'orchestratore ha cambiato la colonna Note in `CustomerPageLayout.tsx`: `xl:flex xl:flex-col xl:overflow-hidden` e niente `tabIndex`, perché ora la fermata del Tab è «Elenco note» (due fermate di fila con quasi lo stesso nome). Browser `tante-note`: a 1280×585 l'elenco è alto 299 px e scorre, il campo da 56 px finisce a 522 px e la finestra non scorre; a 1920×1080 l'elenco è alto 794 px; a 1024 è al massimo 384 px.
- **files edited/created**: `components/custom/notes/CustomerChatSection.tsx`, `CustomerChat.tsx`, `_test/CustomerChat.test.tsx`; `CustomerPageLayout.tsx` (colonna Note)
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: Con `layout="column"` la sezione delle note ha un h2 «Note», nessun pulsante per comprimerla, e una zona «Elenco note» che ha il focus con il Tab.
- **review_mode**: mixed
- **complexity**: high

### T10: La conferma all'uscita (AC5 nei campi, AC6, AC32; AC34 dialoghi)
- **depends_on**: [T4, T6, T7, T8, T9]
- **location**: nuovo `detail/_components/useExitGuard.tsx` (`useBlocker`, `beforeunload`, il dialogo), `CustomerPage.tsx`, `CustomerForm.tsx` (dice se ci sono modifiche, dal confronto di oggi), `CustomerChat.tsx` (dice se c'è un testo che andrebbe perso), test in `CustomerPage.test.tsx`, `routes/dev/scheda-cliente/_test/states.uscita.test.tsx` (`uscita-con-modifiche`, `esc-in-campo`)
- **description**:
  - **Quando blocca.** Con modifiche non salvate in Anagrafica, o con un testo nel campo della nota che andrebbe perso, ogni navigazione che cambia percorso apre la conferma. Vale per:
    - «Chiudi», Esc, «Clienti», la barra laterale, indietro;
    - il link di una pratica, «Gestisci contatto» e «Aggiungi Pratica».
  - **La conferma.**
    - Il titolo dice che cosa si perde.
    - «Resta sulla scheda» ha il focus. «Resta» ed Esc restano sulla scheda, con il focus dove era. «Esci senza salvare» continua la navigazione.
  - **Ricarica e chiusura del browser:** `beforeunload`.
  - **Quando non blocca.**
    - «Carica altri messaggi» (cambia solo la query) e un salvataggio riuscito non bloccano.
    - Il testo di una nota fallita, che resta, non blocca.
- **validation**:
  - `pnpm web:test`; casi:
    - cambi «Telefono» e premi «Chiudi»: compare la conferma; «Resta» lascia la pagina e il focus;
    - «Esci senza salvare» esce;
    - senza modifiche si esce subito;
    - nota scritta, poi «Clienti»: conferma;
    - «Carica altri messaggi» con una modifica: nessuna conferma;
    - dopo «Salva» riuscito: nessuna conferma;
    - indietro del browser: conferma (AC6).
  - Nel browser:
    - `uscita-con-modifiche` ed `esc-in-campo` a 1440 e 1280;
    - la ricarica mostra l'avviso del browser.
- **status**: Done
- **log**: 2026-12-09: worker inherit, revisione passata. RED → GREEN, più 15 casi. `components/ui/alert-dialog.tsx` non esiste: il dialogo usa `AlertDialog` di `radix-ui` con le classi di `dialog.tsx`. La nota non inviata si legge dallo store di `unsentNote.ts`, quindi `CustomerChat` non cambia e il dettaglio del contatto resta senza conferma. Browser 1440, `uscita-con-modifiche`: Esc nel campo «Telefono» modificato resta nella scheda col focus nel campo; «Chiudi» apre la conferma col focus su «Resta sulla scheda» e l'URL fermo; Esc la chiude e il focus torna su «Chiudi». L'avviso del browser alla ricarica è provato solo con un evento `beforeunload` nel test: resta fra i controlli a mano.
- **files edited/created**: nuovo `detail/_components/useExitGuard.tsx`, `CustomerPage.tsx`, `CustomerForm.tsx`, `_test/CustomerPage.test.tsx`, nuovo `routes/dev/scheda-cliente/_test/states.uscita.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: Dopo aver cambiato «Telefono», «Chiudi» apre «Hai modifiche non salvate in Anagrafica» con il focus su «Resta sulla scheda», e l'URL non cambia.
- **review_mode**: mixed
- **complexity**: high

### T11: La barra laterale (AC35 «Barra laterale dell'app»; D14)
- **depends_on**: [G0]
- **location**: `components/layout/DashboardLayout.tsx`, test in `components/layout/_test/DashboardLayout*.test.tsx`
- **description**:
  - Gli `<li>` stanno dentro gli `<ul>`, e i link dentro i `<li>`.
  - Il pulsante di apertura e chiusura ha il nome di quello che fa.
  - L'aspetto non cambia, e non cambia altro: sono le due correzioni approvate.
- **validation**:
  - `pnpm web:test`; casi:
    - `getByRole("button", { name: "Chiudi barra laterale" })`;
    - ogni `listitem` ha una `list` come genitore.
  - Nel browser un controllo a 1440, aperta e chiusa: l'aspetto è uguale.
- **status**: Done
- **log**: 2026-12-09: worker haiku, revisione passata al primo giro. RED → GREEN; browser 1440: le misure dei link sono uguali, aperta (208×34) e chiusa (40×34).
- **files edited/created**: `components/layout/DashboardLayout.tsx`, `components/layout/_test/DashboardLayout.test.tsx`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: Il pulsante che chiude la barra laterale si trova con il nome «Chiudi barra laterale».
- **review_mode**: mixed
- **complexity**: low

### T12: Passaggio finale nel browser, pulizia e matrice (tutti i criteri; Constraints)
- **depends_on**: [T10, T11]
- **location**: `apps/web/src/routes/dev/scheda-cliente/` (si cancella il prototipo), `router.tsx`, `brain/specs/crm/scheda-cliente-tre-colonne/STATES.md` (colonna «Reach it»), `IMPLEMENTATION-NOTES.md`
- **description**:
  - **Il controllo.** Ogni stato di `STATES.md` alla sua larghezza, sulla rotta di sviluppo, con la barra aperta e chiusa:
    - axe senza violazioni nuove;
    - il percorso del Tab di `FLOW.md`;
    - il carattere a 1,25×;
    - il controllo a 1024, 1280 × 585, 1366 × 657, 1536 × 730 e 1920 × 1080;
    - la console pulita;
    - in `sessione-scaduta`, «Salva» mostra «Sessione scaduta: accedi di nuovo», e `offline` si comporta come `errore-lettura` (AC33).
  - **Il dettaglio del contatto** è come prima.
  - **Pulizia.**
    - Si cancellano `VarianteA.tsx`, `SchedaClientePrototype.tsx` e la rotta `/_dev/scheda-cliente-prototipo`.
    - Restano solo `states.ts` e la `Harness` della pagina vera.
  - **Matrice.** «Reach it» dice `/_dev/scheda-cliente/customer-1?state=<id>` per ogni riga, anche per quelle `real only` che T1 ha reso raggiungibili.
- **validation**:
  - `pnpm web:lint`, `pnpm web:test`, `pnpm web:build`;
  - nessuna violazione nel controllo;
  - ogni riga di `STATES.md` ha la sua rotta.
- **status**: Done
- **log**: 2026-12-09: orchestratore. Cancellati `VarianteA.tsx`, `SchedaClientePrototype.tsx` e la rotta `/_dev/scheda-cliente-prototipo`. Controllo con axe-core 4.14 (wcag2a, wcag2aa, wcag21aa) su tutti i 33 stati a 1024×768, 1280×585 e 1920×1080, barra aperta: nessuna violazione, nessuno scorrimento della finestra da 1280, nessuna colonna che scorre in orizzontale, console pulita. Barra chiusa a 1366×657 e 1536×730 (`completo`, `tante-note`, `tante-pratiche`, `alert-lungo`, `nome-lungo`, `senza-operatore`): pulito; a 1536 le pratiche sono la tabella. Trovato e corretto: (1) axe segnalava `aria-prohibited-attr` sul paragrafo dell'operatore (un `<p>` non prende nome da `aria-labelledby`, quindi «Operatore» poteva non essere mai letto): ora il paragrafo contiene «Operatore, » in `sr-only` e l'etichetta visibile è `aria-hidden`; le query dei test passano a `operatorText()` di `_test/customerPage.tsx`, con le asserzioni invariate. (2) A 1,25× a 1280×585 la finestra scorreva di 4 px su ogni pagina: il riquadro aveva `my-2` in rem ma l'altezza `calc(100dvh-16px)` in px. Ora `calc(100dvh-1rem)` in `DashboardShell.tsx`, `AppLoading.tsx` e nella cornice di sviluppo; al carattere normale 1rem = 16 px, quindi nessuna pagina cambia. Dopo: a 1,25× (`completo`, `tante-pratiche`, `alert-lungo`) la finestra non scorre e nessun badge esce dal suo contenitore. Restano a mano: VoiceOver e Safari (Constraints), l'avviso del browser alla ricarica.
- **files edited/created**: `router.tsx`, cancellati `routes/dev/scheda-cliente/VarianteA.tsx` e `SchedaClientePrototype.tsx`, `CustomerForm.tsx` (operatore), `_test/customerPage.tsx`, `_test/CustomerPage.test.tsx` e `_test/CustomerPage.anagrafica.test.tsx` (query dell'operatore), `routes/dashboard/DashboardShell.tsx`, `routes/AppLoading.tsx`, `routes/dev/scheda-cliente/SchedaCliente.tsx`, `STATES.md`
- **backlog_item_id**: n/a
- **backlog_item_url**: n/a
- **relation_mode**: n/a
- **tdd_target**: n/a (controllo)
- **review_mode**: browser
- **complexity**: medium

`assigned_skills`: `agent-browser` per T1–T12 tranne G0.

## 10. Copertura dei criteri

| Criterio | Task |
|---|---|
| AC1, AC2, AC3, AC4, AC6, AC7 | T2 |
| AC5 | T2, T10 |
| AC8 | T3, T7, T8, T9 |
| AC9 | T8 |
| AC10 | T9 |
| AC11 | T7 |
| AC12, AC13, AC15, AC26 | T3 |
| AC14 | T5, T7 |
| AC16 | T3, T6 |
| AC17 | T7 |
| AC18 | T5 |
| AC19 | T7 |
| AC20 | T8 |
| AC21, AC27 | T9 |
| AC22, AC23, AC24, AC25 | T2 |
| AC28 | T3, T9 |
| AC29, AC30, AC31 | T4 |
| AC32 | T10 |
| AC33 | T5 (assegnazione), T6 (Anagrafica), T8 («Aggiungi Pratica»), T9 (note), T1 e T12 (sessione scaduta, rete assente) |
| AC34 | T6 («Salva», operatore, selettori), T5 (dialogo del passaggio di consegne), T7 («Crea contatto», Tab dopo «Assegna a te»), T9 (note, «Avvia una chat»), T10 (conferma) |
| AC35 | T3 (colonne, 1,25×), T6 (Anagrafica), T7 (badge), T8 (pratiche), T9 (note), T11 (barra laterale) |

**Righe di `FLOW.md`:**
- ogni stato è in un task insieme al suo criterio;
- «Accessibility» è in T2, T6, T7, T9 e T10, con l'ordine del Tab controllato in T12;
- «Persona dependencies» stanno in T7 e T9, e nelle note condivise di D4.

**Stati di `STATES.md`:** T1 li rende raggiungibili tutti, compresi i nuovi. Ogni task `mixed` elenca quelli in cui si controlla.

**Constraints:**
- R6: §5, D3–D6;
- i portatili: T3 e T12;
- il prototipo: T12;
- VoiceOver e Safari si controllano a mano, da Leonardo, dopo T12.

## 11. Strategia di test

- **Pagina e sezioni** (T2–T10): `renderWithApi` con `fakeCustomers`, senza mock di moduli o di `fetch`, attraverso la pagina (`renderCustomers` di `_test/page.tsx`, che ha un router di dati e quindi regge `useBlocker`).
- **Note** (T9): i test di oggi restano con le stesse asserzioni; i casi nuovi passano `layout="column"`.
- **Stati** (T1): un test apre ogni id di `states.ts`.
- **Browser** (task `mixed`, T12): sulla rotta di sviluppo, alle misure di `STATES.md` e dei portatili. Le misure sono quelle che vedono `ui-reviewer` e il passaggio UI di `adversarial-review`.
- **A mano:** i controlli VoiceOver e Safari dei Constraints della spec, a Leonardo.

## 12. Rischi e mitigazioni

| Rischio | Mitigazione |
|---|---|
| Le note cambiano anche nel dettaglio del contatto | La prop `layout` (D4); i test di oggi uguali; il controllo in T9 e T12 |
| `useBlocker` blocca «Carica altri messaggi», che cambia la query | Si blocca solo se cambia `pathname`; un test in T10 |
| La conferma intrappola dopo un «Salva» riuscito | Lo stato «modificato» si azzera con il `reset`; un test in T10 |
| `CustomerCreateContact` non trova più «Gestisci contatto» senza la Sheet | D13, con i test di successo e conflitto in T7 |
| Spostare l'operatore rompe il focus dopo l'assegnazione o il passaggio di consegne | I test di oggi restano uguali (T5); il focus si controlla nel browser |
| Un componente condiviso cambia altre pagine prima del rilascio (R6) | Prop solo nella scheda (D3, D4, D5); D6 ha un solo utente; D14 è approvato; `DashboardShell` non si tocca |
| La rotta di sviluppo finisce nella build | Il controllo su `dist` in T1 |
| Il riquadro dell'alert e il riepilogo si sovrappongono a carattere grande | Le misure a 1,25× in T3, T7 e T12 |

## 13. Gate di validazione

1. **Dopo l'onda 4:** `pnpm web:lint`, `pnpm web:test`.
2. **Dopo l'onda 7:** `pnpm web:lint`, `pnpm web:test`, `pnpm web:build`.
3. **T12** senza difetti aperti.
4. **`adversarial-review`**, perché `review.mode` è `total`, con il passaggio UI sugli stati della rotta di sviluppo. Le BLOCKER si risolvono prima di finalizzare. Poi la PR verso `dev`, con l'eccezione a R6 spiegata per Omar.
5. **Prima di chiudere l'implementazione:** i controlli VoiceOver e Safari di Leonardo.

## 14. Domande non risolte

Nessuna.

## 15. Verifica del piano

| Giro | Verdetto | Trovati | Correzioni principali |
|---|---|---|---|
| 1 | DO NOT SHIP | 1 BLOCKER, 4 MAJOR, minori | T4 dopo T3 e test separati per T5 e T7, così nessuna onda scrive due volte lo stesso file; tutte le correzioni delle note dietro `layout="column"`, con gli h6 di oggi nel dettaglio del contatto (D4); i tre punti di AC34 senza controllo (T5, T6, T7, T9); la fixture «Rossi Mario»; la cornice della rotta di sviluppo; il prototipo committato fino a T12; D6 con un solo utente; T11 con le sole due correzioni approvate; `DashboardShell` intoccato |
| 2 | DO NOT SHIP | 2 MAJOR, 5 MINOR | T1 cancella gli artefatti del prototipo, che facevano fallire il gate dei colori, e G0 decide della pagina d'errore dell'altra sessione; un file di test degli stati per task (T4, T7, T10) con l'aiuto comune di T1; T1 controlla solo dati del backend; `sessione-scaduta` come 401 su «Salva»; gli aiuti dei test spostati da T3; `push` con `state` per D9; il titolo «Note» senza chat; il Tab di AC34 dalla colonna centrale |

**Dopo il giro 2:** le correzioni sono nel piano, senza un terzo giro: sono tutte modifiche di posizione o di formulazione che il verificatore stesso ha proposto.
