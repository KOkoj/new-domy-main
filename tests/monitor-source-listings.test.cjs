const { test } = require('node:test')
const assert = require('node:assert/strict')

const load = () => import('../scripts/monitor-source-listings.mjs')
const property = () => ({
  _id: 'local-import-134480035',
  slug: { current: 'sicilia-alcamo-casa' },
  sourceUrl: 'https://www.immobiliare.it/annunci/134480035/',
  status: 'available'
})
const response = (status, body = '') => ({ status, url: 'https://www.immobiliare.it/annunci/134480035/', text: async () => body })

test('weekly monitor records repeated removal for review without marking sold', async () => {
  const { scanAllSources } = await load()
  const first = await scanAllSources([property()], {
    fetchListing: async () => response(404), now: new Date('2026-12-19T05:00:00Z')
  })
  assert.equal(first.properties[0].status, 'available')
  assert.equal(first.properties[0].sourceUnavailableCount, 1)
  assert.equal(first.changed, true)

  const second = await scanAllSources(first.properties, {
    fetchListing: async () => response(410), now: new Date('2026-12-26T05:00:00Z')
  })
  assert.equal(second.properties[0].status, 'available')
  assert.equal(second.properties[0].sourceUnavailableCount, 2)
  assert.equal(second.changed, true)

  const third = await scanAllSources(second.properties, {
    fetchListing: async () => response(404), now: new Date('2026-12-29T05:00:00Z')
  })
  assert.equal(third.properties[0].status, 'available')
  assert.equal(third.changed, false)
})

test('a portal block preserves the previous result and does not mark sold', async () => {
  const { scanAllSources } = await load()
  const original = { ...property(), sourceStatus: 'unavailable', sourceUnavailableCount: 1, sourceCheckedAt: '2026-12-19T05:00:00Z' }
  const result = await scanAllSources([original], {
    fetchListing: async () => response(403, 'Access denied'), now: new Date('2026-12-26T05:00:00Z')
  })
  assert.equal(result.changed, false)
  assert.deepEqual(result.properties[0], original)
  assert.equal(result.results[0].result, 'unknown')
})

test('all available supported sources are checked; missing links and terminal listings are reported', async () => {
  const { scanAllSources } = await load()
  const other = { ...property(), slug: { current: 'casa-rightmove' }, sourceUrl: 'https://www.rightmove.co.uk/properties/123' }
  const withoutSource = { ...property(), slug: { current: 'casa-senza-fonte' }, sourceUrl: '' }
  const sold = { ...property(), slug: { current: 'casa-venduta' }, status: 'sold' }
  const requested = []
  const result = await scanAllSources([property(), other, withoutSource, sold], {
    fetchListing: async (url) => {
      requested.push(url)
      return { status: 403, url, text: async () => 'Access denied' }
    }
  })
  assert.equal(result.checked, 2)
  assert.deepEqual(requested.sort(), [property().sourceUrl, other.sourceUrl].sort())
  assert.deepEqual(result.results.map((item) => item.result), ['unknown', 'unknown', 'missing_source_url', 'already_terminal'])
})
