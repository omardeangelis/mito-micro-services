---
domain: crm
type: spec
status: implemented
links:
  - "[[specs/crm/pagina-errore/FLOW]]"
  - "[[specs/crm/pagina-errore/STATES]]"
  - "[[personas]]"
  - "[[chore/motion]]"
  - "[[specs/crm/pagina-errore/PLAN]]"
  - "[[specs/crm/pagina-errore/REPORT]]"
created: 2026-12-09
updated: 2026-12-09
---

# Spec: Pagina di errore «Ops»

## User input

> /prototype della pagina di errore, che ora è troppo scarna.
> Voglio qualcosa che sia da 2027, magari con qualche animazione

> non mi piaciono. Fai altri tre varisanti. usa meno testo

> Tengo Ops

Risposte date durante la run di `prototype` e la stesura (scelte tra opzioni proposte):

- Mappa degli stati: «Sì, mappa gli stati»; lista: «Costruisci la lista»; S4: «Sì»; S6: «Sì, da sola»; S7 e S8: «Sì, Ops. per tutti»; stati: «Approva gli stati».
- Modifiche dopo le revisioni: «3 · Offline senza dinosauro», «2 · Copia con sola icona»; poi «Approva e apri la spec».
- Decisioni P2 delle revisioni: «Tieni D5 e D6» (lo stato di accesso negato e i testi coerenti).

---

## Context

La pagina che `apps/web` mostra quando una pagina non si può disegnare è oggi una riga («C'è stato un errore Temporaneo») e un pulsante Riprova, uguale per ogni causa. La pagina è montata in due punti: come errore della rotta radice (`RouteError`, che ricarica) e come ripiego del `Sentry.ErrorBoundary` che avvolge tutta l'app (`main.tsx`, che oggi rifà lo stesso albero). La sostituisce la pagina «Ops», scelta dall'utente tra sei varianti: la parola «Ops.» su un campo scuro a puntini, una riga che dice che cosa è successo e le azioni utili per quel caso.

È per tutte le persone del gestionale ([[personas]]): **Operatore**, che non è abituato a un CRM e deve capire cosa fare senza leggere; **Admin**; **Rosario (proprietario)**. Lavorano solo da PC fisso; la larghezza telefono resta coperta perché la pagina non deve rompersi. Il codice dell'errore serve al passaggio tra chi è bloccato e chi lo assiste.

Prototipo di riferimento, spostato fuori dal repo: `/Users/leonardodemarco/Projects/lavoro/_parcheggio/pagina-errore-prototipo/pagina-errore/` (stati approvati in `STATES.md`, modifiche in `CHANGES.md`). Si riapre su `/_dev/pagina-errore?state=<id>` dopo averlo rimesso in `apps/web/src/routes/dev/pagina-errore/` e aggiunto la rotta di `ROUTE.txt`.

- Revisione UX (`ux-advisor`), 2026-12-09, due giri: **proceed with decisions**.
- Revisione UI (`ui-reviewer`), 2026-12-09, due giri: **proceed with decisions**.
  - Motore: Chromium 153 (HeadlessChrome), con agent-browser 0.27 e axe-core 4.14.
  - Larghezze da 280 a 1537 px, più i landscape 667×375, 844×390 e 568×320.
  - Viewport bassi 320×256, 280×300 e 360×240, e la dimensione del testo della radice a 1,25×.

---

## Non-Goals

- La pagina 404 (`NotFound`): resta com'è.
- L'errore della sezione Contatti (`ContactsError`, su `/dashboard/contatti/*`): tiene il suo, anche quando riceve `Unauthorized` (oggi senza «Accedi», vedi Technical Notes).
- Il `global-error` dell'app Next.js, che sta per essere spenta.
- Tornare alla pagina di partenza dopo l'accesso da S8: il login porta sempre a `/dashboard` e lo decide il server.
- Un tema chiaro della pagina: la pagina ha un solo aspetto, scuro.
- Un ricaricamento automatico con conto alla rovescia in S7: proposto dal verificatore della spec, non chiesto.

---

## Acceptance Criteria

- **AC1.** Ogni errore che arriva all'errore della rotta radice o al ripiego del `Sentry.ErrorBoundary` mostra la pagina Ops:
  - campo scuro a puntini con il bagliore indaco;
  - la parola «Ops.» con il punto colorato;
  - sotto, la riga e le azioni dello stato (AC3, AC4);
  - il codice dell'errore, negli stati che lo hanno (AC6).

  Colori e misure sono quelli del Decision Log; i testi sono quelli di AC3 e AC4.
- **AC2.** Il movimento è quello del Decision Log: le lettere di «Ops.» entrano una dopo l'altra con la molla, poi pulsanti e codice salgono. Con `prefers-reduced-motion: reduce` niente si sposta e niente gira: ogni entrata diventa una dissolvenza di 200 ms, le lettere non ondeggiano e l'icona di Riprova resta ferma.
- **AC3.** La pagina sceglie titolo (letto per primo, non visibile), riga e azioni dal tipo di errore. Quando un errore rientra in più tipi, prevale S6. Ecco cosa vede la persona e cosa può fare:
  - **S1, errore generico** (un'eccezione nel disegno, o qualsiasi errore che non rientra nei casi sotto):
    - titolo «Qualcosa si è inceppato», riga «Qualcosa si è inceppato.»;
    - Riprova e Home; codice.
  - **S5, servizio irraggiungibile** (`ApiUnavailable`):
    - titolo «Servizio non raggiungibile», riga «Il servizio non risponde.», con la stessa parola del toast di `ApiUnavailable`;
    - Riprova e Home; codice.
  - **S6, offline** (un errore qualsiasi mentre `navigator.onLine` è falso, compreso un pezzo dell'app che non si scarica):
    - titolo «Sei offline», riga «Sei offline: riprovo appena torna la rete.»;
    - solo Riprova, niente Home e niente codice.
    - Se `navigator.onLine` è ancora falso, Riprova non ricarica: l'indirizzo resta quello dell'app, il focus resta su Riprova (che non si disabilita) e la riga viene annunciata di nuovo.
    - Se è vero, Riprova ricarica la pagina.
    - All'evento `online` la pagina passa per S3 e si ricarica da sola.
  - **S7, versione nuova** (un pezzo dell'app che non si scarica dopo un rilascio, mentre si è online):
    - titolo «Nuova versione disponibile», riga «C'è una versione nuova.»;
    - pulsante «Aggiorna», che ricarica, e Home; nessun codice.
  - **S8, sessione scaduta o account non utilizzabile** (`Unauthorized`, `NotAnOperator`, `OperatorDisabled`, quindi anche un utente disattivato):
    - titolo «Sessione scaduta», riga «La sessione è scaduta.»;
    - solo «Accedi»; nessun codice.
  - **S9, accesso negato** (`NotAdmin`):
    - titolo «Accesso negato», riga «Non hai accesso a questa pagina.»;
    - solo Home; nessun codice e nessun Riprova.
- **AC4.** Riprova, Aggiorna e il loro esito:
  - **S2, in corso**: alla pressione Riprova si disabilita e le lettere ondeggiano finché la pagina non si scarica; un doppio clic fa un solo tentativo.
  - In S1, S4, S5 e S7, Riprova e Aggiorna ricaricano la pagina e non mostrano mai «Di nuovo online.».
  - Il Riprova del ripiego del `Sentry.ErrorBoundary` ricarica la pagina come quello della rotta, invece di rifare lo stesso albero.
  - **S3, «Di nuovo online.»**, con il punto verde: solo in S6, all'evento `online`. Resta per almeno 300 ms, poi la pagina si ricarica.
  - **S4, l'errore continua**: si apre quando una ricarica dello stesso indirizzo nella stessa scheda finisce di nuovo in S1, S5 o S7. Per «stesso indirizzo» contano percorso e query, non l'hash.
    - Vale in entrambi i punti di montaggio.
    - Titolo «L'errore continua», riga «Non si risolve: manda il codice all'assistenza.».
    - Riprova (ricarica) e Home, e il codice come terzo pulsante accanto a loro; da 280 a 409 px il codice va a capo sotto.
    - Senza codice (AC6) la riga è «Non si risolve: avvisa l'assistenza.» e il terzo pulsante non c'è.
    - Due fallimenti di fila della stessa rotta che non si scarica mostrano S4, non «Aggiorna».
    - S6, S8 e S9 non toccano il conteggio. Il conteggio si azzera quando si arriva senza errore a un indirizzo diverso, oppure quando la stessa pagina resta su 10 secondi senza errore; chiudere la scheda lo azzera sempre.
- **AC5.** Home apre `/dashboard` e Accedi apre `/login`, come pagine nuove, anche dal ripiego del `Sentry.ErrorBoundary`, che sta fuori dal router.
- **AC6.** Negli stati con il codice (S1, S2, S4, S5), il codice è l'id dell'evento Sentry mandato per quell'errore, accorciato alle prime 8 cifre esadecimali e mostrato in maiuscolo in due gruppi da 4 (es. `7F3A-2C91`).
  - L'evento porta il tag `error_code` con esattamente la stringa mostrata, così chi assiste lo trova cercando `error_code:<codice>` in Sentry.
  - Quando Sentry è disattivato (nessun DSN) o non ha dato un id per l'evento, la pagina non mostra nessun codice.
- **AC7.** Il codice nell'angolo (S1, S2, S5) non copre nessun pulsante a nessuna dimensione da 280×256 in su (Chromium).
  - Sta sotto le azioni, nel flusso della pagina: in basso a sinistra a 24 px dai bordi quando la finestra è più alta del contenuto, subito dopo il contenuto, a 24 px dal bordo sinistro, quando non lo è.
  - In S4 sta accanto alle azioni (AC4).
  - Nel prototipo era fissato in basso a sinistra e a 320×256 copriva Riprova per 45,6×24 px.
- **AC8.** Un clic sul codice lo copia (Chromium, da 280 a 1537 px).
  - Il testo visibile resta sempre il codice.
  - Solo quando la copia riesce, l'icona Copia diventa una spunta della stessa misura per 1,6 s, e «Codice copiato» viene annunciato in una regione di stato.
  - Pulsanti e righe non cambiano posto.
  - Se la copia fallisce non compaiono né la spunta né l'annuncio, e il codice resta selezionato, da copiare a mano.
  - Il nome accessibile del pulsante contiene il testo visibile.
- **AC9.** Accessibilità del compito:
  - all'apertura, compresa quella dopo una ricarica, il focus va sul titolo della pagina;
  - l'ordine del Tab è: azioni, poi codice.
- **AC10.** Correzioni meccaniche dalla revisione UI (Chromium, da 280 a 1537 px e a 320×256):
  - le icone dei pulsanti sono nascoste ai lettori di schermo in tutti gli stati;
  - il codice è un bersaglio alto almeno 24 px;
  - quando il contenuto supera l'altezza della finestra, l'anello di focus di ogni controllo resta intero e non coperto, e «Ops.» non tocca il bordo alto.
- **AC11.** Nessuno scroll orizzontale né testo tagliato in nessuno stato da 280 a 1537 px, anche con la dimensione del testo della radice a 1,25× (Chromium).

---

## Constraints

- Solo `apps/web`. La pagina vive anche fuori dal router (ripiego del boundary in `main.tsx`): non può dipendere dal contesto del router né dai dati.
- Contrasto misurato in revisione, da mantenere: riga ≥ 6,16:1, Home 6,81, codice 4,98, anello di focus 6,65 contro il fondo.
- Da verificare a mano con VoiceOver e Chrome:
  - `S1` aperta da zero: atteso che venga letto il titolo senza premere tasti, e che il Tab porti a Riprova.
  - `S6`: VO+Spazio su Riprova due volte di fila: atteso che la riga venga letta entrambe le volte e che il cursore resti su Riprova.
  - Copia del codice due volte di fila, a distanza di più di 1,6 s: atteso «Codice copiato» letto ogni volta.
- Da verificare a mano su dispositivo (iPhone, Safari): aprire `S1`, scorrere per mostrare e nascondere la barra inferiore, poi ruotare in orizzontale. Atteso: il codice resta intero, sopra la barra e lontano dall'indicatore home, e si tocca senza aprire la barra.

---

## Technical Notes

- **Movimento:** in CSS, perché il progetto non ha una libreria di movimento ([[chore/motion-stack]]). Le classi di `tw-animate-css` non si fermano da sole con il movimento ridotto: ogni animazione della pagina vuole la sua regola `prefers-reduced-motion`. Le durate oltre i ~300 ms del prodotto (760 ms delle lettere, 520 ms di pulsanti e codice) vanno registrate come eccezione in [[chore/motion]].
- **Già rotto intorno alla pagina:**
  - `ContactsError.tsx` (33–43): con `Unauthorized` dice «Non è stato possibile caricare i contatti» e riprova lo stesso indirizzo;
  - `LoginForm.tsx` (31, 42): dopo l'accesso porta sempre a `/dashboard`.
- **Sentry:**
  - oggi `RouteError` cattura l'errore dentro un effetto, dopo il primo disegno, quindi l'id dell'evento arriva dopo che la pagina è comparsa (AC6);
  - è attivo solo con il DSN (`lib/sentry.ts`, `enabled: dsn !== undefined`);
  - offline il trasporto predefinito non manda l'evento, per questo S6 non ha codice.
- **Offline:** in `apps/web` non c'è service worker, quindi offline una ricarica apre la pagina di errore del browser. Per questo esiste la regola di S6 in AC3.
- **Errori dichiarati:** arrivano alla rotta attraverso `routeErrorWhenEmpty` (`api/queryClient.ts`): una query senza dati lancia il suo errore alla rotta. Il backend può rispondere `OperatorDisabled` (`packages/server/src/services/auth/actor.ts:44`), oppure `Unauthorized` quando la sessione di un utente disattivato non si legge più: per questo i due casi stanno insieme in S8.
- **Cosa finge il prototipo:**
  - l'id dell'errore (`7F3A-2C91`);
  - il tentativo, che è un timer e in S4 resta nella stessa pagina invece di ricaricare;
  - il tipo di errore, scelto con `?state=`;
  - il conteggio di S4, che non usa `sessionStorage`;
  - l'offline, che è lo stato forzato e non `navigator.onLine`.

  Il prototipo fa anche ancora girare l'icona con il movimento ridotto e mostra il codice in S6: la spec decide diversamente (Decision Log).

---

## Open Questions

| # | Question | Affects | Owner | Status |
|---|----------|---------|-------|--------|
| 1 | A chi manda il codice un operatore, cioè chi è «l'assistenza»? Default: la riga dice «assistenza», senza nomi. | AC4 | Leonardo | Open |
| 2 | Il conteggio di S4 si azzera solo quando una pagina si disegna, o anche dopo un certo tempo? | AC4 | Leonardo | Resolved 2026-12-09: altro indirizzo senza errore, o 10 s sulla stessa pagina senza errore (Decision Log) |
| 3 | Il titolo del documento cambia con lo stato? Default: «<titolo dello stato> · Mito CRM». | AC3 | Leonardo | Open |
| 4 | Riga (15 px) e pulsanti (14 px) seguono la dimensione del testo del browser? Default: restano in px come nel resto dell'app; lo zoom funziona. | AC1 | Leonardo | Open |
| 5 | Come si riconosce un pezzo dell'app che non si scarica dopo un rilascio, distinto da un bug? Default: l'errore di import dinamico delle rotte `lazy` (e l'evento `vite:preloadError`). | AC3 | Leonardo | Open |

---

## Decision Log

| Decision | Rationale |
|----------|-----------|
| Variante «Ops» tra sei proposte in due giri (Aurora, Diagnosi, Filo; Ops, Sfera, Comando) | Scelta dall'utente: «Tengo Ops», dopo aver chiesto meno testo |
| Campo `oklch(15% 0.02 272)`, puntini `oklch(100% 0 0 / 0.14)` da 1 px ogni 24 px con maschera ellittica 55%×50%, bagliore radiale `oklch(55% 0.2 272 / 0.35)` su 70vmin | Aspetto del vincitore |
| «Ops.» in Geist Variable 750, `clamp(104px, 21vw, 248px)`, interlinea 0,9, spaziatura -0,065em; punto `oklch(72% 0.17 272)`, verde `oklch(78% 0.17 152)` in S3 | Aspetto del vincitore |
| Riga 15 px `oklch(75% 0 0)` a 28 px dalla parola | A 16 px toccava la gamba della «p» a 1440 px (stati approvati) |
| Pulsanti a pillola alti 40 px, 18 px di padding, 14 px/550: primario `oklch(98% 0 0)` con testo `oklch(15% 0.02 272)`, ghost `oklch(78% 0 0)`, contorno (codice in S4) `inset 0 0 0 1px oklch(100% 0 0 / 0.22)`; focus 2 px `oklch(78% 0.12 272)` a 3 px | Aspetto del vincitore |
| Codice: mono 12 px `oklch(60% 0 0)` | Aspetto del vincitore |
| Entrata delle lettere: `translateY(0.32em) rotate(-8°, 6°, -4°, 0°)` + opacità → riposo, 760 ms con la molla `linear(0, 0.06, 0.22 8%, 0.62 18%, 0.92 28%, 1.04 36%, 1.06 42%, 1.03 52%, 1 62%, 0.995 75%, 1)`, 100 ms di ritardo e 55 ms tra una lettera e l'altra | Linea di movimento del vincitore. Oltre i 300 ms perché sono glifi grandi, con molto spostamento, una volta sola per errore |
| Pulsanti e codice: `translateY(10px)` + opacità, 520 ms `cubic-bezier(0.16, 1, 0.3, 1)`, dopo le lettere | Linea di movimento del vincitore. Curva ripida: il grosso del movimento finisce entro ~250 ms; entrata di pagina, una volta sola |
| In corso: le lettere ondeggiano di `-0.07em` in 900 ms `cubic-bezier(0.65, 0, 0.35, 1)` a ciclo, 90 ms tra una lettera e l'altra; l'icona gira 800 ms lineare. Punto verde in 300 ms `ease-out`, riga nuova con `translateY(4px)` + opacità in 240 ms | Linea di movimento del vincitore |
| All'apertura la riga sale con pulsanti e codice (`translateY(10px)` + opacità, 520 ms; ritardo `80ms + i·60ms`: 380 ms la riga, 440 i pulsanti, 560 il codice); lo scambio di 240 ms vale solo quando la riga cambia, in S3 (prima, nel prototipo: la riga compariva a 0 ms, prima della parola) | `design-engineer` in `create-plan`; detto all'utente come assunzione, nessuna obiezione |
| Movimento ridotto: dissolvenze di 200 ms, niente onda, icona ferma (prima, nel prototipo: icona a 2,4 s) | Il progetto ferma gli spinner con il movimento ridotto ([[chore/motion]]) |
| S4 mostra il codice accanto ai pulsanti | Needs you 1, scelta dell'utente |
| S6 si ricarica da sola all'evento `online` | Needs you 2, scelta dell'utente |
| S7 tiene «Ops.» con «C'è una versione nuova.» e «Aggiorna» | Needs you 3, scelta dell'utente |
| S8 ha solo «Accedi» verso `/login` | Needs you 4, scelta dell'utente |
| S7 e S8 senza codice | Non c'è un guasto da segnalare (stati approvati) |
| Offline Riprova non ricarica, ripete la riga e tiene il focus, e Home è nascosta (prima, nel prototipo: ricaricava e mostrava Home) | Modifica approvata (revisione UX): da offline si finiva sulla pagina di errore di Chrome |
| Il testo del codice resta fisso e l'icona Copia diventa una spunta della stessa misura (prima: «copiato ✓», con il pulsante che passava da 128,5 a 106,5 px) | Modifica approvata (revisione UI): cambiavano il nome accessibile e la posizione dei pulsanti |
| Correzioni meccaniche già nel prototipo approvato: focus sul titolo all'apertura, `aria-hidden` sulle icone, codice alto 24 px (`px-1` → `px-1 py-1`), `py-6` sul contenitore | Approvate con il vincitore modificato |
| «Di nuovo online.» solo in S6 al ritorno della rete (prima: dopo ogni Riprova riuscito) | Revisione UX: `reload()` scarica la pagina subito, e dopo un bug nessuno era offline |
| Riprova in S6 legge `navigator.onLine`: se c'è rete ricarica | Revisione UX, secondo giro: se l'evento `online` va perso la persona resta bloccata |
| Il Riprova del ripiego del boundary ricarica (prima, negli stati approvati: azzerava l'errore e rifaceva lo stesso albero) | Revisione UX: un errore che si ripete tornava identico all'infinito |
| Riga di S4: «Ancora niente.» → «Non si risolve: manda il codice all'assistenza.»; il conteggio vale per S1, S5 e S7 e per il boundary | Revisione UX: il codice senza un'istruzione non dice cosa farne |
| S4 ricarica come gli altri stati, quindi si apre con il focus sul titolo (nel prototipo restava nella stessa pagina) | Verificatore della spec: S4 si raggiunge solo con una ricarica |
| Riga di S5: «Il server non risponde.» → «Il servizio non risponde.»; titolo di S5: «Server non raggiungibile» → «Servizio non raggiungibile»; titolo di S1: «Errore temporaneo» → «Qualcosa si è inceppato» | Revisione UX, tenuta dall'utente: stessa parola del toast, e un bug non è «temporaneo» |
| La spunta della copia solo se la copia riesce | Revisione UX, tenuta dall'utente |
| Nuovo stato S9 «Non hai accesso a questa pagina.» per `NotAdmin`, solo Home | Revisione UX, tenuta dall'utente: Riprova risponderebbe sempre uguale |
| `NotAnOperator` e `OperatorDisabled` in S8 con «Accedi», non in S9 (la revisione li metteva in S9) | Verificatore della spec: ogni pagina fallisce, e Home riporterebbe a S9 senza uscita |
| S6 senza codice (prima, negli stati approvati: codice nell'angolo) | Verificatore della spec: offline l'evento non parte, quindi il codice non si troverebbe in Sentry |
| Codice nel formato `XXXX-XXXX` (le prime 8 cifre esadecimali dell'id, in maiuscolo) e tag `error_code` uguale alla stringa mostrata | Revisione UX e verificatore della spec: chi assiste deve trovare l'evento con una ricerca |
| Il conteggio di S4 si azzera arrivando senza errore a un indirizzo diverso o dopo 10 s senza errore sulla stessa pagina (prima: «una pagina che si disegna azzera il conteggio») | Scelta dell'utente in `create-plan`: gli errori dei dati arrivano dopo che la pagina ha disegnato lo scheletro, e con la regola di prima S4 non compariva quasi mai |
| Codice nel flusso della pagina invece che fissato nell'angolo | Revisione UI: sui viewport bassi (zoom al 400 %) copriva Riprova |
| In S4 il codice va a capo da 280 a 409 px (prima: 401) | adversarial-review, passaggio UI: Riprova, Home e il codice con i loro margini misurano 409,5 px in Chromium; l'andare a capo è un reflow corretto, solo il numero era sbagliato |
