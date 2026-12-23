const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')

const slider = readFileSync('components/PropertySlider.jsx', 'utf8')
const card = readFileSync('components/property-card/PropertyCardV2b.jsx', 'utf8')
const css = readFileSync('components/property-card/property-card.css', 'utf8')

test('slider cards enable native photo swipes only with multiple usable photos', () => {
  assert.doesNotMatch(slider, /swipe=\{false\}/)
  assert.match(card, /data-swipe=\{swipe && total > 1\}/)
  assert.match(css, /\.dvi-card-strip\s*\{[^}]*overflow-x: auto;[^}]*touch-action: pan-x pan-y;/)
})

test('Embla yields multi-photo touches and keeps other drags', () => {
  const [, callback] = slider.match(/watchDrag: (.+),/)
  const watchDrag = require('node:vm').runInNewContext(callback)
  const drag = (type, swipe) => watchDrag(null, {
    type,
    target: { closest: selector => swipe && selector === '[data-swipe="true"]' ? {} : null },
  })
  assert.equal(drag('touchstart', true), false)
  assert.equal(drag('touchstart', false), true)
  assert.equal(drag('mousedown', true), true)
})
