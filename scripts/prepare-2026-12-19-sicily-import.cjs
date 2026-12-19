#!/usr/bin/env node
// Rebuild the 15 user-supplied Sicily listings from their HAR captures.
// HAR files stay outside Git because they may contain cookies and headers.
const fs = require('node:fs')
const path = require('node:path')
const { extractListingData } = require('./extract-listing-data.cjs')

const root = path.resolve(__dirname, '..')
const harDir = 'C:/Users/39327/Desktop/har oggi'
const inventoryPath = path.join(root, 'data/local-properties.json')
const importedAt = '2026-12-19T12:00:00.000Z'
const region = { it: 'Sicilia', en: 'Sicily', cs: 'Sicílie' }
const country = { it: 'Italia', en: 'Italy', cs: 'Itálie' }
const amenityNames = {
  pool: { it: 'Piscina', en: 'Pool', cs: 'Bazén' },
  garden: { it: 'Giardino', en: 'Garden', cs: 'Zahrada' },
  parking: { it: 'Posto auto', en: 'Parking', cs: 'Parkování' },
  sea_view: { it: 'Vista mare', en: 'Sea view', cs: 'Výhled na moře' },
  balcony: { it: 'Balcone', en: 'Balcony', cs: 'Balkon' },
  terrace: { it: 'Terrazzo', en: 'Terrace', cs: 'Terasa' },
  fireplace: { it: 'Camino', en: 'Fireplace', cs: 'Krb' }
}

const rows = [
  { n: 1, id: '134480035', slug: 'sicilia-casa-vista-mare-alcamo-marina-stella-cinese-134480035', type: 'house', amenities: ['sea_view','parking','balcony'], parking: 1,
    title: { it: 'Casa indipendente vista mare ad Alcamo Marina', en: 'Sea-view detached house in Alcamo Marina', cs: 'Samostatný dům s výhledem na moře v Alcamo Marina' },
    description: { it: 'Casa indipendente di 105 m² su due livelli in via della Stella Cinese ad Alcamo Marina. Offre due camere, due bagni, due verande, un posto auto e vista panoramica sul Golfo. L’immobile è da ristrutturare.', en: 'Detached 105 m² house on two levels in Alcamo Marina, with two bedrooms, two bathrooms, two verandas, a parking space and panoramic views over the gulf. Renovation is needed.', cs: 'Samostatný dům o ploše 105 m² ve dvou podlažích v Alcamo Marina. Má dvě ložnice, dvě koupelny, dvě verandy, parkovací místo a panoramatický výhled na záliv. Dům vyžaduje rekonstrukci.' } },
  { n: 2, id: '132072840', slug: 'sicilia-appartamento-acireale-via-cubisia-132072840', type: 'apartment', amenities: ['sea_view','terrace','balcony','parking'], parking: 1,
    title: { it: 'Appartamento vista mare con terrazza ad Acireale', en: 'Sea-view apartment with terrace in Acireale', cs: 'Byt s terasou a výhledem na moře v Acireale' },
    description: { it: 'Appartamento di circa 90 m² al secondo piano in via Cubisia, con due camere, salone, cucina e bagno. Comprende un deposito di circa 25 m² con terrazza esclusiva e un garage di circa 15 m². Vista mare e lavori di ammodernamento da prevedere; lo stabile non ha ascensore.', en: 'Approximately 90 m² second-floor apartment on Via Cubisia with two bedrooms, living room, kitchen and bathroom. A roughly 25 m² storage room has a private terrace, and a roughly 15 m² garage is included. Sea views; modernization is needed and the building has no lift.', cs: 'Byt o ploše přibližně 90 m² ve druhém patře v ulici Via Cubisia má dvě ložnice, obývací pokoj, kuchyň a koupelnu. Součástí je sklad přibližně 25 m² s vlastní terasou a garáž přibližně 15 m². Výhled na moře; byt vyžaduje modernizaci a dům nemá výtah.' } },
  { n: 3, id: '116234561', slug: 'sicilia-appartamento-sant-agata-militello-via-etna-116234561', type: 'apartment', amenities: ['balcony'], override: { city: "Sant'Agata di Militello", address: 'Via Etna', streetNumber: '4', priceLabel: '90000', surface: '47 m²', rooms: '3', bedrooms: '1', bathrooms: '1' },
    title: { it: 'Appartamento arredato in via Etna a Sant’Agata di Militello', en: "Furnished apartment on Via Etna in Sant'Agata di Militello", cs: 'Zařízený byt v ulici Via Etna v Sant’Agata di Militello' },
    description: { it: 'Annuncio per un appartamento arredato di 47 m² in un palazzo ristrutturato con ascensore privato, in via Etna. La fonte presenta quattro unità con prezzi distinti: la scheda sintetica indica un trilocale al piano terra, mentre la descrizione associa 47 m² a un monolocale al terzo piano. Unità, piano e disposizione vanno confermati con l’inserzionista.', en: 'Listing for a furnished 47 m² apartment in a renovated building with a private lift on Via Etna. The source offers four units at different prices: its summary labels this a ground-floor three-room unit, while its description assigns 47 m² to a third-floor studio. Confirm the unit, floor and layout with the advertiser.', cs: 'Nabídka zařízeného bytu o ploše 47 m² v renovovaném domě se soukromým výtahem v ulici Via Etna. Zdroj nabízí čtyři jednotky za různé ceny: stručné údaje uvádějí třípokojový byt v přízemí, popis však přiřazuje 47 m² garsonce ve třetím patře. Konkrétní jednotku, podlaží a dispozici je nutné ověřit u inzerenta.' } },
  { n: 4, id: '134444683', slug: 'sicilia-appartamento-mascali-carraba-siculo-orientale-134444683', type: 'apartment', amenities: ['balcony','parking'], parking: 1, override: { streetNumber: '339' },
    title: { it: 'Appartamento ristrutturato con garage a Mascali', en: 'Renovated apartment with garage in Mascali', cs: 'Zrekonstruovaný byt s garáží v Mascali' },
    description: { it: 'Appartamento di 79 m² al secondo piano nella frazione Carraba di Mascali, recentemente ristrutturato. Ha due camere, cucina abitabile, bagno, balcone e veranda. Il prezzo include un garage di circa 28 m².', en: 'Recently renovated 79 m² second-floor apartment in Carraba, Mascali. It has two bedrooms, an eat-in kitchen, bathroom, balcony and veranda. An approximately 28 m² garage is included.', cs: 'Nedávno zrekonstruovaný byt o ploše 79 m² ve druhém patře v části Carraba obce Mascali. Má dvě ložnice, obytnou kuchyň, koupelnu, balkon a verandu. V ceně je garáž o ploše přibližně 28 m².' } },
  { n: 5, id: '135653785', slug: 'sicilia-villa-caltanissetta-contrada-firrio-135653785', type: 'villa', amenities: ['garden','parking','fireplace','balcony'], parking: 6, lotSize: 1150, override: { city: 'Caltanissetta', address: 'Via Firrio', priceLabel: '190000', surface: '413 m²', rooms: '5+', bedrooms: '4', bathrooms: '3' },
    title: { it: 'Villa con corte privata in Contrada Firrio', en: 'Villa with private grounds in Contrada Firrio', cs: 'Vila se soukromým pozemkem v Contrada Firrio' },
    description: { it: 'Villa a Caltanissetta con 298 m² di abitazione e 1.150 m² di corte recintata; la superficie commerciale indicata è 413 m². Su due livelli offre quattro camere, tre bagni, camino e sei posti auto. È in buone condizioni ma la fonte consiglia interventi su impianti e infissi.', en: 'Villa in Caltanissetta with 298 m² of living space and 1,150 m² of fenced grounds; the stated commercial area is 413 m². Across two levels it has four bedrooms, three bathrooms, a fireplace and six parking spaces. It is in good condition, although the source recommends work on systems and windows.', cs: 'Vila v Caltanissettě má 298 m² obytné plochy a 1 150 m² oploceného pozemku; uváděná komerční plocha činí 413 m². Ve dvou podlažích nabízí čtyři ložnice, tři koupelny, krb a šest parkovacích míst. Je v dobrém stavu, zdroj však doporučuje úpravy rozvodů a oken.' } },
  { n: 6, id: '134071433', slug: 'sicilia-casa-terreno-cefalu-carbonara-134071433', type: 'villa', amenities: ['garden','sea_view','terrace','parking'], lotSize: 6089, parking: 1,
    title: { it: 'Casa con terreno e vista mare a Cefalù', en: 'House with land and sea views near Cefalù', cs: 'Dům s pozemkem a výhledem na moře u Cefalù' },
    description: { it: 'Casa indipendente di 45 m² in Contrada Carbonara, con una camera e un bagno, su terreno agricolo di 6.089 m². Il fabbricato rurale è stato ristrutturato negli anni 2000. Vista sul mare, sulla Rocca di Cefalù e, nelle giornate limpide, sulle Eolie.', en: 'Detached 45 m² house in Contrada Carbonara with one bedroom and bathroom on 6,089 m² of agricultural land. The rural building was renovated in the 2000s. Views extend to the sea, Cefalù’s Rocca and, on clear days, the Aeolian Islands.', cs: 'Samostatný dům o ploše 45 m² v Contrada Carbonara má jednu ložnici a koupelnu a leží na zemědělském pozemku o ploše 6 089 m². Venkovská stavba byla renovována po roce 2000. Výhled směřuje na moře, skálu nad Cefalù a za jasného počasí na Liparské ostrovy.' } },
  { n: 7, id: '128105948', slug: 'sicilia-villa-vista-mare-augusta-castelluccio-128105948', type: 'villa', amenities: ['sea_view','terrace','garden','parking'], parking: 1,
    title: { it: 'Villetta vista mare a Castelluccio di Augusta', en: 'Sea-view villa in Castelluccio, Augusta', cs: 'Vila s výhledem na moře v Castellucciu u Augusty' },
    description: { it: 'Villetta bifamiliare di 85 m² in Contrada Castelluccio, a circa 100 metri dal mare. Offre tre camere, due bagni indicati nella scheda, terrazze panoramiche, giardino e parcheggio privato. È da ristrutturare; la descrizione menziona anche una dependance e un ulteriore bagno, da verificare.', en: 'An 85 m² semi-detached villa in Contrada Castelluccio, about 100 metres from the sea. The listing summary gives three bedrooms and two bathrooms, with panoramic terraces, a garden and private parking. It needs renovation; the description also mentions an annex and another bathroom, which should be confirmed.', cs: 'Dvojdům o ploše 85 m² v Contrada Castelluccio stojí asi 100 metrů od moře. Souhrn nabídky uvádí tři ložnice, dvě koupelny, panoramatické terasy, zahradu a soukromé parkování. Je nutná rekonstrukce; popis navíc zmiňuje přístavbu a další koupelnu, což je třeba ověřit.' } },
  { n: 8, id: '133689108', slug: 'sicilia-villa-due-appartamenti-catania-vaccarizzo-133689108', type: 'villa', amenities: ['garden'], lotSize: 400,
    title: { it: 'Villa con due appartamenti a Vaccarizzo', en: 'Villa with two apartments in Vaccarizzo', cs: 'Vila se dvěma byty ve Vaccarizzu' },
    description: { it: 'Villa indipendente di circa 170 m² a Vaccarizzo, suddivisa in due appartamenti con ingressi separati. Ciascuno dispone di due camere, cucina-soggiorno e bagno. Giardino di circa 400 m² su quattro lati, dependance con bagno, forno in pietra e docce esterne.', en: 'Approximately 170 m² detached villa in Vaccarizzo divided into two apartments with separate entrances. Each has two bedrooms, a kitchen-living room and a bathroom. There are around 400 m² of garden, an annex with bathroom, a stone oven and outdoor showers.', cs: 'Samostatná vila o ploše přibližně 170 m² ve Vaccarizzu je rozdělena na dva byty se samostatnými vstupy. Každý má dvě ložnice, obytnou kuchyň a koupelnu. Zahrada má asi 400 m²; součástí je přístavba s koupelnou, kamenná pec a venkovní sprchy.' } },
  { n: 9, id: '122780764', slug: 'sicilia-appartamento-vista-mare-cefalu-bordonaro-122780764', type: 'apartment', amenities: ['sea_view','terrace','balcony'],
    title: { it: 'Appartamento con terrazza vista mare nel centro di Cefalù', en: 'Apartment with sea-view terrace in central Cefalù', cs: 'Byt s terasou a výhledem na moře v centru Cefalù' },
    description: { it: 'Dimora di 62 m² su due livelli in via Ortolani di Bordonaro, nel centro storico di Cefalù. Al terzo piano si trova la camera; al quarto, cucina, bagno e salotto con terrazzino privato vista mare. La fonte segnala interventi di ristrutturazione mirata.', en: 'A 62 m² two-level home on Via Ortolani di Bordonaro in historic Cefalù. The bedroom is on the third floor; the fourth has a kitchen, bathroom and living room opening onto a private sea-view terrace. The source notes targeted renovation work.', cs: 'Byt o ploše 62 m² ve dvou podlažích v historickém centru Cefalù. Ložnice je ve třetím patře; ve čtvrtém je kuchyň, koupelna a obývací pokoj s vlastní terasou a výhledem na moře. Zdroj uvádí potřebu dílčí rekonstrukce.' } },
  { n: 10, id: '119219641', slug: 'sicilia-villa-terreno-cefalu-madonie-119219641', type: 'villa', amenities: ['garden','terrace','parking','fireplace'], lotSize: 4500, parking: 5,
    title: { it: 'Villa con terreno nel Parco delle Madonie a Cefalù', en: 'Villa with land in the Madonie near Cefalù', cs: 'Vila s pozemkem v Madonii u Cefalù' },
    description: { it: 'Villa di 189 m² su due livelli vicino a Cefalù, con quattro camere, tre bagni, camino e terrazza panoramica di circa 50 m². Il terreno misura circa 4.500 m² e sono indicati cinque posti auto. La casa necessita di ristrutturazione.', en: 'A 189 m² two-level villa near Cefalù with four bedrooms, three bathrooms, a fireplace and an approximately 50 m² panoramic terrace. The land covers around 4,500 m², with five parking spaces stated. The house needs renovation.', cs: 'Vila o ploše 189 m² ve dvou podlažích u Cefalù má čtyři ložnice, tři koupelny, krb a panoramatickou terasu o ploše asi 50 m². Pozemek měří přibližně 4 500 m² a uvedeno je pět parkovacích míst. Dům vyžaduje rekonstrukci.' } },
  { n: 11, id: '130162356', slug: 'sicilia-villa-giardino-lascari-piana-130162356', type: 'villa', amenities: ['garden','terrace','parking'], parking: 2,
    title: { it: 'Villa con giardino in Contrada Piana a Lascari', en: 'Villa with garden in Contrada Piana, Lascari', cs: 'Vila se zahradou v Contrada Piana u Lascari' },
    description: { it: 'Villa di 144 m² su due livelli a Lascari. Al piano terra ha veranda chiusa, cucina e bagno; sopra due camere e un secondo bagno. All’esterno si trovano verde, alberi da frutto, posti auto, cucina all’aperto, magazzino e doccia esterna.', en: 'A 144 m² villa on two levels in Lascari. The ground floor has an enclosed veranda, kitchen and bathroom; upstairs are two bedrooms and a second bathroom. Outside are green areas, fruit trees, parking, an outdoor kitchen, storage and an outdoor shower.', cs: 'Vila o ploše 144 m² ve dvou podlažích v Lascari. V přízemí je uzavřená veranda, kuchyň a koupelna; nahoře dvě ložnice a druhá koupelna. Venku je zeleň, ovocné stromy, parkování, venkovní kuchyně, sklad a sprcha.' } },
  { n: 12, id: '132860080', slug: 'sicilia-appartamento-aci-castello-timparosa-132860080', type: 'apartment', amenities: ['balcony','parking','fireplace'], parking: 2,
    title: { it: 'Appartamento su due livelli ad Aci Castello', en: 'Two-level apartment in Aci Castello', cs: 'Dvoupodlažní byt v Aci Castello' },
    description: { it: 'Appartamento di 184 m² in residence sulla collina di Aci Castello. Ha soggiorno e balcone al primo livello; una scala conduce alla mansarda con secondo soggiorno e camino. Due camere, due bagni e due posti auto assegnati.', en: 'A 184 m² apartment in a hillside residence in Aci Castello. The first level has a living room and balcony; a staircase leads to an attic sitting room with fireplace. Two bedrooms, two bathrooms and two assigned parking spaces.', cs: 'Byt o ploše 184 m² v rezidenčním areálu na kopci v Aci Castello. V první úrovni je obývací pokoj a balkon; schodiště vede do podkrovního salonku s krbem. Dvě ložnice, dvě koupelny a dvě přidělená parkovací místa.' } },
  { n: 13, id: '133843204', slug: 'sicilia-villa-sant-agata-li-battiati-bellini-133843204', type: 'villa', amenities: ['garden','terrace','parking'], lotSize: 900, parking: 1,
    title: { it: 'Villa con giardino a Sant’Agata li Battiati', en: "Villa with garden in Sant'Agata li Battiati", cs: 'Vila se zahradou v Sant’Agata li Battiati' },
    description: { it: 'Villa indipendente di circa 330 m² nel centro di Sant’Agata li Battiati, con giardino privato di circa 900 m². Disposta su più livelli, offre tre camere, tre bagni, ampio salone, cucina, terrazzo e garage. L’eventuale divisione in due unità richiede verifiche tecniche.', en: "Approximately 330 m² detached villa in central Sant'Agata li Battiati with around 900 m² of private garden. On several levels it offers three bedrooms, three bathrooms, a large living room, kitchen, terrace and garage. Any division into two units requires technical checks.", cs: 'Samostatná vila o ploše asi 330 m² v centru Sant’Agata li Battiati má soukromou zahradu přibližně 900 m². Ve více podlažích nabízí tři ložnice, tři koupelny, velký salon, kuchyň, terasu a garáž. Případné rozdělení na dvě jednotky vyžaduje technické ověření.' } },
  { n: 14, id: '135100675', slug: 'sicilia-villa-quattro-appartamenti-altavilla-milicia-135100675', type: 'villa', amenities: ['sea_view','terrace','garden','parking'], lotSize: 800,
    title: { it: 'Villa con quattro appartamenti vista mare ad Altavilla Milicia', en: 'Four-apartment sea-view villa in Altavilla Milicia', cs: 'Vila se čtyřmi byty a výhledem na moře v Altavilla Milicia' },
    description: { it: 'Villa di 705 m² commerciali ad Altavilla Milicia, su lotto di circa 800 m², organizzata in quattro appartamenti su tre livelli. Terrazzi vista mare e terrazza panoramica calpestabile di circa 150 m². L’eventuale ulteriore frazionamento deve essere verificato.', en: 'A 705 m² commercial-area villa in Altavilla Milicia on a roughly 800 m² plot, arranged as four apartments across three levels. Sea-view terraces and an approximately 150 m² usable panoramic roof terrace. Any further subdivision must be verified.', cs: 'Vila s komerční plochou 705 m² v Altavilla Milicia stojí na pozemku o ploše asi 800 m² a zahrnuje čtyři byty ve třech podlažích. Má terasy s výhledem na moře a pochozí střešní terasu o ploše přibližně 150 m². Další dělení jednotek je nutné ověřit.' } },
  { n: 15, id: '132533830', slug: 'sicilia-villa-piscina-misilmeri-portella-mare-132533830', type: 'villa', amenities: ['pool','garden','sea_view','terrace','parking'],
    title: { it: 'Villa trifamiliare con piscina a Portella di Mare', en: 'Three-family villa with pool in Portella di Mare', cs: 'Vila pro tři rodiny s bazénem v Portella di Mare' },
    description: { it: 'Villa plurifamiliare di circa 550 m² su tre livelli a Portella di Mare, nel comune di Misilmeri. Offre tre abitazioni, otto camere secondo la scheda, giardino con piscina e vista panoramica fino al Tirreno. Gli spazi esterni comprendono solarium e zona barbecue.', en: 'Approximately 550 m² multi-family villa on three levels in Portella di Mare, Misilmeri. It offers three dwellings, eight bedrooms according to the listing summary, a garden with pool and panoramic views towards the Tyrrhenian Sea. Outdoor areas include a sun deck and barbecue area.', cs: 'Vícegenerační vila o ploše přibližně 550 m² ve třech podlažích v Portella di Mare v obci Misilmeri. Nabízí tři byty, podle přehledu osm ložnic, zahradu s bazénem a panoramatický výhled k Tyrhénskému moři. Venku je sluneční terasa a grilovací zóna.' } }
]

function slugify(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function number(value) {
  const match = String(value || '').replace(/\./g, '').match(/\d+/)
  return match ? Number(match[0]) : 0
}

function seoExcerpt(value) {
  return value.length <= 155 ? value : value.slice(0, 155).replace(/\s+\S*$/, '')
}

function imageBufferFromHar(entries, url) {
  const entry = entries.find((item) => item?.request?.url === url && /^image\//i.test(item?.response?.content?.mimeType || ''))
  const content = entry?.response?.content
  return content?.encoding === 'base64' && content?.text ? Buffer.from(content.text, 'base64') : null
}

async function downloadImage(url, entries) {
  const embedded = imageBufferFromHar(entries, url)
  if (embedded?.length > 1000) return embedded
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error(`Image fetch ${response.status}: ${url}`)
  return Buffer.from(await response.arrayBuffer())
}

async function main() {
  const current = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'))
  const sourceIds = new Set(rows.map(({ id }) => id))
  if (current.some((item) => sourceIds.has(item.sourceUrl?.match(/annunci\/(\d+)/)?.[1]))) throw new Error('One or more source listings already exist in inventory')
  const additions = []
  for (const row of rows) {
    const sourceUrl = `https://www.immobiliare.it/annunci/${row.id}/`
    const harPath = path.join(harDir, `${row.n}.har`)
    const extracted = extractListingData(harPath)
    const harEntries = JSON.parse(fs.readFileSync(harPath, 'utf8')).log.entries
    const data = { ...extracted, ...row.override }
    if (extracted.url && !extracted.url.includes(`/annunci/${row.id}/`)) throw new Error(`HAR ${row.n} does not match ${row.id}`)
    const imageDir = path.join(root, 'public/uploads/properties', row.slug)
    const sourceDir = path.join(root, 'data/import/properties', row.slug)
    fs.mkdirSync(imageDir, { recursive: true })
    fs.mkdirSync(sourceDir, { recursive: true })
    const photos = []
    const mapping = []
    for (let index = 0; index < extracted.gallery.length; index += 1) {
      const url = extracted.gallery[index]
      const filename = `${String(index + 1).padStart(2, '0')}.jpg`
      const destination = path.join(imageDir, filename)
      try {
        if (!fs.existsSync(destination)) fs.writeFileSync(destination, await downloadImage(url, harEntries))
        photos.push(`/uploads/properties/${row.slug}/${filename}`)
        mapping.push({ local: filename, source: url })
      } catch (error) {
        console.warn(`HAR ${row.n} image ${index + 1}: ${error.message}`)
      }
    }
    if (!photos.length) throw new Error(`No images for HAR ${row.n}`)
    const city = data.city
    const street = [data.address, data.streetNumber].filter(Boolean).join(' ')
    const location = {
      city: { name: { it: city, en: city, cs: city }, slug: { current: slugify(city) }, region: { name: region, country } },
      address: { it: street, en: street, cs: street }
    }
    if (data.latitude && data.longitude) location.coordinates = { lat: data.latitude, lng: data.longitude }
    const specifications = { rooms: number(data.rooms), bedrooms: number(data.bedrooms), bathrooms: number(data.bathrooms), squareFootage: number(data.surface) }
    if (row.parking) specifications.parking = row.parking
    if (row.lotSize) specifications.lotSize = row.lotSize
    const property = {
      _id: `local-import-${row.slug}`, _type: 'listing',
      title: row.title, slug: { _type: 'slug', current: row.slug }, propertyType: row.type,
      price: { amount: number(data.priceLabel), currency: 'EUR' }, specifications, location,
      status: 'available', featured: false, isNew: true, noAgency: false,
      description: row.description, images: photos, mainImage: 0,
      amenities: row.amenities.map((id) => ({ name: amenityNames[id] })),
      seoTitle: row.title,
      seoDescription: Object.fromEntries(['it','en','cs'].map((lang) => [lang, seoExcerpt(row.description[lang])])),
      keywords: ['sicilia', slugify(city), row.type, ...row.amenities], sourceUrl,
      _createdAt: importedAt, _updatedAt: importedAt
    }
    fs.writeFileSync(path.join(sourceDir, 'listing.json'), JSON.stringify({
      source_url: sourceUrl, har_file: `${row.n}.har`, captured_source_title: extracted.title || row.title.it,
      source_image_mapping: mapping,
      notes: row.n === 3 ? 'The source summary and narrative disagree about floor and unit layout; verify with advertiser.' : row.n === 5 ? '413 sqm is commercial area including weighted garden; source states 298 sqm living area.' : undefined
    }, null, 2) + '\n')
    additions.push(property)
    console.log(`${row.n}: ${row.slug}: ${photos.length} photos`)
  }
  fs.writeFileSync(inventoryPath, JSON.stringify([...current, ...additions], null, 2) + '\n')
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
