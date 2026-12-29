const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')

const load = () => import('../lib/sourceStatusRules.mjs')
const page = (message) => `<html><body><main>${message}</main>${'Dettagli immobile '.repeat(60)}</body></html>`

test('unsupported sources and network blocks never become sold', async () => {
  const { canCheckSourceUrl, inferListingState, nextMonitoredStatus } = await load()
  assert.equal(canCheckSourceUrl('https://evil.example/immobiliare.it/annunci/1'), false)
  assert.equal(canCheckSourceUrl('https://www.idealista.it/immobile/123/'), true)
  const blocked = inferListingState({ httpStatus: 403, bodyText: 'Access denied' })
  assert.equal(blocked.sourceStatus, 'unknown')
  assert.equal(nextMonitoredStatus({ status: 'available' }, blocked).status, 'available')
})

test('repeated removal is recorded without assuming a sale', async () => {
  const { inferListingState, nextMonitoredStatus } = await load()
  const gone = inferListingState({ httpStatus: 404 })
  const first = nextMonitoredStatus({ status: 'available' }, gone, new Date('2026-12-10T03:00:00Z'))
  assert.deepEqual(first, { status: 'available', sourceUnavailableCount: 1 })
  const second = nextMonitoredStatus({ status: 'available', sourceStatus: 'unavailable', sourceUnavailableCount: 1, sourceCheckedAt: '2026-12-10T03:00:00Z' }, gone, new Date('2026-12-12T03:00:00Z'))
  assert.deepEqual(second, { status: 'available', sourceUnavailableCount: 2 })
  assert.deepEqual(nextMonitoredStatus({ status: 'available', sourceStatus: 'unavailable', sourceUnavailableCount: 2, sourceCheckedAt: '2026-12-12T03:00:00Z' }, gone, new Date('2026-12-14T03:00:00Z')), { status: 'available', sourceUnavailableCount: 2 })
})

test('an explicit sold notice marks an available listing sold', async () => {
  const { inferListingState, nextMonitoredStatus } = await load()
  const sold = inferListingState({
    httpStatus: 200,
    requestedUrl: 'https://www.immobiliare.it/annunci/120467710/',
    finalUrl: 'https://www.immobiliare.it/annunci/120467710/',
    bodyText: page('Questo immobile è stato venduto')
  })
  assert.equal(sold.sourceStatus, 'sold')
  assert.equal(nextMonitoredStatus({ status: 'available' }, sold).status, 'sold')
})

test('active listing and generic sold words do not trigger sold status', async () => {
  const { inferListingState, nextMonitoredStatus } = await load()
  const active = inferListingState({
    httpStatus: 200,
    requestedUrl: 'https://www.immobiliare.it/annunci/120467710/',
    finalUrl: 'https://www.immobiliare.it/annunci/120467710/',
    bodyText: page('Altri immobili venduti nella zona')
  })
  assert.equal(active.sourceStatus, 'active')
  assert.equal(nextMonitoredStatus({ status: 'sold' }, active).status, 'sold')
  assert.equal(inferListingState({ httpStatus: 429, bodyText: page('annuncio non disponibile') }).sourceStatus, 'unknown')
})

test('the three user-reported unavailable listings are marked sold in bundled inventory', () => {
  const properties = JSON.parse(fs.readFileSync('data/local-properties.json', 'utf8'))
  for (const slug of ['calabria-villino-panoramico-badolato', 'campania-casa-indipendente-apice-tignano', 'toscana-capriccio-celle-puccini-pescaglia-5119267']) {
    assert.equal(properties.find((item) => item.slug?.current === slug)?.status, 'sold')
  }
})

test('stable source shards check each listing once across consecutive days', async () => {
  const { sourceShard } = await load()
  const properties = JSON.parse(fs.readFileSync('data/local-properties.json', 'utf8'))
  const ids = properties.filter((item) => item.sourceUrl && item.status === 'available').map((item) => item._id)
  assert.ok(ids.length > 200)
  const firstDay = ids.filter((id) => sourceShard(id) === 0)
  const secondDay = ids.filter((id) => sourceShard(id) === 1)
  assert.equal(firstDay.length + secondDay.length, ids.length)
  assert.equal(new Set([...firstDay, ...secondDay]).size, ids.length)
})

test('public inventory keeps checked-in content but shows a persisted sold state', async () => {
  const { overlayRuntimeStatus } = await import('../lib/propertyStatusOverlay.mjs')
  const bundled = { _id: 'local-1', title: { it: 'Titolo aggiornato' }, status: 'available', images: ['new.jpg'] }
  const stored = { _id: 'local-1', title: { it: 'Titolo vecchio' }, status: 'sold', images: ['old.jpg'], sourceUnavailableCount: 2 }
  assert.deepEqual(overlayRuntimeStatus(bundled, stored), {
    ...bundled, status: 'sold', sourceUnavailableCount: 2
  })
  assert.equal(overlayRuntimeStatus({ ...bundled, status: 'sold' }, { ...stored, status: 'available' }).status, 'sold')
})
