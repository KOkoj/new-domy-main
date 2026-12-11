const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')

const load = () => import('../lib/inquiryStatus.mjs')

test('status falls back to the legacy responded flag', async () => {
  const { resolveInquiryStatus } = await load()
  assert.equal(resolveInquiryStatus({ responded: true }), 'replied')
  assert.equal(resolveInquiryStatus({ responded: false }), 'new')
  assert.equal(resolveInquiryStatus({}), 'new')
  assert.equal(resolveInquiryStatus({ status: 'scheduled', responded: false }), 'scheduled')
  assert.equal(resolveInquiryStatus({ status: 'bogus', responded: true }), 'replied')
})

test('actions move inquiries to the expected status', async () => {
  const { statusAfterAction, respondedFlagFor } = await load()
  assert.equal(statusAfterAction('new', 'reply_sent'), 'replied')
  assert.equal(statusAfterAction('closed', 'reply_sent'), 'replied')
  assert.equal(statusAfterAction('new', 'reply_sent', { markScheduled: true }), 'scheduled')
  assert.equal(statusAfterAction('new', 'replied_outside'), 'replied')
  assert.equal(statusAfterAction('scheduled', 'note'), 'scheduled')
  assert.equal(respondedFlagFor('new'), false)
  assert.equal(respondedFlagFor('replied'), true)
  assert.equal(respondedFlagFor('closed'), true)
})

test('tab counts hide spam from "all"', async () => {
  const { countInquiriesByStatus, filterInquiriesByTab } = await load()
  const rows = [
    { status: 'new' }, { responded: false }, { responded: true },
    { status: 'scheduled' }, { status: 'closed' }, { status: 'spam' }
  ]
  assert.deepEqual(countInquiriesByStatus(rows), { new: 2, replied: 1, scheduled: 1, closed: 1, spam: 1, all: 5 })
  assert.equal(filterInquiriesByTab(rows, 'all').length, 5)
  assert.equal(filterInquiriesByTab(rows, 'spam').length, 1)
  assert.equal(filterInquiriesByTab(rows, 'new').length, 2)
})

test('preferred call is cleaned and formatted in Czech', async () => {
  const { preferredCallColumns, formatPreferredCall, hasPreferredCall } = await load()
  const columns = preferredCallColumns({ preferredDate: '2026-12-14', preferredTime: '14:00\n', timezone: 'Europe/Prague' })
  assert.deepEqual(columns, { preferred_date: '2026-12-14', preferred_time: '14:00', preferred_timezone: 'Europe/Prague' })
  assert.equal(hasPreferredCall(columns), true)
  assert.equal(hasPreferredCall(preferredCallColumns({})), false)
  assert.equal(formatPreferredCall({ date: '2026-12-14', time: '14:00', timezone: 'Europe/Prague' }), '14. 12. 2026 v 14:00 (Europe/Prague)')
  assert.equal(formatPreferredCall({}), null)
})

test('reply envelope defaults to Lucie and BCC can be switched off', async () => {
  const { resolveInquiryReplyEnvelope } = await load()
  const defaults = { from: 'Lucie <lucie@example.cz>', replyTo: 'lucie@example.cz', bcc: 'lucie@example.cz' }
  assert.deepEqual(resolveInquiryReplyEnvelope({}, defaults), defaults)
  assert.deepEqual(resolveInquiryReplyEnvelope({ INQUIRY_REPLY_FROM: '', INQUIRY_REPLY_BCC: '' }, defaults), defaults)
  assert.equal(resolveInquiryReplyEnvelope({ INQUIRY_REPLY_BCC: 'none' }, defaults).bcc, null)
  assert.equal(resolveInquiryReplyEnvelope({ INQUIRY_REPLY_TO: 'x@example.cz' }, defaults).replyTo, 'x@example.cz')
})

test('inquiry API is rate limited and stores the preferred call', () => {
  const route = fs.readFileSync('app/api/inquiries/route.js', 'utf8')
  assert.match(route, /checkRateLimit\(/)
  assert.match(route, /preferredCallColumns\(/)
})

test('admin notification replies to the visitor and the response goes out as Lucie', () => {
  const service = fs.readFileSync('lib/emailService.js', 'utf8')
  const notification = service.slice(service.indexOf('async sendAdminInquiryNotification'), service.indexOf('async sendInquiryResponse'))
  assert.match(notification, /replyTo/)
  const response = service.slice(service.indexOf('async sendInquiryResponse'), service.indexOf('async sendWelcomeEmail'))
  assert.match(response, /Lucie Kučerová, Domy v Itálii/)
  assert.doesNotMatch(response, /text-transform: uppercase/)
  assert.match(response, /bcc/)
})
