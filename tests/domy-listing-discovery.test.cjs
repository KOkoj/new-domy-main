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
  assert.deepEqual(result.candidates.map((item) => item.source_url), [
    'https://www.immobiliare.it/annunci/111/',
    'https://www.immobiliare.it/annunci/333/'
  ])
  assert.equal(result.candidates[0].price_eur, 140000)
  assert.equal(result.candidates[1].price_eur, null)
  assert.ok(result.candidates.every((item) => item.source_state === 'blocked' && item.region_verified === false))
  assert.equal(requests.filter((url) => url === 'https://api.tavily.com/search').length, 2)
})
