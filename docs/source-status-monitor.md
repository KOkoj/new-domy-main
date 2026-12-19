# Controllo degli annunci originali

## Controllo settimanale senza accesso al team Vercel

Il workflow GitHub `.github/workflows/weekly-source-status.yml` controlla ogni
lunedì tutti gli annunci disponibili in `data/local-properties.json` che hanno
un URL originale supportato. Non richiede una lista fissa: i nuovi annunci
entrano nel controllo quando vengono aggiunti all'inventario. Gli annunci già
venduti o riservati vengono saltati; le schede senza URL originale e gli URL
non supportati vengono elencati nel resoconto, senza inventare uno stato. Al
19 dicembre 2026 l'inventario contiene 248 schede, 236 disponibili con fonte
verificabile, 5 disponibili senza URL e 7 già vendute. Le 225 schede dell'API
pubblica sono tutte presenti nell'inventario.

Il workflow usa solo il token temporaneo che GitHub fornisce: non richiede un
posto nel team Vercel né nuove credenziali. Può anche essere avviato a mano da
GitHub Actions. Un artefatto JSON conserva l'esito di ogni scheda per 90 giorni.

Quando la fonte mostra esplicitamente «venduto», oppure restituisce 404/410 in
due controlli distanti almeno 24 ore, il workflow propone il cambiamento in una
pull request. La revisione e il merge su `master` pubblicano il banner tramite
la normale integrazione GitHub–Vercel. Il primo 404/410 viene conservato nel
file di inventario tramite pull request; senza il merge di questa prima
conferma, il controllo successivo non può certificare la seconda. Un blocco
403, un captcha o un errore di rete non alterano lo stato dell'annuncio.
La creazione automatica della pull request dipende dall'impostazione GitHub
«Allow GitHub Actions to create and approve pull requests»; l'account usato
per questa verifica non ha i permessi per leggerla. Se è disattivata, il
workflow lascia il branch proposto e segnala l'errore nel log.

Il 19 dicembre 2026, le 15 richieste automatiche dei primi annunci importati
hanno ricevuto 403 da Immobiliare.it. Il workflow segnala come fallito un giro
in cui tutte le fonti controllabili risultano inconcludenti, così il mancato
controllo resta visibile in GitHub Actions. Finché il portale blocca le
richieste automatiche, questa soluzione non può certificare che un annuncio
sia stato rimosso; in tal caso serve una verifica umana della pagina o una
fonte autorizzata. Non si deduce la vendita dalla sola assenza nei risultati
di ricerca.

La prima scansione dell'intero inventario il 19 dicembre 2026 ha controllato
236 fonti: 235 risposte inconcludenti (soprattutto 403) e un 404 per l'annuncio
Rightmove di Sommocolonia, Barga. Il 404 è stato registrato come prima
conferma `unavailable`; lo stato pubblico resta `available` in attesa di una
seconda conferma almeno 24 ore dopo.

## Cron Vercel esistente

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
