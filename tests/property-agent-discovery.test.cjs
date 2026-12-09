const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createHash } = require('node:crypto')

const sourceFile = fs.readFileSync(path.join(__dirname, '..', 'lib', 'propertyAgentSource.js'), 'utf8')
  .replace(/^import .*$/gm, '').replaceAll('export ', '')
const agentFile = fs.readFileSync(path.join(__dirname, '..', 'lib', 'propertyAgent.js'), 'utf8')
  .replace(/^import .*$/gm, '').replaceAll('export ', '')

test('daily discovery creates one private sourced draft and skips it on the next run', async () => {
  const rows = new Map()
  const database = {
    from: () => ({
      select: () => ({ eq: (_, id) => ({ maybeSingle: async () => ({ data: rows.has(id) ? { id } : null, error: null }) }) }),
      insert: async (row) => { rows.set(row.id, row.data); return { error: null } }
    }),
    storage: { from: () => ({}) }
  }
  const fetch = async (url) => {
    if (url === 'https://api.tavily.com/search') return {
      ok: true, json: async () => ({ results: [{
        url: 'https://www.immobiliare.it/annunci/131160634/',
        title: 'Casa indipendente a Cesano', content: 'Prezzo: 50.000 € | 45 mq', images: []
      }] })
    }
    if (url === 'https://api.groq.com/openai/v1/chat/completions') return {
      ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({
        titleIt: 'Casa indipendente a Cesano', titleCs: 'Samostatný dům v Cesanu', titleEn: 'Detached house in Cesano',
        descriptionIt: 'Casa indipendente di 45 mq.', descriptionCs: 'Samostatný dům o ploše 45 m².',
        descriptionEn: 'Detached house of 45 sqm.', city: 'Cesano', address: 'Cesano'
      }) } }] })
    }
    throw new Error('Unexpected request')
  }
  const context = {
    createHash, URL, AbortSignal, Buffer, fetch,
    process: { env: { TAVILY_API_KEY: 'test', GROQ_API_KEY: 'test',
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test' } },
    getAgentSettings: async () => ({ enabled: true, regions: ['Abruzzo'], maxPrice: 160000 }),
    getLocalProperties: async () => [...rows.values()],
    getSupabaseAdminClient: () => database,
    inspectListing: async () => ({ verified: false, title: '', description: '', imageUrls: [] }),
    sharp: () => { throw new Error('No photos were supplied') }
  }
  const { runPropertyDiscovery } = vm.runInNewContext(
    sourceFile + '\n' + agentFile + '\n;({ runPropertyDiscovery })', context
  )
  const first = await runPropertyDiscovery()
  assert.equal(first.created, 1)
  const property = [...rows.values()][0]
  assert.equal(property.status, 'draft')
  assert.equal(property.price.amount, 50000)
  assert.equal(property.sourceUrl, 'https://www.immobiliare.it/annunci/131160634')
  assert.equal(property.description.cs, 'Samostatný dům o ploše 45 m².')
  const second = await runPropertyDiscovery()
  assert.equal(second.created, 0)
  assert.equal(second.skipped, 1)
  assert.equal(rows.size, 1)
})
