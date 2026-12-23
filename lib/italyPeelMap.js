// Geometry of the map under the peeled corner of a property card. Pure helpers, no React.
//
// The land shapes in components/property-card/italyLand.js are framed to a 260 x 187.2 box:
// 10.2 units per degree of latitude, longitude scaled by cos(42°).
const WIDTH = 260
const HEIGHT = 187.2
const UNITS_PER_LAT = 10.2
const UNITS_PER_LNG = UNITS_PER_LAT * Math.cos((42 * Math.PI) / 180)

const ITALY_BOUNDS = { south: 35.4, north: 47.2, west: 6.5, east: 18.6 }

// Returns [lat, lng], or null when the listing has no usable point in Italy. Some imports
// store 0/0, so a present pair is not enough. Never guess from the region: a missing point
// hides the map instead of showing a wrong pin.
export function getItalyPoint(coordinates) {
  if (!coordinates) return null
  // Same shapes as transformPropertyListing: { lat, lng } or GeoJSON [lng, lat].
  const lat = Number(coordinates.lat ?? coordinates[1])
  const lng = Number(coordinates.lng ?? coordinates[0])
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  const { south, north, west, east } = ITALY_BOUNDS
  return lat >= south && lat <= north && lng >= west && lng <= east ? [lat, lng] : null
}

// Position in the peel box, in percent.
export function projectToPeel([lat, lng]) {
  return [
    ((251 - (18.52 - lng) * UNITS_PER_LNG) / WIDTH) * 100,
    ((179.2 - (lat - 36.65) * UNITS_PER_LAT) / HEIGHT) * 100,
  ]
}

// Label metrics in px, measured against the smallest peel box in use (a 280px card).
const BOX_WIDTH = 202
const BOX_HEIGHT = (BOX_WIDTH * HEIGHT) / WIDTH
const CHAR_WIDTH = 7.2
const LINE_HEIGHT = 17
const LABEL_WIDTHS = [96, 66, 130]
const GAP = 10

function wrapLabel(name, maxWidth) {
  // Browsers also break after a hyphen (Toscolano-Maderno).
  const words = name.split(/\s+|(?<=-)/)
  const limit = Math.max(maxWidth, ...words.map((word) => word.length * CHAR_WIDTH))
  const lines = ['']
  for (const word of words) {
    const line = lines[lines.length - 1]
    const joined = !line || line.endsWith('-') ? line + word : `${line} ${word}`
    if (joined.length * CHAR_WIDTH <= limit) lines[lines.length - 1] = joined
    else lines.push(word)
  }
  return {
    maxWidth: Math.ceil(limit),
    width: Math.max(...lines.map((line) => line.length * CHAR_WIDTH)),
    height: lines.length * LINE_HEIGHT,
  }
}

function labelBox(side, x, y, { width, height }) {
  if (side === 'right') return { left: x + GAP, top: y - height / 2 }
  if (side === 'left') return { left: x - GAP - width, top: y - height / 2 }
  // Centred on the marker, slid sideways when that would cross the fold or the card edge.
  const top = side === 'above' ? y - 8 - height : y + 8
  const foldLeft = (1 - top / BOX_HEIGHT) * BOX_WIDTH
  const left = Math.min(Math.max(x - width / 2, foldLeft), BOX_WIDTH - 4 - width)
  return { left, top, shift: Math.round(left - (x - width / 2)) }
}

// Picks the side of the marker where the town name fits inside the revealed triangle
// (below the fold, inside the card edges). `shift` is a sideways nudge in px;
// `overflow` is how many px stick out (0 when the name fits).
export function placeTownLabel(point, name) {
  const [xPercent, yPercent] = projectToPeel(point)
  const x = (xPercent / 100) * BOX_WIDTH
  const y = (yPercent / 100) * BOX_HEIGHT
  const lng = point[1]
  const preferred = lng < 10 ? 'right' : lng > 14 ? 'left' : 'below'
  const sides = [preferred, ...['below', 'left', 'right', 'above'].filter((side) => side !== preferred)]

  let best = null
  for (const maxWidth of LABEL_WIDTHS) {
    const label = wrapLabel(name, maxWidth)
    for (const side of sides) {
      const { left, top, shift = 0 } = labelBox(side, x, y, label)
      // The fold runs from bottom-left to top-right; the label's top-left corner is nearest.
      const behindFold = (1 - left / BOX_WIDTH - top / BOX_HEIGHT) * BOX_HEIGHT
      const overflow =
        Math.max(0, behindFold) +
        Math.max(0, left + label.width - (BOX_WIDTH - 4)) +
        Math.max(0, top + label.height - (BOX_HEIGHT - 3))
      if (!best || overflow < best.overflow) best = { side, shift, maxWidth: label.maxWidth, overflow }
      if (overflow < 0.5) return best
    }
  }
  return best
}
