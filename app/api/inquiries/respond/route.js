import { NextResponse } from 'next/server'
import emailService from '@/lib/emailService'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { statusAfterAction } from '@/lib/inquiryStatus.mjs'
import {
  addInquiryMessage,
  getInquiryClient,
  inboxMigrationMessage,
  loadInquiry,
  updateInquiryStatus
} from '@/lib/inquiryStore'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const MAX_RESPONSE_LENGTH = 20000

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())
}

export async function POST(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  try {
    const body = await request.json().catch(() => ({}))
    const inquiryId = String(body?.inquiryId || '').trim()
    const responseText = String(body?.responseText || '').trim()
    const markScheduled = body?.markScheduled === true

    if (!inquiryId || !responseText) {
      return NextResponse.json({ error: 'Chybí dotaz nebo text odpovědi.' }, { status: 400 })
    }
    if (responseText.length > MAX_RESPONSE_LENGTH) {
      return NextResponse.json({ error: 'Odpověď je příliš dlouhá.' }, { status: 400 })
    }

    if (!emailService.isConfigured) {
      return NextResponse.json(
        { error: 'Odesílání e-mailů není nastavené (RESEND_API_KEY). Odpověď nebyla odeslána.' },
        { status: 503 }
      )
    }

    const supabase = getInquiryClient(access)
    const inquiry = await loadInquiry(supabase, inquiryId)
    if (!inquiry) {
      return NextResponse.json({ error: 'Dotaz nebyl nalezen.' }, { status: 404 })
    }
    if (!isValidEmail(inquiry.email)) {
      return NextResponse.json({ error: 'Dotaz nemá platný e-mail zájemce.' }, { status: 400 })
    }

    const result = await emailService.sendInquiryResponse({
      userEmail: inquiry.email,
      userName: inquiry.name,
      // Only pass a human-readable title. listingId is a slug and must never
      // leak into the client-facing subject.
      propertyTitle: body?.propertyTitle || inquiry.propertyTitle || null,
      inquiryMessage: inquiry.message,
      responseMessage: responseText
    })

    const delivered = result?.success === true
    const warnings = []

    // Every attempt is stored in the thread, including failed deliveries.
    const stored = await addInquiryMessage(supabase, {
      inquiry_id: inquiryId,
      direction: 'out',
      channel: 'email',
      author_id: access.user?.id || null,
      author_email: access.user?.email || null,
      from_email: result?.envelope?.from || null,
      to_email: inquiry.email,
      bcc_email: result?.envelope?.bcc || null,
      subject: result?.subject || null,
      body_text: responseText,
      provider: result?.provider || null,
      provider_id: result?.id || null,
      delivery_status: !delivered ? 'failed' : result.provider === 'simulation' ? 'simulated' : 'sent',
      delivery_error: delivered ? null : String(result?.error || result?.message || 'Neznámá chyba')
    })
    if (stored.missingMigration) warnings.push(`${inboxMigrationMessage()}. Text odpovědi se neuložil do historie.`)
    else if (!stored.ok) warnings.push(`Text odpovědi se neuložil do historie: ${stored.error}`)

    if (!delivered) {
      return NextResponse.json(
        { error: `E-mail se nepodařilo odeslat: ${result?.error || result?.message || 'neznámá chyba'}`, warnings },
        { status: 502 }
      )
    }

    const nextStatus = statusAfterAction(inquiry.status, 'reply_sent', { markScheduled })
    const statusResult = await updateInquiryStatus(supabase, inquiryId, nextStatus)
    if (statusResult.missingMigration) warnings.push(`${inboxMigrationMessage()}. Uložen jen příznak odpovězeno.`)
    else if (!statusResult.ok) warnings.push(`Stav dotazu se nepodařilo uložit: ${statusResult.error}`)

    return NextResponse.json({
      success: true,
      provider: result.provider,
      providerId: result.id || null,
      status: statusResult.ok ? statusResult.status : inquiry.status,
      message: stored.message || null,
      warnings
    })
  } catch (error) {
    console.error('Error sending inquiry response:', error)
    return NextResponse.json(
      { error: 'Odpověď se nepodařilo zpracovat.', details: error.message },
      { status: 500 }
    )
  }
}
