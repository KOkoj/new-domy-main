import { NextResponse } from 'next/server'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { INQUIRY_STATUS_LABELS, isInquiryStatus, statusAfterAction } from '@/lib/inquiryStatus.mjs'
import {
  addInquiryMessage,
  buildThread,
  getInquiryClient,
  inboxMigrationMessage,
  listInquiryMessages,
  loadInquiry,
  touchInquiry,
  updateInquiryStatus
} from '@/lib/inquiryStore'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const MAX_NOTE_LENGTH = 5000

async function resolveId(context) {
  const params = await context?.params
  return String(params?.id || '').trim()
}

export async function GET(request, context) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  try {
    const id = await resolveId(context)
    const supabase = getInquiryClient(access)
    const inquiry = await loadInquiry(supabase, id)
    if (!inquiry) return NextResponse.json({ error: 'Dotaz nebyl nalezen.' }, { status: 404 })

    const { messages, missingMigration, error } = await listInquiryMessages(supabase, id)
    return NextResponse.json({
      inquiry,
      thread: buildThread(inquiry, messages),
      warning: missingMigration
        ? `${inboxMigrationMessage()}. Historie odpovědí a poznámek se zatím neukládá.`
        : error ? `Historii se nepodařilo načíst: ${error}` : null
    })
  } catch (error) {
    return NextResponse.json({ error: error?.message || 'Dotaz se nepodařilo načíst.' }, { status: 500 })
  }
}

// Actions: set_status, replied_outside, note
export async function POST(request, context) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  try {
    const id = await resolveId(context)
    const body = await request.json().catch(() => ({}))
    const action = String(body?.action || '')
    const note = String(body?.note || '').trim()
    if (note.length > MAX_NOTE_LENGTH) {
      return NextResponse.json({ error: 'Poznámka je příliš dlouhá.' }, { status: 400 })
    }

    const supabase = getInquiryClient(access)
    const inquiry = await loadInquiry(supabase, id)
    if (!inquiry) return NextResponse.json({ error: 'Dotaz nebyl nalezen.' }, { status: 404 })

    const author = {
      author_id: access.user?.id || null,
      author_email: access.user?.email || null
    }
    const warnings = []
    let status = inquiry.status

    if (action === 'note') {
      if (!note) return NextResponse.json({ error: 'Poznámka je prázdná.' }, { status: 400 })
      const stored = await addInquiryMessage(supabase, {
        inquiry_id: id, direction: 'note', channel: 'manual', body_text: note, ...author
      })
      if (stored.missingMigration) {
        return NextResponse.json({ error: `${inboxMigrationMessage()}. Poznámku nejde uložit.` }, { status: 503 })
      }
      if (!stored.ok) return NextResponse.json({ error: stored.error }, { status: 500 })
      await touchInquiry(supabase, id)
      return NextResponse.json({ success: true, status, message: stored.message, warnings })
    }

    if (action === 'replied_outside' || action === 'set_status') {
      const nextStatus = action === 'replied_outside'
        ? statusAfterAction(inquiry.status, 'replied_outside', { markScheduled: body?.markScheduled === true })
        : String(body?.status || '')
      if (!isInquiryStatus(nextStatus)) {
        return NextResponse.json({ error: 'Neplatný stav dotazu.' }, { status: 400 })
      }

      const result = await updateInquiryStatus(supabase, id, nextStatus)
      if (!result.ok) {
        const message = result.missingMigration ? inboxMigrationMessage() : result.error
        return NextResponse.json({ error: message }, { status: result.missingMigration ? 503 : 500 })
      }
      status = result.status
      if (result.missingMigration) {
        warnings.push(`${inboxMigrationMessage()}. Uložen jen příznak odpovězeno, stav ${INQUIRY_STATUS_LABELS[nextStatus]} se neuložil.`)
      }

      const eventText = action === 'replied_outside'
        ? `Odpovězeno mimo admin${note ? `: ${note}` : ''}`
        : `Stav změněn na ${INQUIRY_STATUS_LABELS[nextStatus]}${note ? `: ${note}` : ''}`
      const stored = await addInquiryMessage(supabase, {
        inquiry_id: id,
        direction: 'event',
        channel: 'manual',
        event_type: action === 'replied_outside' ? 'replied_outside' : `status_${nextStatus}`,
        body_text: eventText,
        ...author
      })
      if (stored.missingMigration && !result.missingMigration) {
        warnings.push(`${inboxMigrationMessage()}. Událost se nezapsala do historie.`)
      }
      return NextResponse.json({ success: true, status, message: stored.message || null, warnings })
    }

    return NextResponse.json({ error: 'Neznámá akce.' }, { status: 400 })
  } catch (error) {
    return NextResponse.json({ error: error?.message || 'Akci se nepodařilo provést.' }, { status: 500 })
  }
}
