const test = require('node:test')
const assert = require('node:assert/strict')

const load = () => import('../lib/domyAgentTask.mjs')

test('natural language property tasks keep the requested target within limits', async () => {
  const { normalizeAgentTask } = await load()
  assert.deepEqual(normalizeAgentTask({ prompt: 'Trova case con giardino in Toscana', target_count: 20 }), {
    prompt: 'Trova case con giardino in Toscana', target_count: 20, task_type: 'property_discovery'
  })
  assert.throws(() => normalizeAgentTask({ prompt: 'Trova case con giardino in Toscana', target_count: 0 }))
  assert.throws(() => normalizeAgentTask({ prompt: 'Trova case con giardino in Toscana', target_count: 51 }))
})

test('browser candidates require an approved source and valid price', async () => {
  const { canonicalApprovedUrl, normalizeWorkerCandidate } = await load()
  const domains = ['partner.example']
  assert.equal(canonicalApprovedUrl('https://www.partner.example/annuncio/123/?ref=search', domains), 'https://partner.example/annuncio/123')
  assert.equal(canonicalApprovedUrl('https://partner.example/', domains), null)
  assert.equal(canonicalApprovedUrl('https://evil.example/annuncio/123', domains), null)
  assert.equal(canonicalApprovedUrl('http://partner.example/annuncio/123', domains), null)
  assert.equal(normalizeWorkerCandidate({ source_url: 'https://evil.example/annuncio/123', price_eur: 100000, title_it: 'Villa' }, domains), null)
  assert.equal(normalizeWorkerCandidate({ source_url: 'https://partner.example/annuncio/123', price_eur: 0, title_it: 'Villa' }, domains), null)
  assert.deepEqual(normalizeWorkerCandidate({ source_url: 'https://partner.example/annuncio/123', price_eur: 100000, title_it: 'Villa' }, domains), {
    source_url: 'https://partner.example/annuncio/123', region: 'Da verificare', region_verified: false,
    title_it: 'Villa', price_eur: 100000, source_excerpt: '', search_provider: 'domy_browser_worker',
    source_state: 'unverified', source_http_status: null
  })
})

test('daily schedule uses Budapest local date and waits until configured hour', async () => {
  const { dailyTaskKey } = await load()
  assert.equal(dailyTaskKey(new Date('2026-12-12T07:59:00Z'), 9), null)
  assert.equal(dailyTaskKey(new Date('2026-12-12T08:00:00Z'), 9), 'daily:2026-12-12')
  assert.equal(dailyTaskKey(new Date('2026-07-12T07:00:00Z'), 9), 'daily:2026-07-12')
})
