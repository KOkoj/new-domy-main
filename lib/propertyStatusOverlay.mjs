const STATUS_FIELDS = [
  'sourceStatus', 'sourceCheckedAt', 'sourceLastChangedAt', 'sourceStatusReason',
  'sourceHttpStatus', 'sourceFinalUrl', 'sourceUnavailableCount'
]

// Statuses a stored override may set on a checked-in property.
export const OVERRIDE_STATUSES = ['available', 'reserved', 'sold', 'withdrawn']
// Statuses that a legacy stored row (without an explicit override) may set.
const LEGACY_TERMINAL_STATUSES = ['sold', 'reserved', 'withdrawn']

function timestamp(value) {
  const parsed = Date.parse(value || '')
  return Number.isFinite(parsed) ? parsed : null
}

// An explicit, timestamped status decision written by the admin, the
// availability check or an import. It lives next to `status` in the stored
// row so the bundled inventory keeps owning every editorial field.
export function buildStatusOverride({ status, source = 'admin', at = new Date().toISOString(), holdAutoMark = false } = {}) {
  if (!OVERRIDE_STATUSES.includes(status)) throw new Error(`Unsupported status override: ${status}`)
  const override = { status, source, at }
  if (holdAutoMark && status === 'available') override.holdAutoMark = true
  return override
}

export function readStatusOverride(stored) {
  const override = stored?.statusOverride
  if (!override || typeof override !== 'object') return null
  if (!OVERRIDE_STATUSES.includes(override.status)) return null
  if (timestamp(override.at) === null) return null
  return override
}

export function overlayRuntimeStatus(bundled, stored) {
  if (!stored) return bundled
  const overlay = {}
  for (const field of STATUS_FIELDS) {
    if (stored[field] !== undefined) overlay[field] = stored[field]
  }

  const override = readStatusOverride(stored)
  // A newer status decision committed to git (`statusUpdatedAt`) wins over an
  // older runtime override, so the inventory can still correct a status.
  const bundledChangedAt = timestamp(bundled.statusUpdatedAt)
  const overrideIsCurrent = override &&
    (bundledChangedAt === null || timestamp(override.at) >= bundledChangedAt) &&
    // Drafts are never published by a runtime "back to offer" decision.
    !(bundled.status === 'draft' && override.status === 'available')

  if (overrideIsCurrent) {
    overlay.status = override.status
    overlay.statusOverride = override
  } else if (!override && bundled.status !== 'sold' && LEGACY_TERMINAL_STATUSES.includes(stored.status)) {
    // Legacy rows: a terminal status stored after deployment overrides only
    // the status. Copies of an older bundled "available" are ignored.
    overlay.status = stored.status
  }
  return { ...bundled, ...overlay }
}
