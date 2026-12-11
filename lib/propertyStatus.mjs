// Pure helpers for property statuses in the admin. No imports.

export const PROPERTY_STATUSES = ['available', 'reserved', 'sold', 'withdrawn', 'draft']
export const BULK_TARGET_STATUSES = ['sold', 'withdrawn', 'reserved', 'available']
export const STATUS_EVENT_SOURCES = ['admin', 'kontrola', 'import']
export const MAX_BULK_STATUS_CHANGE = 300

export const PROPERTY_STATUS_LABELS = {
  available: 'V nabídce',
  reserved: 'Rezervováno',
  sold: 'Prodáno',
  withdrawn: 'Staženo',
  draft: 'Koncept'
}

export const BULK_ACTION_LABELS = {
  sold: 'Prodáno',
  withdrawn: 'Staženo',
  reserved: 'Rezervováno',
  available: 'Vrátit do nabídky'
}

export const STATUS_SOURCE_LABELS = {
  admin: 'Admin',
  kontrola: 'Kontrola dostupnosti',
  import: 'Import'
}

// Withdrawn listings disappear from every public list, map, slider,
// search and the sitemap. Their detail URL keeps working with an overlay.
export function isPubliclyListedStatus(status) {
  return status !== 'withdrawn'
}

export function propertyKey(property) {
  return property?.slug?.current || (typeof property?.slug === 'string' ? property.slug : null) || property?._id || null
}

/**
 * Plan a bulk status change. Returns the properties that really change and
 * the ones skipped (unknown slug, same status, draft). Pure, used by the API.
 */
export function planBulkStatusChange(properties = [], slugs = [], toStatus) {
  if (!BULK_TARGET_STATUSES.includes(toStatus)) {
    return { ok: false, error: 'Neplatný cílový stav.', changes: [], skipped: [] }
  }
  const unique = [...new Set((Array.isArray(slugs) ? slugs : []).map((slug) => String(slug || '').trim()).filter(Boolean))]
  if (!unique.length) return { ok: false, error: 'Není vybraný žádný dům.', changes: [], skipped: [] }
  if (unique.length > MAX_BULK_STATUS_CHANGE) {
    return { ok: false, error: `Najednou jde změnit nejvýš ${MAX_BULK_STATUS_CHANGE} domů.`, changes: [], skipped: [] }
  }

  const byKey = new Map()
  for (const property of properties) {
    const key = propertyKey(property)
    if (key) byKey.set(key, property)
    if (property?._id) byKey.set(property._id, property)
  }

  const changes = []
  const skipped = []
  for (const slug of unique) {
    const property = byKey.get(slug)
    if (!property) {
      skipped.push({ slug, reason: 'not_found' })
      continue
    }
    const fromStatus = property.status || 'available'
    if (fromStatus === toStatus) {
      skipped.push({ slug, reason: 'unchanged' })
      continue
    }
    if (fromStatus === 'draft') {
      skipped.push({ slug, reason: 'draft' })
      continue
    }
    changes.push({ slug: propertyKey(property), property, fromStatus, toStatus })
  }
  return { ok: true, changes, skipped }
}
