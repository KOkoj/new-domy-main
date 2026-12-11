const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')

const load = () => import('../lib/availabilityImport.mjs')
// Field name of the report timestamp as defined by the check script.
const { REPORT_TIME_FIELD } = require('../lib/availabilityImport.mjs')

const brief = (id, extra = {}) => ({
  id: String(id),
  name: `Dům ${id}`,
  city: 'Lucca',
  url: `https://www.immobiliare.it/annunci/${id}/`,
  since: '2026-12-10T08:00:00.000Z',
  ...extra
})

const property = (slug, immoId, status = 'available', extra = {}) => ({
  _id: `local-${slug}`,
  slug: { current: slug },
  title: { cs: `Dům ${slug}` },
  status,
  sourceUrl: immoId ? `https://www.immobiliare.it/annunci/${immoId}/` : 'https://www.idealista.it/immobile/1/',
  ...extra
})

const report = (overrides = {}) => ({
  [REPORT_TIME_FIELD]: '2026-12-11T19:00:00.000Z',
  summaryCs: 'Ke dni 2026-12-11: 35 v nabídce.',
  counts: { total: 216, live: 35, removedConfirmed: 3 },
  problems: [],
  newlyConfirmedRemovedToday: [brief(1001)],
  unreportedRemoved: [brief(1001)],
  knownRemoved: [brief(1002), brief(1003)],
  pendingConfirmation: [brief(2001)],
  backLiveToday: [brief(3001)],
  ...overrides
})

test('extracts Immobiliare IDs only from Immobiliare listing URLs', async () => {
  const { extractImmobiliareId } = await load()
  assert.equal(extractImmobiliareId('https://www.immobiliare.it/annunci/132542708/'), '132542708')
  assert.equal(extractImmobiliareId('https://immobiliare.it/annunci/132542708'), '132542708')
  assert.equal(extractImmobiliareId('https://www.idealista.it/annunci/132542708/'), null)
  assert.equal(extractImmobiliareId('https://evil.example/www.immobiliare.it/annunci/1234567/'), null)
  assert.equal(extractImmobiliareId('https://www.immobiliare.it/vendita-case/lucca/'), null)
  assert.equal(extractImmobiliareId('not a url'), null)
})

test('report parser takes only confirmed removals and ignores pending ones', async () => {
  const { parseAvailabilityPayload } = await load()
  const parsed = parseAvailabilityPayload(report())
  assert.equal(parsed.ok, true)
  assert.equal(parsed.kind, 'report')
  assert.deepEqual(parsed.removed.map((item) => item.id), ['1001', '1002', '1003'])
  assert.deepEqual(parsed.pending.map((item) => item.id), ['2001'])
  assert.deepEqual(parsed.backLive.map((item) => item.id), ['3001'])
  assert.equal(parsed.summaryCs, 'Ke dni 2026-12-11: 35 v nabídce.')
})

test('state parser maps item statuses and ignores pending, live and unchecked', async () => {
  const { parseAvailabilityPayload } = await load()
  const parsed = parseAvailabilityPayload({
    version: 1,
    lastRunAt: '2026-12-11T18:00:00.000Z',
    items: {
      1001: { id: '1001', status: 'removed', confirmedRemovedAt: '2026-12-10T09:00:00.000Z' },
      1002: { id: '1002', status: 'removed', lastChecked: '2026-12-09T09:00:00.000Z', seeded: true },
      2001: { id: '2001', status: 'pending_removed' },
      3001: { id: '3001', status: 'live', backLiveAt: '2026-12-11T10:00:00.000Z' },
      4001: { id: '4001', status: 'unchecked' }
    }
  })
  assert.equal(parsed.ok, true)
  assert.equal(parsed.kind, 'state')
  assert.equal(parsed.reportedAt, '2026-12-11T18:00:00.000Z')
  assert.deepEqual(parsed.removed.map((item) => item.id), ['1001', '1002'])
  assert.equal(parsed.removed[0].since, '2026-12-10T09:00:00.000Z')
  assert.deepEqual(parsed.live.map((item) => item.id), ['3001'])
  assert.deepEqual(parsed.backLive.map((item) => item.id), ['3001'])
  assert.equal(parsed.counts.notYetChecked, 1)
})

test('bundled inventory pairs Immobiliare listings by source URL', async () => {
  const { indexPropertiesByImmobiliareId } = await load()
  const properties = JSON.parse(fs.readFileSync('data/local-properties.json', 'utf8'))
  const index = indexPropertiesByImmobiliareId(properties)
  assert.ok(index.size > 200)
})

test('payload validation rejects malformed, oversized and incomplete input', async () => {
  const { parseAvailabilityPayload, parseAvailabilityText, MAX_PAYLOAD_BYTES } = await load()
  assert.equal(parseAvailabilityPayload(null).ok, false)
  assert.equal(parseAvailabilityPayload([]).ok, false)
  assert.equal(parseAvailabilityPayload({ hello: 'world' }).ok, false)
  assert.equal(parseAvailabilityPayload(report({ [REPORT_TIME_FIELD]: 'yesterday-ish' })).ok, false)
  assert.equal(parseAvailabilityPayload(report({ knownRemoved: 'x' })).ok, false)
  assert.equal(parseAvailabilityPayload(report({ knownRemoved: [{ id: '../etc' }] })).ok, false)
  assert.equal(parseAvailabilityPayload({ items: { a: { id: '1001', status: 'gone' } }, lastRunAt: '2026-12-11T10:00:00Z' }).ok, false)
  assert.equal(parseAvailabilityPayload({ items: { a: { id: '1001', status: 'live' } } }).ok, false)
  assert.equal(parseAvailabilityText('{').ok, false)
  assert.equal(parseAvailabilityText('').ok, false)
  assert.equal(parseAvailabilityText(' '.repeat(MAX_PAYLOAD_BYTES + 1)).ok, false)
  assert.equal(parseAvailabilityText(JSON.stringify(report())).ok, true)
})

test('import marks only available Immobiliare matches and records unmatched IDs', async () => {
  const { parseAvailabilityPayload, planAvailabilityImport } = await load()
  const parsed = parseAvailabilityPayload(report())
  const plan = planAvailabilityImport({
    parsed,
    properties: [
      property('a', 1001),
      property('b', 1002, 'sold'),
      property('c', 2001),
      property('d', 3001),
      property('e', null)
    ]
  })
  assert.equal(plan.status, 'ok')
  assert.deepEqual(plan.toMark.map((item) => item.slug), ['a'])
  assert.deepEqual(plan.alreadyMarked.map((item) => item.slug), ['b'])
  assert.deepEqual(plan.unmatched, ['1003'])
  assert.deepEqual(plan.backLive.map((item) => item.slugs), [['d']])
})

test('reserved and withdrawn houses are never changed by the import', async () => {
  const { parseAvailabilityPayload, planAvailabilityImport } = await load()
  const parsed = parseAvailabilityPayload(report())
  const plan = planAvailabilityImport({
    parsed,
    properties: [property('a', 1001, 'reserved'), property('b', 1002, 'withdrawn')]
  })
  assert.equal(plan.toMark.length, 0)
  assert.equal(plan.alreadyMarked.length, 2)
})

test('an import above the limit is suspicious and marks nothing automatically', async () => {
  const { parseAvailabilityPayload, planAvailabilityImport, resolveMaxAutoMark, DEFAULT_MAX_AUTO_MARK } = await load()
  const ids = Array.from({ length: 63 }, (_, index) => 50000 + index)
  const parsed = parseAvailabilityPayload(report({
    newlyConfirmedRemovedToday: [],
    unreportedRemoved: [],
    knownRemoved: ids.map((id) => brief(id))
  }))
  const properties = ids.map((id) => property(`p${id}`, id))
  const plan = planAvailabilityImport({ parsed, properties, maxAutoMark: resolveMaxAutoMark(undefined) })
  assert.equal(DEFAULT_MAX_AUTO_MARK, 25)
  assert.equal(plan.status, 'suspicious')
  assert.equal(plan.toMark.length, 63)
  assert.match(plan.reason, /63/)
  const atLimit = planAvailabilityImport({ parsed, properties: properties.slice(0, 25), maxAutoMark: 25 })
  assert.equal(atLimit.status, 'ok')
  assert.equal(resolveMaxAutoMark('40'), 40)
  assert.equal(resolveMaxAutoMark('0'), 25)
  assert.equal(resolveMaxAutoMark('abc'), 25)
})

test('older or duplicate reports are rejected', async () => {
  const { parseAvailabilityPayload, planAvailabilityImport } = await load()
  const parsed = parseAvailabilityPayload(report())
  assert.equal(planAvailabilityImport({ parsed, lastAcceptedReportedAt: '2026-12-12T00:00:00.000Z' }).status, 'rejected')
  assert.equal(planAvailabilityImport({ parsed, lastAcceptedReportedAt: parsed.reportedAt }).status, 'rejected')
  assert.equal(planAvailabilityImport({ parsed, lastAcceptedReportedAt: '2026-12-10T00:00:00.000Z' }).status, 'ok')
})

test('a manual return to the offer holds until the listing is seen again', async () => {
  const { parseAvailabilityPayload, planAvailabilityImport, isAutoMarkHeld } = await load()
  const parsed = parseAvailabilityPayload(report())
  const returned = property('a', 1001, 'available', {
    statusOverride: { status: 'available', source: 'admin', at: '2026-12-11T10:00:00.000Z', holdAutoMark: true }
  })
  const held = planAvailabilityImport({ parsed, properties: [returned] })
  assert.equal(held.toMark.length, 0)
  assert.deepEqual(held.held.map((item) => item.slug), ['a'])

  // An older "not removed" observation does not release the hold.
  assert.equal(isAutoMarkHeld(returned, { last_not_removed_at: '2026-12-11T09:00:00.000Z' }), true)
  // A later import saw the listing live again: the hold is released.
  const released = planAvailabilityImport({
    parsed,
    properties: [returned],
    findings: new Map([['1001', { last_not_removed_at: '2026-12-11T12:00:00.000Z' }]])
  })
  assert.deepEqual(released.toMark.map((item) => item.slug), ['a'])
})

test('finding rows release holds when a removed ID disappears from the report', async () => {
  const { parseAvailabilityPayload, buildFindingRows } = await load()
  const parsed = parseAvailabilityPayload(report())
  const rows = buildFindingRows({
    parsed,
    properties: [property('a', 1001), property('z', 9999)],
    priorFindings: new Map([['9999', { immo_id: '9999', check_status: 'removed', property_slug: 'z' }]]),
    importId: 'imp-1',
    now: '2026-12-11T20:00:00.000Z'
  })
  const byId = Object.fromEntries(rows.map((row) => [row.immo_id, row]))
  assert.equal(byId['1001'].check_status, 'removed')
  assert.equal(byId['1001'].property_slug, 'a')
  assert.equal(byId['2001'].check_status, 'pending_removed')
  assert.equal(byId['3001'].check_status, 'live')
  assert.equal(byId['3001'].back_live_at, '2026-12-10T08:00:00.000Z')
  assert.equal(byId['9999'].check_status, 'not_removed')
  assert.equal(byId['9999'].last_not_removed_at, '2026-12-11T20:00:00.000Z')
})

test('auto sold reason and stale detection', async () => {
  const { autoSoldReason, isImportStale } = await load()
  assert.equal(autoSoldReason('2026-12-10T08:00:00.000Z'), 'Inzerát zmizel z Immobiliare, potvrzeno kontrolou 10. 12.')
  assert.equal(autoSoldReason(null), 'Inzerát zmizel z Immobiliare, potvrzeno kontrolou')
  const now = new Date('2026-12-11T20:00:00.000Z')
  assert.equal(isImportStale('2026-12-11T00:00:00.000Z', now), false)
  assert.equal(isImportStale('2026-12-10T07:00:00.000Z', now), true)
  assert.equal(isImportStale(null, now), true)
})
