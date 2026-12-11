import { getSupabaseAdminClient } from '@/lib/supabaseAdmin'
import { isInquiryStatus, respondedFlagFor, resolveInquiryStatus } from '@/lib/inquiryStatus.mjs'
import { isMissingColumnError, isMissingTableError, MIGRATIONS, missingMigrationMessage } from '@/lib/dbErrors.mjs'

const MESSAGES_TABLE = 'inquiry_messages'
const INBOX_COLUMNS = ['status', 'status_changed_at', 'last_activity_at', 'preferred_date', 'preferred_time', 'preferred_timezone']

export function getInquiryClient(access) {
  try {
    return getSupabaseAdminClient()
  } catch {
    // Fall back to the authenticated admin session client.
    return access?.supabase || null
  }
}

export function inboxMigrationMessage() {
  return missingMigrationMessage(MIGRATIONS.inquiryInbox)
}

export function withResolvedStatus(row) {
  return { ...row, status: resolveInquiryStatus(row) }
}

export async function loadInquiry(client, id) {
  const { data, error } = await client.from('inquiries').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data ? withResolvedStatus(data) : null
}

export async function listInquiryMessages(client, inquiryId) {
  const { data, error } = await client
    .from(MESSAGES_TABLE)
    .select('*')
    .eq('inquiry_id', inquiryId)
    .order('created_at', { ascending: true })
  if (!error) return { messages: data || [] }
  if (isMissingTableError(error, MESSAGES_TABLE)) return { messages: [], missingMigration: MIGRATIONS.inquiryInbox }
  return { messages: [], error: error.message }
}

export async function addInquiryMessage(client, row) {
  if (!client) return { ok: false, error: 'Databáze není nastavená.' }
  const { data, error } = await client.from(MESSAGES_TABLE).insert([row]).select().single()
  if (!error) return { ok: true, message: data }
  if (isMissingTableError(error, MESSAGES_TABLE)) return { ok: false, missingMigration: MIGRATIONS.inquiryInbox }
  console.error('[INQUIRY_MESSAGES] Could not store message:', error.message)
  return { ok: false, error: error.message }
}

/**
 * Persist a new status. Writes the legacy `responded` flag as well. Without
 * the inbox migration only `responded` is stored and a warning is returned.
 */
export async function updateInquiryStatus(client, inquiryId, status) {
  if (!isInquiryStatus(status)) return { ok: false, error: 'Neplatný stav dotazu.' }
  const now = new Date().toISOString()
  const full = {
    status,
    responded: respondedFlagFor(status),
    status_changed_at: now,
    last_activity_at: now
  }
  const { error } = await client.from('inquiries').update(full).eq('id', inquiryId)
  if (!error) return { ok: true, status }

  if (isMissingColumnError(error, INBOX_COLUMNS)) {
    const legacy = await client.from('inquiries').update({ responded: respondedFlagFor(status) }).eq('id', inquiryId)
    if (!legacy.error) {
      return { ok: true, status: respondedFlagFor(status) ? 'replied' : 'new', missingMigration: MIGRATIONS.inquiryInbox }
    }
    return { ok: false, missingMigration: MIGRATIONS.inquiryInbox, error: legacy.error.message }
  }
  if (isMissingColumnError(error, ['responded'])) {
    const withoutLegacy = { ...full }
    delete withoutLegacy.responded
    const retry = await client.from('inquiries').update(withoutLegacy).eq('id', inquiryId)
    if (!retry.error) return { ok: true, status }
    if (isMissingColumnError(retry.error, INBOX_COLUMNS)) {
      return { ok: false, missingMigration: MIGRATIONS.inquiryInbox, error: retry.error.message }
    }
    return { ok: false, error: retry.error.message }
  }
  return { ok: false, error: error.message }
}

export async function touchInquiry(client, inquiryId) {
  const { error } = await client
    .from('inquiries')
    .update({ last_activity_at: new Date().toISOString() })
    .eq('id', inquiryId)
  return !error
}

// Thread shown in the admin: stored messages, plus the original form message
// when it is not stored yet (migration missing or created before backfill).
export function buildThread(inquiry, messages = []) {
  const hasIncoming = messages.some((message) => message.direction === 'in' && message.channel === 'web')
  const thread = hasIncoming ? [...messages] : [{
    id: `inquiry-${inquiry.id}`,
    inquiry_id: inquiry.id,
    direction: 'in',
    channel: 'web',
    from_email: inquiry.email,
    body_text: inquiry.message || '',
    created_at: inquiry.createdAt || inquiry.created_at || null,
    synthetic: true
  }, ...messages]
  return thread.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))
}
