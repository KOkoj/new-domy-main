const test = require('node:test')
const assert = require('node:assert/strict')

const load = () => import('../lib/domyListingDiscovery.mjs')

test('only canonical direct portal listings are accepted', async () => {
  const { canonicalListingUrl } = await load()
  assert.equal(canonicalListingUrl('https://www.immobiliare.it/annunci/12345/?foo=1'), 'https://www.immobiliare.it/annunci/12345/')
  assert.equal(canonicalListingUrl('https://www.idealista.it/pro/agency/immobile/67890/'), 'https://www.idealista.it/immobile/67890/')
  assert.equal(canonicalListingUrl('https://www.idealista.it/vendita-case/toscana'), null)
  assert.equal(canonicalListingUrl('https://evil.example/immobile/67890/'), null)
})

test('price and source checks do not turn blocked pages into verified listings', async () => {
  const { priceFromSearchResult, sourceStateFromResponse } = await load()
  assert.equal(priceFromSearchResult({ content: 'Prezzo: € 150.000; 1.250 €/m²' }), 150000)
  assert.equal(priceFromSearchResult({ content: 'Descrizione senza prezzo' }), null)
  const url = 'https://www.immobiliare.it/annunci/12345/'
  assert.equal(sourceStateFromResponse(403, url, url), 'blocked')
  assert.equal(sourceStateFromResponse(404, url, url), 'missing')
  assert.equal(sourceStateFromResponse(200, 'https://www.immobiliare.it/vendita-case/', url), 'missing')
  assert.equal(sourceStateFromResponse(200, url, url, '<h1>Annuncio non disponibile</h1>'), 'missing')
  assert.equal(sourceStateFromResponse(200, url, url, '<h1>Casa in vendita</h1>'), 'active')
})

test('daily discovery keeps only new under-budget candidates and never marks blocked sources active', async () => {
  const { discoverListingCandidates } = await load()
  const requests = []
  const fetchImpl = async (url, options) => {
    requests.push(url)
    if (url === 'https://api.tavily.com/search') return {
      ok: true,
      json: async () => ({ results: [
        { url: 'https://www.immobiliare.it/vendita-case/toscana', title: 'Search page', content: '' },
        { url: 'https://www.immobiliare.it/annunci/111/', title: 'Casa A', content: 'Prezzo: € 140.000' },
        { url: 'https://www.idealista.it/immobile/222/', title: 'Casa B', content: 'Prezzo: € 180.000' },
        { url: 'https://www.immobiliare.it/annunci/333/', title: 'Casa C', content: 'Prezzo da chiedere' },
        { url: 'https://www.immobiliare.it/annunci/444/', title: 'Già presente', content: 'Prezzo: € 100.000' }
      ] })
    }
    return { status: 403, url, text: async () => '' }
  }
  const result = await discoverListingCandidates({
    apiKey: 'test-key', regions: ['Toscana'], maxPriceEur: 160000,
    existingUrls: ['https://www.immobiliare.it/annunci/444/'], fetchImpl
  })
  assert.equal(result.searches, 2)
  assert.deepEqual(result.candidates.map((item) => item.source_url), ['https://www.immobiliare.it/annunci/111/'])
  assert.equal(result.candidates[0].price_eur, 140000)
  assert.equal(result.regionResults.Toscana.status, 'candidate')
  assert.ok(result.candidates.every((item) => item.source_state === 'blocked' && item.region_verified === false))
  assert.equal(requests.filter((url) => url === 'https://api.tavily.com/search').length, 2)
})

test('daily discovery uses each region budget and characteristics and returns at most one candidate per region', async () => {
  const { discoverListingCandidates } = await load()
  const queries = []
  const fetchImpl = async (url, options) => {
    if (url === 'https://api.tavily.com/search') {
      const { query } = JSON.parse(options.body)
      queries.push(query)
      const region = query.includes('Toscana') ? 'Toscana' : 'Lazio'
      const entries = region === 'Toscana'
        ? [{ url: 'https://www.immobiliare.it/annunci/100/', title: 'Villa con giardino', content: 'Prezzo: € 145.000' }, { url: 'https://www.immobiliare.it/annunci/101/', title: 'Altra villa', content: 'Prezzo: € 155.000' }]
        : [{ url: 'https://www.idealista.it/immobile/200/', title: 'Casa', content: 'Prezzo: € 180.000' }, { url: 'https://www.idealista.it/immobile/201/', title: 'Casa', content: 'Prezzo da chiedere' }]
      return { ok: true, json: async () => ({ results: entries }) }
    }
    return { status: 403, url, text: async () => '' }
  }
  const result = await discoverListingCandidates({
    apiKey: 'test-key', regions: ['Toscana', 'Lazio'],
    regionPreferences: {
      Toscana: { max_price_eur: 160000, requirements_it: 'giardino e due camere' },
      Lazio: { max_price_eur: 120000, requirements_it: 'terrazza' }
    }, fetchImpl
  })
  assert.equal(result.candidates.length, 1)
  assert.equal(result.candidates[0].region, 'Toscana')
  assert.equal(result.regionResults.Lazio.status, 'no_match')
  assert.ok(queries.some((query) => query.includes('Toscana prezzo fino a 160000 euro giardino e due camere')))
  assert.ok(queries.some((query) => query.includes('Lazio prezzo fino a 120000 euro terrazza')))
})
