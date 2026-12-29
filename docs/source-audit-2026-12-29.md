# Verifica fonti immobiliari — 29 dicembre 2026

## Metodo e limiti

L'inventario contiene 248 immobili: 241 `available` e 7 `sold`. La scansione HTTP ha provato 236 URL degli immobili disponibili: 235 risposte inconcludenti, quasi tutte HTTP 403, e una pagina attiva su Rightmove. Cinque immobili disponibili non hanno un URL sorgente. Un HTTP 403 non indica che un annuncio sia stato ritirato.

Il primo gruppo di 20 annunci è stato controllato anche con un lettore web. Una pagina leggibile conferma soltanto che il lettore dispone della scheda; la data dell'ultima acquisizione varia. Un errore del lettore resta inconcludente, perché può dipendere dal portale o dal lettore. Nessun annuncio di questo gruppo è stato confermato venduto.

| Immobile | Fonte | Esito |
| --- | --- | --- |
| Villa ad Avasinis | [132542708](https://www.immobiliare.it/annunci/132542708/) | Pagina leggibile |
| Rustico a Quiesa | [132061064](https://www.immobiliare.it/annunci/132061064/) | Pagina leggibile |
| Terratetto a Solaio | [127378181](https://www.immobiliare.it/annunci/127378181/) | Pagina leggibile |
| Casa a Pieve di Compito | [128377910](https://www.immobiliare.it/annunci/128377910/) | Pagina leggibile |
| Casa a Sommocolonia | [Rightmove 90676764](https://www.rightmove.co.uk/properties/90676764) | Pagina attiva anche via HTTP diretto; corretta la precedente segnalazione `unavailable` |
| Rustico a Valpromaro | [130818992](https://www.immobiliare.it/annunci/130818992/) | Pagina leggibile |
| Ex mulino a Valdottavo | [129179200](https://www.immobiliare.it/annunci/129179200/) | Pagina leggibile |
| Casa in pietra a Barga | [131030490](https://www.immobiliare.it/annunci/131030490/) | Pagina leggibile |
| Terratetto a Castelfiorentino | [127409419](https://www.immobiliare.it/annunci/127409419/) | Pagina leggibile |
| Terratetto a San Gimignano | [130641950](https://www.immobiliare.it/annunci/130641950/) | Inconcludente |
| Complesso rurale a Gambassi Terme | [131856320](https://www.immobiliare.it/annunci/131856320/) | Inconcludente |
| Villa a Gallicano | [129926896](https://www.immobiliare.it/annunci/129926896/) | Pagina leggibile |
| Villino a Parghelia | [121864762](https://www.immobiliare.it/annunci/121864762/) | Inconcludente |
| Villa a Capo Vaticano | [129581200](https://www.immobiliare.it/annunci/129581200/) | Inconcludente |
| Villa a Ricadi | [111400731](https://www.immobiliare.it/annunci/111400731/) | Inconcludente |
| Villa a Zambrone | [Idealista 31842425](https://www.idealista.it/immobile/31842425/) | Inconcludente |
| Terratetto a Santa Brigida | [129923294](https://www.immobiliare.it/annunci/129923294/) | Pagina leggibile |
| Appartamento a Massa Marittima | [129911682](https://www.immobiliare.it/annunci/129911682/) | Pagina leggibile |
| Bilocale a Tatti | [121291110](https://www.immobiliare.it/annunci/121291110/) | Inconcludente |
| Casa a Lamezia Terme | [91989868](https://www.immobiliare.it/annunci/91989868/) | Pagina leggibile |

## Caso Monopoli

La [fonte importata 113335747](https://www.immobiliare.it/annunci/113335747/) non è accessibile nel lettore. Esiste una [scheda successiva 122691602](https://www.immobiliare.it/annunci/122691602/) allo stesso indirizzo, ma le descrizioni disponibili sono discordanti: riportano la palazzina Camelia o Multivantage e periodi di multiproprietà diversi. Altri aggregatori mostrano ancora il testo dell'annuncio originario. Senza identificare la stessa unità e verificarne la disponibilità, lo stato resta `available` e il caso richiede verifica manuale.
