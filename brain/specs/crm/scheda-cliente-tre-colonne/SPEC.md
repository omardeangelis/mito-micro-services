---
domain: crm
type: spec
status: implemented
links:
  - "[[specs/crm/sezione-contatti/SPEC]]"
  - "[[specs/crm/design-system-web/SPEC]]"
  - "[[chore/roadmap-nuovo-stack]]"
  - "[[chore/migrazione-frontend-react]]"
  - "[[tech-debt/crm/sezione-contatti]]"
  - "[[feature-improvement/crm/sezione-contatti]]"
  - "[[personas]]"
created: 2026-12-08
updated: 2026-12-09
---

# Spec: Scheda cliente a tre colonne

---

## User input

> avevo in mente che il dettaglio dell'utnete andasse m3sso in una vista divisa in tre, in modo da mostrare bene il dettaglio del cliente, le chat, gli alert e le pratiche associate. puo aver senso?

> prepara il prototipo con qualche variante

> io lascerei per tutti i prototipi comunquie le stesse sezioni con gli stessi titoli, non mi è chiaro quello che vhiami contatto

> questa mostriamola solo se uno è in blacklist

(commento sul badge «Non in blacklist» della variante A)

> la A mi piace.

Risposte alle domande della spec:

- Riquadro dell'alert con «Risolvi alert», in conflitto con AC65 di [[specs/crm/sezione-contatti/SPEC]] = «Riquadro senza pulsante»
- Il dettaglio del contatto entra in questa spec? = «Solo la scheda cliente»
- Domanda 1, R6 = «Prima del rilascio»
- Domanda 2, dettaglio del contatto = «Sì, spec successiva»
- Domanda 3, badge per chi è in revisione = «Blacklist e revisione»
- Domanda 4, lettura che fallisce = «Pagina d'errore di oggi»
- Domanda 5, revisioni del prototipo = «Prima /prototype»

Durante `/prototype` (2026-12-08 e 2026-12-09):

> pero lo usano molto anche da portatile. forse va migliorata la viewport?

- Catalogo degli stati = approvato
- Modifiche del primo giro di revisioni = «Operatore in cima», «Pratiche su due righe», «Conflitto Crea contatto vero»
- Prototipo dopo le modifiche = «Approvo»
- Domanda 6, conferma all'uscita = «Sì, la conferma»
- Domanda 7, cliente che non esiste = «Sì, "Cliente non trovato"»
- Domanda 8, larghezza minima = «1024 px»
- Domanda 9, posizione degli avvisi = «No, restano a destra»
- Domanda 10, bordo dei campi = «Debito del design system»
- Domanda 11, correzioni delle revisioni nell'eccezione a R6 = «Sì, tutte»

---

## Context

La scheda cliente (`/dashboard/customers/:id` in `apps/web`) oggi è un pannello largo l'80% della finestra, sopra uno sfondo scuro, con quattro blocchi uno sotto l'altro: Anagrafica, Stato del cliente, Pratiche Cliente, Note. A 1280 × 800 si vedono solo Anagrafica e Stato del cliente ([baseline](../design-system-web/baseline/admin/customer-detail.md)): pratiche e note stanno sotto la piega, e per tenerle insieme si scorre.

La usano l'**Operatore**, che aggiorna le informazioni del cliente quando serve, e l'**Admin** ([[personas]]). Lavorano da PC fisso e molto da portatile (Leonardo, 2026-12-08): 1366 × 768, e Full HD al 125% o al 150%. L'obiettivo di Leonardo è mostrare insieme, senza scorrere, i dati del cliente, lo stato del suo contatto con l'alert, le pratiche e le note.

La spec porta la scheda su una pagina intera divisa in tre colonne. Parte dalla variante A del prototipo [Scheda cliente a tre colonne – varianti](https://claude.ai/artifact/5Sfuce67hTEZAs7KTTEhnF) (artboard `Main.dc.html`), scelta da Leonardo il 2026-12-08. La variante A è stata poi costruita con i componenti veri della scheda in `apps/web/src/routes/dev/scheda-cliente/` (`VarianteA.tsx`), alla rotta di sviluppo `/_dev/scheda-cliente` con `?state=<id>` per ogni stato. Leonardo ha approvato il catalogo degli stati il 2026-12-08 e il prototipo cambiato dalle revisioni il 2026-12-09. Il prototipo finge il backend: risponde in memoria, con gli stessi endpoint `HttpApi` di oggi, dati inventati e ruoli scelti dallo stato. Non usa endpoint, dati o permessi nuovi.

- **Revisione UX** (`ux-advisor`, 2026-12-09): `iterate` al primo giro, `proceed with decisions` al secondo.
- **Revisione UI** (`ui-reviewer`, 2026-12-09): `proceed with decisions` a tutti e due i giri. Chromium 153 con axe 4.14; 1024 × 768, 1280 × 585, 1366 × 657, 1440 × 900, 1536 × 730 e 1920 × 1080, con la barra laterale aperta e chiusa, e carattere a 1,25× a 1280 × 585.

Le azioni e le regole della scheda restano quelle di oggi. Cambiano, oltre alla disposizione, queste cose che si vedono:

1. pagina intera al posto del pannello (AC1);
2. il nome del cliente come titolo al posto di «Scheda Cliente» (AC3);
3. le quattro sezioni hanno sempre il loro titolo, anche quando sono vuote (AC8–AC10);
4. un riquadro con ora e messaggio dell'alert aperto, che dice quando è scaduto (AC17);
5. il badge della blacklist solo per i clienti in blacklist o in revisione (AC22–AC24);
6. le note non si comprimono più (AC21);
7. l'operatore e le sue azioni in cima ad Anagrafica (AC18);
8. in una colonna stretta le pratiche su due righe, con l'ID come link (AC20);
9. una conferma prima di uscire con modifiche non salvate (AC32; domanda 6);
10. «Cliente non trovato» per un cliente che non esiste (AC30; domanda 7);
11. le correzioni di tastiera, lettore di schermo e misure delle revisioni: il link «Clienti» (AC4), Esc che non esce da un campo (AC5), il focus sul titolo all'apertura (AC7), l'elenco delle note raggiungibile con il Tab (AC28), e quelle di AC34 e AC35.

Tutte e undici sono approvate da Leonardo: la 1–6 con la domanda 1, la 7 e la 8 con il prototipo, la 9–11 con le domande 6, 7 e 11 (2026-12-09).

---

## Non-Goals

- Il dettaglio del contatto (`/dashboard/contatti/:id`): resta com'è. Avrà la stessa disposizione in una spec successiva (domanda 2; [[feature-improvement/crm/sezione-contatti]]).
- Campi, azioni o regole nuove in Anagrafica, Stato del cliente, Pratiche Cliente o Note, oltre alle modifiche elencate nel Context e a quelle dei criteri di questa spec.
- Tre problemi di oggi che la revisione UX ha trovato attorno alla scheda, e che restano com'è oggi perché cambiano regole o testi delle sezioni:
  - in Anagrafica chi non può modificare il cliente può comunque scrivere nei campi, e «Salva» resta spento senza spiegazione;
  - il suggerimento di «Aggiungi Pratica» spento non compare mai, perché un pulsante spento non riceve né il mouse né il focus;
  - le note usano nomi diversi per la stessa cosa («Note», «Carica altri messaggi», «Scrivi qua il tuo messaggio», «Commenta», «Avvia una chat»).
- La posizione degli avvisi. Restano in basso a destra, come dice AC8 di [[specs/crm/toast-sonner/SPEC]] (Omar, 2026-11-04). La revisione UI ha misurato che dopo un «Crea contatto» in conflitto l'avviso copre «Commenta» a 1280, 1440 e 1920 px, finché è a schermo: è il limite già accettato in quella spec (domanda 9).
- Il contrasto del bordo dei campi (1,53:1 su `--input`): è del design system, non di questa pagina (domanda 10).
- Modificare stato, priorità o alert del contatto dalla scheda: vale ancora AC65 di [[specs/crm/sezione-contatti/SPEC]].
- La lista Clienti, compreso il badge della blacklist nelle sue righe.
- Il layout sotto i 768 px (R5 di [[chore/roadmap-nuovo-stack]], fase 6).
- L'app Next.js: la scheda cambia solo in `apps/web`.

---

## Acceptance Criteria

**Pagina e navigazione**

- **AC1.** La scheda cliente si apre come pagina intera a `/dashboard/customers/:id`, con la barra laterale dell'app visibile, senza pannello e senza sfondo scuro.
- **AC2.** La scheda si apre come in AC1 da ognuno di questi punti: la riga di Clienti, «Apri scheda cliente» nel dettaglio del contatto, il link al cliente nella lista Contatti e «Apri cliente» nel suo menu, il link nello stato vuoto di Contatti, il cliente nel dettaglio della pratica, il cliente nella tabella Blacklist delle Impostazioni, il link diretto, e il salvataggio di un cliente nuovo o di una pratica nuova. Dopo un salvataggio la scheda prende il posto della pagina del modulo, come oggi: indietro e «Chiudi» non riportano al modulo.
- **AC3.** Il titolo visibile della pagina è il cliente come «Cognome Nome», con le parti che esistono; senza nome né cognome è «Cliente senza nome». Dopo il salvataggio di un nome o di un cognome il titolo mostra quelli nuovi. Il titolo della finestra del browser resta quello di oggi. Da 1024 a 1920 px l'intestazione resta su una riga: un nome lungo si accorcia con i puntini, e il badge e «Chiudi» restano interi.
- **AC4.** In cima alla pagina un link «Clienti» apre la lista Clienti. Se l'utente è arrivato alla scheda dalla lista, la lista ha i filtri, l'ordinamento e la pagina che aveva.
- **AC5.** Un pulsante «Chiudi» e il tasto Esc fanno quello che fanno oggi la X e Esc del pannello: tornano alla pagina precedente, o alla lista Clienti se la scheda è stata aperta per prima. Con un menu, un selettore o una finestra di dialogo aperti, Esc chiude solo quelli. Con il focus in un campo in cui si scrive (Anagrafica, il campo della nota) Esc non esce dalla scheda. Con modifiche non salvate vale AC32.
- **AC6.** Il tasto indietro del browser riporta alla pagina da cui si è arrivati alla scheda, dopo la conferma di AC32 quando ci sono modifiche non salvate.
- **AC7.** All'apertura il focus della tastiera va sul titolo della pagina.
- **AC32.** Con modifiche non salvate in Anagrafica, o con un testo nel campo della nota che uscendo andrebbe perso, ogni navigazione che lascia la scheda dentro l'app chiede conferma prima di uscire. Vale per «Chiudi», Esc, «Clienti», i link della barra laterale, il tasto indietro, il link di una pratica, «Gestisci contatto» e «Aggiungi Pratica».
  - Il titolo della conferma dice che cosa si perde: «Hai modifiche non salvate in Anagrafica» oppure «Hai una nota non inviata».
  - I pulsanti sono «Resta sulla scheda», che ha il focus, ed «Esci senza salvare». «Resta sulla scheda» ed Esc nella conferma restano sulla scheda, con il focus dove era prima dell'uscita.
  - Senza modifiche non salvate si esce subito, come oggi.
  - Ricaricare o chiudere la scheda del browser con modifiche non salvate mostra l'avviso del browser.
  - Il testo di una nota il cui invio è fallito resta comunque (AC21): non va perso, quindi non chiede conferma.

  Prova: cambi «Telefono» e premi Esc nel campo: la scheda resta. Cambi «Telefono» e premi «Chiudi»: compare la conferma.

**Le sezioni**

- **AC8.** I titoli delle sezioni sono esattamente «Anagrafica», «Stato del cliente», «Pratiche Cliente» e «Note», e compaiono sempre, per ogni cliente e ogni utente.
- **AC9.** Un cliente senza pratiche mostra, sotto «Pratiche Cliente», il messaggio «Il Cliente non ha ancora nessuna pratica» e «Aggiungi Pratica».
- **AC10.** Un cliente senza chat mostra, sotto «Note», quello che oggi mostra la scheda in quel caso («Inizia una nuova chat» e «Avvia una chat»).
- **AC11.** Un cliente senza contatto attivo, visto da chi non può crearlo, mostra sotto «Stato del cliente» il testo «Il cliente non ha un contatto attivo», senza pulsanti.

**Disposizione**

- **AC12.** Da 1280 px di larghezza della finestra in su la pagina mostra tre colonne affiancate: a sinistra Anagrafica; al centro Stato del cliente e sotto Pratiche Cliente; a destra Note. Vale con la barra laterale aperta e con quella chiusa.
- **AC13.** A 1280 × 585 e a 1366 × 657 (lo spazio della pagina su un portatile Full HD al 150% e su un portatile 1366 × 768), con la barra laterale aperta, appena aperta la pagina i titoli delle quattro sezioni sono visibili senza scorrere.
- **AC14.** Da 1280 px in su con la barra laterale aperta (prova a 1280, 1440 e 1920 px), in Anagrafica e in Stato del cliente nessuna etichetta o campo si sovrappone a un altro o è tagliato, e nessuna delle due sezioni scorre in orizzontale.
- **AC15.** Sotto i 1280 px le sezioni stanno una sotto l'altra, nell'ordine Anagrafica, Stato del cliente, Pratiche Cliente, Note, e la pagina scorre in verticale.
- **AC16.** A 1024 × 768 la finestra non scorre in orizzontale. Da 1024 a 1279 px nessun campo di Anagrafica esce dalla sua cella, «Data di nascita» compresa. Fra le sezioni una sotto l'altra c'è sempre lo stesso spazio, 16 px.

**Contenuto**

- **AC17.** Se il contatto attivo ha un alert aperto, Stato del cliente mostra un riquadro con giorno e ora dell'alert, nel fuso di Roma, e il suo messaggio, che va a capo quando è lungo. Senza messaggio mostra solo giorno e ora. Un alert aperto la cui scadenza è già passata quando la scheda si apre lo dice dopo l'ora: «Alert di <giorno> alle ore <hh:mm> · scaduto». Un alert futuro non ha «· scaduto». Il riquadro non ha pulsanti né campi, e non c'è quando l'alert aperto non c'è. Il campo «Prossimo alert» resta com'è.
- **AC18.** Anagrafica ha gli stessi campi, le stesse regole e lo stesso «Salva» di oggi. L'operatore del cliente e le azioni sull'operatore di oggi («Assegna a te», «Assegna operatore», «Passaggio di consegne») stanno in Anagrafica e compaiono agli stessi utenti e negli stessi casi di oggi.
  - A ogni larghezza stanno in cima ad Anagrafica, subito sotto il suo titolo e prima di «Nome», separati dai campi da una linea.
  - Sono primi anche nell'ordine di lettura e del Tab, come a vista: dalla sezione Anagrafica il Tab raggiunge le azioni dell'operatore prima di «Nome», e un lettore di schermo legge «Operatore» prima di «Nome».
  - A 1280 × 585 si vedono all'apertura, senza scorrere.
  - Quando non ci sono azioni, sotto il nome dell'operatore non resta spazio vuoto.

  Prova su un cliente senza operatore, su uno di un collega e con un ADMIN, a 1024 px e da 1280 a 1920 px.
- **AC19.** Stato del cliente mostra stato, operatore, priorità, prossimo alert e «Gestisci contatto» come oggi (AC64 di [[specs/crm/sezione-contatti/SPEC]]). Senza contatto attivo mostra «Crea contatto» alle stesse persone e con gli stessi esiti di oggi (AC66–AC67). Se intanto un collega ha già creato il contatto, compare l'avviso «Questo cliente ha già un contatto attivo», il riepilogo del contatto del collega prende il posto di «Crea contatto», e il focus va su «Gestisci contatto».
- **AC20.** Pratiche Cliente mostra le pratiche del cliente con gli stessi dati di oggi (ID, Prodotto, Ruolo, Stato, Data Liquidazione) e «Aggiungi Pratica».
  - **Colonna stretta.** Quando lo spazio interno della colonna della sezione è più stretto di 680 px, ogni pratica sta su due righe. Nella prima ci sono l'ID e il badge del prodotto. Nella seconda, attenuati, «<Stato> · Liquidazione <gg/mm/aaaa> · <Ruolo>». Succede a 1280, 1366 e 1440 px con la barra laterale aperta.
  - **Colonna larga.** Da 680 px c'è la tabella di oggi, con tutte le colonne visibili e senza scorrere in orizzontale. Succede a 1024 px e a 1920 px.
  - **Apertura della pratica.** In tutte e due le forme l'ID è un link alla pratica, con nome «Pratica <ID>», raggiungibile con il Tab e aperto con Invio. Ogni pratica si apre con il mouse e con la tastiera.
  - **Carattere grande.** A 1280 × 585 con il carattere a 1,25×, il badge di un prodotto lungo va a capo dentro l'elenco, e la colonna non scorre in orizzontale.
- **AC21.** Note è sempre aperta e non si può comprimere. Scrivere, inviare ed eliminare una nota, «Carica altri messaggi» e l'apertura sulle note più recenti funzionano come oggi nella scheda (AC53 e AC76–AC79 di [[specs/crm/sezione-contatti/SPEC]]). Il testo di una nota il cui invio è fallito resta, come oggi (AC76). Un testo mai inviato segue AC32.
- **AC22.** Per un cliente in blacklist, accanto al titolo compare un badge rosso con il testo visibile «In blacklist», che è anche il suo nome accessibile.
- **AC23.** Per un cliente in revisione per la blacklist, accanto al titolo compare un badge ambra con il testo visibile «Blacklist in revisione», che è anche il suo nome accessibile.
- **AC24.** Per un cliente non in blacklist accanto al titolo non c'è niente.
- **AC25.** ADMIN e OPERATORE vedono le stesse quattro sezioni nella stessa disposizione. Cosa ognuno può vedere e modificare resta com'è oggi.

**Scorrimento**

- **AC26.** Da 1280 px in su la pagina non scorre: Anagrafica e la colonna centrale scorrono ciascuna per conto suo, e in Note scorre l'elenco delle note (AC27): con Anagrafica più alta della finestra, Stato del cliente e Note restano dove sono mentre Anagrafica scorre.
- **AC27.** Da 1280 px in su, con più note di quante ne stanno, scorre solo l'elenco delle note e il campo per scrivere resta visibile in fondo alla colonna.
- **AC28.** Ogni zona che scorre per conto suo si raggiunge e si scorre con la tastiera. Da 1280 px l'elenco delle note è una zona con nome «Elenco note»: il Tab ci si ferma, e le frecce e Pagina giù lo scorrono. Prova a 1280 × 585 e a 1920 × 1080, con trenta note.

**Caricamento ed errori**

- **AC29.** Mentre i dati arrivano la pagina mostra uno stato di caricamento con la stessa disposizione di AC12 o di AC15, secondo la larghezza. L'intestazione è già quella della pagina, alta uguale, con «Clienti» e «Chiudi»: «Clienti», «Chiudi» ed Esc funzionano già. Quando arrivano i dati, l'intestazione e le colonne restano dove sono. Sotto i 1280 px, con le sezioni una sotto l'altra, restano dove sono l'intestazione, Anagrafica e Stato del cliente; Pratiche Cliente e Note seguono l'altezza dei dati arrivati.
- **AC30.** Un cliente che non esiste, per esempio cancellato, mostra «Cliente non trovato» con un link «Torna a Clienti» che apre la lista Clienti (domanda 7).
- **AC31.** Una lettura della scheda che fallisce per un errore di rete o del server mostra la pagina d'errore di oggi, «C'è stato un errore Temporaneo» con «Riprova».

**Esiti, avvisi e accessibilità**

- **AC33.** Ogni esito di oggi resta com'è oggi, con la stessa copy, per ogni sezione:
  - **Anagrafica.**
    - Un salvataggio fallito mostra «Il servizio non risponde, riprova tra poco», le modifiche restano nel form e «Salva» resta attivo.
    - Un reddito non valido porta il focus sul campo, con il suo messaggio, e il campo si porta in vista anche a 1280 × 585.
    - Un'assegnazione o un passaggio di consegne rifiutato mostra l'avviso con il motivo, poi la scheda mostra l'operatore attuale.
  - **Pratiche Cliente.** «Aggiungi Pratica» è attivo solo con il contatto in «Pratica caricata», come oggi.
  - **Note.**
    - Un invio fallito mostra «Nota non inviata, riprova» subito sotto il campo, senza coprirlo, e il testo resta.
    - Un'eliminazione fallita mostra «Nota non eliminata, riprova».
    - Una chat che non si avvia mostra «Chat non avviata, riprova».
    - Se gli autori delle note non si leggono, le note mostrano solo l'ora.
    - Una chat senza note mostra «Note 0 / 0» e il campo per scrivere.
  - **Pagina.** Una sessione scaduta e la rete assente si comportano come oggi.
- **AC34.** Gli esiti delle azioni principali si seguono da tastiera e con un lettore di schermo (correzioni della revisione UX):
  - dopo «Salva» premuto da tastiera, il focus resta in Anagrafica, sul suo titolo, e non cade sulla pagina;
  - a ogni «Carica altri messaggi» viene annunciato quante note sono state caricate; quando il pulsante sparisce, il focus va sulla più vecchia delle note appena caricate, in cima all'elenco;
  - dopo «Crea contatto» riuscito il focus va su «Gestisci contatto» e viene annunciato «Contatto creato»;
  - dopo «Assegna a te» il focus va sull'operatore e il nuovo operatore viene annunciato;
  - dopo «Assegna a te», «Crea contatto» si raggiunge con il Tab dalla colonna centrale;
  - quando un dialogo o un selettore si chiude, il focus torna al pulsante che lo ha aperto;
  - dopo «Avvia una chat» il focus va nel campo della nota, come oggi (AC77 di [[specs/crm/sezione-contatti/SPEC]]).
- **AC35.** Correzioni della revisione UI. Ognuna vale in Chromium, da 1024 a 1920 px, con la barra laterale aperta e chiusa, negli stati di [STATES.md](STATES.md) dove compare l'elemento, salvo dove la riga dice altro:
  - **Anagrafica:**
    - ogni campo ha come nome accessibile la sua etichetta;
    - il pulsante per copiare il codice fiscale si chiama «Copia codice fiscale», non «Toggle password visibility»;
    - un lettore di schermo legge l'operatore una volta sola, come «Operatore, <nome>», e il focus dopo «Assegna a te» ci arriva ancora (AC34);
    - la riga di «Data di nascita» allinea i campi in alto;
    - la data di nascita è in italiano («1 gennaio 1980», non «January 1st, 1980»).
  - **Colonne:**
    - da 1280 px la colonna centrale è una zona con nome «Stato del cliente e pratiche», come Anagrafica e Note;
    - l'anello del focus di ogni colonna si vede intero, da 1280 px.
  - **Pratiche Cliente:**
    - la tabella, quando scorre, è una zona con nome «Pratiche Cliente» che si raggiunge con il Tab;
    - le intestazioni e le celle di «Data Liquidazione» sono allineate.
  - **Note:**
    - la sezione ha un titolo «Note» di livello 2, senza titoli vuoti e senza livelli saltati, «Inizia una nuova chat» compreso;
    - gli anelli del focus di «Elimina nota», del campo della nota e di «Commenta» si vedono interi;
    - un testo lungo senza spazi va a capo dentro la nota.
  - **Carattere a 1,25× a 1280 × 585:**
    - il badge dello stato del contatto va a capo invece di sovrapporsi;
    - la finestra non scorre.
  - **Barra laterale dell'app:**
    - il pulsante che la apre e la chiude ha un nome;
    - nessun elemento di lista sta fuori da una lista.

---

## Constraints

- **R6 della roadmap.** Prima del rilascio in prod le pagine non cambiano, per non rompere il collaudo di parità ([[chore/roadmap-nuovo-stack]]). Questa spec è un'eccezione, come il design system: si implementa prima del rilascio. Le modifiche 1–6 del Context sono approvate da Leonardo il 2026-12-08 (domanda 1), la 7 e la 8 con il prototipo il 2026-12-09. Le modifiche 9–11 sono approvate da Leonardo il 2026-12-09 (domande 6, 7 e 11), comprese le due correzioni della barra laterale, che valgono per tutte le pagine. Il collaudo di parità della scheda confronta la disposizione nuova, non quella di Next.js.
- **F3 del frontend.** Una pagina già portata in `apps/web` si modifica nelle due app o aspetta il rilascio ([[chore/migrazione-frontend-react]]). Con l'eccezione la scheda cambia solo in `apps/web`.
- **Design system.** Colori, carattere, misure e componenti sono quelli di [[specs/crm/design-system-web/SPEC]], compresa la priorità a barre (AC17 di quella spec).
- **Anagrafica stretta.** Il form di Anagrafica oggi è pensato per tutta la larghezza del pannello, e il debito di [[tech-debt/crm/sezione-contatti]] registra già campi che escono o si sovrappongono quando lo spazio si stringe. AC14 va verificata sulla pagina vera, con la barra laterale di 228 px.
- **Solo desktop e portatili.** Il collaudo si fa da 1024 px in su, sempre anche alle misure dei portatili: 1280 × 585, 1366 × 657 e 1536 × 730. Fra 768 e 1023 px la pagina usa la disposizione di AC15, ma nessun criterio è verificato (Leonardo, domanda 8). Sotto i 768 px non si garantisce niente.
- **Prototipo.** Il riferimento visivo è il prototipo in `apps/web/src/routes/dev/scheda-cliente/`, alla rotta `/_dev/scheda-cliente?state=<id>`, solo in sviluppo. I suoi stati sono nella matrice [STATES.md](STATES.md). Il prototipo si cancella quando la pagina vera arriva.
- **Da verificare a mano con un lettore di schermo** (VoiceOver con Chrome):
  - all'apertura il focus sul titolo annuncia «Ferri Giulia, intestazione livello 1» e il badge, se c'è;
  - fra i punti di riferimento compaiono Anagrafica, la colonna centrale e Note;
  - su un cliente senza operatore, a 1280 px, «Operatore, Non assegnato, Assegna a te» viene letto prima di «Nome» (AC18);
  - il link di una pratica si annuncia come «Pratica 0013120, link», e subito dopo si leggono stato, liquidazione e ruolo (AC20);
  - «Nota non inviata, riprova» viene letto dopo «Commenta».
- **Da verificare a mano su un Mac, in Safari:**
  - il Tab raggiunge le zone che scorrono (AC28);
  - con le barre di scorrimento nascoste di macOS si capisce che la tabella delle pratiche scorre in orizzontale.

---

## Open Questions

| # | Question | Affects | Owner | Status |
|---|----------|---------|-------|--------|
| 1 | La spec si implementa prima del rilascio, come eccezione a R6 per le sei modifiche del Context, o nella fase 6? | Constraints, tutta la spec | Leonardo | Closed (2026-12-08): prima del rilascio |
| 2 | Il dettaglio del contatto (`/dashboard/contatti/:id`) va portato alla stessa disposizione, in una spec successiva? Oggi mostra quasi gli stessi dati, note comprese. | Non-Goals | Leonardo | Closed (2026-12-08): sì, in una spec successiva |
| 3 | Un cliente in revisione per la blacklist mostra il badge? AC23 dice di sì, come fa già il dettaglio del contatto. Leonardo ha chiesto il badge «solo se uno è in blacklist»: se intendeva solo `blacklisted`, AC23 diventa «niente badge». | AC23 | Leonardo | Closed (2026-12-08): il badge compare anche in revisione |
| 4 | Una lettura della scheda che fallisce per un errore di rete o del server mostra la pagina d'errore di oggi? | AC31 | Leonardo | Closed (2026-12-08): sì |
| 5 | Il prototipo non è passato da `ux-advisor` e `ui-reviewer`: contrasti, focus e larghezze reali si verificano solo sulla pagina vera. Serve un giro di `prototype` prima del piano? | AC12–AC16, AC26–AC28 | Leonardo | Closed (2026-12-08): sì, `prototype` prima del piano; le sue revisioni diventano criteri di questa spec |
| 6 | La conferma all'uscita con modifiche non salvate va bene agli operatori, che chiudono la scheda molte volte al giorno? Default: sì, perché compare solo quando c'è qualcosa da perdere. | AC5, AC6, AC32 | Leonardo | Closed (2026-12-09): sì |
| 7 | Per un cliente che non esiste, «Cliente non trovato» con «Torna a Clienti» al posto della pagina d'errore di oggi? Il catalogo approvato il 2026-12-08 mostrava la pagina d'errore; la domanda 4 riguardava solo la lettura fallita. Default: sì. | AC30 | Leonardo | Closed (2026-12-09): sì |
| 8 | La larghezza minima garantita è 1024 px o 768 px? Default: 1024 px. | AC15, AC16, Constraints | Leonardo | Closed (2026-12-09): 1024 px |
| 9 | La revisione UI propone gli avvisi in basso al centro, perché in basso a destra coprono «Commenta». AC8 di [[specs/crm/toast-sonner/SPEC]] li tiene in basso a destra, e Omar ha accettato il limite il 2026-11-04. Si riapre quella decisione? Default: no, restano in basso a destra. | Non-Goals | Leonardo, Omar | Closed (2026-12-09): no, restano in basso a destra |
| 10 | Il bordo dei campi ha contrasto 1,53:1 (serve 3:1). Si corregge qui o nel design system? Default: nel design system, come debito. | Non-Goals | Leonardo | Closed (2026-12-09): debito del design system |
| 11 | Le correzioni delle revisioni (modifica 11 del Context: link «Clienti», Esc che non esce da un campo, focus sul titolo, elenco delle note con il Tab, AC34 e AC35) e l'operatore in cima anche sotto i 1280 px rientrano nell'eccezione a R6? Le due righe di AC35 sulla barra laterale cambiano tutte le pagine. Default: sì, perché non cambiano dati né regole e servono a tastiera e lettori di schermo. | Constraints, AC4, AC5, AC7, AC28, AC34, AC35 | Leonardo | Closed (2026-12-09): sì, tutte |

---

## Decision Log

| Decision | Rationale |
|----------|-----------|
| Variante A del prototipo: pagina intera, tre colonne (Leonardo, 2026-12-08). Scartate la B (tre colonne nel pannello all'80%) e la C (banda dello stato del cliente in alto, anagrafica in sola lettura). | Nella pagina intera ogni colonna ha spazio, e la tabella delle pratiche resta una tabella. Nel pannello all'80% le pratiche dovevano diventare un elenco. |
| Le sezioni e i loro titoli restano quelli di oggi: Anagrafica, Stato del cliente, Pratiche Cliente, Note (Leonardo). | Cambia la disposizione, non i nomi che gli operatori conoscono. «Contatto attivo» come titolo non era chiaro. |
| I quattro titoli compaiono sempre, anche a sezione vuota. | Con le colonne fisse una sezione senza titolo lascerebbe un buco senza nome; oggi un cliente senza pratiche o senza chat non ha i titoli «Pratiche Cliente» e «Note». |
| Tre colonne da 1280 px in su; il prototipo diceva 1100. Colonna sinistra fra 280 e 320 px, destra fra 300 e 360 px, centrale il resto. | Il prototipo aveva una barra laterale di 200 px. Con quella vera di 228 px, a 1100 px la colonna centrale resterebbe sotto i 250 px. |
| Il riquadro dell'alert è in sola lettura (Leonardo). | AC65 di [[specs/crm/sezione-contatti/SPEC]]: stato, priorità e alert si cambiano solo dal dettaglio del contatto. |
| Il badge della blacklist non compare per i clienti non in blacklist (Leonardo, commento sul prototipo). Per i clienti in revisione compare (Leonardo, domanda 3). Ogni badge ha un nome accessibile. | «Non in blacklist» accanto a ogni nome non dice niente a chi chiama. La revisione segue il dettaglio del contatto, che nasconde il badge solo ai clienti non in blacklist. Il nome accessibile chiude il debito del badge fatto solo di un'icona. |
| Titolo «Cognome Nome», con «Cliente senza nome» quando mancano entrambi. | È la forma del dettaglio del contatto, la pagina più vicina a questa. |
| «Chiudi» ed Esc restano come la X e l'Esc del pannello di oggi. | Gli operatori li usano già, e tornano dove erano, anche al dettaglio del contatto. |
| Note non si comprime più. | Con la colonna dedicata comprimerla lascerebbe la colonna vuota e nasconderebbe il campo per scrivere. |
| L'operatore e le sue azioni restano in Anagrafica, ma a ogni larghezza vanno in cima, prima di «Nome», separati da una linea di 1 px (`--color-border`) con 12 px di spazio sopra (Leonardo, 2026-12-09, primo giro delle revisioni, da 1280 px; sotto i 1280 px la stessa posizione approvata con la domanda 11). | In fondo a una colonna stretta «Assegna a te» stava a 949 px dall'alto, fuori vista a ogni misura dei portatili. In cima sta a 208 px. Il prototipo lo sposta solo a vista e da 1280 px; nella pagina vera anche la tastiera e il lettore di schermo ci arrivano per primi, e sta in cima a ogni larghezza, così l'ordine a vista e quello del Tab coincidono (AC18). |
| Le pratiche, in una colonna stretta di meno di 680 px, sono un elenco: ID come link e badge del prodotto, poi «<Stato> · Liquidazione <gg/mm/aaaa> · <Ruolo>» attenuati. Da 680 px c'è la tabella di oggi (Leonardo, 2026-12-09, primo giro delle revisioni). | Con la barra laterale aperta la colonna centrale è larga 362 px a 1280, 448 a 1366 e 522 a 1440, e la tabella mostrava intero solo l'ID. La tabella torna da 680 px di colonna: a 1024 px (sezioni impilate) e dalla finestra di 1630 px con la barra aperta, 1466 px con la barra chiusa. Nell'elenco si leggono tutti i dati senza scorrere, e ogni pratica si apre da tastiera. |
| Dopo un «Crea contatto» in conflitto la scheda mostra il contatto del collega e il focus va su «Gestisci contatto» (Leonardo, 2026-12-09, primo giro delle revisioni). | È quello che il codice di oggi fa già dopo l'aggiornamento. Il prototipo lo mostrava male, con «Crea contatto» rimasto lì. |
| Misure di collaudo dei portatili: 1280 × 585, 1366 × 657 e 1536 × 730 al posto di 1280 × 800 (Leonardo, 2026-12-08). | Gli operatori usano molto il portatile. Su un Full HD al 150% la pagina ha 585 px di altezza, non 800. |
| Disposizione del prototipo, approvata con il catalogo degli stati (Leonardo, 2026-12-08). **Intestazione:** una riga alta 51 px con «Clienti ›», il titolo e il badge, e «Chiudi» con la X a destra. **Colonne:** larghe `minmax(280px, 320px)`, il resto, e `minmax(300px, 360px)`. **Anagrafica:** da 1280 px su una colonna, con le coppie Nome/Cognome, CAP/Comune, Provincia/Sede e Ambito/Provenienza affiancate. **Stato del cliente:** i quattro campi su due colonne sotto i 560 px di colonna, su quattro sopra. **Note:** l'elenco occupa tutta l'altezza che resta (229 px a 1280 × 585, 301 a 1366 × 657), e il campo per scrivere è alto 56 px. | Con queste misure le tre colonne entrano nei portatili, e i titoli delle quattro sezioni si vedono all'apertura. Con i quattro campi su quattro colonne, a 1280 px Stato del cliente si sovrapponeva. |
| Il riquadro dell'alert usa i toni ambra (`tag-amber`) e dice «Alert di <giorno della settimana> <giorno> <mese> alle ore <hh:mm>» nel fuso di Roma; sotto c'è il messaggio, che va a capo anche nelle parole lunghe. | È l'avviso di una scadenza, non un errore. |
| Per un cliente che non esiste, «Cliente non trovato» al posto della pagina d'errore approvata nel catalogo degli stati (revisione UX; Leonardo, 2026-12-09, domanda 7). | La pagina d'errore offre «Riprova», che per un cliente cancellato non serve a niente. |
| Il badge della blacklist ha il testo, «In blacklist» o «Blacklist in revisione», non solo l'icona (Leonardo, 2026-12-08, catalogo degli stati). | Un'icona da sola non dice che cosa significa. |
| AC29 sotto i 1280 px: restano ferme l'intestazione, Anagrafica e Stato del cliente; Pratiche Cliente e Note seguono l'altezza dei dati (Leonardo, 2026-12-09, durante la revisione). | Impilate, Note sta sotto Stato e Pratiche, alte quanto i dati che la pagina aspetta: a 1024×768 Note si sposterebbe da −242 px (nessun contatto) a +342 px (molte pratiche), e nessuna disposizione lo evita senza rompere l'ordine (AC15) o i 16 px fra le sezioni (AC16). Lo scheletro ha le altezze del cliente più comune (contatto con alert, tre pratiche), per cui quel caso non si muove; da 1280 px non si muove niente. |
