import { NextResponse } from 'next/server'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { checkRateLimit } from '@/lib/rateLimit'
import { MAX_PAYLOAD_BYTES, parseAvailabilityText } from '@/lib/availabilityImport.mjs'
import {
  AvailabilityError,
  forceApplyImport,
  getAvailabilityOverview,
  revertAutoSold,
  runAvailabilityImport
} from '@/lib/availabilityStore'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function errorResponse(error) {
  const status = error instanceof AvailabilityError ? error.status : 500
  return NextResponse.json({ error: error?.message || 'Akce se nezdařila.' }, { status })
}

export async function GET() {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  try {
    return NextResponse.json(await getAvailabilityOverview())
  } catch (error) {
    return errorResponse(error)
  }
}

// Actions: upload (manual file), force (Přesto označit), revert (Vrátit do nabídky)
export async function POST(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  const actor = access.user?.email || 'admin'
  const declaredLength = Number(request.headers.get('content-length') || 0)
  // The upload wraps the file in JSON, allow a little overhead.
  if (declaredLength > MAX_PAYLOAD_BYTES * 1.2) {
    return NextResponse.json({ error: 'Soubor je větší než 1 MB.' }, { status: 413 })
  }

  let body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Neplatný požadavek.' }, { status: 400 })
  }

  try {
    if (body?.action === 'upload') {
      const rate = checkRateLimit({ request, bucket: 'availability-upload', limit: 20, windowMs: 60 * 60 * 1000, identifier: actor })
      if (!rate.allowed) {
        return NextResponse.json({ error: 'Příliš mnoho nahrání, zkuste to později.' }, { status: 429 })
      }
      const rawText = String(body?.content || '')
      const parsed = parseAvailabilityText(rawText)
      if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 422 })
      const result = await runAvailabilityImport({
        parsed,
        raw: JSON.parse(rawText),
        origin: 'upload',
        uploadedBy: actor
      })
      return NextResponse.json({ success: result.status !== 'rejected', ...result })
    }

    if (body?.action === 'force') {
      const importId = String(body?.importId || '').trim()
      if (!importId) return NextResponse.json({ error: 'Chybí import.' }, { status: 400 })
      const result = await forceApplyImport({ importId, actor })
      return NextResponse.json({ success: true, ...result })
    }

    if (body?.action === 'revert') {
      const slug = String(body?.slug || '').trim()
      if (!slug) return NextResponse.json({ error: 'Chybí dům.' }, { status: 400 })
      const result = await revertAutoSold({ slug, actor, actorId: access.user?.id || null })
      if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
      return NextResponse.json({ success: true, ...result })
    }

    return NextResponse.json({ error: 'Neznámá akce.' }, { status: 400 })
  } catch (error) {
    return errorResponse(error)
  }
}
