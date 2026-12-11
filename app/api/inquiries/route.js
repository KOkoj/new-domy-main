import { NextResponse } from 'next/server'
import { createRouteSupabaseClient, getAuthenticatedUser } from '@/lib/serverAuth'
import { trackServerEvent } from '@/lib/trackServerEvent'
import { attributionColumns } from '@/lib/attribution'
import { insertInquiryWithFallback } from '@/lib/insertInquiry'
import { checkRateLimit } from '@/lib/rateLimit'
import { preferredCallColumns } from '@/lib/inquiryStatus.mjs'
import { getPublicSiteUrl } from '@/lib/siteUrl'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())
}

const ALLOWED_INQUIRY_TYPES = new Set([
  'General Inquiry',
  'Property Viewing',
  'Purchase Consultation',
  'Legal Assistance',
  'Property Management',
  'Other'
])

function wasEmailDelivered(result) {
  return result?.success === true && result.provider !== 'simulation'
}

async function logEmailAttempt(supabaseAdmin, { userId, emailType, recipientEmail, subject, result, metadata }) {
  if (!supabaseAdmin || !recipientEmail) return

  try {
    const delivered = wasEmailDelivered(result)
    const { error } = await supabaseAdmin.from('email_logs').insert({
      user_id: userId || null,
      email_type: emailType,
      recipient_email: recipientEmail,
      subject,
      status: delivered ? 'sent' : 'failed',
      error_message: delivered
        ? null
        : result?.error || result?.message || 'Email provider did not accept delivery',
      metadata: metadata || null
    })

    if (error) {
      console.error(`[INQUIRIES] Could not write ${emailType} email log:`, error.message)
    }
  } catch (logError) {
    console.error(`[INQUIRIES] Could not write ${emailType} email log:`, logError.message)
  }
}

// Inquiries can be submitted by anonymous visitors; the user lookup only
// gates who the confirmation email is addressed to, never the insert, and
// never whether it is sent (transactional emails fire regardless of auth
// state or marketing preferences).
export async function POST(request) {
  // Per-IP limit against form spam: 5 inquiries per 10 minutes.
  const rateLimit = checkRateLimit({
    request,
    bucket: 'inquiries',
    limit: 5,
    windowMs: 10 * 60 * 1000
  })

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Příliš mnoho odeslaných dotazů. Zkuste to prosím za chvíli znovu.' },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) }
      }
    )
  }

  const { supabase, applyCookies } = await createRouteSupabaseClient()

  if (!supabase) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 })
  }

  let body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const {
    listingId,
    name,
    email,
    message,
    propertyTitle,
    phone,
    type = 'property',
    inquiryType,
    preferredDate,
    preferredTime,
    timezone,
    attribution
  } = body

  if (!String(name || '').trim() || !isValidEmail(email) || !String(message || '').trim()) {
    return NextResponse.json(
      { error: 'Name, a valid email address, and message are required' },
      { status: 400 }
    )
  }

  if (type === 'general' && !ALLOWED_INQUIRY_TYPES.has(inquiryType)) {
    return NextResponse.json({ error: 'Invalid inquiry type' }, { status: 400 })
  }

  const user = await getAuthenticatedUser(supabase)

  const insertPayload = {
    listingId: listingId || null,
    name,
    email,
    message,
    userId: user?.id || null,
    phone: phone || null,
    type,
    inquiryType: inquiryType || null,
    propertyTitle: propertyTitle || null,
    // Requested call time (db/setup-inquiry-inbox.sql); dropped on fallback.
    ...preferredCallColumns({ preferredDate, preferredTime, timezone }),
    // UTM + gclid first/last touch (db/add-inquiry-attribution-columns.sql).
    ...attributionColumns(attribution)
  }

  let { data, error } = await insertInquiryWithFallback(supabase, insertPayload)

  if (error) {
    return applyCookies(NextResponse.json({ error: error.message }, { status: 500 }))
  }

  await trackServerEvent(request, 'inquiry_submit', { type: type || 'property' })

  // Save the lead before attempting delivery. Delivery failures are logged
  // below and reported in `failedDeliveries`, but do not fail the request.
  let supabaseAdmin = null
  let adminNotificationResult = null
  let confirmationResult = null

  try {
    const { getSupabaseAdminClient } = await import('@/lib/supabaseAdmin')
    supabaseAdmin = getSupabaseAdminClient()
  } catch (adminError) {
    console.error('[INQUIRIES] Admin client unavailable for email logging:', adminError.message)
  }

  // First entry of the admin thread history. Optional until
  // db/setup-inquiry-inbox.sql runs; the admin falls back to inquiries.message.
  if (supabaseAdmin && data?.id) {
    try {
      const { error: threadError } = await supabaseAdmin.from('inquiry_messages').insert({
        inquiry_id: data.id,
        direction: 'in',
        channel: 'web',
        from_email: email,
        body_text: message
      })
      if (threadError) {
        console.warn('[INQUIRIES] Thread message not stored (run db/setup-inquiry-inbox.sql?):', threadError.message)
      }
    } catch (threadError) {
      console.warn('[INQUIRIES] Thread message not stored:', threadError.message)
    }
  }

  const siteUrl = getPublicSiteUrl()
  const propertyUrl = type === 'property' && listingId && siteUrl
    ? `${siteUrl}/properties/${encodeURIComponent(listingId)}`
    : null

  try {
    const { default: emailService } = await import('@/lib/emailService')

    adminNotificationResult = await emailService.sendAdminInquiryNotification({
      type,
      name,
      email,
      phone,
      message,
      // Only real property inquiries carry a meaningful title; other types
      // send a placeholder title just for the admin list view.
      propertyTitle: type === 'property' ? propertyTitle : null,
      propertyUrl,
      preferredDate,
      preferredTime,
      timezone,
      inquiryId: data?.id
    })

    await logEmailAttempt(supabaseAdmin, {
      userId: user?.id || null,
      emailType: 'inquiry_admin_notification',
      recipientEmail: process.env.ADMIN_NOTIFY_EMAIL || null,
      subject: `New inquiry notification (${type})`,
      result: adminNotificationResult,
      metadata: { inquiryId: data?.id, type, listingId: listingId || null }
    })

    if (!adminNotificationResult?.success) {
      console.error('[INQUIRIES] Admin notification email failed:', adminNotificationResult?.error)
    }
  } catch (adminEmailError) {
    console.error('[INQUIRIES] Failed to send admin notification email:', adminEmailError)
    await logEmailAttempt(supabaseAdmin, {
      userId: user?.id || null,
      emailType: 'inquiry_admin_notification',
      recipientEmail: process.env.ADMIN_NOTIFY_EMAIL || null,
      subject: `New inquiry notification (${type})`,
      result: { success: false, error: adminEmailError.message },
      metadata: { inquiryId: data?.id, type, listingId: listingId || null }
    })
  }

  if (isValidEmail(email)) {
    try {
      const { default: emailService } = await import('@/lib/emailService')

      confirmationResult = await emailService.sendInquiryConfirmation({
        userEmail: email,
        userName: name,
        type,
        propertyTitle: propertyTitle || (listingId ? `Property ${listingId}` : null),
        inquiryMessage: message,
        preferredDate,
        preferredTime,
        timezone
      })

      await logEmailAttempt(supabaseAdmin, {
        userId: user?.id || null,
        emailType: 'inquiry_confirmation',
        recipientEmail: email,
        subject: `Inquiry confirmation (${type})`,
        result: confirmationResult,
        metadata: { inquiryId: data?.id, type, listingId: listingId || null }
      })

      if (!confirmationResult?.success) {
        console.error('Failed to send inquiry confirmation email:', confirmationResult?.error)
      }
    } catch (emailError) {
      console.error('Failed to send inquiry confirmation email:', emailError)
      await logEmailAttempt(supabaseAdmin, {
        userId: user?.id || null,
        emailType: 'inquiry_confirmation',
        recipientEmail: email,
        subject: `Inquiry confirmation (${type})`,
        result: { success: false, error: emailError.message },
        metadata: { inquiryId: data?.id, type, listingId: listingId || null }
      })
    }
  } else {
    confirmationResult = { success: false, error: 'Invalid recipient email' }
  }

  const failedDeliveries = [
    !wasEmailDelivered(adminNotificationResult) ? 'admin_notification' : null,
    !wasEmailDelivered(confirmationResult) ? 'sender_confirmation' : null
  ].filter(Boolean)

  // The inquiry is stored, so the visitor must see a success state. A failed
  // notification is an operational problem for us (visible in the function
  // logs and in email_logs), never an error for the sender.
  if (failedDeliveries.length > 0) {
    console.error(
      `[INQUIRIES] Inquiry ${data?.id || '(unknown id)'} saved, but email delivery failed: ${failedDeliveries.join(', ')}`
    )
  }

  return applyCookies(
    NextResponse.json({
      success: true,
      inquirySaved: true,
      inquiryId: data?.id,
      data,
      emailDelivery: {
        adminNotification: adminNotificationResult?.provider || null,
        senderConfirmation: confirmationResult?.provider || null
      },
      failedDeliveries
    })
  )
}
