const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const inventory = require('../data/local-properties.json')
const sourceIds = [
  '134480035', '132072840', '116234561', '134444683', '135653785',
  '134071433', '128105948', '133689108', '122780764', '119219641',
  '130162356', '132860080', '133843204', '135100675', '132533830'
]

test('all 15 Sicily listings have unique slugs, localized SEO, filters and local photos', () => {
  const slugs = inventory.map((property) => property?.slug?.current)
  assert.equal(new Set(slugs).size, slugs.length, 'all inventory slugs must be unique')

  for (const id of sourceIds) {
    const url = `https://www.immobiliare.it/annunci/${id}/`
    const matches = inventory.filter((property) => property.sourceUrl === url)
    assert.equal(matches.length, 1, `${id} must be listed exactly once`)
    const property = matches[0]
    assert.equal(property.status, 'available')
    assert.equal(property.location.city.region.name.it, 'Sicilia')
    assert.ok(['house', 'villa', 'apartment'].includes(property.propertyType))
    for (const language of ['it', 'en', 'cs']) {
      assert.ok(property.title[language]?.length > 15)
      assert.ok(property.description[language]?.length > 80)
      assert.ok(property.seoTitle[language]?.length > 15)
      assert.ok(property.seoDescription[language]?.length > 40)
    }
    assert.ok(property.price.amount > 0)
    assert.ok(property.specifications.squareFootage > 0)
    assert.ok(property.specifications.rooms > 0)
    assert.ok(property.images.length >= 7)
    for (const image of property.images) {
      assert.ok(image.startsWith(`/uploads/properties/${property.slug.current}/`))
      const file = path.join(root, 'public', image.slice(1))
      assert.ok(fs.statSync(file).size > 1000, `${image} must exist and contain image data`)
    }
    const sourceFile = path.join(root, 'data/import/properties', property.slug.current, 'listing.json')
    const source = JSON.parse(fs.readFileSync(sourceFile, 'utf8'))
    assert.equal(source.source_url, url)
    assert.equal(source.source_image_mapping.length, property.images.length)
  }
})
