const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const root = path.join(__dirname, '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const names = ['getItalyPoint', 'projectToPeel', 'placeTownLabel']
const sandbox = { module: { exports: {} } }
vm.runInNewContext(`${read('lib/italyPeelMap.js').replace(/export /g, '')}\nmodule.exports = {${names}}`, sandbox)
const { getItalyPoint, projectToPeel, placeTownLabel } = sandbox.module.exports
const inventory = require('../data/local-properties.json')

test('only a real point in Italy produces a pin', () => {
  assert.deepEqual([...getItalyPoint({ lat: 46.2977, lng: 13.0515 })], [46.2977, 13.0515])
  assert.deepEqual([...getItalyPoint([13.0515, 46.2977])], [46.2977, 13.0515])
  for (const value of [null, undefined, {}, { lat: 0, lng: 0 }, { lat: 'x', lng: 12 }, { lat: 50.08, lng: 14.43 }]) {
    assert.equal(getItalyPoint(value), null)
  }
})

test('every pin and town name in the inventory stays inside the revealed triangle', () => {
  let pins = 0
  for (const property of inventory) {
    const point = getItalyPoint(property.location?.coordinates)
    if (!point) continue
    pins += 1
    const [x, y] = projectToPeel(point)
    assert.ok(x + y > 100 && x < 100 && y < 100, `${property.slug.current}: marker ${x}, ${y}`)
    for (const town of new Set(Object.values(property.location.city.name))) {
      const label = placeTownLabel(point, town)
      assert.ok(label.overflow < 1, `${town}: ${JSON.stringify(label)}`)
    }
  }
  assert.ok(pins > 0)
})

test('the map is inlined once in the root layout and never loaded as an asset', () => {
  assert.equal(read('app/layout.js').match(/<ItalyLand \/>/g).length, 1)
  assert.match(read('components/property-card/ItalyMap.jsx'), /<use href="#italy-land"/)
  assert.doesNotMatch(read('components/property-card/property-card.css'), /url\(/)
})
