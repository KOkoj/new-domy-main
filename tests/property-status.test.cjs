const { test } = require('node:test')
const assert = require('node:assert/strict')

const loadOverlay = () => import('../lib/propertyStatusOverlay.mjs')
const loadStatus = () => import('../lib/propertyStatus.mjs')

const bundled = { _id: 'local-1', slug: { current: 'dum-1' }, title: { cs: 'Text z gitu' }, status: 'available' }

test('legacy stored rows can still set sold, reserved and withdrawn', async () => {
  const { overlayRuntimeStatus } = await loadOverlay()
  assert.equal(overlayRuntimeStatus(bundled, { status: 'sold' }).status, 'sold')
  assert.equal(overlayRuntimeStatus(bundled, { status: 'reserved' }).status, 'reserved')
  assert.equal(overlayRuntimeStatus(bundled, { status: 'withdrawn' }).status, 'withdrawn')
  // A stale copy of "available" without an explicit override never unsells.
  assert.equal(overlayRuntimeStatus({ ...bundled, status: 'sold' }, { status: 'available' }).status, 'sold')
})

test('an explicit override can return a sold git property to the offer', async () => {
  const { overlayRuntimeStatus, buildStatusOverride } = await loadOverlay()
  const override = buildStatusOverride({ status: 'available', source: 'admin', at: '2026-12-11T10:00:00.000Z', holdAutoMark: true })
  const result = overlayRuntimeStatus({ ...bundled, status: 'sold' }, { status: 'available', statusOverride: override, title: { cs: 'Starý text' } })
  assert.equal(result.status, 'available')
  assert.equal(result.title.cs, 'Text z gitu')
  assert.deepEqual(result.statusOverride, override)
})

test('override applies withdrawn and a newer git status decision wins', async () => {
  const { overlayRuntimeStatus, buildStatusOverride } = await loadOverlay()
  const override = buildStatusOverride({ status: 'withdrawn', source: 'admin', at: '2026-12-11T10:00:00.000Z' })
  assert.equal(overlayRuntimeStatus(bundled, { statusOverride: override }).status, 'withdrawn')
  const newerGit = { ...bundled, status: 'reserved', statusUpdatedAt: '2026-12-12T10:00:00.000Z' }
  assert.equal(overlayRuntimeStatus(newerGit, { statusOverride: override }).status, 'reserved')
})

test('invalid overrides and drafts are ignored', async () => {
  const { overlayRuntimeStatus, buildStatusOverride } = await loadOverlay()
  assert.equal(overlayRuntimeStatus(bundled, { statusOverride: { status: 'gone', at: '2026-12-11T10:00:00Z' } }).status, 'available')
  assert.equal(overlayRuntimeStatus(bundled, { statusOverride: { status: 'sold', at: 'nope' } }).status, 'available')
  const draft = { ...bundled, status: 'draft' }
  assert.equal(overlayRuntimeStatus(draft, { statusOverride: buildStatusOverride({ status: 'available' }) }).status, 'draft')
  assert.throws(() => buildStatusOverride({ status: 'draft' }))
})

test('bulk plan skips unknown, unchanged and draft properties', async () => {
  const { planBulkStatusChange } = await loadStatus()
  const properties = [
    { _id: 'a', slug: { current: 'a' }, status: 'available' },
    { _id: 'b', slug: { current: 'b' }, status: 'sold' },
    { _id: 'c', slug: { current: 'c' }, status: 'draft' }
  ]
  const plan = planBulkStatusChange(properties, ['a', 'b', 'c', 'x', 'a'], 'sold')
  assert.equal(plan.ok, true)
  assert.deepEqual(plan.changes.map((change) => [change.slug, change.fromStatus, change.toStatus]), [['a', 'available', 'sold']])
  assert.deepEqual(plan.skipped.map((item) => item.reason), ['unchanged', 'draft', 'not_found'])
  assert.equal(planBulkStatusChange(properties, ['a'], 'draft').ok, false)
  assert.equal(planBulkStatusChange(properties, [], 'sold').ok, false)
  assert.equal(planBulkStatusChange(properties, ['b'], 'available').changes.length, 1)
})

test('public property list leaves out withdrawn listings, admin can include them', async () => {
  const fs = require('node:fs')
  const vm = require('node:vm')
  const path = require('node:path')
  const source = fs.readFileSync(path.join(__dirname, '..', 'lib/propertyApi.js'), 'utf8')
    .replace(/^import .* from .*$/gm, '').replace(/export /g, '')
  const inventory = [
    { _id: 'a', slug: { current: 'a' }, status: 'available' },
    { _id: 'b', slug: { current: 'b' }, status: 'sold' },
    { _id: 'c', slug: { current: 'c' }, status: 'withdrawn' }
  ]
  const sandbox = {
    process: { env: {} },
    console,
    getLocalProperties: async () => inventory,
    getLocalPropertyBySlug: async (key) => inventory.find((item) => item.slug.current === key),
    isDisplayableProperty: (item) => Boolean(item?.slug?.current),
    isPropertyAlias: () => false,
    resolvePropertySlug: (slug) => slug,
    mergePropertyRecords: (a, b) => b || a,
    filterListableProperties: (items) => items,
    module: { exports: {} }
  }
  vm.runInNewContext(`${source}\nmodule.exports = { getAllProperties, getPropertyBySlug }`, sandbox)
  const api = sandbox.module.exports
  const publicList = await api.getAllProperties(new URLSearchParams())
  assert.equal(publicList.map((item) => item.slug.current).sort().join(','), 'a,b')
  const adminList = await api.getAllProperties(new URLSearchParams(), { includeWithdrawn: true })
  assert.equal(adminList.length, 3)
  // The detail URL keeps working and shows the overlay.
  assert.equal((await api.getPropertyBySlug('c')).status, 'withdrawn')
})

test('withdrawn is the only status hidden from public lists', async () => {
  const { isPubliclyListedStatus } = await loadStatus()
  assert.equal(isPubliclyListedStatus('withdrawn'), false)
  for (const status of ['available', 'reserved', 'sold', undefined]) {
    assert.equal(isPubliclyListedStatus(status), true)
  }
})
