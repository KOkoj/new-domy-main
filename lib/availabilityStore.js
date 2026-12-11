import { getSupabaseAdminClient } from '@/lib/supabaseAdmin'
import { getLocalProperties } from '@/lib/localPropertiesStore'
import { applyStatusChanges, listStatusEvents } from '@/lib/propertyStatusStore'
import {
  autoSoldReason,
  buildFindingRows,
  isAutoMarkHeld,
  isImportStale,
  planAvailabilityImport,
  resolveMaxAutoMark
} from '@/lib/availabilityImport.mjs'
import { isMissingTableError, MIGRATIONS, missingMigrationMessage } from '@/lib/dbErrors.mjs'

const IMPORTS_TABLE = 'availability_imports'
const FINDINGS_TABLE = 'availability_findings'
const ACCEPTED_STATUSES = ['ok', 'suspicious', 'applied']
const IMPORT_LIST_COLUMNS = 'id, received_at, reported_at, origin, payload_kind, status, status_reason, summary_cs, problems, counts, to_mark, marked_count, held, unmatched_ids, back_live, applied_at, applied_by, uploaded_by'

export class AvailabilityError extends Error {
  constructor(message, status = 500) {
    super(message)
    this.status = status
  }
}

function client() {
  try {
    return getSupabaseAdminClient()
  } catch {
    throw new AvailabilityError('Databáze není nastavená (SUPABASE_SERVICE_ROLE_KEY).', 503)
  }
}

function migrationError(error, table) {
  if (isMissingTableError(error, table)) {
    return new AvailabilityError(missingMigrationMessage(MIGRATIONS.availabilityImports), 503)
  }
  return new AvailabilityError(error?.message || 'Chyba databáze.', 500)
}

function maxAutoMark() {
  return resolveMaxAutoMark(process.env.AVAILABILITY_MAX_AUTO_MARK)
}

async function loadLastAccepted(db) {
  const { data, error } = await db
    .from(IMPORTS_TABLE)
    .select('id, reported_at')
    .in('status', ACCEPTED_STATUSES)
    .order('reported_at', { ascending: false })
    .limit(1)
  if (error) throw migrationError(error, IMPORTS_TABLE)
  return data?.[0] || null
}

async function loadFindings(db) {
  const { data, error } = await db.from(FINDINGS_TABLE).select('*')
  if (error) throw migrationError(error, FINDINGS_TABLE)
  return new Map((data || []).map((row) => [row.immo_id, row]))
}

function summarizePlan(plan) {
  return {
    toMark: plan.toMark.map(({ slug, immoId, title, since }) => ({ slug, immoId, title, since })),
    held: plan.held.map(({ slug, immoId, title }) => ({ slug, immoId, title })),
    unmatched: plan.unmatched,
    backLive: plan.backLive
  }
}

async function markSold({ entries, importId, actor }) {
  const bySlug = new Map(entries.map((entry) => [entry.slug, entry]))
  return applyStatusChanges({
    slugs: entries.map((entry) => entry.slug),
    toStatus: 'sold',
    source: 'kontrola',
    actor,
    importId,
    reasonFor: (change) => autoSoldReason(bySlug.get(change.slug)?.since),
    immoIdFor: (change) => bySlug.get(change.slug)?.immoId || null
  })
}

/**
 * Shared import used by the push endpoint and the admin upload.
 * `parsed` is the ok result of parseAvailabilityPayload.
 */
export async function runAvailabilityImport({ parsed, raw, origin, uploadedBy = null }) {
  const db = client()
  const lastAccepted = await loadLastAccepted(db)
  const findings = await loadFindings(db)
  const properties = await getLocalProperties()
  const plan = planAvailabilityImport({
    parsed,
    properties,
    findings,
    lastAcceptedReportedAt: lastAccepted?.reported_at || null,
    maxAutoMark: maxAutoMark()
  })
  const summary = summarizePlan(plan)

  const baseRow = {
    reported_at: parsed.reportedAt,
    origin,
    payload_kind: parsed.kind,
    status: plan.status,
    status_reason: plan.reason,
    summary_cs: parsed.summaryCs,
    problems: parsed.problems,
    counts: parsed.counts,
    uploaded_by: uploadedBy
  }

  if (plan.status === 'rejected') {
    // Rejected imports are kept for the log, without the raw payload.
    const { error } = await db.from(IMPORTS_TABLE).insert([baseRow])
    if (error) throw migrationError(error, IMPORTS_TABLE)
    return { status: 'rejected', reason: plan.reason, marked: [], ...summary }
  }

  const { data: inserted, error: insertError } = await db
    .from(IMPORTS_TABLE)
    .insert([{
      ...baseRow,
      to_mark: summary.toMark,
      held: summary.held,
      unmatched_ids: summary.unmatched,
      back_live: summary.backLive,
      raw
    }])
    .select('id')
    .single()
  if (insertError) throw migrationError(insertError, IMPORTS_TABLE)
  const importId = inserted.id

  const findingRows = buildFindingRows({ parsed, properties, priorFindings: findings, importId })
  if (findingRows.length) {
    const { error } = await db.from(FINDINGS_TABLE).upsert(findingRows, { onConflict: 'immo_id' })
    if (error) console.error('[AVAILABILITY] Could not store findings:', error.message)
  }

  let marked = []
  let warning = null
  if (plan.status === 'ok' && plan.toMark.length) {
    const result = await markSold({ entries: plan.toMark, importId, actor: origin === 'push' ? 'kontrola (push)' : `kontrola (nahrál ${uploadedBy || 'admin'})` })
    marked = result.changed || []
    warning = result.warning || (result.ok ? null : result.error)
    await db.from(IMPORTS_TABLE).update({ marked_count: marked.length }).eq('id', importId)
  }

  return { status: plan.status, reason: plan.reason, importId, marked, warning, ...summary }
}

/**
 * "Přesto označit": apply a suspicious import. Only the newest accepted
 * import may be forced, and current status and holds are re-checked.
 */
export async function forceApplyImport({ importId, actor }) {
  const db = client()
  const { data: row, error } = await db.from(IMPORTS_TABLE).select('*').eq('id', importId).maybeSingle()
  if (error) throw migrationError(error, IMPORTS_TABLE)
  if (!row) throw new AvailabilityError('Import nebyl nalezen.', 404)
  if (row.status !== 'suspicious') throw new AvailabilityError('Import není podezřelý, není co označit.', 409)

  const lastAccepted = await loadLastAccepted(db)
  if (lastAccepted && lastAccepted.id !== row.id) {
    throw new AvailabilityError('Mezitím přišel novější import. Označte domy podle něj.', 409)
  }

  const findings = await loadFindings(db)
  const properties = await getLocalProperties()
  const bySlug = new Map(properties.map((property) => [property?.slug?.current || property?._id, property]))
  const entries = (Array.isArray(row.to_mark) ? row.to_mark : []).filter((entry) => {
    const property = bySlug.get(entry.slug)
    return property && (property.status || 'available') === 'available' &&
      !isAutoMarkHeld(property, findings.get(entry.immoId))
  })

  const result = entries.length
    ? await markSold({ entries, importId: row.id, actor: `kontrola (přesto označil ${actor || 'admin'})` })
    : { ok: true, changed: [] }

  const { error: updateError } = await db.from(IMPORTS_TABLE).update({
    status: 'applied',
    applied_at: new Date().toISOString(),
    applied_by: actor || null,
    marked_count: (result.changed || []).length
  }).eq('id', row.id)
  if (updateError) throw migrationError(updateError, IMPORTS_TABLE)

  return { marked: result.changed || [], warning: result.warning || (result.ok ? null : result.error) }
}

export async function revertAutoSold({ slug, actor, actorId }) {
  return applyStatusChanges({
    slugs: [slug],
    toStatus: 'available',
    source: 'admin',
    reason: 'Vráceno do nabídky po automatickém označení',
    actor,
    actorId
  })
}

function propertyInfo(property) {
  if (!property) return null
  const title = property.title
  return {
    slug: property?.slug?.current || property._id,
    title: typeof title === 'string' ? title : title?.cs || title?.en || title?.it || property?.slug?.current,
    status: property.status || 'available',
    sourceUrl: property.sourceUrl || null
  }
}

export async function getAvailabilityOverview({ now = new Date() } = {}) {
  const db = client()
  const { data: imports, error } = await db
    .from(IMPORTS_TABLE)
    .select(IMPORT_LIST_COLUMNS)
    .order('received_at', { ascending: false })
    .limit(15)
  if (error) throw migrationError(error, IMPORTS_TABLE)

  const list = imports || []
  const lastAccepted = list.find((row) => ACCEPTED_STATUSES.includes(row.status)) || null
  const suspicious = lastAccepted?.status === 'suspicious' ? lastAccepted : null

  const properties = await getLocalProperties()
  const byKey = new Map()
  for (const property of properties) {
    if (property?.slug?.current) byKey.set(property.slug.current, property)
    if (property?._id) byKey.set(property._id, property)
  }

  const eventsResult = await listStatusEvents({ source: 'kontrola', toStatus: 'sold', limit: 500 })
  const seen = new Set()
  const autoMarked = []
  for (const event of eventsResult.events) {
    if (seen.has(event.property_slug)) continue
    seen.add(event.property_slug)
    autoMarked.push({
      ...event,
      property: propertyInfo(byKey.get(event.property_slug))
    })
  }

  const { data: backLiveRows, error: findingsError } = await db
    .from(FINDINGS_TABLE)
    .select('*')
    .not('back_live_at', 'is', null)
    .order('back_live_at', { ascending: false })
    .limit(50)
  if (findingsError) throw migrationError(findingsError, FINDINGS_TABLE)

  const backLive = (backLiveRows || [])
    .filter((row) => row.check_status === 'live')
    .map((row) => ({ ...row, property: propertyInfo(byKey.get(row.property_slug)) }))

  const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString()
  const autoMarkedLast7Days = autoMarked.filter((event) => event.created_at >= weekAgo).length

  return {
    imports: list,
    lastAccepted,
    lastReceived: list[0] || null,
    suspicious,
    stale: isImportStale(lastAccepted?.received_at, now),
    autoMarked,
    autoMarkedLast7Days,
    backLive,
    maxAutoMark: maxAutoMark(),
    warning: eventsResult.missingMigration
      ? `${missingMigrationMessage(eventsResult.missingMigration)}. Seznam automaticky označených domů je prázdný.`
      : eventsResult.error || null
  }
}
