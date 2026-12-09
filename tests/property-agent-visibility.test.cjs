const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const source = fs.readFileSync(path.join(__dirname, '..', 'lib', 'propertyTransform.js'), 'utf8')
  .replace(/^import .*$/gm, '')
  .replaceAll('export ', '')
const { isDisplayableProperty } = vm.runInNewContext(
  source + '\n;({ isDisplayableProperty })',
  {}
)

test('agent drafts stay private while reviewed, reserved, and sold listings remain accessible', () => {
  const listing = { _id: 'local-example', slug: { current: 'example' }, images: ['/real-photo.jpg'] }
  for (const status of ['draft', 'private', 'archived', 'hidden']) {
    assert.equal(isDisplayableProperty({ ...listing, status }), false, status)
  }
  for (const status of ['available', 'reserved', 'sold']) {
    assert.equal(isDisplayableProperty({ ...listing, status }), true, status)
  }
})

test('source monitor cannot turn an agent draft into a public listing', () => {
  const monitorSource = fs.readFileSync(path.join(__dirname, '..', 'lib', 'sourceStatusMonitor.js'), 'utf8')
    .replace(/^import .*$/gm, '').replaceAll('export ', '')
  const { canMonitorSource } = vm.runInNewContext(monitorSource + '\n;({ canMonitorSource })', {})
  const listing = { sourceUrl: 'https://www.immobiliare.it/annunci/131160634/' }
  assert.equal(canMonitorSource({ ...listing, status: 'draft' }), false)
  assert.equal(canMonitorSource({ ...listing, status: 'private' }), false)
  assert.equal(canMonitorSource({ ...listing, status: 'available' }), true)
})
