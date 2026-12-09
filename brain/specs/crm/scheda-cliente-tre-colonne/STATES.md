---
domain: crm
type: flow
links:
  - "[[specs/crm/scheda-cliente-tre-colonne/SPEC]]"
created: 2026-12-09
updated: 2026-12-09
ingested: false
last_ingested: null
---

# State matrix: Scheda cliente a tre colonne

> Mappa di [[specs/crm/scheda-cliente-tre-colonne/SPEC]]. Ogni stato cita un criterio di accettazione: il contratto è `SPEC.md`.
> Fonte: catalogo degli stati del prototipo, approvato da Leonardo il 2026-12-08, più gli stati che mancavano secondo le revisioni del 2026-12-09. Il prototipo (`VarianteA.tsx`, rotta `/_dev/scheda-cliente-prototipo`) è stato cancellato in T12, il 2026-12-09: ogni stato si apre sulla pagina vera, alla rotta di sviluppo della colonna «Reach it».

I percorsi in Source sono relativi a `apps/web/src/`. Le misure sono lo spazio della pagina nel browser.

| id | Action or region | State | Real trigger | Source | Widths | Criterion | Reach it |
|---|---|---|---|---|---|---|---|
| completo | Pagina | completa | `getCustomerById`, `getActiveTask`, `getContactById`, `getCustomerAlerts`, `getCustomerPractices`, `getChatMessagesById` | `routes/dashboard/customers/CustomerPage.tsx` | 1440, 1366, 1280, 1024 | AC12, AC13, AC26 | `/_dev/scheda-cliente/customer-1?state=completo` |
| caricamento | Pagina | caricamento, anche lento | lettura del cliente in corso | `CustomerPage.tsx` (`Skeleton`) | 1440, 1024 | AC29 | `/_dev/scheda-cliente/customer-1?state=caricamento` |
| non-trovato | Pagina | cliente che non esiste | `getCustomerById` → `null` | `CustomerPage.tsx` (`throw new Error`) | 1440 | AC30 | `/_dev/scheda-cliente/customer-1?state=non-trovato` |
| errore-lettura | Pagina | lettura fallita | `getCustomerById` → 500 o rete | `api/customer.ts`, `api/queryClient.ts` | 1440 | AC31 | `/_dev/scheda-cliente/customer-1?state=errore-lettura` |
| sessione-scaduta | Pagina | sessione scaduta a pagina aperta | «Salva» → 401, avviso «Sessione scaduta: accedi di nuovo» | `api/errors.ts:28-29` | 1440 | AC33 | `/_dev/scheda-cliente/customer-1?state=sessione-scaduta` (poi «Salva») |
| offline | Pagina | rete assente | `fetch` fallisce | `api/runtime.ts` | 1440 | AC33 | `/_dev/scheda-cliente/customer-1?state=offline` (la lettura fallisce come in `errore-lettura`: il backend finto non distingue la rete da un 500) |
| blacklist | Intestazione | cliente in blacklist | `blackListStatus: "blacklisted"` | `routes/dashboard/customers/_components/BlackListBadge.tsx` | 1440 | AC22 | `/_dev/scheda-cliente/customer-1?state=blacklist` |
| revisione | Intestazione | blacklist in revisione | `blackListStatus: "review"` | `BlackListBadge.tsx` | 1440 | AC23 | `/_dev/scheda-cliente/customer-1?state=revisione` |
| nome-lungo | Intestazione | nome lungo | `name` e `surname` lunghi | `@mito/contract/customer` | 1024, 1920 | AC3 | `/_dev/scheda-cliente/customer-1?state=nome-lungo` |
| senza-nome | Intestazione | cliente senza nome | `name` e `surname` nulli | `@mito/contract/customer` | 1440 | AC3 | `/_dev/scheda-cliente/customer-1?state=senza-nome` |
| senza-operatore | Anagrafica | cliente senza operatore | `operatorId: null` | `routes/dashboard/customers/detail/_components/CustomerForm.tsx:514-556` | 1440, 1280 | AC18 | `/_dev/scheda-cliente/customer-1?state=senza-operatore` |
| altro-operatore | Anagrafica, Stato del cliente | cliente di un collega, nessun contatto creabile | `operatorId` di un altro, `canCreateContact` falso | `CustomerCreateContact.tsx:96-99` | 1440, 1280 | AC11, AC18 | `/_dev/scheda-cliente/customer-1?state=altro-operatore` |
| admin | Anagrafica | vista ADMIN | `role: "ADMIN"` | `CustomerForm.tsx` (`showHandover`) | 1440 | AC18, AC25 | `/_dev/scheda-cliente/customer-1?state=admin` |
| salvataggio-fallito | Anagrafica | salvataggio fallito | `updateCustomer` → errore | `CustomerForm.tsx` (`onSubmit`) | 1440 | AC33 | `/_dev/scheda-cliente/customer-1?state=salvataggio-fallito` |
| rifiuto-assegnazione | Anagrafica | assegnazione o passaggio di consegne rifiutato | `CustomerAssignmentForbidden`, `HandoverSameOperator`, `CustomerUnassigned` | `api/errors.ts:40-55` | 1440 | AC33 | `/_dev/scheda-cliente/customer-1?state=rifiuto-assegnazione` (cliente senza operatore: «Assegna a te» risponde `CustomerAssignmentForbidden`) |
| uscita-con-modifiche | Uscita | uscita con modifiche non salvate | ogni navigazione che lascia la scheda con il form modificato o una nota scritta | nessuno: oggi non c'è | 1440, 1280 | AC32 | `/_dev/scheda-cliente/customer-1?state=uscita-con-modifiche` (poi l'azione) |
| esc-in-campo | Uscita | Esc con il focus in un campo | Esc in un `input` o `textarea` | oggi esce: `CustomerSheet.tsx` | 1440 | AC5 | `/_dev/scheda-cliente/customer-1?state=esc-in-campo` (poi l'azione) |
| alert-lungo | Stato del cliente | alert con messaggio lungo | `alert.message` lungo | `@mito/contract/task` (`OpenAlert`) | 1366, 1280 | AC17 | `/_dev/scheda-cliente/customer-1?state=alert-lungo` |
| alert-senza-messaggio | Stato del cliente | alert senza messaggio | `alert.message: null` | `OpenAlert` | 1440 | AC17 | `/_dev/scheda-cliente/customer-1?state=alert-senza-messaggio` |
| alert-scaduto | Stato del cliente | alert aperto già scaduto | scadenza dell'alert nel passato | `@mito/contract/task` (`OpenAlert`) | 1440 | AC17 | `/_dev/scheda-cliente/customer-1?state=alert-scaduto` |
| senza-alert | Stato del cliente | contatto senza alert | `task.alertId: null` | `CustomerContactSummary.tsx` | 1440 | AC17 | `/_dev/scheda-cliente/customer-1?state=senza-alert` |
| vuoto | Stato del cliente | nessun contatto, lo si può creare | nessun task attivo, `canCreateContact` vero | `CustomerCreateContact.tsx` | 1440, 1280, 1024 | AC19 | `/_dev/scheda-cliente/customer-1?state=vuoto` |
| crea-contatto-fallito | Stato del cliente | «Crea contatto» in conflitto con un collega | `createContact` → `ContactAlreadyActive` | `CustomerCreateContact.tsx:113-119` | 1440 | AC19 | `/_dev/scheda-cliente/customer-1?state=crea-contatto-fallito` |
| contatto-caricato | Pratiche Cliente | si può aggiungere una pratica | `toContactState(state) === "caricato"` | `CustomersPraticaSection.tsx:19-22` | 1440 | AC33 | `/_dev/scheda-cliente/customer-1?state=contatto-caricato` |
| senza-pratiche | Pratiche Cliente | nessuna pratica | `getCustomerPractices` → `[]` | `CustomersPraticaSection.tsx` | 1440, 1280 | AC9 | `/_dev/scheda-cliente/customer-1?state=senza-pratiche` |
| tante-pratiche | Pratiche Cliente | molte pratiche, colonna stretta o larga | `getCustomerPractices` con molte righe | `CustomerPraticaTable.tsx` | 1920, 1440, 1280, 1024 | AC20 | `/_dev/scheda-cliente/customer-1?state=tante-pratiche` |
| tante-note | Note | molte note | `getChatMessagesById` con `total` alto | `components/custom/notes/CustomerChat.tsx` | 1440, 1280 | AC27, AC28 | `/_dev/scheda-cliente/customer-1?state=tante-note` |
| chat-vuota | Note | chat senza note | `chatId` con zero messaggi | `CustomerChat.tsx` | 1440 | AC33 | `/_dev/scheda-cliente/customer-1?state=chat-vuota` |
| senza-chat | Note | cliente senza chat | `chatId: null` | `CustomerChatSection.tsx:28` | 1440 | AC10 | `/_dev/scheda-cliente/customer-1?state=senza-chat` |
| nota-non-inviata | Note | invio fallito | `sendMessage` → 500 | `CustomerChat.tsx:440-448` | 1366 | AC21, AC33 | `/_dev/scheda-cliente/customer-1?state=nota-non-inviata` |
| nota-non-eliminata | Note | eliminazione fallita | `deleteMessage` → errore | `CustomerChat.tsx:236-238` | 1440 | AC33 | `/_dev/scheda-cliente/customer-1?state=nota-non-eliminata` |
| chat-non-avviata | Note | chat che non si avvia | `startChat` → errore | `CustomerChat.tsx:534-541` | 1440 | AC33 | `/_dev/scheda-cliente/customer-1?state=chat-non-avviata` |
| autori-non-letti | Note | autori delle note non letti | `getOperatorById` → 500 | `CustomerChat.tsx` | 1440 | AC33 | `/_dev/scheda-cliente/customer-1?state=autori-non-letti` |
