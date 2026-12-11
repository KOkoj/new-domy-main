// Pure logic for importing the Immobiliare availability check
// (report-latest.json or state.json from the "domy-kontrola" script).
// No imports, so node --test can load it directly.

export const DEFAULT_MAX_AUTO_MARK = 25
export const MAX_PAYLOAD_BYTES = 1024 * 1024
export const MAX_ITEMS = 5000
export const STALE_IMPORT_HOURS = 36
export const IMPORT_STATUSES = ['ok', 'suspicious', 'applied', 'rejected']
export const IMPORT_STATUS_LABELS = {
  ok: 'V pořádku',
  suspicious: 'Podezřelý',
  applied: 'Přesto označeno',
  rejected: 'Odmítnuto'
}

// Report timestamp key, as named by the check script's output format.
export const REPORT_TIME_FIELD = 'generatedAt'

const ID_PATTERN = /^\d{4,12}$/
const REPORT_REMOVED_KEYS = ['newlyConfirmedRemovedToday', 'unreportedRemoved', 'knownRemoved']
const REPORT_LIST_KEYS = [...REPORT_REMOVED_KEYS, 'pendingConfirmation', 'backLiveToday']
const STATE_STATUSES = new Set(['live', 'pending_removed', 'removed', 'unchecked'])

export function resolveMaxAutoMark(value) {
  const parsed = Number.parseInt(String(value ?? '').trim(), 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_AUTO_MARK
}

// Immobiliare listing ID from a source URL, e.g.
// https://www.immobiliare.it/annunci/132542708/ -> "132542708".
export function extractImmobiliareId(value) {
  let url
  try {
    url = new URL(String(value || '').trim())
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase()
  if (host !== 'immobiliare.it' && !host.endsWith('.immobiliare.it')) return null
  const match = /^\/annunci\/(\d{4,12})(?:\/|$)/.exec(url.pathname)
  return match ? match[1] : null
}

function isoOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const parsed = Date.parse(String(value))
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null
}

function text(value, max = 300) {
  if (value === null || value === undefined) return null
  const result = String(value).trim()
  return result ? result.slice(0, max) : null
}

function briefItem(raw, key) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`Položka v ${key} není objekt.`)
  }
  const id = String(raw.id ?? '').trim()
  if (!ID_PATTERN.test(id)) throw new Error(`Neplatné ID inzerátu v ${key}: ${text(raw.id, 40) || '(prázdné)'}`)
  return {
    id,
    name: text(raw.name, 200),
    city: text(raw.city, 120),
    url: text(raw.url, 300),
    since: isoOrNull(raw.since)
  }
}

function payloadError(error) {
  return { ok: false, error }
}

function parseReport(data) {
  const reportedAt = isoOrNull(data[REPORT_TIME_FIELD])
  if (!reportedAt) return payloadError(`Report nemá platné pole ${REPORT_TIME_FIELD}.`)
  for (const key of REPORT_LIST_KEYS) {
    if (data[key] !== undefined && !Array.isArray(data[key])) {
      return payloadError(`Pole ${key} musí být seznam.`)
    }
  }
  if (data.problems !== undefined && !Array.isArray(data.problems)) {
    return payloadError('Pole problems musí být seznam.')
  }
  const total = REPORT_LIST_KEYS.reduce((sum, key) => sum + (data[key]?.length || 0), 0)
  if (total > MAX_ITEMS) return payloadError('Report obsahuje příliš mnoho položek.')

  const removed = new Map()
  const pending = new Map()
  const backLive = new Map()
  try {
    for (const key of REPORT_REMOVED_KEYS) {
      for (const raw of data[key] || []) {
        const item = briefItem(raw, key)
        if (!removed.has(item.id)) removed.set(item.id, item)
      }
    }
    for (const raw of data.pendingConfirmation || []) {
      const item = briefItem(raw, 'pendingConfirmation')
      if (!removed.has(item.id)) pending.set(item.id, item)
    }
    for (const raw of data.backLiveToday || []) {
      const item = briefItem(raw, 'backLiveToday')
      if (!removed.has(item.id)) backLive.set(item.id, item)
    }
  } catch (error) {
    return payloadError(error.message)
  }

  const counts = data.counts && typeof data.counts === 'object' && !Array.isArray(data.counts)
    ? Object.fromEntries(Object.entries(data.counts)
      .filter(([, value]) => Number.isFinite(Number(value)))
      .map(([key, value]) => [key, Number(value)]))
    : {}

  return {
    ok: true,
    kind: 'report',
    reportedAt,
    summaryCs: text(data.summaryCs, 2000),
    problems: (data.problems || []).map((item) => text(item, 500)).filter(Boolean).slice(0, 50),
    counts,
    removed: [...removed.values()],
    pending: [...pending.values()],
    backLive: [...backLive.values()],
    live: [],
    // A report lists every removed ID, so an ID missing from it is not removed.
    completeRemovedList: true
  }
}

function parseState(data) {
  const items = data.items
  if (!items || typeof items !== 'object' || Array.isArray(items)) {
    return payloadError('Soubor stavu nemá objekt items.')
  }
  const values = Object.values(items)
  if (values.length > MAX_ITEMS) return payloadError('Soubor stavu obsahuje příliš mnoho položek.')

  const reportedAt = isoOrNull(data[REPORT_TIME_FIELD]) || isoOrNull(data.lastRunAt) || isoOrNull(data.lastOkCheckAt)
  if (!reportedAt) return payloadError('Soubor stavu nemá čas posledního běhu (lastRunAt).')

  const removed = []
  const pending = []
  const backLive = []
  const live = []
  const counts = { total: 0, live: 0, removedConfirmed: 0, pendingConfirmation: 0, notYetChecked: 0 }
  try {
    for (const raw of values) {
      const status = String(raw?.status || '')
      if (!STATE_STATUSES.has(status)) {
        throw new Error(`Neznámý stav položky: ${text(status, 40) || '(prázdný)'}`)
      }
      const item = briefItem({
        id: raw.id,
        name: raw.name,
        city: raw.city,
        url: null,
        since: status === 'removed' ? raw.confirmedRemovedAt || raw.lastChecked : raw.lastChecked
      }, 'items')
      counts.total += 1
      if (status === 'removed') {
        counts.removedConfirmed += 1
        removed.push(item)
      } else if (status === 'pending_removed') {
        counts.pendingConfirmation += 1
        pending.push(item)
      } else if (status === 'live') {
        counts.live += 1
        live.push(item)
        if (raw.backLiveAt) backLive.push({ ...item, since: isoOrNull(raw.backLiveAt) })
      } else {
        counts.notYetChecked += 1
      }
    }
  } catch (error) {
    return payloadError(error.message)
  }

  return {
    ok: true,
    kind: 'state',
    reportedAt,
    summaryCs: `Stav kontroly: ${counts.live} v nabídce, ${counts.removedConfirmed} zmizelých (potvrzeno), ${counts.pendingConfirmation} čeká na potvrzení, ${counts.notYetChecked} ještě nezkontrolováno.`,
    problems: [],
    counts,
    removed,
    pending,
    backLive,
    live,
    completeRemovedList: true
  }
}

// Accepts the parsed JSON of report-latest.json or state.json.
export function parseAvailabilityPayload(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return payloadError('Očekávám objekt JSON (report nebo stav kontroly).')
  }
  if (data.items !== undefined) return parseState(data)
  if (REPORT_LIST_KEYS.some((key) => data[key] !== undefined) || data[REPORT_TIME_FIELD] !== undefined) {
    return parseReport(data)
  }
  return payloadError('Soubor nevypadá jako report ani stav kontroly dostupnosti.')
}

export function parseAvailabilityText(rawText) {
  const size = new TextEncoder().encode(String(rawText ?? '')).length
  if (size === 0) return payloadError('Prázdný soubor.')
  if (size > MAX_PAYLOAD_BYTES) return payloadError('Soubor je větší než 1 MB.')
  let data
  try {
    data = JSON.parse(rawText)
  } catch {
    return payloadError('Soubor není platný JSON.')
  }
  return parseAvailabilityPayload(data)
}

function propertySlug(property) {
  return property?.slug?.current || property?.slug || property?._id || null
}

function propertyTitle(property) {
  const title = property?.title
  if (typeof title === 'string') return title
  return title?.cs || title?.en || title?.it || propertySlug(property)
}

// Immobiliare ID -> properties whose sourceUrl points to that listing.
export function indexPropertiesByImmobiliareId(properties = []) {
  const index = new Map()
  for (const property of properties) {
    const id = extractImmobiliareId(property?.sourceUrl)
    if (!id) continue
    if (!index.has(id)) index.set(id, [])
    index.get(id).push(property)
  }
  return index
}

// A property returned to the offer by a person after an automatic mark is
// held until a later import sees its listing as no longer removed.
export function isAutoMarkHeld(property, finding) {
  const override = property?.statusOverride
  if (!override || override.status !== 'available' || !override.holdAutoMark) return false
  const heldSince = Date.parse(override.at || '')
  const released = Date.parse(finding?.last_not_removed_at || finding?.lastNotRemovedAt || '')
  if (!Number.isFinite(heldSince)) return true
  return !(Number.isFinite(released) && released > heldSince)
}

const PRAGUE_DATE = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: 'Europe/Prague' })

export function formatShortCzechDate(iso) {
  const parsed = Date.parse(iso || '')
  if (!Number.isFinite(parsed)) return null
  return PRAGUE_DATE.format(new Date(parsed)).replace(/\s+/g, ' ').trim()
}

export function autoSoldReason(since) {
  const date = formatShortCzechDate(since)
  return date
    ? `Inzerát zmizel z Immobiliare, potvrzeno kontrolou ${date}`
    : 'Inzerát zmizel z Immobiliare, potvrzeno kontrolou'
}

/**
 * Decide what an import does. Never touches anything itself.
 *  - parsed: result of parseAvailabilityPayload (ok: true)
 *  - properties: current inventory with runtime status overlay applied
 *  - findings: Map immoId -> stored finding row (may be empty)
 *  - lastAcceptedReportedAt: report time of the newest accepted import
 */
export function planAvailabilityImport({
  parsed,
  properties = [],
  findings = new Map(),
  lastAcceptedReportedAt = null,
  maxAutoMark = DEFAULT_MAX_AUTO_MARK
}) {
  const lastAccepted = Date.parse(lastAcceptedReportedAt || '')
  const reportTime = Date.parse(parsed.reportedAt)
  if (Number.isFinite(lastAccepted) && reportTime < lastAccepted) {
    return {
      status: 'rejected',
      reason: 'Report je starší než poslední přijatý import.',
      toMark: [], held: [], alreadyMarked: [], unmatched: [], backLive: []
    }
  }
  if (Number.isFinite(lastAccepted) && reportTime === lastAccepted) {
    return {
      status: 'rejected',
      reason: 'Stejný report už byl přijat.',
      toMark: [], held: [], alreadyMarked: [], unmatched: [], backLive: []
    }
  }

  const index = indexPropertiesByImmobiliareId(properties)
  const toMark = []
  const held = []
  const alreadyMarked = []
  const unmatched = []

  for (const item of parsed.removed) {
    const matches = index.get(item.id) || []
    if (!matches.length) {
      unmatched.push(item.id)
      continue
    }
    for (const property of matches) {
      const entry = {
        slug: propertySlug(property),
        propertyId: property._id || null,
        immoId: item.id,
        title: propertyTitle(property),
        since: item.since,
        status: property.status || 'available'
      }
      if ((property.status || 'available') !== 'available') alreadyMarked.push(entry)
      else if (isAutoMarkHeld(property, findings.get(item.id))) held.push(entry)
      else toMark.push(entry)
    }
  }

  const backLive = parsed.backLive.map((item) => ({
    immoId: item.id,
    since: item.since,
    name: item.name,
    slugs: (index.get(item.id) || []).map(propertySlug)
  }))

  return {
    status: toMark.length > maxAutoMark ? 'suspicious' : 'ok',
    reason: toMark.length > maxAutoMark
      ? `Import by označil ${toMark.length} domů jako prodané, limit je ${maxAutoMark}. Nic se neoznačilo.`
      : null,
    toMark,
    held,
    alreadyMarked,
    unmatched,
    backLive
  }
}

/**
 * Rows to upsert into availability_findings after an accepted import.
 * Previously removed IDs that the import no longer lists as removed get
 * last_not_removed_at, which releases a manual "back to offer" hold.
 */
export function buildFindingRows({ parsed, properties = [], priorFindings = new Map(), importId = null, now = new Date().toISOString() }) {
  const index = indexPropertiesByImmobiliareId(properties)
  const rows = new Map()
  const slugFor = (id) => {
    const match = (index.get(id) || [])[0]
    return match ? propertySlug(match) : null
  }
  const base = (item, checkStatus) => ({
    immo_id: item.id,
    property_slug: slugFor(item.id),
    name: item.name || null,
    city: item.city || null,
    check_status: checkStatus,
    last_import_id: importId,
    updated_at: now
  })

  for (const item of parsed.removed) {
    rows.set(item.id, { ...base(item, 'removed'), confirmed_removed_at: item.since || priorFindings.get(item.id)?.confirmed_removed_at || now })
  }
  for (const item of parsed.pending) {
    rows.set(item.id, { ...base(item, 'pending_removed'), last_not_removed_at: now })
  }
  for (const item of parsed.live) {
    rows.set(item.id, { ...base(item, 'live'), last_not_removed_at: now })
  }
  for (const item of parsed.backLive) {
    const current = rows.get(item.id) || base(item, 'live')
    rows.set(item.id, { ...current, check_status: 'live', back_live_at: item.since || now, last_not_removed_at: now })
  }
  if (parsed.completeRemovedList) {
    for (const [id, prior] of priorFindings) {
      if (rows.has(id) || prior?.check_status !== 'removed') continue
      rows.set(id, {
        immo_id: id,
        property_slug: prior.property_slug || slugFor(id),
        name: prior.name || null,
        city: prior.city || null,
        check_status: 'not_removed',
        last_import_id: importId,
        last_not_removed_at: now,
        updated_at: now
      })
    }
  }
  return [...rows.values()]
}

export function hoursSince(iso, now = new Date()) {
  const parsed = Date.parse(iso || '')
  if (!Number.isFinite(parsed)) return null
  return (now.getTime() - parsed) / 3600000
}

export function isImportStale(iso, now = new Date(), limitHours = STALE_IMPORT_HOURS) {
  const hours = hoursSince(iso, now)
  return hours === null || hours > limitHours
}
