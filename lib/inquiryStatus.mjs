// Pure helpers for the admin inquiry inbox. No imports, so node --test can
// load this module directly.

export const INQUIRY_STATUSES = ['new', 'replied', 'scheduled', 'closed', 'spam']

export const INQUIRY_STATUS_LABELS = {
  new: 'Nový',
  replied: 'Odpovězeno',
  scheduled: 'Domluveno',
  closed: 'Uzavřeno',
  spam: 'Spam'
}

// Tabs shown in the inbox. Spam is a hidden filter, "all" excludes spam.
export const INQUIRY_TABS = ['new', 'replied', 'scheduled', 'closed', 'all']

export const INQUIRY_TYPE_LABELS = {
  property: 'Dotaz na dům',
  general: 'Obecný dotaz',
  call_booking: 'Rezervace hovoru',
  concierge: 'Concierge'
}

export const MESSAGE_DIRECTIONS = ['in', 'out', 'note', 'event']

export function isInquiryStatus(value) {
  return INQUIRY_STATUSES.includes(value)
}

// `status` is the source of truth once the migration ran. Older rows (or a
// database without the column) fall back to the legacy `responded` flag.
export function resolveInquiryStatus(row) {
  if (row && isInquiryStatus(row.status)) return row.status
  return row?.responded ? 'replied' : 'new'
}

// The legacy boolean is still written for backwards compatibility.
export function respondedFlagFor(status) {
  return status !== 'new'
}

export function statusAfterAction(currentStatus, action, { markScheduled = false } = {}) {
  if (action === 'reply_sent') return markScheduled ? 'scheduled' : 'replied'
  if (action === 'replied_outside') return markScheduled ? 'scheduled' : 'replied'
  if (action === 'note') return isInquiryStatus(currentStatus) ? currentStatus : 'new'
  return isInquiryStatus(currentStatus) ? currentStatus : 'new'
}

export function countInquiriesByStatus(rows = []) {
  const counts = { new: 0, replied: 0, scheduled: 0, closed: 0, spam: 0, all: 0 }
  for (const row of rows) {
    const status = resolveInquiryStatus(row)
    counts[status] += 1
    if (status !== 'spam') counts.all += 1
  }
  return counts
}

export function filterInquiriesByTab(rows = [], tab = 'new') {
  if (tab === 'all') return rows.filter((row) => resolveInquiryStatus(row) !== 'spam')
  return rows.filter((row) => resolveInquiryStatus(row) === tab)
}

function cleanField(value, max = 80) {
  const text = String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim()
  return text ? text.slice(0, max) : null
}

// Columns written to `inquiries` for a requested call (db/setup-inquiry-inbox.sql).
export function preferredCallColumns({ preferredDate, preferredTime, timezone } = {}) {
  return {
    preferred_date: cleanField(preferredDate, 40),
    preferred_time: cleanField(preferredTime, 40),
    preferred_timezone: cleanField(timezone, 64)
  }
}

export function hasPreferredCall(columns = {}) {
  return Boolean(columns.preferred_date || columns.preferred_time)
}

function formatIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''))
  if (!match) return value
  return `${Number(match[3])}. ${Number(match[2])}. ${match[1]}`
}

// Human readable Czech line, e.g. "12. 12. 2026 v 14:00 (Europe/Prague)".
export function formatPreferredCall({ date, time, timezone } = {}) {
  const parts = []
  if (date) parts.push(formatIsoDate(date))
  if (time) parts.push(date ? `v ${time}` : time)
  if (!parts.length) return null
  return timezone ? `${parts.join(' ')} (${timezone})` : parts.join(' ')
}

export function inquiryPreview(message, max = 120) {
  const text = String(message || '').replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  return `${text.slice(0, max - 1).trimEnd()}…`
}

// Sender identity for replies written in the admin. Empty env values fall
// back to the defaults; INQUIRY_REPLY_BCC=none switches the copy off.
export function resolveInquiryReplyEnvelope(env = {}, defaults = {}) {
  const pick = (value, fallback) => {
    const text = String(value ?? '').trim()
    return text || fallback
  }
  const bccRaw = String(env.INQUIRY_REPLY_BCC ?? '').trim()
  const bcc = bccRaw.toLowerCase() === 'none' ? null : (bccRaw || defaults.bcc || null)
  return {
    from: pick(env.INQUIRY_REPLY_FROM, defaults.from),
    replyTo: pick(env.INQUIRY_REPLY_TO, defaults.replyTo),
    bcc
  }
}
