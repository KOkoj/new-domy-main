import { getLocalProperties, updateLocalProperty } from '@/lib/localPropertiesStore'
import { getSupabaseAdminClient } from '@/lib/supabaseAdmin'
import { buildStatusOverride } from '@/lib/propertyStatusOverlay.mjs'
import { planBulkStatusChange, STATUS_EVENT_SOURCES } from '@/lib/propertyStatus.mjs'
import { isMissingTableError, MIGRATIONS, missingMigrationMessage } from '@/lib/dbErrors.mjs'

const EVENTS_TABLE = 'property_status_events'

function getAdminClientOrNull() {
  try {
    return getSupabaseAdminClient()
  } catch {
    return null
  }
}

export async function logStatusEvents(events = []) {
  if (!events.length) return { ok: true }
  const client = getAdminClientOrNull()
  if (!client) return { ok: false, error: 'Databáze není nastavená, historie stavů se neuložila.' }
  const { error } = await client.from(EVENTS_TABLE).insert(events)
  if (!error) return { ok: true }
  if (isMissingTableError(error, EVENTS_TABLE)) {
    return { ok: false, missingMigration: MIGRATIONS.propertyStatusEvents }
  }
  console.error('[PROPERTY_STATUS] Could not write status events:', error.message)
  return { ok: false, error: error.message }
}

/**
 * Change the status of several properties and log every change.
 * Writes go through updateLocalProperty with a timestamped statusOverride,
 * so the bundled inventory stays the source of all texts.
 */
export async function applyStatusChanges({
  slugs,
  toStatus,
  source = 'admin',
  reason = null,
  reasonFor = null,
  actor = null,
  actorId = null,
  importId = null,
  immoIdFor = null,
  properties = null
}) {
  if (!STATUS_EVENT_SOURCES.includes(source)) {
    return { ok: false, error: 'Neplatný zdroj změny.' }
  }
  const inventory = properties || await getLocalProperties()
  const plan = planBulkStatusChange(inventory, slugs, toStatus)
  if (!plan.ok) return { ok: false, error: plan.error }

  const at = new Date().toISOString()
  const changed = []
  const failed = []

  for (const change of plan.changes) {
    // A person returning a house to the offer holds automatic marking until
    // the availability check sees its listing again.
    const override = buildStatusOverride({
      status: toStatus,
      source,
      at,
      holdAutoMark: source === 'admin' && toStatus === 'available'
    })
    try {
      const saved = await updateLocalProperty(change.property._id, { status: toStatus, statusOverride: override })
      if (saved) changed.push(change)
      else failed.push({ slug: change.slug, error: 'Dům se nepodařilo uložit.' })
    } catch (error) {
      failed.push({ slug: change.slug, error: error?.message || 'Dům se nepodařilo uložit.' })
    }
  }

  const events = changed.map((change) => ({
    property_slug: change.slug,
    property_id: change.property._id || null,
    from_status: change.fromStatus,
    to_status: change.toStatus,
    reason: (reasonFor ? reasonFor(change) : reason) || null,
    source,
    actor,
    actor_id: actorId,
    availability_import_id: importId,
    immo_id: immoIdFor ? immoIdFor(change) : null,
    created_at: at
  }))
  const log = await logStatusEvents(events)

  return {
    ok: true,
    changed: changed.map(({ slug, fromStatus, toStatus: to }) => ({ slug, fromStatus, toStatus: to })),
    skipped: plan.skipped,
    failed,
    warning: log.missingMigration
      ? `${missingMigrationMessage(log.missingMigration)}. Stav se změnil, ale historie se neuložila.`
      : log.error || null
  }
}

export async function listStatusEvents({ slug = null, source = null, toStatus = null, since = null, limit = 200 } = {}) {
  const client = getAdminClientOrNull()
  if (!client) return { events: [], error: 'Databáze není nastavená.' }
  let query = client.from(EVENTS_TABLE).select('*').order('created_at', { ascending: false }).limit(limit)
  if (slug) query = query.eq('property_slug', slug)
  if (source) query = query.eq('source', source)
  if (toStatus) query = query.eq('to_status', toStatus)
  if (since) query = query.gte('created_at', since)
  const { data, error } = await query
  if (!error) return { events: data || [] }
  if (isMissingTableError(error, EVENTS_TABLE)) {
    return { events: [], missingMigration: MIGRATIONS.propertyStatusEvents }
  }
  return { events: [], error: error.message }
}
