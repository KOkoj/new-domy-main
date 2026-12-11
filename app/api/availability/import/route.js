import { NextResponse } from 'next/server'
import { createHash, timingSafeEqual } from 'node:crypto'
import { checkRateLimit } from '@/lib/rateLimit'
import { MAX_PAYLOAD_BYTES, parseAvailabilityText } from '@/lib/availabilityImport.mjs'
import { AvailabilityError, runAvailabilityImport } from '@/lib/availabilityStore'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// Push endpoint for the availability check script. Not under /api/admin:
// it authenticates with its own secret (AVAILABILITY_IMPORT_SECRET), so it
// can be revoked independently of CRON_SECRET and admin sessions.

function digest(value) {
  return createHash('sha256').update(String(value), 'utf8').digest()
}

function safeEqual(provided, expected) {
  // Equal-length digests make the comparison constant time.
  return timingSafeEqual(digest(provided), digest(expected))
}

function readProvidedSecret(request) {
  const header = request.headers.get('authorization') || ''
  const bearer = /^Bearer\s+(.+)$/i.exec(header)
  if (bearer) return bearer[1].trim()
  return String(request.headers.get('x-import-secret') || '').trim()
}

function tooMany(retryAfterSeconds) {
  return NextResponse.json(
    { error: 'Too many requests' },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } }
  )
}

export async function POST(request) {
  const secret = String(process.env.AVAILABILITY_IMPORT_SECRET || '').trim()
  if (!secret) {
    return NextResponse.json({ error: 'Availability import is not configured' }, { status: 503 })
  }

  const rate = checkRateLimit({ request, bucket: 'availability-import', limit: 12, windowMs: 60 * 60 * 1000 })
  if (!rate.allowed) return tooMany(rate.retryAfterSeconds)

  const provided = readProvidedSecret(request)
  if (!provided || !safeEqual(provided, secret)) {
    // Failed attempts get their own, stricter bucket.
    const failed = checkRateLimit({ request, bucket: 'availability-import-auth', limit: 5, windowMs: 60 * 60 * 1000 })
    if (!failed.allowed) return tooMany(failed.retryAfterSeconds)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const declaredLength = Number(request.headers.get('content-length') || 0)
  if (declaredLength > MAX_PAYLOAD_BYTES) {
    return NextResponse.json({ error: 'Payload too large (max 1 MB)' }, { status: 413 })
  }

  const rawText = await request.text()
  if (Buffer.byteLength(rawText, 'utf8') > MAX_PAYLOAD_BYTES) {
    return NextResponse.json({ error: 'Payload too large (max 1 MB)' }, { status: 413 })
  }

  const parsed = parseAvailabilityText(rawText)
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 422 })
  }

  try {
    const result = await runAvailabilityImport({
      parsed,
      raw: JSON.parse(rawText),
      origin: 'push'
    })
    const status = result.status === 'rejected' ? 409 : 200
    return NextResponse.json({
      status: result.status,
      reason: result.reason || null,
      importId: result.importId || null,
      marked: result.marked.length,
      planned: result.toMark.length,
      held: result.held.length,
      unmatched: result.unmatched.length,
      backLive: result.backLive.length,
      warning: result.warning || null
    }, { status })
  } catch (error) {
    const status = error instanceof AvailabilityError ? error.status : 500
    console.error('[AVAILABILITY_IMPORT] Failed:', error?.message || error)
    return NextResponse.json({ error: error?.message || 'Import failed' }, { status })
  }
}
