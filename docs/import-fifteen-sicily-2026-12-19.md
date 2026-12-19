# Fifteen Sicily listings — 2026-12-19

Imported from the fifteen numbered HAR files supplied by the user and verified against the corresponding Immobiliare.it listing URLs. The HAR captures, cookies and request headers are not committed. Each `data/import/properties/<slug>/listing.json` records its canonical source URL and the mapping from downloaded gallery photos to their source URLs.

| HAR | Listing ID | Photos | Note |
| --- | --- | ---: | --- |
| 1.har | 134480035 | 15 | Alcamo Marina house |
| 2.har | 132072840 | 58 | Acireale apartment |
| 3.har | 116234561 | 7 | Source summary and narrative disagree about floor and unit layout |
| 4.har | 134444683 | 22 | Mascali apartment |
| 5.har | 135653785 | 10 | Source states 298 m² dwelling, 1,150 m² grounds and 413 m² commercial area |
| 6.har | 134071433 | 18 | Cefalù rural house |
| 7.har | 128105948 | 23 | Augusta villa; bathroom count differs in summary and narrative |
| 8.har | 133689108 | 29 | Vaccarizzo two-unit villa |
| 9.har | 122780764 | 33 | Cefalù historic-centre apartment |
| 10.har | 119219641 | 49 | Cefalù villa |
| 11.har | 130162356 | 31 | Lascari villa |
| 12.har | 132860080 | 29 | Aci Castello apartment |
| 13.har | 133843204 | 41 | Sant'Agata li Battiati villa |
| 14.har | 135100675 | 108 | Altavilla Milicia four-unit villa |
| 15.har | 132533830 | 54 | Misilmeri villa |

All 15 source pages were accessible via the browser-facing source reader on 2026-12-19. HAR 3 and 5 did not contain full listing HTML, so their property metadata was checked against the live pages. Available photos from those captures were used. All 527 gallery images are local. Price, area, room counts, region, city, property type and applicable amenity filters are set on each property. The existing source-status cron is configured daily, but persistent production checks have not been verified. A separate weekly GitHub monitor checks every source-linked property in the bundled inventory and proposes a reviewed inventory change after an explicit sold notice or two confirmed unavailable responses at least 24 hours apart. Automated requests currently receive 403 from Immobiliare.it, so the monitor reports an inconclusive result and does not trigger a false sold banner.
