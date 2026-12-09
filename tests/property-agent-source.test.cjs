const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createHash } = require('node:crypto')

const source = fs.readFileSync(path.join(__dirname, '..', 'lib', 'propertyAgentSource.js'), 'utf8')
  .replace(/^import .*$/gm, '').replaceAll('export ', '')

function load(fetch) {
  return vm.runInNewContext(source + '\n;({ normalizeListingUrl, isIndividualListingUrl, isAllowedSourceImageUrl, agentPropertyId, inspectListing })', {
    createHash, URL, fetch, AbortSignal
  })
}

test('only direct HTTPS listings and trusted image hosts are accepted', () => {
  const { normalizeListingUrl, isIndividualListingUrl, isAllowedSourceImageUrl, agentPropertyId } = load()
  const valid = 'https://www.immobiliare.it/annunci/131160634/?utm_source=test'
  assert.equal(normalizeListingUrl(valid), 'https://www.immobiliare.it/annunci/131160634')
  assert.equal(isIndividualListingUrl(valid), true)
  assert.equal(isIndividualListingUrl('https://www.idealista.it/pro/agenzia/immobile/22561789/'), true)
  assert.equal(isIndividualListingUrl('https://www.idealista.it/geo/vendita-case/abruzzo'), false)
  assert.equal(isIndividualListingUrl('https://immobiliare.it.evil.example/annunci/123'), false)
  assert.equal(normalizeListingUrl('http://www.immobiliare.it/annunci/123'), null)
  assert.equal(isAllowedSourceImageUrl('https://pwm.im-cdn.it/image.jpg'), true)
  assert.equal(isAllowedSourceImageUrl('https://127.0.0.1/image.jpg'), false)
  assert.equal(agentPropertyId(normalizeListingUrl(valid)), agentPropertyId('https://www.immobiliare.it/annunci/131160634'))
})

test('asking price parser rejects prices below the configured search range', () => {
  const agentSource = fs.readFileSync(path.join(__dirname, '..', 'lib', 'propertyAgent.js'), 'utf8')
    .replace(/^import .*$/gm, '').replaceAll('export ', '')
  const { parsePrice } = vm.runInNewContext(agentSource + '\n;({ parsePrice })', { process: { env: {} } })
  assert.equal(parsePrice('Prezzo: 50.000 € | Superficie: 45 mq'), 50000)
  assert.equal(parsePrice('€ 145.000 Casa indipendente'), 145000)
  assert.equal(parsePrice('1.618 €/m²'), 0)
})

test('source inspection accepts real metadata and rejects inaccessible pages', async () => {
  const html = '<html><head><meta property="og:title" content="Casa con giardino"><meta property="og:description" content="Tre camere, cucina e soggiorno"><meta property="og:image" content="https://pwm.im-cdn.it/large.jpg"></head></html>'
  const { inspectListing } = load(async () => ({ ok: true, headers: new Headers({ 'content-type': 'text/html' }), text: async () => html }))
  const result = await inspectListing('https://www.immobiliare.it/annunci/131160634')
  assert.equal(result.verified, true)
  assert.equal(result.title, 'Casa con giardino')
  assert.equal(result.description, 'Tre camere, cucina e soggiorno')
  assert.equal(result.imageUrls[0], 'https://pwm.im-cdn.it/large.jpg')
  const blocked = load(async () => ({ ok: false, headers: new Headers(), text: async () => '' }))
  assert.equal((await blocked.inspectListing('https://www.immobiliare.it/annunci/131160634')).verified, false)
})
