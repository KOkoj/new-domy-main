import { NextResponse } from 'next/server'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { applyStatusChanges, listStatusEvents } from '@/lib/propertyStatusStore'
import { BULK_TARGET_STATUSES } from '@/lib/propertyStatus.mjs'
import { missingMigrationMessage } from '@/lib/dbErrors.mjs'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// Status history of one property (?slug=) or the latest changes overall.
export async function GET(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  const url = new URL(request.url)
  const slug = String(url.searchParams.get('slug') || '').trim() || null
  const result = await listStatusEvents({ slug, limit: slug ? 100 : 200 })
  return NextResponse.json({
    events: result.events,
    warning: result.missingMigration
      ? `${missingMigrationMessage(result.missingMigration)}. Historie stavů se zatím neukládá.`
      : result.error || null
  })
}

// Bulk status change from the admin "Domy" table.
export async function POST(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  const body = await request.json().catch(() => ({}))
  const toStatus = String(body?.status || '')
  if (!BULK_TARGET_STATUSES.includes(toStatus)) {
    return NextResponse.json({ error: 'Neplatný cílový stav.' }, { status: 400 })
  }
  const reason = String(body?.reason || '').trim().slice(0, 500) || null

  try {
    const result = await applyStatusChanges({
      slugs: Array.isArray(body?.slugs) ? body.slugs : [],
      toStatus,
      source: 'admin',
      reason,
      actor: access.user?.email || null,
      actorId: access.user?.id || null
    })
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    return NextResponse.json({ error: error?.message || 'Stav se nepodařilo změnit.' }, { status: 500 })
  }
}
