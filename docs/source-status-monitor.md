# Controllo degli annunci originali

Il cron Vercel chiama `GET /api/cron/source-status` ogni giorno alle 03:00 UTC.
Gli annunci disponibili con URL di Immobiliare.it, Idealista, RisorseImmobiliari
e Rightmove sono distribuiti in due gruppi stabili: ogni annuncio viene quindi
controllato una volta ogni due giorni. L'endpoint richiede `CRON_SECRET` in
produzione; Vercel lo invia come bearer token.

Il controllo distingue i risultati:

- 200 con una vera pagina di annuncio: `active`, nessuna riapertura automatica.
- 404/410 o testo esplicito di annuncio non disponibile: `unavailable`. Solo una
  seconda conferma almeno 24 ore dopo cambia lo stato del sito in `sold`.
- Testo esplicito che l'immobile è venduto: `sold` immediatamente.
- 403, 429, captcha, errore di rete o pagina ambigua: `unknown`, senza banner.

La sparizione dell'annuncio non prova la compravendita; il banner `sold` indica
qui che la fonte originale non è più pubblicata, secondo la regola editoriale
richiesta. Gli esiti e la data del controllo vengono salvati nella riga
`local_properties` di Supabase, senza riscrivere il file in produzione. Per gli
annunci Sanity viene usato il token Sanity già configurato. La lettura pubblica
combina la scheda inclusa nel repository con il solo stato runtime del database.

L'admin può controllare un singolo URL con `POST /api/admin/source-status-check`
e `persist: false`; la conferma manuale usa `persist: true` e un `propertyId`.
Il cron restituisce conteggi `scanned`, `updated`, `unchanged`, `skipped`,
`unknown`, `blocked`, `errors` e lo `shard` giornaliero. Se tutti i controlli
sono inconcludenti, risponde 503 per rendere visibile il guasto nei log.

Verifica del 10 dicembre 2026: le richieste automatiche dirette a un annuncio
attivo di Immobiliare.it e a uno di Idealista hanno ricevuto entrambe 403,
come i due annunci segnalati dall'utente. Con questo blocco il cron può
registrare `unknown`, ma non può verificare in modo affidabile la rimozione
degli annunci su quei portali. Per ottenere la copertura automatica richiesta
serve una fonte autorizzata che restituisca lo stato delle schede, per esempio
accesso API dei portali o un feed concordato con le agenzie.
