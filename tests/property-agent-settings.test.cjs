const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const source = fs.readFileSync(path.join(__dirname, '..', 'lib', 'propertyAgentSettings.js'), 'utf8')
  .replace(/^import .*$/gm, '').replaceAll('export ', '')

function load(error) {
  return vm.runInNewContext(source + '\n;({ getAgentSettings, sanitizeAgentSettings })', {
    getSupabaseAdminClient: () => ({ storage: { from: () => ({
      download: async () => ({ data: null, error })
    }) } })
  })
}

test('default criteria are used only when the settings object is missing', async () => {
  const missing = load({ statusCode: '404', message: 'Object not found' })
  const settings = await missing.getAgentSettings()
  assert.equal(settings.maxPrice, 160000)
  assert.deepEqual([...settings.regions], ['Toscana', 'Lazio', 'Abruzzo', 'Campania', 'Puglia'])
  const forbidden = load({ statusCode: '403', message: 'Forbidden' })
  await assert.rejects(forbidden.getAgentSettings(), (error) => error.message === 'Forbidden')
})

test('settings accept only configured regions and bounded prices', () => {
  const { sanitizeAgentSettings } = load(null)
  const settings = sanitizeAgentSettings({ regions: ['Toscana', 'Toscana', 'Lombardia'], maxPrice: 125000, enabled: false })
  assert.deepEqual([...settings.regions], ['Toscana'])
  assert.equal(settings.maxPrice, 125000)
  assert.equal(settings.enabled, false)
})
