// "Sicilské dobrodružství": Lucie Benešová documents buying a house in Sicily with Domy v Itálii.
// Chronological order: index 0 = díl 1 (oldest), last = newest. The hero card always shows the newest episode.
// Files live in public/hero-series/ (9:16, 720x1280, H.264 + AAC, faststart).
export const HERO_SERIES = [
  { n: 1, date: '2026-10-21', title: { cs: 'Začátek italského dobrodružství', it: "L'inizio dell'avventura italiana", en: 'The Italian adventure begins' } },
  { n: 2, date: '2026-10-28', title: { cs: 'Domeček, který očaroval', it: 'La casetta che ha incantato', en: 'The little house that charmed her' } },
  { n: 3, date: '2026-11-04', title: { cs: 'Prodej na poslední chvíli padl', it: "La vendita saltata all'ultimo", en: 'The sale fell through at the last minute' } },
  { n: 4, date: '2026-11-11', title: { cs: 'Hledání pokračuje v Patti', it: 'La ricerca continua a Patti', en: 'The search continues in Patti' } },
  { n: 5, date: '2026-11-18', title: { cs: 'Druhá cesta na Sicílii', it: 'Il secondo viaggio in Sicilia', en: 'Second trip to Sicily' } },
  { n: 6, date: '2026-11-25', title: { cs: 'Tři nemovitosti za jeden den', it: 'Tre immobili in un giorno', en: 'Three properties in one day' } },
  { n: 7, date: '2026-12-02', title: { cs: 'Další tři prohlídky ve Ficarře', it: 'Altre tre visite a Ficarra', en: 'Three more viewings in Ficarra' } },
  { n: 8, date: '2026-12-09', title: { cs: 'Myslím, že jsem ho našla', it: 'Credo di averla trovata', en: 'I think I found it' } },
  { n: 9, date: '2026-12-16', title: { cs: 'Stěhování a domeček je můj', it: 'Il trasloco e la casetta è mia', en: 'Moving in, the house is hers' } },
  { n: 10, date: '2026-12-23', title: { cs: 'Poslední díl první série', it: "L'ultima puntata della prima serie", en: 'The final episode of the first series' } },
].map((episode) => {
  const id = String(episode.n).padStart(2, '0')
  return { ...episode, src: `/hero-series/dil-${id}.mp4`, poster: `/hero-series/dil-${id}.webp` }
})

export const HERO_SERIES_NEWEST = HERO_SERIES.length - 1

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Formatted by hand so server and client always render the same string.
export function formatEpisodeDate(iso, language = 'cs') {
  const [y, m, d] = iso.split('-').map(Number)
  if (language === 'en') return `${d} ${MONTHS_EN[m - 1]} ${y}`
  if (language === 'it') return `${d}/${m}/${y}`
  return `${d}. ${m}. ${y}`
}
