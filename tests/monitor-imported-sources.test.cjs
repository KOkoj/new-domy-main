const { test } = require('node:test')
const assert = require('node:assert/strict')

const load = () => import('../scripts/monitor-imported-sources.mjs')
const property = () => ({
  _id: 'local-import-134480035',
  slug: { current: 'sicilia-alcamo-casa' },
  sourceUrl: 'https://www.immobiliare.it/annunci/134480035/',
  status: 'available'
})
const response = (status, body = '') => ({ status, url: 'https://www.immobiliare.it/annunci/134480035/', text: async () => body })

test('weekly monitor needs a second confirmed removal before marking sold', async () => {
  const { scanImportedSources } = await load()
  const first = await scanImportedSources([property()], ['134480035'], {
    fetchListing: async () => response(404), now: new Date('2026-12-19T05:00:00Z')
  })
  assert.equal(first.properties[0].status, 'available')
  assert.equal(first.properties[0].sourceUnavailableCount, 1)
  assert.equal(first.changed, true)

  const second = await scanImportedSources(first.properties, ['134480035'], {
    fetchListing: async () => response(410), now: new Date('2026-12-26T05:00:00Z')
  })
  assert.equal(second.properties[0].status, 'sold')
  assert.equal(second.properties[0].sourceUnavailableCount, 2)
})

test('a portal block preserves the previous result and does not mark sold', async () => {
  const { scanImportedSources } = await load()
  const original = { ...property(), sourceStatus: 'unavailable', sourceUnavailableCount: 1, sourceCheckedAt: '2026-12-19T05:00:00Z' }
  const result = await scanImportedSources([original], ['134480035'], {
    fetchListing: async () => response(403, 'Access denied'), now: new Date('2026-12-26T05:00:00Z')
  })
  assert.equal(result.changed, false)
  assert.deepEqual(result.properties[0], original)
  assert.equal(result.results[0].result, 'unknown')
})
